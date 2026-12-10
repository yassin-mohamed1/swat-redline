// Behavioural test of the portal Sheriff points award API with a fake database.
import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import handler from "../api/sheriff-points.js";

const OWNER = "100000000000000001";
const MEMBER = "300000000000000001";
const STAFF = "100000000000000002";

function cookie(id) {
  const payload = Buffer.from(JSON.stringify({ id, username: "u", displayName: "Owner", roleId: "900000000000000002", issuedAt: Date.now() })).toString("base64url");
  return "swat_session=" + payload + "." + crypto.createHmac("sha256", process.env.SESSION_SECRET).update(payload).digest("base64url");
}

function fakeDb() {
  const settings = new Map();
  Object.assign(process.env, { SESSION_SECRET: "points-secret", DISCORD_OWNER_ID: OWNER, DISCORD_ROLE_ID: "900000000000000002", DISCORD_WEBSITE_ADMIN_ROLE_ID: "900000000000000001", DISCORD_GUILD_ID: "900000000000000009", DISCORD_BOT_TOKEN: "fake", SUPABASE_URL: "https://db.fake.test", SUPABASE_SERVICE_ROLE_KEY: "fake" });
  globalThis.fetch = async (input, options = {}) => {
    const url = new URL(String(input));
    const method = (options.method || "GET").toUpperCase();
    if (url.hostname.endsWith("discord.com")) {
      if (/\/guilds\/\d+\/members\/\d+$/.test(url.pathname)) return Response.json({ roles: [] });
      return Response.json({ id: "1" });
    }
    const table = url.pathname.replace("/rest/v1/", "");
    if (table === "staff_department_assignments") return Response.json(url.searchParams.get("offset") === "0" ? [{ discord_user_id: MEMBER, display_name: "Deputy Test", username: "deputy", callsign: "S-1", rank_role_names: ["Deputy"] }] : []);
    if (table === "staff_profiles") return Response.json(url.searchParams.get("offset") === "0" ? [{ discord_user_id: MEMBER, display_name: "Deputy Test", is_active: true, is_banned: false }] : []);
    if (table === "staff_department_city_ranks") return Response.json([]);
    if (table === "site_settings") {
      if (method === "POST") {
        const rows = [].concat(JSON.parse(options.body));
        if (rows.some(row => settings.has(row.key))) return Response.json({ code: "23505" }, { status: 409 });
        for (const row of rows) settings.set(row.key, row.value);
        return Response.json(rows, { status: 201 });
      }
      const like = url.searchParams.get("key") || "";
      const prefix = like.startsWith("like.") ? like.slice(5).replace("*", "") : null;
      const rows = [...settings].filter(([key]) => prefix !== null ? key.startsWith(prefix) : key === like.slice(3)).map(([key, value]) => ({ key, value }));
      return Response.json(url.searchParams.get("offset") && url.searchParams.get("offset") !== "0" ? [] : rows);
    }
    return Response.json([]);
  };
  return settings;
}

async function call(body, userId = OWNER) {
  let status = 200, payload = null;
  const res = { setHeader() { return this; }, status(code) { status = code; return this; }, json(value) { payload = value; return this; } };
  await handler({ method: "POST", headers: { cookie: cookie(userId), host: "portal.test", origin: "https://portal.test", "x-forwarded-proto": "https" }, body }, res);
  return { status, body: payload };
}

const awards = settings => [...settings.values()].filter(value => value.kind === "award");

test("a resent award (same dialog request id, no reference) is stored once and explained", async () => {
  const savedFetch = globalThis.fetch;
  try {
    const settings = fakeDb();
    const requestId = crypto.randomUUID();
    const body = { action: "award", requestId, memberId: MEMBER, reasonIds: ["r2"], reference: "", evidence: "", note: "" };
    const catalogCheck = await call(body);
    assert.equal(catalogCheck.status, 200, JSON.stringify(catalogCheck.body));
    const again = await call(body);
    assert.equal(again.status, 409);
    assert.equal(again.body.duplicate, true);
    assert.match(again.body.error, /ضغطة سابقة/);
    assert.equal(awards(settings).length, 1);
  } finally { globalThis.fetch = savedFetch; }
});

test("a second, different meeting without a reference is a new award, not a 'duplicate'", async () => {
  const savedFetch = globalThis.fetch;
  try {
    const settings = fakeDb();
    const first = await call({ action: "award", requestId: crypto.randomUUID(), memberId: MEMBER, reasonIds: ["r2"] });
    const second = await call({ action: "award", requestId: crypto.randomUUID(), memberId: MEMBER, reasonIds: ["r2"] });
    assert.equal(first.status, 200);
    assert.equal(second.status, 200, JSON.stringify(second.body));
    assert.equal(awards(settings).length, 2);
  } finally { globalThis.fetch = savedFetch; }
});

test("the same labelled reference for the same activity is refused with the reason", async () => {
  const savedFetch = globalThis.fetch;
  try {
    const settings = fakeDb();
    await call({ action: "award", requestId: crypto.randomUUID(), memberId: MEMBER, reasonIds: ["r2"], reference: "MEET-7" });
    const repeat = await call({ action: "award", requestId: crypto.randomUUID(), memberId: MEMBER, reasonIds: ["r2"], reference: "meet-7 " });
    assert.equal(repeat.status, 409);
    assert.match(repeat.body.error, /MEET-7|meet-7/);
    assert.match(repeat.body.error, /مرجعًا مختلفًا/);
    assert.equal(awards(settings).length, 1);
  } finally { globalThis.fetch = savedFetch; }
});

test("ordinary staff cannot award points through a direct API call", async () => {
  const savedFetch = globalThis.fetch;
  try {
    const settings = fakeDb();
    const result = await call({ action: "award", requestId: crypto.randomUUID(), memberId: MEMBER, reasonIds: ["r2"] }, STAFF);
    assert.equal(result.status, 403);
    assert.equal(awards(settings).length, 0);
  } finally { globalThis.fetch = savedFetch; }
});
