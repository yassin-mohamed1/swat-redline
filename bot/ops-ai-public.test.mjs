import test from "node:test";
import assert from "node:assert/strict";
import { ensureOpsAiPanel, handleOpsAiMessage, handleOpsAiInteraction, isPortalReportDraftRequest, isSiteLinkRequest } from "./ops-ai.mjs";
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

test("Egyptian report request and site link use their real routes", async () => {
  assert.equal(isPortalReportDraftRequest("عملي تقرير في دعوة حجز نجار سرق سيارة وهدد مواطن"), true);
  assert.equal(isSiteLinkRequest("لينك موقع"), true);
  const addressed = makeMessage(`<@${botId}> لينك موقع`, true);
  assert.equal(await handleOpsAiMessage(addressed.message, { config }), true);
  assert.equal(addressed.replies[0].content, "🔗 رابط بوابة REDLINE OPS الرسمي:\nhttps://swat-redline.swat-redline.workers.dev");
});

test("active portal member's report is saved and verified before OPS AI claims success", async () => {
  const previousFetch = globalThis.fetch;
  const previousKey = process.env.OPS_AI_API_KEY;
  const previousModel = process.env.OPS_AI_MODEL;
  const previousBase = process.env.OPS_AI_API_BASE_URL;
  const previousSupabaseUrl = process.env.SUPABASE_URL;
  const previousSupabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  process.env.OPS_AI_API_KEY = "test-key";
  process.env.OPS_AI_MODEL = "test-model";
  process.env.OPS_AI_API_BASE_URL = "https://ai.example.test/v1/chat/completions";
  process.env.SUPABASE_URL = "https://db.example.test";
  process.env.SUPABASE_SERVICE_ROLE_KEY = "test-key";
  let savedReport = null;
  globalThis.fetch = async (url, options = {}) => {
    const target = String(url);
    if (target.includes("staff_profiles")) return new Response(JSON.stringify([{ is_active: true, is_banned: false }]));
    if (target.includes("ops-ai-settings")) return new Response(JSON.stringify([{ data: { model: "test-model" } }]));
    if (target.includes("ai.example.test")) return new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify({ title: "بلاغ سرقة سيارة", reportType: "case", summary: "بلاغ عن سرقة سيارة وتهديد مواطن", content: "ورد بلاغ عن سرقة سيارة وتهديد مواطن.", findings: "قيد التحديث", recommendations: "قيد التحديث" }) } }] }));
    if (target.includes("audit_logs")) return new Response(null, { status: 201 });
    if (options.method === "PATCH") { savedReport = JSON.parse(options.body).data.reports[0]; return new Response(JSON.stringify([{ id: "main" }])); }
    if (target.includes("app_state") && target.includes("select=data&limit=1")) return new Response(JSON.stringify([{ data: { reports: savedReport ? [savedReport] : [] } }]));
    if (target.includes("app_state")) return new Response(JSON.stringify([{ data: { reports: [] }, updated_at: "2026-12-07T10:00:00.000Z" }]));
    throw new Error("Unexpected test request: " + target);
  };
  try {
    const addressed = makeMessage(`<@${botId}> عملي تقرير في دعوة حجز نجار سرق سيارة وهدد مواطن`, true);
    addressed.message.member.displayName = "Toxic";
    const reportConfig = { ...config, supabaseUrl: "https://db.example.test", supabaseServiceRoleKey: "test-key" };
    assert.equal(await handleOpsAiMessage(addressed.message, { config: reportConfig }), true);
    assert.ok(savedReport, JSON.stringify(addressed.replies));
    assert.equal(savedReport.title, "بلاغ سرقة سيارة");
    assert.match(addressed.replies[0].content, /بعد التحقق من ظهوره في السجل/);
    assert.match(addressed.replies[0].content, new RegExp(savedReport.id));
  } finally {
    globalThis.fetch = previousFetch;
    for (const [key, value] of [["OPS_AI_API_KEY", previousKey], ["OPS_AI_MODEL", previousModel], ["OPS_AI_API_BASE_URL", previousBase], ["SUPABASE_URL", previousSupabaseUrl], ["SUPABASE_SERVICE_ROLE_KEY", previousSupabaseKey]]) {
      if (value === undefined) delete process.env[key]; else process.env[key] = value;
    }
  }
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
