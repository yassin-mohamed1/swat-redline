import test from "node:test";
import assert from "node:assert/strict";
import {
  buildDiscordMessageContent,
  DISCORD_MESSAGE_CONTENT_LIMIT,
  DISCORD_MAX_MESSAGE_PARTS,
  DISCORD_CONTINUATION_PREFIX,
  splitDiscordMessageContent,
  safeDiscordMessageFilename
} from "../lib/discord-message-format.js";

test("short saved text stays in one normal Discord message with its heading", () => {
  const body = "SWAT message\nSecond line";
  const result = buildDiscordMessageContent({ title: "Voice Activated", content: body });
  assert.equal(result.useAttachment, false);
  assert.equal(result.content, "# 🔴 Voice Activated\n\n" + body);
  assert.equal(result.fileContent, body);
  assert.equal("embed" in result, false);
});

test("long saved text is split into Discord messages instead of a TXT attachment", () => {
  const body = "A".repeat(2976);
  const result = buildDiscordMessageContent({ title: "Long Notice", content: body });
  const chunks = splitDiscordMessageContent(result.content);
  assert.equal(result.useAttachment, false);
  assert.equal(chunks.length, 2);
  assert.ok(chunks.every(chunk => Array.from(chunk).length <= DISCORD_MESSAGE_CONTENT_LIMIT));
  assert.match(chunks[0], /^# 🔴 Long Notice/);
  assert.ok(chunks[1].startsWith(DISCORD_CONTINUATION_PREFIX));
  assert.equal(result.fileContent, body);
});

test("message parts split at paragraph boundaries when possible", () => {
  const body = "A".repeat(1200) + "\n\n" + "B".repeat(1200);
  const chunks = splitDiscordMessageContent(body);
  assert.equal(chunks.length, 2);
  assert.ok(chunks.every(chunk => Array.from(chunk).length <= DISCORD_MESSAGE_CONTENT_LIMIT));
  assert.ok(chunks[0].endsWith("\n\n"));
  assert.ok(chunks[1].startsWith(DISCORD_CONTINUATION_PREFIX));
});

test("splitting respects Discord's code-point limit and does not break emoji surrogate pairs", () => {
  const body = "🙂".repeat(2500);
  const chunks = splitDiscordMessageContent(body);
  assert.equal(chunks.length, 2);
  assert.ok(chunks.every(chunk => Array.from(chunk).length <= DISCORD_MESSAGE_CONTENT_LIMIT));
  assert.ok(chunks.every(chunk => !chunk.includes("\uFFFD")));
});

test("first message reserves room for mentions and includes them only once", () => {
  const prefix = "<@&123456789012345678>\n\n";
  const chunks = splitDiscordMessageContent("A".repeat(2500), { firstPrefix: prefix });
  assert.ok(chunks[0].startsWith(prefix));
  assert.ok(!chunks[1].includes(prefix));
  assert.ok(chunks.every(chunk => Array.from(chunk).length <= DISCORD_MESSAGE_CONTENT_LIMIT));
});

test("message part safety limit prevents accidental message floods", () => {
  assert.throws(
    () => splitDiscordMessageContent("A".repeat(DISCORD_MESSAGE_CONTENT_LIMIT * (DISCORD_MAX_MESSAGE_PARTS + 1))),
    error => error.code === "discord_message_parts_limit"
  );
});

test("message filenames remain safe for any retained internal TXT usage", () => {
  const filename = safeDiscordMessageFilename("SWAT: Warning / Voice?");
  assert.ok(filename.endsWith(".txt"));
  assert.equal(filename.includes("/"), false);
  assert.equal(filename.includes(":"), false);
});

test("empty title and body receive a branded fallback instead of an invalid blank message", () => {
  const result = buildDiscordMessageContent({ title: "", content: "" });
  assert.equal(result.useAttachment, false);
  assert.equal(result.content, "# 🔴 رسالة من S.W.A.T.\n\nإشعار إداري من S.W.A.T. REDLINE.");
});
