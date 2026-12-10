// End-to-end OPS AI flow tests against an in-memory Supabase stand-in.
// No real Discord, database or AI provider is contacted.
import test from "node:test";
import assert from "node:assert/strict";
import { handleOpsAiMessage, handleOpsAiInteraction } from "./ops-ai.mjs";
import { buildCaseRecord, nameAppearsInReport } from "./ops-ai-portal-records.mjs";

const botId = "111111111111111111";
const adminRoleId = "666666666666666666";
const websiteAdminRoleId = "666666666666666667";
const swatRoleId = "777777777777777770";
const config = {
  guildId: "1561480198325543052",
  opsAiChannelId: "1579041553656057928",
  discordAiAdminRoleId: adminRoleId,
  websiteAdminRoleId,
  supabaseUrl: "https://db.example.test",
  supabaseServiceRoleKey: "test-key"
};

function createDb({ ai = () => "{}" } = {}) {
  const db = {
    main: { data: { cases: [], rules: [], deletedRuleIds: [], operations: [] }, updated_at: "2026-12-10T00:00:00.000Z" },
    rows: new Map(),
    leaves: [],
    resignations: [],
    audits: [],
    failWrites: false,
    staleWrites: 0,
    calls: [],
    ai
  };
  const json = (value, status = 200) => new Response(JSON.stringify(value), { status, headers: { "content-type": "application/json" } });
  db.fetch = async (url, options = {}) => {
    const target = new URL(String(url));
    const method = (options.method || "GET").toUpperCase();
    db.calls.push(method + " " + target.pathname);
    if (target.hostname === "ai.example.test") {
      const body = JSON.parse(options.body);
      const lastUser = [...body.messages].reverse().find(item => item.role === "user")?.content || "";
      return json({ choices: [{ message: { content: db.ai(lastUser, body) } }] });
    }
    const table = target.pathname.replace("/rest/v1/", "");
    const params = target.searchParams;
    if (table === "app_state") {
      const id = (params.get("id") || "").replace(/^eq\./, "");
      if (id === "main") {
        if (method === "GET") return json([{ data: structuredClone(db.main.data), updated_at: db.main.updated_at }]);
        if (method === "PATCH") {
          if (db.failWrites) return json({ message: "db down" }, 503);
          if (db.staleWrites > 0) { db.staleWrites--; return json([]); }
          const expected = (params.get("updated_at") || "").replace(/^eq\./, "");
          if (expected !== db.main.updated_at) return json([]);
          const body = JSON.parse(options.body);
          db.main = { data: body.data, updated_at: body.updated_at };
          return json([{ id: "main" }]);
        }
      }
      if (method === "GET") {
        if (id === "ops-ai-settings") return json([{ data: { model: "test-model" } }]);
        return json(db.rows.has(id) ? [{ data: db.rows.get(id) }] : []);
      }
      if (method === "POST") { const body = JSON.parse(options.body); db.rows.set(body.id, body.data); return new Response(null, { status: 201 }); }
      if (method === "DELETE") { db.rows.delete(id); return new Response(null, { status: 204 }); }
    }
    if (table === "staff_profiles") return json([{ discord_user_id: params.get("discord_user_id")?.slice(3), display_name: "Profile " + params.get("discord_user_id")?.slice(-4), username: "user", is_active: true, is_banned: false }]);
    if (table === "audit_logs") { db.audits.push(JSON.parse(options.body)); return new Response(null, { status: 201 }); }
    if (table === "attendance_leave_requests") {
      if (method === "GET") {
        const userId = (params.get("discord_user_id") || "").replace(/^eq\./, "");
        const status = (params.get("status") || "").replace(/^eq\./, "");
        return json(db.leaves.filter(row => row.discord_user_id === userId && (!status || row.status === status)).map(row => ({ id: row.id })));
      }
      if (method === "POST") {
        const body = JSON.parse(options.body);
        if (body.discord_interaction_id !== null && !/^[0-9]{15,22}$/.test(String(body.discord_interaction_id))) return json({ code: "23514" }, 400);
        const row = { id: "leave-" + (db.leaves.length + 1), ...body };
        db.leaves.push(row);
        return json([row], 201);
      }
    }
    if (table === "resignation_requests") {
      if (method === "GET") {
        const userId = (params.get("discord_user_id") || "").replace(/^eq\./, "");
        return json(db.resignations.filter(row => row.discord_user_id === userId && row.status === "pending").map(row => ({ id: row.id })));
      }
      if (method === "POST") {
        const body = JSON.parse(options.body);
        const row = { id: "00000000-0000-4000-8000-00000000000" + (db.resignations.length + 1), ...body };
        db.resignations.push(row);
        return json([row], 201);
      }
    }
    throw new Error("Unexpected test request: " + method + " " + target);
  };
  return db;
}

async function withDb(db, run) {
  const saved = { fetch: globalThis.fetch, env: { ...process.env } };
  globalThis.fetch = db.fetch;
  Object.assign(process.env, { OPS_AI_API_KEY: "test-key", OPS_AI_MODEL: "test-model", OPS_AI_API_BASE_URL: "https://ai.example.test/v1/chat/completions", SUPABASE_URL: config.supabaseUrl, SUPABASE_SERVICE_ROLE_KEY: "test-key" });
  try { return await run(); } finally {
    globalThis.fetch = saved.fetch;
    for (const key of ["OPS_AI_API_KEY", "OPS_AI_MODEL", "OPS_AI_API_BASE_URL", "SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY"]) {
      if (saved.env[key] === undefined) delete process.env[key]; else process.env[key] = saved.env[key];
    }
  }
}

let messageCounter = 400000000000000000n;
function member(userId, { admin = false } = {}) {
  const roles = admin ? [adminRoleId, websiteAdminRoleId, swatRoleId] : [swatRoleId];
  return { id: userId, displayName: "Member " + userId.slice(-4), user: { id: userId, username: "u" + userId.slice(-4), displayAvatarURL: () => null }, roles, permissions: { has: () => false } };
}
function makeMessage(userId, content, { admin = false } = {}) {
  const replies = [];
  const m = member(userId, { admin });
  const message = {
    id: String(messageCounter++),
    author: { id: userId, username: "u" + userId.slice(-4), bot: false, displayAvatarURL: () => null },
    client: { user: { id: botId } },
    guildId: config.guildId,
    channelId: config.opsAiChannelId,
    guild: { roles: { fetch: async () => new Map([[swatRoleId, { id: swatRoleId, name: "S.W.A.T Officer" }]]) }, members: { fetch: async () => new Map([[userId, m]]) } },
    member: m,
    mentions: { users: { has: id => id === botId } },
    content: `<@${botId}> ${content}`,
    channel: { sendTyping: async () => {} },
    reply: async payload => { replies.push(payload); return { edit: async next => { replies.push(next); } }; }
  };
  return { message, replies };
}
async function say(userId, content, options) {
  const { message, replies } = makeMessage(userId, content, options);
  assert.equal(await handleOpsAiMessage(message, { config }), true);
  return { message, replies, last: replies.at(-1) };
}
function buttonFrom(reply, index, userId, { admin = false } = {}) {
  const customId = reply.components[0].components[index].data.custom_id;
  const edits = [], followUps = [];
  const m = member(userId, { admin });
  const interaction = {
    id: String(messageCounter++), customId, user: m.user, member: m, guildId: config.guildId, channelId: config.opsAiChannelId,
    guild: { roles: { fetch: async () => new Map([[swatRoleId, { id: swatRoleId, name: "S.W.A.T Officer" }]]) }, members: { fetch: async () => new Map([[userId, m]]) } },
    isButton: () => true, isModalSubmit: () => false, inGuild: () => true,
    deferUpdate: async () => {}, editReply: async payload => edits.push(payload), reply: async payload => edits.push(payload), followUp: async payload => followUps.push(payload)
  };
  return { interaction, edits, followUps };
}

const anonymousReport = "ارفع قضية: الساعة عشرة بالليل واحد مجهول مش عارف اسمه طعن شخص قدام البنك المركزي وسرق فلوسه وهرب على رجله. البلاغ وصل الساعة 12. الكاميرات جابت ملامحه، لابس ماسك وجوانتي.";
const caseExtraction = JSON.stringify({
  summary: "تلقت القوة بلاغًا قرابة منتصف الليل عن تعرض شخص للطعن وسرقة أمواله أمام البنك المركزي نحو الساعة العاشرة مساءً على يد مشتبه به مجهول الهوية، ثم فرّ سيرًا على الأقدام. رصدت الكاميرات ملامحه وكان يرتدي قناعًا وقفازات.",
  title: "واقعة طعن وسرقة أمام البنك المركزي",
  charge: "اشتباه في طعن وسرقة",
  suspectName: "جون سميث", // invented by the model: must be dropped
  suspectDescription: "يرتدي قناعًا وقفازات، ملامحه ظاهرة في الكاميرات",
  incidentTime: "نحو الساعة 10 مساءً",
  reportTime: "نحو الساعة 12 منتصف الليل",
  location: "أمام البنك المركزي",
  victim: "شخص تعرض للطعن والسرقة",
  witnesses: "",
  evidence: "تسجيلات الكاميرات",
  actionsTaken: ""
});

test("scenario 1: anonymous case gets a clean summary, never an invented name, and is saved only after confirmation", async () => {
  const db = createDb({ ai: () => caseExtraction });
  const admin = "200000000000000001";
  await withDb(db, async () => {
    const { last: preview } = await say(admin, anonymousReport, { admin: true });
    assert.match(preview.content, /معاينة قضية — لم تُحفظ بعد/);
    assert.equal(db.main.data.cases.length, 0, "nothing is saved before confirmation");
    assert.doesNotMatch(preview.content, /جون سميث/);
    assert.match(preview.content, /شخص مجهول الهوية/);

    const first = buttonFrom(preview, 0, admin, { admin: true });
    const second = buttonFrom(preview, 0, admin, { admin: true });
    await Promise.all([handleOpsAiInteraction(first.interaction, { config }), handleOpsAiInteraction(second.interaction, { config })]);
    assert.equal(db.main.data.cases.length, 1, "double press stores exactly one case");
    const stored = db.main.data.cases[0];
    assert.equal(stored.personName, "شخص مجهول الهوية");
    assert.equal(stored.suspectIdentity, "unknown");
    assert.equal(stored.status, "مفتوحة");
    assert.ok(!stored.summary.includes("ارفع قضية"), "summary is not the raw request");
    assert.match(stored.details, /وقت الواقعة: نحو الساعة 10 مساءً/);
    assert.match(stored.details, /الشهود: غير مذكور في البلاغ/);
    assert.deepEqual(stored.images, []);
    const success = [...first.edits, ...second.edits].find(item => /اتحفظت القضية/.test(item.content));
    assert.ok(success, "one press reports the verified save");
    assert.match(success.content, new RegExp(stored.id));
    assert.match(success.content, /إعادة القراءة/);

    // "Reload": the stored record is read back from the shared document.
    const reloaded = (await (await db.fetch(config.supabaseUrl + "/rest/v1/app_state?id=eq.main&select=data")).json())[0].data.cases;
    assert.equal(reloaded[0].id, stored.id);
    assert.equal(reloaded[0].summary, stored.summary);
  });
});

test("scenario 6: a database failure never produces a case success message and keeps the draft for retry", async () => {
  const db = createDb({ ai: () => caseExtraction });
  const admin = "200000000000000002";
  await withDb(db, async () => {
    const { last: preview } = await say(admin, anonymousReport, { admin: true });
    db.failWrites = true;
    const press = buttonFrom(preview, 0, admin, { admin: true });
    await handleOpsAiInteraction(press.interaction, { config });
    assert.equal(db.main.data.cases.length, 0);
    assert.match(press.edits.at(-1).content, /❌.*ما اتحفظش/);
    assert.doesNotMatch(press.edits.at(-1).content, /✅/);
    db.failWrites = false;
    const retry = buttonFrom(preview, 0, admin, { admin: true });
    await handleOpsAiInteraction(retry.interaction, { config });
    assert.equal(db.main.data.cases.length, 1, "the same draft can be retried after the failure");
  });
});

test("scenario 2: a new law is previewed, not saved until confirmed, then found in the library", async () => {
  const law = { title: "قانون منع مطاردة الزملاء وصدم دورياتهم", body: "يُمنع على أي عضو مطاردة زميله أو صدم دوريته للحصول على القبض أو النقاط، ويجب التعاون بين الوحدات، ويُحاسب المخالف وفق النظام." };
  const db = createDb({ ai: () => JSON.stringify(law) });
  const admin = "200000000000000003";
  await withDb(db, async () => {
    const { last: preview } = await say(admin, "ضيف قانون جديد في الموقع: ممنوع حد يطارد زميله أو يخبط دوريته علشان ياخد القبض أو النقاط", { admin: true });
    assert.match(preview.content, /معاينة قانون — لم يُحفظ بعد/);
    assert.equal(db.main.data.rules.length, 0);
    const press = buttonFrom(preview, 0, admin, { admin: true });
    await handleOpsAiInteraction(press.interaction, { config });
    assert.equal(db.main.data.rules.length, 1);
    const stored = db.main.data.rules[0];
    assert.equal(stored.type, "law");
    assert.equal(stored.title, law.title);
    assert.match(stored.id, /^LAW-[0-9A-Z]+-[0-9A-F]{6}$/);
    assert.match(press.edits.at(-1).content, /اتحفظ القانون/);
    assert.match(press.edits.at(-1).content, new RegExp(stored.id));
  });
});

test("law cancel saves nothing and a non-admin cannot confirm someone's law", async () => {
  const db = createDb({ ai: () => JSON.stringify({ title: "قانون تجربة", body: "نص قانون للتجربة يمنع المخالفة المذكورة." }) });
  const admin = "200000000000000004";
  await withDb(db, async () => {
    const { last: preview } = await say(admin, "اضف قانون جديد في الموقع عن احترام الأوامر", { admin: true });
    const stranger = buttonFrom(preview, 0, "200000000000000099");
    await handleOpsAiInteraction(stranger.interaction, { config });
    assert.equal(db.main.data.rules.length, 0, "another member's press does nothing");
    const cancel = buttonFrom(preview, 1, admin, { admin: true });
    await handleOpsAiInteraction(cancel.interaction, { config });
    assert.match(cancel.edits.at(-1).content, /إلغاء مسودة القانون/);
    assert.equal(db.main.data.rules.length, 0);
  });
});

test("the OPS AI admin role alone (without Website Admin) cannot add laws", async () => {
  const db = createDb({ ai: () => JSON.stringify({ title: "قانون", body: "نص قانون للتجربة." }) });
  const user = "200000000000000010";
  await withDb(db, async () => {
    const { message, replies } = makeMessage(user, "ضيف قانون جديد في الموقع عن احترام الأوامر");
    message.member.roles = [adminRoleId, swatRoleId];
    assert.equal(await handleOpsAiMessage(message, { config }), true);
    assert.match(replies.at(-1).content, /Website Admin فقط/);
    assert.equal(db.main.data.rules.length, 0);
  });
});

test("scenario 7: a member without the admin role cannot create a case or law through OPS AI", async () => {
  const db = createDb({ ai: () => caseExtraction });
  const member = "200000000000000005";
  await withDb(db, async () => {
    const caseTry = await say(member, anonymousReport);
    assert.match(caseTry.last.content, /متاح للرتبة المصرّح بها فقط/);
    const lawTry = await say(member, "ضيف قانون جديد في الموقع عن الدوريات");
    assert.match(lawTry.last.content, /Website Admin فقط/);
    assert.equal(db.main.data.cases.length + db.main.data.rules.length, 0);
  });
});

test("scenario 3: leave is approved-flow separate from a later resignation, which never asks for a duration", async () => {
  const db = createDb();
  const user = "200000000000000006";
  await withDb(db, async () => {
    const { last: preview } = await say(user, "عايز اجازة 3 ايام اسمي العسكري Falcon عشان امتحانات");
    assert.match(preview.content, /إجازة/);
    const press = buttonFrom(preview, 0, user);
    const again = buttonFrom(preview, 0, user);
    await Promise.all([handleOpsAiInteraction(press.interaction, { config }), handleOpsAiInteraction(again.interaction, { config })]);
    assert.equal(db.leaves.length, 1, "double press stores one leave request");
    assert.equal(db.leaves[0].discord_user_id, user);
    assert.equal(db.leaves[0].requested_duration_days, 3);
    const confirmation = [...press.edits, ...again.edits].find(item => /اتسجل طلب الإجازة/.test(item.content));
    assert.ok(confirmation);
    assert.match(confirmation.content, /leave-1/);
    assert.ok(!db.rows.has("ops-ai-leave-draft-" + user), "the temporary leave draft is cleared");

    const resign = await say(user, "عايز اقدم استقالة");
    assert.match(resign.last.content, /سبب/);
    assert.doesNotMatch(resign.last.content, /مدة|تاريخ العودة|أيام/);
    const reason = await say(user, "ظروف شغل خاصة");
    assert.equal(db.resignations.length, 1);
    assert.equal(db.resignations[0].discord_user_id, user);
    assert.equal(db.resignations[0].reason, "ظروف شغل خاصة");
    assert.equal(db.leaves.length, 1, "the resignation did not create another leave");
    assert.match(reason.last.content, /طلب الاستقالة/);
    assert.match(reason.last.content, /00000000-0000-4000-8000-000000000001/);
  });
});

test("a leave request typed while a resignation reason is awaited is not filed as a resignation", async () => {
  const db = createDb();
  const user = "200000000000000007";
  await withDb(db, async () => {
    await say(user, "عايز اقدم استقالة");
    const leave = await say(user, "لا استنى، عايز اجازة 2 يوم اسمي العسكري Hawk عشان سفر");
    assert.equal(db.resignations.length, 0, "the leave text never became a resignation reason");
    assert.match(leave.last.content, /إجازة/);
    assert.equal(db.rows.get("ops-ai-resignation-reason-" + user)?.awaitingReason, false);
  });
});

test("a pending resignation can be cancelled and a question is not taken as the reason", async () => {
  const db = createDb();
  const user = "200000000000000008";
  await withDb(db, async () => {
    await say(user, "عايز اقدم استقالة");
    const question = await say(user, "هو انا لازم اكتب مدة؟");
    assert.equal(db.resignations.length, 0);
    assert.match(question.last.content, /مش محتاجة مدة/);
    const cancel = await say(user, "إلغاء");
    assert.match(cancel.last.content, /لغيت طلب الاستقالة/);
    assert.equal(db.resignations.length, 0);
  });
});

test("case builder keeps a name only when the reporter wrote it", () => {
  assert.equal(nameAppearsInReport("جون سميث", anonymousReport), false);
  const named = buildCaseRecord({ report: "ارفع قضية ضد المتهم خالد الحربي بسبب سرقة سيارة من الحي الشمالي", extracted: { suspectName: "خالد الحربي", summary: "بلاغ عن سرقة سيارة من الحي الشمالي منسوبة إلى المتهم خالد الحربي، والواقعة ما زالت قيد التحقق." }, owner: "Tester", ownerId: "1" });
  assert.equal(named.personName, "خالد الحربي");
  const fallback = buildCaseRecord({ report: anonymousReport, extracted: null, owner: "Tester", ownerId: "1" });
  assert.equal(fallback.summarySource, "fallback");
  assert.equal(fallback.personName, "شخص مجهول الهوية");
  assert.ok(!fallback.summary.includes("ارفع"));
});

test("a daily command is confirmed only after it is read back, and only Website Admin may add it", async () => {
  const db = createDb({ ai: () => JSON.stringify({ text: "الالتزام بالتواجد في الدوريات المسائية." }) });
  db.main.data.dailyCommands = [];
  const admin = "200000000000000011";
  await withDb(db, async () => {
    db.failWrites = true;
    const failed = await say(admin, "ضيف أمر يومي جديد في الموقع: الالتزام بالدوريات المسائية", { admin: true });
    assert.doesNotMatch(failed.last.content, /✅/);
    assert.equal(db.main.data.dailyCommands.length, 0);
    db.failWrites = false;
    const ok = await say(admin, "ضيف أمر يومي جديد في الموقع: الالتزام بالدوريات المسائية", { admin: true });
    assert.equal(db.main.data.dailyCommands.length, 1);
    assert.match(db.main.data.dailyCommands[0].id, /^CMD-/);
    assert.match(ok.last.content, /إعادة القراءة/);
  });
});
