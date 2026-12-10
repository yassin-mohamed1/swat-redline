import test from "node:test";
import assert from "node:assert/strict";
import { handleOpsAiMessage, handleOpsAiInteraction, userStatedSheriffPointsReference, mentionedSheriffMemberIds } from "./ops-ai.mjs";

const config = {
  guildId: "1561480198325543052",
  opsAiChannelId: "1579041553656057928",
  discordAiAdminRoleId: "666666666666666666",
  supabaseUrl: "https://db.example.test",
  supabaseServiceRoleKey: "test-key"
};
const botId = "111111111111111111";
const adminId = "222222222222222222";
const memberId = "1196707549676843051";

function setupEnvironment(aiAnswers) {
  const previous = { fetch: globalThis.fetch };
  for (const key of ["OPS_AI_API_KEY", "OPS_AI_MODEL", "OPS_AI_API_BASE_URL", "SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY"]) previous[key] = process.env[key];
  process.env.OPS_AI_API_KEY = "test-key";
  process.env.OPS_AI_MODEL = "test-model";
  process.env.OPS_AI_API_BASE_URL = "https://ai.example.test/v1/chat/completions";
  process.env.SUPABASE_URL = "https://db.example.test";
  process.env.SUPABASE_SERVICE_ROLE_KEY = "test-key";
  const ledger = new Map();
  const state = { posts: 0, conflicts: 0, aiPrompts: [] };
  globalThis.fetch = async (url, options = {}) => {
    const target = decodeURIComponent(String(url));
    if (target.includes("ai.example.test")) {
      const body = JSON.parse(options.body);
      state.aiPrompts.push(body.messages[0].content);
      return new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(aiAnswers.shift()) } }] }));
    }
    if (target.includes("ops-ai-settings")) return new Response(JSON.stringify([{ data: { model: "test-model" } }]));
    if (target.includes("staff_department_assignments")) return new Response(JSON.stringify([
      { discord_user_id: memberId, display_name: "YASSIN'S TEST", username: "yassin_test", rank_role_names: ["Deputy"], callsign: "S-90" },
      { discord_user_id: "333333333333333333", display_name: "Other Deputy", username: "other", rank_role_names: [], callsign: "S-12" }
    ]));
    if (target.includes("staff_profiles")) return new Response(JSON.stringify([{ discord_user_id: memberId, is_active: true, is_banned: false }]));
    if (target.includes("audit_logs")) return new Response(null, { status: 201 });
    if (target.includes("site_settings") && options.method === "POST") {
      state.posts += 1;
      const row = JSON.parse(options.body);
      // Give the event loop a chance to run a concurrent second press.
      await new Promise(resolve => setTimeout(resolve, 5));
      if (ledger.has(row.key)) { state.conflicts += 1; return new Response(JSON.stringify({ code: "23505" }), { status: 409 }); }
      ledger.set(row.key, row);
      return new Response(JSON.stringify([row]), { status: 201 });
    }
    if (target.includes("site_settings?key=eq.")) {
      const key = target.split("key=eq.")[1].split("&")[0];
      return new Response(JSON.stringify(ledger.has(key) ? [{ value: ledger.get(key).value }] : []));
    }
    if (target.includes("site_settings?key=like.sheriffLedger")) return new Response(JSON.stringify([...ledger.values()].map(row => ({ key: row.key, value: row.value }))));
    throw new Error("Unexpected test request: " + target);
  };
  const restore = () => {
    globalThis.fetch = previous.fetch;
    for (const [key, value] of Object.entries(previous)) {
      if (key === "fetch") continue;
      if (value === undefined) delete process.env[key]; else process.env[key] = value;
    }
  };
  return { ledger, state, restore };
}

function makeChannel() {
  const replies = [];
  const dms = [];
  const guild = { ownerId: "999999999999999999", members: { fetch: async id => ({ id, send: async text => dms.push({ id, text }) }) } };
  const member = { displayName: "Yassin", permissions: { has: () => false }, roles: [config.discordAiAdminRoleId] };
  let nextId = 1579900000000000001n;
  const send = content => {
    const message = {
      id: String(nextId++),
      author: { id: adminId, username: "yassin", bot: false },
      client: { user: { id: botId } },
      guildId: config.guildId, channelId: config.opsAiChannelId, guild, member,
      mentions: { users: { has: id => id === botId } },
      content: `<@${botId}> ${content}`,
      channel: { sendTyping: async () => {} },
      reply: async payload => { replies.push(payload); return { edit: async next => { replies.push(next); } }; }
    };
    return handleOpsAiMessage(message, { config });
  };
  const press = customId => handleOpsAiInteraction({
    customId, user: { id: adminId, username: "yassin" }, guildId: config.guildId, channelId: config.opsAiChannelId,
    guild, member, isButton: () => true, isModalSubmit: () => false, inGuild: () => true,
    deferUpdate: async () => {}, editReply: async payload => replies.push(payload), reply: async payload => replies.push(payload)
  }, { config });
  return { replies, dms, send, press };
}

const confirmId = reply => reply.components[0].components[0].data.custom_id;
const memberTotal = ledger => [...ledger.values()].filter(row => row.value.memberId === memberId).reduce((sum, row) => sum + row.value.points, 0);

test("meeting award: activity first, mention second, double press, then an independent second meeting", async () => {
  const env = setupEnvironment([
    // 1st message: activity only, no member yet.
    { memberQuery: "", reasonId: "r2", requestedPoints: 10, evidence: "", reference: "", note: "" },
    // 2nd message (mention). The model invents a "reference" that the user never labelled as one.
    { memberQuery: "", reasonId: "r2", requestedPoints: 10, evidence: "", reference: "اجتماع رسمي", note: "" },
    // A later independent meeting for the same member, same wording, same invented reference.
    { memberQuery: "", reasonId: "r2", requestedPoints: 10, evidence: "", reference: "اجتماع رسمي", note: "" }
  ]);
  try {
    const chat = makeChannel();
    await chat.send("التواجد في اجتماع رسمي ١٠ نقط اديها له");
    assert.match(chat.replies.at(-1).content, /ناقصني/);
    assert.equal(env.state.posts, 0);

    await chat.send(`<@${memberId}>`);
    const preview = chat.replies.at(-1);
    assert.match(preview.content, /YASSIN'S TEST/);
    assert.match(preview.content, /التواجد في اجتماع رسمي/);
    assert.match(preview.content, /\+10 نقطة/);
    assert.equal(env.state.posts, 0, "nothing is written before confirmation");

    // Two presses arriving together: only one write, and the visible reply is the success.
    const id = confirmId(preview);
    await Promise.all([chat.press(id), chat.press(id)]);
    assert.equal(env.state.posts, 1);
    assert.equal(env.ledger.size, 1);
    assert.equal(memberTotal(env.ledger), 10);
    const first = [...env.ledger.values()][0].value;
    assert.match(first.reference, /^OPS-AI-\d{15,22}$/, "invented reference is not used as identity");
    assert.match(chat.replies.at(-1).content, /✅ تم تسجيل \*\*10 نقطة\*\*/);
    assert.match(chat.replies.at(-1).content, new RegExp(first.id.slice(0, 12)));
    assert.equal(chat.dms.length, 1);

    // A late third press on the same old button: no write, points to the existing event.
    await chat.press(id);
    assert.equal(env.state.posts, 1);
    assert.match(chat.replies.at(-1).content, /اتنفذت قبل كده مرة واحدة/);
    assert.match(chat.replies.at(-1).content, new RegExp(first.id.slice(0, 12)));

    // A second, independent meeting for the same member is accepted with its own reference.
    await chat.send(`التواجد في اجتماع رسمي ١٠ نقط اديها ل <@${memberId}>`);
    await chat.press(confirmId(chat.replies.at(-1)));
    assert.equal(env.ledger.size, 2);
    assert.equal(env.state.conflicts, 0);
    assert.equal(memberTotal(env.ledger), 20);
    const refs = [...env.ledger.values()].map(row => row.value.reference);
    assert.notEqual(refs[0], refs[1]);
    assert.match(chat.replies.at(-1).content, /✅ تم تسجيل/);
  } finally { env.restore(); }
});

test("an explicitly repeated meeting reference is recognised as the same event", async () => {
  const env = setupEnvironment([
    { memberQuery: "", reasonId: "r2", requestedPoints: 10, evidence: "", reference: "MEET-7", note: "" },
    { memberQuery: "", reasonId: "r2", requestedPoints: 10, evidence: "", reference: "MEET-7", note: "" }
  ]);
  try {
    const chat = makeChannel();
    await chat.send(`التواجد في اجتماع رسمي ١٠ نقط اديها ل <@${memberId}> المرجع MEET-7`);
    await chat.press(confirmId(chat.replies.at(-1)));
    await chat.send(`التواجد في اجتماع رسمي ١٠ نقط اديها ل <@${memberId}> المرجع MEET-7`);
    await chat.press(confirmId(chat.replies.at(-1)));
    assert.equal(env.ledger.size, 1);
    assert.equal(memberTotal(env.ledger), 10);
    assert.equal(env.state.conflicts, 1);
    const content = chat.replies.at(-1).content;
    assert.match(content, /متسجل للعضو/);
    assert.match(content, /الرصيد ما اتغيرش/);
    assert.match(content, /MEET-7/);
    assert.equal(chat.dms.length, 1, "no second DM for a duplicate");
  } finally { env.restore(); }
});

test("cancel writes nothing and 'زود' follow-ups route to the points flow", async () => {
  const env = setupEnvironment([
    { memberQuery: "", reasonId: "r2", requestedPoints: 10, evidence: "", reference: "", note: "" }
  ]);
  try {
    const chat = makeChannel();
    await chat.send(`زود <@${memberId}> ١٠ نقط اجتماع رسمي كمان`);
    const preview = chat.replies.at(-1);
    assert.match(preview.content, /تأكيد التسجيل/);
    await chat.press(preview.components[0].components[1].data.custom_id);
    assert.equal(env.state.posts, 0);
    assert.match(chat.replies.at(-1).content, /تم إلغاء/);
  } finally { env.restore(); }
});

test("reference and mention helpers", () => {
  assert.equal(userStatedSheriffPointsReference("اجتماع رسمي", "التواجد في اجتماع رسمي ١٠ نقط", "التواجد في اجتماع رسمي"), "");
  assert.equal(userStatedSheriffPointsReference(`<@${memberId}>`, `المرجع <@${memberId}>`), "");
  assert.equal(userStatedSheriffPointsReference("MEET-7", "اجتماع المرجع MEET-7"), "MEET-7");
  assert.equal(userStatedSheriffPointsReference("12", "رقم الاجتماع ١٢"), "12");
  assert.equal(userStatedSheriffPointsReference("MEET-9", "اجتماع المرجع MEET-7"), "");
  assert.deepEqual(mentionedSheriffMemberIds(`<@${botId}> <@!${memberId}> <@${memberId}>`, [memberId]), [memberId]);
});

test("two mentioned members ask once, and a follow-up mention picks one", async () => {
  const other = "333333333333333333";
  const env = setupEnvironment([
    { memberQuery: "", reasonId: "r2", requestedPoints: 10, evidence: "", reference: "", note: "" },
    { memberQuery: "", reasonId: "r2", requestedPoints: 10, evidence: "", reference: "", note: "" }
  ]);
  try {
    const chat = makeChannel();
    await chat.send(`التواجد في اجتماع رسمي ١٠ نقط اديها ل <@${memberId}> و <@${other}>`);
    assert.match(chat.replies.at(-1).content, /أكتر من عضو/);
    await chat.send(`<@${memberId}>`);
    const preview = chat.replies.at(-1);
    assert.match(preview.content, /YASSIN'S TEST/);
    await chat.press(confirmId(preview));
    assert.equal(env.ledger.size, 1);
    assert.equal([...env.ledger.values()][0].value.memberId, memberId);
  } finally { env.restore(); }
});
