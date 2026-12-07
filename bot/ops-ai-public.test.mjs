import test from "node:test";
import assert from "node:assert/strict";
import { ensureOpsAiPanel, handleOpsAiMessage, handleOpsAiInteraction } from "./ops-ai.mjs";
import { PermissionFlagsBits } from "discord.js";

const config = {
  guildId: "1561480198325543052",
  opsAiChannelId: "1579041553656057928",
  siteUrl: "https://swat-redline.swat-redline.workers.dev"
};
const botId = "111111111111111111";

function makeMessage(content, mentioned) {
  const replies = [];
  const message = {
    author: { id: "222222222222222222", username: "tester", bot: false },
    client: { user: { id: botId } },
    guildId: config.guildId,
    channelId: config.opsAiChannelId,
    guild: {},
    member: { displayName: "Tester", permissions: { has: () => false }, roles: [] },
    mentions: { users: { has: id => mentioned && id === botId } },
    content,
    channel: { sendTyping: async () => {} },
    reply: async payload => { replies.push(payload); return { edit: async next => { replies.push(next); } }; }
  };
  return { message, replies };
}

test("OPS AI ignores ordinary conversation and replies publicly to its mention", async () => {
  const ordinary = makeMessage("يا جماعة رابط الموقع إيه؟", false);
  assert.equal(await handleOpsAiMessage(ordinary.message, { config }), false);
  assert.equal(ordinary.replies.length, 0);

  const addressed = makeMessage(`<@${botId}> رابط الموقع`, true);
  assert.equal(await handleOpsAiMessage(addressed.message, { config }), true);
  assert.equal(addressed.replies.length, 1);
  assert.match(addressed.replies[0].content, /https:\/\/swat-redline\.swat-redline\.workers\.dev/);
  assert.deepEqual(addressed.replies[0].components, []);
  assert.equal(addressed.replies[0].flags, undefined);
});

test("replying to the bot keeps the public conversation even without a fresh mention", async () => {
  const addressed = makeMessage("رابط الموقع", false);
  addressed.message.reference = { messageId: "444444444444444444" };
  addressed.message.channel.messages = { fetch: async () => ({
    channelId: config.opsAiChannelId,
    author: { id: botId, username: "OPS AI" },
    content: "قول لي طلبك",
    reference: null
  }) };
  assert.equal(await handleOpsAiMessage(addressed.message, { config }), true);
  assert.match(addressed.replies[0].content, /https:\/\/swat-redline/);
});

test("public admin timeout needs confirmation and executes only for the initiating admin", async () => {
  const targetId = "555555555555555555";
  const adminRoleId = "666666666666666666";
  const addressed = makeMessage(`<@${botId}> ادي <@${targetId}> ميوت`, true);
  addressed.message.member.roles = [adminRoleId];
  const timeouts = [];
  const target = { id: targetId, displayName: "Target", user: { username: "target" }, moderatable: true, timeout: async duration => timeouts.push(duration) };
  addressed.message.guild = {
    ownerId: "777777777777777777",
    members: { me: { permissions: { has: flag => flag === PermissionFlagsBits.ModerateMembers } }, fetch: async () => target }
  };
  const fullConfig = { ...config, discordAiAdminRoleId: adminRoleId };
  assert.equal(await handleOpsAiMessage(addressed.message, { config: fullConfig }), true);
  assert.equal(timeouts.length, 0);
  const preview = addressed.replies[0];
  assert.match(preview.content, /timeout/);
  const customId = preview.components[0].components[0].data.custom_id;
  const buttonReplies = [];
  const button = {
    customId, user: addressed.message.author, guildId: config.guildId, channelId: config.opsAiChannelId,
    guild: addressed.message.guild, member: addressed.message.member,
    isButton: () => true, isModalSubmit: () => false, inGuild: () => true,
    deferUpdate: async () => {},
    editReply: async payload => buttonReplies.push(payload),
    reply: async payload => buttonReplies.push(payload)
  };
  const otherUser = { ...button, user: { id: "888888888888888888" } };
  await handleOpsAiInteraction(otherUser, { config: fullConfig });
  assert.equal(timeouts.length, 0);
  await handleOpsAiInteraction(button, { config: fullConfig });
  assert.deepEqual(timeouts, [300000]);
  assert.match(buttonReplies.at(-1).content, /تم إعطاء timeout/);
});

test("OPS AI opens the channel to members and removes the old private-chat panel", async () => {
  const previousFetch = globalThis.fetch;
  const everyone = { id: config.guildId };
  const bot = { id: botId };
  let opened = false;
  let deleted = false;
  let overwriteTarget;
  const channel = {
    guild: { roles: { everyone }, members: { me: { permissions: { has: () => true } } } },
    isTextBased: () => true,
    send: async () => { throw Error("No new panel should be sent"); },
    permissionsFor: target => ({ has: () => target === bot || opened }),
    permissionOverwrites: { edit: async target => { overwriteTarget = target; opened = true; } },
    messages: { fetch: async () => ({ delete: async () => { deleted = true; } }) }
  };
  globalThis.fetch = async () => new Response(JSON.stringify([{ data: { channelId: config.opsAiChannelId, messageId: "333333333333333333" } }]), { status: 200 });
  try {
    await ensureOpsAiPanel({ user: bot, channels: { fetch: async () => channel } }, { ...config, supabaseUrl: "https://test.supabase.co", supabaseServiceRoleKey: "test" });
    assert.equal(overwriteTarget, everyone);
    assert.equal(opened, true);
    assert.equal(deleted, true);
  } finally {
    globalThis.fetch = previousFetch;
  }
});

test("a severe insult to the mentioned bot mutes only its channel before calling AI", async () => {
  const previousFetch = globalThis.fetch;
  const { message, replies } = makeMessage(`<@${botId}> يا ابن الوسخة`, true);
  const edits = [];
  message.member.id = message.author.id;
  message.guild = { ownerId: "333333333333333333", members: { me: {} } };
  message.channel.id = config.opsAiChannelId;
  message.channel.permissionsFor = () => ({ has: () => true });
  message.channel.permissionOverwrites = {
    cache: new Map(),
    edit: async (id, flags) => { edits.push({ id, flags }); }
  };
  globalThis.fetch = async (_url, options) => {
    if (options.method === "POST") return new Response(null, { status: 201 });
    return new Response("[]", { status: 200 });
  };
  try {
    assert.equal(await handleOpsAiMessage(message, { config: { ...config, supabaseUrl: "https://test.supabase.co", supabaseServiceRoleKey: "test" } }), true);
    assert.equal(edits.length, 1);
    assert.equal(edits[0].id, message.author.id);
    assert.equal(edits[0].flags.SendMessages, false);
    assert.match(replies[0].content, /خمس دقايق.*روم OPS AI بس/);
  } finally { globalThis.fetch = previousFetch; }
});
