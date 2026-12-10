// Behavioural test of /api/state: the laws/circulars/daily-commands library is
// enforced on the server, not only by hiding portal buttons.
import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import handler from "../api/state.js";

const OWNER = "100000000000000001";
const STAFF = "100000000000000002";
const ADMIN = "100000000000000003";
const ADMIN_ROLE = "900000000000000001";
const PORTAL_ROLE = "900000000000000002";

function sessionCookie(id) {
  const payload = Buffer.from(JSON.stringify({ id, username: "u" + id.slice(-2), displayName: "User " + id.slice(-2), roleId: PORTAL_ROLE, issuedAt: Date.now() })).toString("base64url");
  const signature = crypto.createHmac("sha256", process.env.SESSION_SECRET).update(payload).digest("base64url");
  return "swat_session=" + payload + "." + signature;
}

function setup(initialRules) {
  const db = { data: { cases: [], rules: initialRules, dailyCommands: [{ text: "أمر قائم" }], deletedRuleIds: [] }, updated_at: "2026-12-10T00:00:00.000Z", writes: 0 };
  Object.assign(process.env, {
    SESSION_SECRET: "test-session-secret", DISCORD_OWNER_ID: OWNER, DISCORD_ROLE_ID: PORTAL_ROLE,
    DISCORD_WEBSITE_ADMIN_ROLE_ID: ADMIN_ROLE, DISCORD_GUILD_ID: "900000000000000009", DISCORD_BOT_TOKEN: "test-bot-token",
    SUPABASE_URL: "https://db.example.test", SUPABASE_SERVICE_ROLE_KEY: "test-service-key"
  });
  globalThis.fetch = async (url, options = {}) => {
    const target = new URL(String(url));
    const method = (options.method || "GET").toUpperCase();
    if (target.hostname === "discord.com") {
      const userId = target.pathname.split("/").pop();
      return new Response(JSON.stringify({ roles: userId === ADMIN ? [ADMIN_ROLE] : [] }), { status: 200, headers: { "content-type": "application/json" } });
    }
    if (target.pathname.endsWith("/staff_profiles")) return Response.json([{ is_active: true, is_banned: false }]);
    if (target.pathname.endsWith("/audit_logs")) return new Response(null, { status: 201 });
    if (target.pathname.endsWith("/app_state")) {
      if (method === "GET") return Response.json([{ data: structuredClone(db.data), updated_at: db.updated_at }]);
      if (method === "PATCH") {
        const body = JSON.parse(options.body);
        db.data = body.data; db.updated_at = body.updated_at; db.writes++;
        return Response.json([{ updated_at: body.updated_at }]);
      }
    }
    if (target.hostname === "discord.com" || target.hostname.endsWith("discord.com")) return Response.json({});
    throw new Error("Unexpected request " + method + " " + target);
  };
  return db;
}

async function put(userId, data, db) {
  let status = 200, body = null;
  const res = { setHeader() { return this; }, status(code) { status = code; return this; }, json(value) { body = value; return this; } };
  await handler({
    method: "PUT",
    headers: { cookie: sessionCookie(userId), host: "portal.test", origin: "https://portal.test", "x-forwarded-proto": "https", "sec-fetch-site": "same-origin" },
    body: { expected_updated_at: db.updated_at, data }
  }, res);
  return { status, body };
}

const storedRules = [{ id: "LAW-1", title: "قانون قائم", description: "", body: "نص", type: "law" }, { id: "SOP-001", title: "دليل قديم" }];

test("an ordinary staff member cannot add a law through a direct /api/state call", async () => {
  const savedFetch = globalThis.fetch;
  try {
    const db = setup(structuredClone(storedRules));
    const result = await put(STAFF, { ...db.data, rules: [{ id: "LAW-NEW", title: "قانون مزروع", body: "x", type: "law" }, ...db.data.rules] }, db);
    assert.equal(result.status, 403);
    assert.equal(result.body.code, "rules_admin_required");
    assert.equal(db.writes, 0);
    assert.equal(db.data.rules.length, 2);
  } finally { globalThis.fetch = savedFetch; }
});

test("an ordinary staff member cannot delete a law or a daily command", async () => {
  const savedFetch = globalThis.fetch;
  try {
    const db = setup(structuredClone(storedRules));
    const deleted = await put(STAFF, { ...db.data, rules: [db.data.rules[1]], deletedRuleIds: ["LAW-1"] }, db);
    assert.equal(deleted.status, 403);
    const command = await put(STAFF, { ...db.data, dailyCommands: [] }, db);
    assert.equal(command.status, 403);
    assert.equal(db.writes, 0);
  } finally { globalThis.fetch = savedFetch; }
});

test("a staff tab that re-serialises the same rules can still save a case", async () => {
  const savedFetch = globalThis.fetch;
  try {
    const db = setup(structuredClone(storedRules));
    // The portal normalises legacy rules (adds type/description/body) before sending them back.
    const normalised = db.data.rules.map(rule => ({ ...rule, type: rule.type || "notice", description: rule.description || "", body: rule.body || "" })).reverse();
    const result = await put(STAFF, { ...db.data, rules: normalised, cases: [{ id: "CASE-1", title: "قضية" }] }, db);
    assert.equal(result.status, 200, JSON.stringify(result.body));
    assert.equal(db.data.cases[0].id, "CASE-1");
  } finally { globalThis.fetch = savedFetch; }
});

test("the owner and a Website Admin can change the library", async () => {
  const savedFetch = globalThis.fetch;
  try {
    const db = setup(structuredClone(storedRules));
    const byOwner = await put(OWNER, { ...db.data, rules: [{ id: "LAW-OWN", title: "قانون المالك", body: "نص", type: "law" }, ...db.data.rules] }, db);
    assert.equal(byOwner.status, 200, JSON.stringify(byOwner.body));
    const byAdmin = await put(ADMIN, { ...db.data, rules: db.data.rules.filter(rule => rule.id !== "LAW-1"), deletedRuleIds: ["LAW-1"] }, db);
    assert.equal(byAdmin.status, 200, JSON.stringify(byAdmin.body));
    assert.deepEqual(db.data.rules.map(rule => rule.id).sort(), ["LAW-OWN", "SOP-001"]);
    assert.deepEqual(db.data.deletedRuleIds, ["LAW-1"]);
  } finally { globalThis.fetch = savedFetch; }
});

test("no session means no write at all", async () => {
  const savedFetch = globalThis.fetch;
  try {
    const db = setup(structuredClone(storedRules));
    let status = 0;
    const res = { setHeader() { return this; }, status(code) { status = code; return this; }, json() { return this; } };
    await handler({ method: "PUT", headers: { host: "portal.test", origin: "https://portal.test" }, body: { expected_updated_at: db.updated_at, data: db.data } }, res);
    assert.equal(status, 401);
    assert.equal(db.writes, 0);
  } finally { globalThis.fetch = savedFetch; }
});

test("a full tombstone archive cannot hide a staff deletion of a law", async () => {
  const savedFetch = globalThis.fetch;
  try {
    const db = setup(structuredClone(storedRules));
    db.data.deletedRuleIds = Array.from({ length: 5000 }, (_, index) => "OLD-" + index);
    const result = await put(STAFF, { ...db.data, deletedRuleIds: [...db.data.deletedRuleIds, "LAW-1"] }, db);
    assert.equal(result.status, 403, JSON.stringify(result.body));
    assert.equal(result.body.code, "rules_admin_required");
    assert.equal(db.writes, 0);
    assert.ok(db.data.rules.some(rule => rule.id === "LAW-1"));
    // A staff tab with the same full archive can still save other collections.
    const ok = await put(STAFF, { ...db.data, cases: [{ id: "CASE-2", title: "قضية" }] }, db);
    assert.equal(ok.status, 200, JSON.stringify(ok.body));
  } finally { globalThis.fetch = savedFetch; }
});
