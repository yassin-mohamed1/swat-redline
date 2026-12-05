import { initWasm, Resvg } from "https://esm.sh/@resvg/resvg-wasm@2.6.2";
import { decode as decodeWebp } from "https://unpkg.com/@jsquash/webp@1.5.0?module";
import { encode as encodePng } from "https://unpkg.com/@jsquash/png@3.1.1?module";

const WASM_URL = "https://unpkg.com/@resvg/resvg-wasm@2.6.2/index_bg.wasm";
const FONT_URL = "https://raw.githubusercontent.com/google/fonts/main/ofl/notosansarabic/NotoSansArabic%5Bwdth%2Cwght%5D.ttf";
const WIDTH = 1672;
const HEIGHT = 941;
const MAX_TEMPLATE_BYTES = 12 * 1024 * 1024;
const MAX_AVATAR_BYTES = 2 * 1024 * 1024;
const MAX_PNG_BYTES = 3_100_000;
const TYPE_SETTINGS = {
  dismissal: { urlKey: "dismissalTemplateUrl", designKey: "dismissalCardDesign" },
  warning1: { urlKey: "warning1TemplateUrl", designKey: "warning1CardDesign" },
  warning2: { urlKey: "warning2TemplateUrl", designKey: "warning2CardDesign" }
};

let rendererAssetsPromise = null;
const templateCache = new Map();

function json(status, body) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store"
    }
  });
}

function clamp(value, fallback, min, max) {
  const number = Number(value);
  return Number.isFinite(number) ? Math.max(min, Math.min(max, number)) : fallback;
}

function parseDesign(value) {
  if (typeof value === "string") {
    try { return JSON.parse(value); } catch { return {}; }
  }
  return value && typeof value === "object" ? value : {};
}

function normalizeDesign(value) {
  const source = parseDesign(value);
  const rawPhoto = source.photo && typeof source.photo === "object" ? source.photo : {};
  const rawName = source.name && typeof source.name === "object" ? source.name : {};
  const x = clamp(rawPhoto.x, 327, 0, 1612);
  const y = clamp(rawPhoto.y, 148, 0, 881);
  const photo = {
    x,
    y,
    width: clamp(rawPhoto.width, 403, 60, WIDTH - x),
    height: clamp(rawPhoto.height, 494, 60, HEIGHT - y),
    zoom: clamp(rawPhoto.zoom, 1, 0.5, 3),
    cropX: clamp(rawPhoto.cropX, 0, -100, 100),
    cropY: clamp(rawPhoto.cropY, 0, -100, 100)
  };
  const name = {
    x: clamp(rawName.x, 1200, 0, WIDTH),
    y: clamp(rawName.y, 319, 0, HEIGHT),
    size: clamp(rawName.size, 80, 12, 120),
    color: /^#[0-9a-f]{6}$/i.test(rawName.color) ? rawName.color : "#f1f3f4",
    align: ["left", "center", "right"].includes(rawName.align) ? rawName.align : "center"
  };
  return { photo, name };
}

async function getRendererAssets() {
  if (!rendererAssetsPromise) {
    rendererAssetsPromise = (async () => {
      const [wasmResponse, fontResponse] = await Promise.all([
        fetch(WASM_URL, { signal: AbortSignal.timeout(20000) }),
        fetch(FONT_URL, { signal: AbortSignal.timeout(20000) })
      ]);
      if (!wasmResponse.ok) throw new Error("renderer_wasm_download_failed_" + wasmResponse.status);
      if (!fontResponse.ok) throw new Error("renderer_font_download_failed_" + fontResponse.status);
      const fontLength = Number(fontResponse.headers.get("content-length") || 0);
      if (fontLength > 5 * 1024 * 1024) throw new Error("renderer_font_too_large");
      const fontBytes = new Uint8Array(await fontResponse.arrayBuffer());
      if (!fontBytes.length || fontBytes.length > 5 * 1024 * 1024) throw new Error("renderer_font_invalid");
      await initWasm(wasmResponse);
      return { fontBuffers: [fontBytes] };
    })();
  }
  try {
    return await rendererAssetsPromise;
  } catch (error) {
    rendererAssetsPromise = null;
    throw error;
  }
}

function validateImageUrl(value, role, supabaseOrigin) {
  let url;
  try { url = new URL(String(value || "")); } catch { throw new Error(role + "_url_invalid"); }
  if (url.protocol !== "https:") throw new Error(role + "_url_invalid");
  if (role === "template") {
    if (url.origin !== supabaseOrigin || !url.pathname.startsWith("/storage/v1/object/public/site-media/site/")) {
      throw new Error("template_url_not_allowed");
    }
  } else {
    if (url.hostname !== "cdn.discordapp.com" ||
        !(/^\/(?:avatars\/|guilds\/|embed\/avatars\/)/).test(url.pathname)) {
      throw new Error("avatar_url_not_allowed");
    }
  }
  return url.toString();
}

async function fetchImage(url, role, maxBytes) {
  const response = await fetch(url, {
    headers: { Accept: role === "avatar" ? "image/png,image/jpeg,image/webp" : "image/png,image/jpeg,image/webp,image/gif" },
    signal: AbortSignal.timeout(15000)
  });
  if (!response.ok) throw new Error(role + "_fetch_failed_" + response.status);
  const mime = String(response.headers.get("content-type") || "").split(";")[0].trim().toLowerCase();
  if (!["image/png", "image/jpeg", "image/webp", "image/gif"].includes(mime)) {
    throw new Error(role + "_mime_not_supported");
  }
  const contentLength = Number(response.headers.get("content-length") || 0);
  if (contentLength > maxBytes) throw new Error(role + "_too_large");
  const bytes = new Uint8Array(await response.arrayBuffer());
  if (!bytes.length || bytes.length > maxBytes) throw new Error(role + "_too_large");
  return { bytes, mime };
}

async function normalizeImageForResvg(template) {
  if (template.mime !== "image/webp") return template;
  const source = template.bytes.buffer.slice(
    template.bytes.byteOffset,
    template.bytes.byteOffset + template.bytes.byteLength
  );
  const decoded = await decodeWebp(source);
  if (!decoded || !Number.isInteger(decoded.width) || !Number.isInteger(decoded.height) ||
      decoded.width < 1 || decoded.height < 1 || decoded.width > 6000 ||
      decoded.height > 6000 || decoded.width * decoded.height > 18000000) {
    throw new Error("image_webp_dimensions_invalid");
  }
  const encoded = await encodePng(decoded);
  const bytes = new Uint8Array(encoded);
  if (!bytes.length || bytes.length > MAX_TEMPLATE_BYTES ||
      bytes[0] !== 0x89 || bytes[1] !== 0x50 || bytes[2] !== 0x4e || bytes[3] !== 0x47) {
    throw new Error("image_webp_conversion_failed");
  }
  return { bytes, mime: "image/png", width: decoded.width, height: decoded.height };
}

function rasterDimensions(image) {
  const bytes = image?.bytes;
  if (!(bytes instanceof Uint8Array) || bytes.length < 10) throw new Error("avatar_image_dimensions_missing");
  let width = 0, height = 0;
  if (image.mime === "image/png" && bytes.length >= 24 &&
      bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) {
    const header = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    width = header.getUint32(16, false);
    height = header.getUint32(20, false);
  } else if (image.mime === "image/gif" && bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46) {
    width = bytes[6] | (bytes[7] << 8);
    height = bytes[8] | (bytes[9] << 8);
  } else if (image.mime === "image/jpeg" && bytes[0] === 0xff && bytes[1] === 0xd8) {
    const frameMarkers = new Set([0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf]);
    let offset = 2;
    while (offset + 4 < bytes.length) {
      if (bytes[offset] !== 0xff) { offset++; continue; }
      while (offset < bytes.length && bytes[offset] === 0xff) offset++;
      const marker = bytes[offset++];
      if (marker === 0xd8 || marker === 0xd9 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) continue;
      if (offset + 2 > bytes.length) break;
      const segmentLength = (bytes[offset] << 8) | bytes[offset + 1];
      if (segmentLength < 2 || offset + segmentLength > bytes.length) break;
      if (frameMarkers.has(marker) && segmentLength >= 7) {
        height = (bytes[offset + 3] << 8) | bytes[offset + 4];
        width = (bytes[offset + 5] << 8) | bytes[offset + 6];
        break;
      }
      offset += segmentLength;
    }
  }
  if (!Number.isInteger(width) || !Number.isInteger(height) || width < 1 || height < 1 ||
      width > 6000 || height > 6000 || width * height > 18000000) {
    throw new Error("avatar_image_dimensions_invalid");
  }
  return { width, height };
}

async function normalizeAvatarForResvg(image) {
  const normalized = await normalizeImageForResvg(image);
  const dimensions = Number.isInteger(normalized.width) && Number.isInteger(normalized.height)
    ? { width: normalized.width, height: normalized.height }
    : rasterDimensions(image);
  return { ...normalized, ...dimensions };
}

async function getTemplate(url) {
  if (templateCache.has(url)) return templateCache.get(url);
  const pending = fetchImage(url, "template", MAX_TEMPLATE_BYTES);
  templateCache.set(url, pending);
  while (templateCache.size > 3) templateCache.delete(templateCache.keys().next().value);
  try {
    return await pending;
  } catch (error) {
    templateCache.delete(url);
    throw error;
  }
}

function toBase64(bytes) {
  let binary = "";
  for (let offset = 0; offset < bytes.length; offset += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(offset, Math.min(bytes.length, offset + 0x8000)));
  }
  return btoa(binary);
}

function xmlEscape(value) {
  return String(value).replace(/[&<>"']/g, character => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&apos;"
  })[character]);
}

function approximateTextWidth(value, size) {
  return Array.from(value).reduce((width, character) => {
    const factor = /\s/.test(character) ? 0.34
      : /[\u0600-\u06ff\u0750-\u077f\u08a0-\u08ff]/.test(character) ? 0.61
      : /[\u{1f300}-\u{1faff}]/u.test(character) ? 1
      : 0.58;
    return width + factor * size;
  }, 0);
}

function fitName(value, size) {
  const original = String(value || "S.W.A.T. MEMBER").replace(/[\r\n]+/g, " ").trim() || "S.W.A.T. MEMBER";
  const characters = Array.from(original);
  while (characters.length > 3 && approximateTextWidth(characters.join(""), size) > 520) {
    characters.pop();
  }
  const fitted = characters.join("");
  return fitted.length < original.length ? fitted + "…" : original;
}

function number(value) {
  return String(Math.round(Number(value) * 1000) / 1000);
}

function buildCardSvg(template, avatar, name, design) {
  const photo = design.photo;
  const nameLayer = design.name;
  let avatarMarkup = '<rect x="' + number(photo.x) + '" y="' + number(photo.y) +
    '" width="' + number(photo.width) + '" height="' + number(photo.height) + '" fill="#090b0f"/>';
  if (avatar) {
    const imageSize = { width: WIDTH, height: HEIGHT };
    const base = Math.max(photo.width / avatar.width, photo.height / avatar.height) * photo.zoom;
    const displayWidth = avatar.width * base;
    const displayHeight = avatar.height * base;
    const dx = photo.x + (photo.width - displayWidth) / 2 + (photo.cropX / 100) * photo.width;
    const dy = photo.y + (photo.height - displayHeight) / 2 + (photo.cropY / 100) * photo.height;
    avatarMarkup = '<defs><clipPath id="photo-clip"><rect x="' + number(photo.x) +
      '" y="' + number(photo.y) + '" width="' + number(photo.width) + '" height="' +
      number(photo.height) + '"/></clipPath></defs><image href="data:' + avatar.mime + ';base64,' +
      toBase64(avatar.bytes) + '" x="' + number(dx) + '" y="' + number(dy) +
      '" width="' + number(displayWidth) + '" height="' + number(displayHeight) +
      '" preserveAspectRatio="none" clip-path="url(#photo-clip)"/>';
  }
  const anchor = nameLayer.align === "left" ? "start" : nameLayer.align === "right" ? "end" : "middle";
  const label = fitName(name, nameLayer.size);
  const direction = /[\u0600-\u06ff\u0750-\u077f\u08a0-\u08ff]/.test(label) ? "rtl" : "ltr";
  const strokeWidth = Math.max(2, nameLayer.size * 0.035);
  const safeColor = /^#[0-9a-f]{6}$/i.test(nameLayer.color) ? nameLayer.color : "#f1f3f4";
  return '<svg xmlns="http://www.w3.org/2000/svg" width="' + WIDTH + '" height="' + HEIGHT +
    '" viewBox="0 0 ' + WIDTH + " " + HEIGHT + '">' +
    avatarMarkup +
    '<image href="data:' + template.mime + ';base64,' + toBase64(template.bytes) +
    '" x="0" y="0" width="' + WIDTH + '" height="' + HEIGHT + '" preserveAspectRatio="none"/>' +
    '<text x="' + number(nameLayer.x + 1) + '" y="' + number(nameLayer.y + 2) +
    '" font-family="Noto Sans Arabic" font-size="' + number(nameLayer.size) +
    '" font-weight="800" text-anchor="' + anchor + '" dominant-baseline="central" direction="' +
    direction + '" unicode-bidi="plaintext" fill="#000000" opacity=".55">' + xmlEscape(label) + '</text>' +
    '<text x="' + number(nameLayer.x) + '" y="' + number(nameLayer.y) +
    '" font-family="Noto Sans Arabic" font-size="' + number(nameLayer.size) +
    '" font-weight="800" text-anchor="' + anchor + '" dominant-baseline="central" direction="' +
    direction + '" unicode-bidi="plaintext" fill="' + safeColor + '" stroke="rgba(0,0,0,.88)" stroke-width="' +
    number(strokeWidth) + '" stroke-linejoin="round" paint-order="stroke">' + xmlEscape(label) + '</text>' +
    "</svg>";
}

async function loadSettings(supabaseUrl, serviceKey, cardType) {
  const definition = TYPE_SETTINGS[cardType];
  const query = new URLSearchParams({
    select: "key,value",
    key: "in.(" + definition.urlKey + "," + definition.designKey + ")"
  });
  const response = await fetch(supabaseUrl + "/rest/v1/site_settings?" + query.toString(), {
    headers: {
      apikey: serviceKey,
      Authorization: "Bearer " + serviceKey
    },
    signal: AbortSignal.timeout(10000)
  });
  if (!response.ok) throw new Error("card_settings_fetch_failed_" + response.status);
  const rows = await response.json();
  const values = Object.fromEntries((Array.isArray(rows) ? rows : []).map(row => [row.key, row.value]));
  const templateUrl = values[definition.urlKey];
  if (typeof templateUrl !== "string" || !templateUrl.trim()) {
    throw new Error("card_template_missing_" + cardType);
  }
  const parsedTemplateUrl = validateImageUrl(templateUrl, "template", new URL(supabaseUrl).origin);
  return {
    templateUrl: parsedTemplateUrl,
    design: normalizeDesign(values[definition.designKey])
  };
}

function staticDiscordAvatarUrl(value) {
  try {
    const url = new URL(String(value || ""));
    if (url.pathname.toLowerCase().endsWith(".gif")) {
      url.pathname = url.pathname.slice(0, -4) + ".png";
    }
    return url.toString();
  } catch {
    return "";
  }
}

function defaultDiscordAvatarUrl(discordUserId) {
  const id = String(discordUserId || "");
  if (!/^[0-9]{15,22}$/.test(id)) return "";
  const index = Number((BigInt(id) >> 22n) % 6n);
  return "https://cdn.discordapp.com/embed/avatars/" + index + ".png";
}

async function storedMemberAvatarUrl(supabaseUrl, serviceKey, discordUserId) {
  const id = String(discordUserId || "");
  if (!/^[0-9]{15,22}$/.test(id)) return "";
  const query = new URLSearchParams({
    discord_user_id: "eq." + id,
    select: "avatar_url",
    limit: "1"
  });
  const response = await fetch(supabaseUrl + "/rest/v1/staff_profiles?" + query.toString(), {
    headers: { apikey: serviceKey, Authorization: "Bearer " + serviceKey },
    signal: AbortSignal.timeout(10000)
  });
  if (!response.ok) {
    console.warn("Disciplinary card stored-avatar lookup failed:", response.status);
    return "";
  }
  const rows = await response.json();
  return staticDiscordAvatarUrl(rows?.[0]?.avatar_url || "");
}

async function loadMemberAvatar(input, supabaseUrl, serviceKey) {
  const discordUserId = String(input.discord_user_id || "");
  const origin = new URL(supabaseUrl).origin;
  const storedUrl = await storedMemberAvatarUrl(supabaseUrl, serviceKey, discordUserId);
  const candidates = [
    staticDiscordAvatarUrl(input.avatar_url),
    storedUrl,
    defaultDiscordAvatarUrl(discordUserId)
  ].filter(Boolean);
  const uniqueCandidates = [...new Set(candidates)];
  let lastError = null;
  for (const candidate of uniqueCandidates) {
    try {
      const url = validateImageUrl(candidate, "avatar", origin);
      const image = await fetchImage(url, "avatar", MAX_AVATAR_BYTES);
      const normalized = await normalizeAvatarForResvg(image);
      if (!normalized || !normalized.bytes?.length) throw new Error("avatar_image_empty");
      console.info("Disciplinary card avatar ready:", normalized.mime, normalized.bytes.length);
      return normalized;
    } catch (error) {
      lastError = error;
      console.warn("Disciplinary card avatar source failed:", String(error?.message || "unknown").slice(0, 100));
    }
  }
  throw new Error("avatar_image_unavailable:" + String(lastError?.message || "no_valid_avatar").slice(0, 90));
}

async function renderCard(input, supabaseUrl, serviceKey) {
  const cardType = String(input.card_type || "");
  if (!Object.prototype.hasOwnProperty.call(TYPE_SETTINGS, cardType)) throw new Error("card_type_invalid");
  const memberName = String(input.member_name || "").slice(0, 100);
  const settings = await loadSettings(supabaseUrl, serviceKey, cardType);
  const template = await normalizeImageForResvg(await getTemplate(settings.templateUrl));
  const avatar = await loadMemberAvatar(input, supabaseUrl, serviceKey);
  const assets = await getRendererAssets();
  const svg = buildCardSvg(template, avatar, memberName, settings.design);
  const renderer = new Resvg(svg, {
    fitTo: { mode: "original" },
    textRendering: 2,
    imageRendering: 0,
    font: {
      fontBuffers: assets.fontBuffers,
      defaultFontFamily: "Noto Sans Arabic",
      sansSerifFamily: "Noto Sans Arabic"
    }
  });
  let pngBytes;
  const rendered = renderer.render();
  try {
    pngBytes = Uint8Array.from(rendered.asPng());
  } finally {
    rendered.free();
    renderer.free();
  }
  if (pngBytes.length < 24 || pngBytes.length > MAX_PNG_BYTES) throw new Error("rendered_card_size_invalid");
  if (pngBytes[0] !== 0x89 || pngBytes[1] !== 0x50 || pngBytes[2] !== 0x4e || pngBytes[3] !== 0x47) {
    throw new Error("rendered_card_not_png");
  }
  const header = new DataView(pngBytes.buffer, pngBytes.byteOffset, pngBytes.byteLength);
  if (header.getUint32(16, false) !== WIDTH || header.getUint32(20, false) !== HEIGHT) {
    throw new Error("rendered_card_dimensions_invalid");
  }
  return { image_base64: toBase64(pngBytes), card_type: cardType, width: WIDTH, height: HEIGHT };
}

Deno.serve(async (request) => {
  if (request.method !== "POST") return json(405, { error: "Method not allowed" });
  const supabaseUrl = String(Deno.env.get("SUPABASE_URL") || "").replace(/\/+$/, "");
  const authHeader = request.headers.get("authorization") || "";
  const serviceKey = /^Bearer\s+(\S+)$/i.exec(authHeader)?.[1] || "";
  if (!supabaseUrl || !serviceKey) return json(401, { error: "Service authorization required" });
  try {
    const input = await request.json();
    const result = await renderCard(input && typeof input === "object" ? input : {}, supabaseUrl, serviceKey);
    return json(200, { ok: true, ...result });
  } catch (error) {
    const message = String(error?.message || "card_render_failed").slice(0, 160);
    console.error("Disciplinary card rendering failed:", message);
    return json(422, { error: message });
  }
});
