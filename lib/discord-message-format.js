export const DISCORD_MESSAGE_CONTENT_LIMIT = 2000;
export const DISCORD_ATTACHMENT_SAFE_LIMIT = 20 * 1024 * 1024;
export const DISCORD_MAX_MESSAGE_PARTS = 50;
export const DISCORD_CONTINUATION_PREFIX = "↪️ **استكمال الرسالة**\n\n";

export function safeDiscordMessageFilename(title) {
  const normalized = String(title || "SWAT-Message").normalize("NFKC");
  const forbidden = new Set(Array.from('/\\\\:*?"<>|'));
  let cleaned = "";
  for (const character of normalized) {
    const codePoint = character.codePointAt(0);
    cleaned += codePoint < 32 || codePoint === 127 || forbidden.has(character) ? "-" : character;
  }
  cleaned = cleaned.trim().split(/\s+/u).join("-");
  cleaned = cleaned.replace(/-+/g, "-").replace(/^-|-$/g, "").slice(0, 72);
  return (cleaned || "SWAT-Message") + ".txt";
}

function hasSequenceAt(characters, index, sequence) {
  for (let offset = 0; offset < sequence.length; offset += 1) {
    if (characters[index + offset] !== sequence[offset]) return false;
  }
  return true;
}

function preferredChunkEnd(characters, start, end, minimumEnd) {
  const separators = ["\n\n", "\n", " "];
  for (const separator of separators) {
    const sequence = Array.from(separator);
    for (let index = end - sequence.length; index >= minimumEnd; index -= 1) {
      if (hasSequenceAt(characters, index, sequence)) return index + sequence.length;
    }
  }
  return end;
}

export function splitDiscordMessageContent(value, options = {}) {
  const maxLength = Number.isInteger(options.maxLength)
    ? Math.min(DISCORD_MESSAGE_CONTENT_LIMIT, options.maxLength)
    : DISCORD_MESSAGE_CONTENT_LIMIT;
  const maxParts = Number.isInteger(options.maxParts)
    ? Math.min(DISCORD_MAX_MESSAGE_PARTS, options.maxParts)
    : DISCORD_MAX_MESSAGE_PARTS;
  const firstPrefix = String(options.firstPrefix || "");
  const continuationPrefix = String(options.continuationPrefix ?? DISCORD_CONTINUATION_PREFIX);
  const characters = Array.from(String(value ?? ""));
  const chunks = [];
  let offset = 0;

  do {
    const prefix = chunks.length ? continuationPrefix : firstPrefix;
    const available = maxLength - Array.from(prefix).length;
    if (available < 1) {
      throw Object.assign(new Error("المنشنات أو عنوان الاستكمال يتجاوزان مساحة رسالة Discord المسموح بها."), { code: "discord_prefix_too_long" });
    }

    const remaining = characters.length - offset;
    let end = Math.min(characters.length, offset + available);
    if (remaining > available) {
      const minimumEnd = offset + Math.max(1, Math.floor(available * 0.6));
      end = preferredChunkEnd(characters, offset, end, minimumEnd);
    }

    chunks.push(prefix + characters.slice(offset, end).join(""));
    offset = end;

    if (offset < characters.length && chunks.length >= maxParts) {
      throw Object.assign(
        new Error("الرسالة طويلة جدًا. الحد الآمن هو 50 جزءًا في كل إرسال؛ اختصر النص ثم أعد المحاولة."),
        { code: "discord_message_parts_limit", maxParts }
      );
    }
  } while (offset < characters.length || chunks.length === 0);

  return chunks;
}

export function buildDiscordMessageContent({ title, content }) {
  const rawBody = String(content ?? "");
  const body = rawBody.trim() ? rawBody : "إشعار إداري من S.W.A.T. REDLINE.";
  const normalizedTitle = String(title ?? "").trim().slice(0, 256);
  const displayTitle = normalizedTitle || (!rawBody.trim() ? "رسالة من S.W.A.T." : "");
  const heading = displayTitle ? "# 🔴 " + displayTitle : "";
  const fullContent = heading ? heading + "\n\n" + body : body;

  return {
    useAttachment: false,
    filename: safeDiscordMessageFilename(normalizedTitle),
    content: fullContent,
    fileContent: body,
    title: normalizedTitle,
    characterCount: Array.from(body).length
  };
}
