import adminMedia from "../api/admin/media.js";
import adminMembers from "../api/admin/members.js";
import adminSettings from "../api/admin/settings.js";
import botCommandCenter from "../api/bot/command-center.js";
import auditLog from "../api/audit/log.js";
import discordAuth from "../api/auth/discord.js";
import logout from "../api/auth/logout.js";
import authSession from "../api/auth/session.js";
import sendNotifications from "../api/notifications/send.js";
import siteImages from "../api/site-images.js";
import sharedState from "../api/state.js";
import userNotifications from "../api/user/notifications.js";
import warnings from "../api/warnings.js";
import { welcomeAppGzipBase64, welcomeHtmlGzipBase64 } from "./welcome-app-source.js";
import { portalHtmlGzipBase64 } from "./index-html-source.js";

const API_ROUTES = new Map([
  ["/api/admin/media", adminMedia],
  ["/api/admin/members", adminMembers],
  ["/api/admin/settings", adminSettings],
  ["/api/bot/command-center", botCommandCenter],
  ["/api/audit/log", auditLog],
  ["/api/auth/discord", discordAuth],
  ["/api/auth/logout", logout],
  ["/api/auth/session", authSession],
  ["/api/notifications/send", sendNotifications],
  ["/api/site-images", siteImages],
  ["/api/state", sharedState],
  ["/api/user/notifications", userNotifications],
  ["/api/warnings", warnings],
]);

const RESIGNATION_UI_PATCH = [
  "(()=>{",
  " if(window.__redlineResignationUiPatch)return;",
  " window.__redlineResignationUiPatch=true;",
  " const publishing=new Set();",
  " const syncButtons=()=>{",
  "  document.querySelectorAll('button[onclick*=\"retryResignationCard\"]').forEach(button=>{",
  "   const match=String(button.getAttribute('onclick')||'').match(/retryResignationCard\\('([^']+)'\\)/);",
  "   if(match&&publishing.has(match[1])){button.disabled=true;button.setAttribute('aria-busy','true');button.textContent='⏳ جارٍ نشر البطاقة...';}",
  "  });",
  " };",
  " const originalPublish=window.publishResignationCard;",
  " if(typeof originalPublish==='function'){",
  "  window.publishResignationCard=async function(request){",
  "   const id=String(request&&request.id||'');",
  "   if(!id)return originalPublish.apply(this,arguments);",
  "   if(publishing.has(id))return;",
  "   publishing.add(id);syncButtons();",
  "   try{",
  "    if(typeof loadResignationCardSettings==='function')await loadResignationCardSettings(true);",
  "    if(typeof resignationTemplateUrl==='undefined'||!resignationTemplateUrl){if(typeof toast==='function')toast('لا يوجد قالب استقالة محفوظ. افتح تعديل رسالة الاستقالات وارفع قالب PNG ثم احفظ التصميم.');return;}",
  "    return await originalPublish.apply(this,arguments);",
  "   }finally{",
  "    publishing.delete(id);",
  "    if(typeof loadResignationRequests==='function')await loadResignationRequests().catch(()=>{});",
  "    if(typeof loadMyResignationRequests==='function')await loadMyResignationRequests().catch(()=>{});",
  "    syncButtons();",
  "   }",
  "  };",
  " }",
  " const originalRetry=window.retryResignationCard;",
  " if(typeof originalRetry==='function'){window.retryResignationCard=async function(id){if(publishing.has(String(id)))return;return originalRetry.apply(this,arguments);};}",
  " const originalRenderAdmin=window.renderResignationAdminRequests;",
  " if(typeof originalRenderAdmin==='function')window.renderResignationAdminRequests=function(){const result=originalRenderAdmin.apply(this,arguments);syncButtons();return result;};",
  " const originalRenderMy=window.renderMyResignationRequests;",
  " if(typeof originalRenderMy==='function')window.renderMyResignationRequests=function(){const result=originalRenderMy.apply(this,arguments);syncButtons();return result;};",
  " const originalOpen=window.openResignationCardEditor;",
  " if(typeof originalOpen==='function')window.openResignationCardEditor=async function(){const result=await originalOpen.apply(this,arguments);const input=document.getElementById('resignationTemplateFile');let note=document.getElementById('resignationTemplateSavedStatus');if(input&&input.parentElement){if(!note){note=document.createElement('div');note.id='resignationTemplateSavedStatus';note.className='muted';note.setAttribute('aria-live','polite');input.insertAdjacentElement('afterend',note);}note.textContent=typeof resignationTemplateUrl!=='undefined'&&resignationTemplateUrl?'✅ القالب المحفوظ موجود وتم تحميله. حقل اختيار الملف يظل فارغًا طبيعيًا؛ لا تحتاج لإعادة رفع القالب.':'لا يوجد قالب محفوظ حاليًا. اختر ملف PNG لرفعه وحفظه.';}return result;};",
  "})();"
].join("\n");
let portalHtmlPromise = null;
async function getPortalHtml() {
  if (!portalHtmlPromise) {
    const compressed = Uint8Array.from(atob(portalHtmlGzipBase64), (character) => character.charCodeAt(0));
    const stream = new Blob([compressed]).stream().pipeThrough(new DecompressionStream("gzip"));
    portalHtmlPromise = new Response(stream).text();
  }
  return portalHtmlPromise;
}

const welcomeSourceCache = new Map();
function getWelcomeSource(name) {
  if (!welcomeSourceCache.has(name)) {
    const encoded = name === "app" ? welcomeAppGzipBase64 : welcomeHtmlGzipBase64;
    const compressed = Uint8Array.from(atob(encoded), (character) => character.charCodeAt(0));
    const stream = new Blob([compressed]).stream().pipeThrough(new DecompressionStream("gzip"));
    welcomeSourceCache.set(name, new Response(stream).text());
  }
  return welcomeSourceCache.get(name);
}

function toNodeHeaders(headers, url) {
  const output = {};
  for (const [name, value] of headers.entries()) {
    output[name.toLowerCase()] = value;
  }
  output.host ||= url.host;
  output["x-forwarded-host"] ||= url.host;
  output["x-forwarded-proto"] ||= url.protocol.slice(0, -1);
  return output;
}

function toNodeQuery(searchParams) {
  const query = {};
  for (const [key, value] of searchParams.entries()) {
    if (Object.prototype.hasOwnProperty.call(query, key)) {
      query[key] = Array.isArray(query[key]) ? [...query[key], value] : [query[key], value];
    } else {
      query[key] = value;
    }
  }
  return query;
}

async function readBody(request) {
  if (["GET", "HEAD"].includes(request.method.toUpperCase())) return undefined;
  const text = await request.text();
  if (!text) return undefined;

  const contentType = request.headers.get("content-type") || "";
  if (contentType.includes("application/json") || contentType.includes("+json")) {
    try {
      return JSON.parse(text);
    } catch {
      return text;
    }
  }
  return text;
}

function createNodeResponse() {
  let statusCode = 200;
  let body;
  let completed = false;
  const headers = new Headers();

  const response = {
    setHeader(name, value) {
      const key = String(name);
      if (Array.isArray(value)) {
        headers.delete(key);
        for (const item of value) headers.append(key, String(item));
      } else {
        headers.set(key, String(value));
      }
      return this;
    },
    status(code) {
      statusCode = Number(code) || 200;
      return this;
    },
    json(value) {
      if (!headers.has("content-type")) {
        headers.set("content-type", "application/json; charset=utf-8");
      }
      body = JSON.stringify(value);
      completed = true;
      return this;
    },
    send(value) {
      if (value === undefined || value === null) {
        body = null;
      } else if (typeof value === "string" || value instanceof ArrayBuffer || ArrayBuffer.isView(value)) {
        body = value;
      } else {
        if (!headers.has("content-type")) {
          headers.set("content-type", "application/json; charset=utf-8");
        }
        body = JSON.stringify(value);
      }
      completed = true;
      return this;
    },
    redirect(statusOrUrl, maybeUrl) {
      const destination = maybeUrl === undefined ? statusOrUrl : maybeUrl;
      statusCode = maybeUrl === undefined ? 302 : Number(statusOrUrl) || 302;
      headers.set("location", String(destination));
      body = null;
      completed = true;
      return this;
    },
    end(value) {
      body = value === undefined ? null : value;
      completed = true;
      return this;
    },
  };

  return {
    response,
    toResponse() {
      if (!completed) {
        return new Response("The API route did not produce a response.", {
          status: 502,
          headers: { "content-type": "text/plain; charset=utf-8" },
        });
      }
      if (statusCode === 204 || statusCode === 304) body = null;
      return new Response(body, { status: statusCode, headers });
    },
  };
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if ((url.pathname === "/" || url.pathname === "/index.html") && ["GET", "HEAD"].includes(request.method)) {
      return new Response(request.method === "HEAD" ? null : await getPortalHtml(), {
        headers: {
          "cache-control": "no-store",
          "content-type": "text/html; charset=utf-8",
        },
      });
    }
    const handler = API_ROUTES.get(url.pathname);

    const welcomeAsset = url.pathname === "/bot-command-center-app.js"
      ? { name: "app", contentType: "text/javascript; charset=utf-8" }
      : url.pathname === "/bot-command-center.html"
        ? { name: "html", contentType: "text/html; charset=utf-8" }
        : null;
    if (welcomeAsset && ["GET", "HEAD"].includes(request.method)) {
      return new Response(request.method === "HEAD" ? null : await getWelcomeSource(welcomeAsset.name), {
        headers: {
          "cache-control": "no-store",
          "content-type": welcomeAsset.contentType,
        },
      });
    }

    if (!url.pathname.startsWith("/api/")) {
      const assetResponse = await env.ASSETS.fetch(request);
      const contentType = assetResponse.headers.get("content-type") || "";
      if (request.method === "GET" && assetResponse.ok && contentType.includes("text/html")) {
        const html = await assetResponse.text();
        if (html.includes('id="resignationCardEditorModalBack"')) {
          const script = "<script>" + RESIGNATION_UI_PATCH + "</script>";
          const patched = html.replace(/<\/body>/i, script + "</body>");
          const headers = new Headers(assetResponse.headers);
          headers.delete("content-length");
          headers.delete("content-encoding");
          headers.delete("etag");
          headers.set("cache-control", "no-store");
          return new Response(patched, { status: assetResponse.status, statusText: assetResponse.statusText, headers });
        }
      }
      return assetResponse;
    }
    if (!handler) {
      return Response.json({ error: "API route not found" }, { status: 404 });
    }

    try {
      const req = {
        method: request.method.toUpperCase(),
        url: url.pathname + url.search,
        headers: toNodeHeaders(request.headers, url),
        query: toNodeQuery(url.searchParams),
        body: await readBody(request),
        // API adapters receive a parsed body and an ended Node-compatible request stream.
        readableEnded: true,
        destroyed: true,
        socket: { encrypted: url.protocol === "https:" },
      };

      const nodeResponse = createNodeResponse();
      await handler(req, nodeResponse.response);
      return nodeResponse.toResponse();
    } catch (error) {
      console.error(JSON.stringify({
        event: "api_route_error",
        path: url.pathname,
        message: error?.message || "Unhandled API error",
      }));
      return Response.json(
        { error: "An internal server error occurred." },
        { status: 500, headers: { "cache-control": "no-store" } },
      );
    }
  },
};
