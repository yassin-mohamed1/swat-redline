import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { handleSavedDiscordMessageRequest } from "../lib/saved-discord-messages.js";

test("saved-message DM preference and recipient reads run concurrently", async () => {
  const originalFetch = globalThis.fetch;
  const pending = [];
  globalThis.fetch = url => new Promise(resolve => pending.push({ url:String(url), resolve }));
  try {
    const response = {
      statusCode:0,
      body:null,
      status(code) { this.statusCode=code; return this; },
      json(body) { this.body=body; return this; }
    };
    const request = handleSavedDiscordMessageRequest(
      { method:"GET", url:"/api/notifications/send?action=saved_message_dm_recipients" },
      response,
      { id:"111111111111111111", username:"Admin" },
      { base:"https://db.example", serviceKey:"test-key" },
      "saved_message_dm_recipients"
    );

    await new Promise(resolve => setImmediate(resolve));
    assert.equal(pending.length,2,"both independent database reads should start before either resolves");
    for (const item of pending) {
      const rows = item.url.includes("site_settings?")
        ? [{ key:"notificationMemberDmEnabled", value:true }]
        : [{ discord_user_id:"222222222222222222", display_name:"Test member", notifications_enabled:true, is_active:true, is_banned:false }];
      item.resolve({ ok:true, json:async()=>rows, text:async()=>"" });
    }
    await request;
    assert.equal(response.statusCode,200);
    assert.equal(response.body.dm_enabled,true);
    assert.deepEqual(response.body.recipients.map(item=>item.discord_user_id),["222222222222222222"]);
  } finally {
    globalThis.fetch=originalFetch;
  }
});

test("single-recipient DM checks are narrowed and concurrent sends are guarded", async () => {
  const source = await readFile(new URL("../lib/saved-discord-messages.js", import.meta.url),"utf8");
  assert.match(source, /recipientsQuery\.set\("discord_user_id",\s*"eq\."\s*\+\s*String\(selectedRecipientId\)\)/);
  assert.match(source, /const lockKey = "dm:" \+ id;[\s\S]*?withSavedMessageSendLock\(lockKey,\s*\(\) => sendSavedMessageToDirectMessages/);
});

test("saved-message DM attempts have durable per-recipient claims before Discord and reject duplicate request IDs", async () => {
  const source = await readFile(new URL("../lib/saved-discord-messages.js", import.meta.url),"utf8");
  const dmStart = source.indexOf("async function sendSavedMessageToDirectMessages(");
  const discordSend = source.indexOf('"/users/@me/channels"', dmStart);
  const batchCreate = source.indexOf('"discord_saved_message_dm_batches"', dmStart);
  const recipientClaim = source.indexOf('"discord_saved_message_dm_deliveries"', batchCreate);
  assert.ok(dmStart >= 0 && batchCreate > dmStart && recipientClaim > batchCreate && discordSend > recipientClaim);
  assert.match(source.slice(dmStart, discordSend), /dm_attempt_already_recorded/);
  assert.match(source.slice(dmStart, discordSend), /status:"in_progress"/);
  assert.match(source.slice(discordSend), /status:"unknown"/);

  const html = await readFile(new URL("../index.html", import.meta.url),"utf8");
  assert.match(html, /attempt_id:dmAttemptId/);
  assert.match(html, /sessionStorage\.setItem\(dmAttemptKey,dmAttemptId\)/);
  assert.match(html, /item\.status==='unknown'/);
});
