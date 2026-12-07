import test from "node:test";
import assert from "node:assert/strict";
import { PermissionFlagsBits } from "discord.js";
import { isSevereOpsAiInsult, muteOpsAiChannelMember, reconcileOpsAiChannelMutes, OPS_AI_CHANNEL_MUTE_MS } from "./ops-ai-channel-mute.mjs";

const userId = "222222222222222222";
const channelId = "1579041553656057928";
const config = { supabaseUrl: "https://example.supabase.co", supabaseServiceRoleKey: "test-key" };

test("only severe direct insults trigger the channel restriction", () => {
  assert.equal(isSevereOpsAiInsult("يا ابن الوسخة"), true);
  assert.equal(isSevereOpsAiInsult("يا ابن المتناكة!"), true);
  assert.equal(isSevereOpsAiInsult("كسمك"), true);
  assert.equal(isSevereOpsAiInsult("يا ابن الكلب"), false);
  assert.equal(isSevereOpsAiInsult("يا رخم 😂"), false);
  assert.equal(isSevereOpsAiInsult("لو حد قالك يا ابن الوسخة، هتعمل إيه؟"), false);
});

test("severe abuse denies writing only in OPS AI for five minutes then restores prior flags", async () => {
  const previousFetch = globalThis.fetch;
  let saved;
  const edits = [];
  const overwrite = { allow: { has: flag => flag === PermissionFlagsBits.SendMessages }, deny: { has: () => false } };
  const channel = {
    id: channelId,
    permissionsFor: () => ({ has: () => true }),
    permissionOverwrites: {
      cache: new Map([[userId, overwrite]]),
      edit: async (id, flags) => {
        edits.push({ id, flags });
        channel.permissionOverwrites.cache.set(id, {
          allow: { has: flag => flags.SendMessages === true && flag === PermissionFlagsBits.SendMessages },
          deny: { has: flag => (flag === PermissionFlagsBits.SendMessages && flags.SendMessages === false) || (flag === PermissionFlagsBits.SendMessagesInThreads && flags.SendMessagesInThreads === false) }
        });
      }
    }
  };
  globalThis.fetch = async (_url, options) => {
    if (options.method === "POST") { saved = JSON.parse(options.body); return new Response(null, { status: 201 }); }
    if (options.method === "DELETE") { saved = undefined; return new Response(null, { status: 204 }); }
    return new Response(JSON.stringify(saved ? [{ key: saved.key, value: saved.value }] : []), { status: 200 });
  };
  try {
    const message = {
      channel, author: { id: userId }, guild: { ownerId: "333333333333333333", members: { me: {} } },
      member: { id: userId, permissions: { has: () => false } }
    };
    const start = 1000000;
    const result = await muteOpsAiChannelMember(message, config, start);
    assert.equal(result.applied, true);
    assert.equal(saved.value.expiresAt, start + OPS_AI_CHANNEL_MUTE_MS);
    assert.deepEqual(edits[0].flags, { SendMessages: false, SendMessagesInThreads: false });
    await reconcileOpsAiChannelMutes(channel, config, start + OPS_AI_CHANNEL_MUTE_MS - 1);
    assert.equal(edits.length, 1);
    await reconcileOpsAiChannelMutes(channel, config, start + OPS_AI_CHANNEL_MUTE_MS);
    assert.deepEqual(edits[1].flags, { SendMessages: true, SendMessagesInThreads: null });
    assert.equal(saved, undefined);
    assert.ok(edits.every(edit => edit.id === userId));
  } finally { globalThis.fetch = previousFetch; }
});

test("administrators are not falsely reported as channel muted", async () => {
  const message = { author: { id: userId }, channel: { permissionOverwrites: {} }, guild: { ownerId: "333333333333333333" }, member: { id: userId, permissions: { has: flag => flag === PermissionFlagsBits.Administrator } } };
  assert.deepEqual(await muteOpsAiChannelMember(message, config), { applied: false, reason: "administrator" });
});
