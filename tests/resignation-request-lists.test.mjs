import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import test from "node:test";
import handler from "../api/warnings.js";

test("personal and management resignation lists share the Discord and website records", async (t) => {
  const owner = "11111111111111111", staff = "22222222222222222", role = "33333333333333333";
  const env = {
    SESSION_SECRET: "resignation-fixture", SUPABASE_URL: "https://database.invalid",
    SUPABASE_SERVICE_ROLE_KEY: "fixture", DISCORD_BOT_TOKEN: "fixture", DISCORD_OWNER_ID: owner,
    DISCORD_ROLE_ID: role, DISCORD_WARNING_ROLE_1_ID: role, DISCORD_WARNING_ROLE_2_ID: role,
    DISCORD_NOTIFICATION_ROLE_ID: role, DISCORD_GUILD_ID: role, DISCORD_WARNINGS_CHANNEL_ID: role,
    DISCORD_WARNING_MANAGER_ROLE_ID: role, DISCORD_WEBSITE_ADMIN_ROLE_ID: ""
  };
  const previous = new Map(Object.keys(env).map(key => [key, process.env[key]]));
  Object.assign(process.env, env);
  t.after(() => {
    for (const [key, value] of previous) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });
  const rows = [{ id: "old", discord_user_id: owner, source: "discord", status: "rejected" }];
  let readResult;
  t.mock.method(globalThis, "fetch", async (input, init = {}) => {
    const url = new URL(input);
    if (url.pathname.endsWith("/staff_profiles")) return Response.json([{ is_active: true, display_name: "Staff" }]);
    if (url.hostname === "discord.com" && url.pathname.endsWith("/members/" + staff)) return Response.json({ user: { id: staff } });
    if (url.hostname === "discord.com" && init.method === "POST" && url.pathname.endsWith("/messages")) return Response.json({ id: "fixture-audit" });
    if (url.pathname.endsWith("/audit_logs")) return new Response(null, { status: 201 });
    assert.equal(url.pathname, "/rest/v1/resignation_requests");
    if (init.method === "POST") {
      const data = JSON.parse(init.body);
      if (rows.some(row => row.discord_user_id === data.discord_user_id && row.status === "pending")) {
        return Response.json({ code: "23505" }, { status: 409 });
      }
      const created = { id: "new", ...data };
      rows.unshift(created);
      return Response.json([created], { status: 201 });
    }
    const filter = url.searchParams.get("discord_user_id");
    return Response.json(readResult ?? rows.filter(row => !filter || filter === "eq." + row.discord_user_id));
  });
  async function invoke(userId, query, body) {
    const payload = Buffer.from(JSON.stringify({ id: userId, username: "Test", roleId: role, issuedAt: Date.now() })).toString("base64url");
    const signature = createHmac("sha256", env.SESSION_SECRET).update(payload).digest("base64url");
    const req = { method: body ? "POST" : "GET", url: "/api/warnings" + query,
      headers: { cookie: "swat_session=" + payload + "." + signature, host: "portal.invalid", "sec-fetch-site": "same-origin" }, body };
    const res = { setHeader() {}, status(code) { this.code = code; return this; }, json(data) { this.data = data; } };
    await handler(req, res);
    return res;
  }

  const mine = "?my_resignation_requests=1", all = "?resignation_requests=1";
  assert.deepEqual((await invoke(staff, mine)).data.requests, []);
  assert.equal((await invoke(staff, all)).code, 403);
  const body = { action: "submit_resignation_request", discord_user_id: owner, member_name: "Test Member", reason: "Test reason" };
  const created = await invoke(staff, "", body);
  assert.equal(created.code, 201);
  assert.equal(created.data.request.discord_user_id, staff);
  assert.equal(created.data.request.source, "website");
  assert.equal((await invoke(staff, "", body)).code, 409);
  assert.deepEqual((await invoke(staff, mine)).data.requests.map(row => row.id), ["new"]);
  assert.deepEqual((await invoke(owner, mine)).data.requests.map(row => row.id), ["old"]);
  assert.deepEqual((await invoke(owner, all)).data.requests.map(row => row.id), ["new", "old"]);
  readResult = { unexpected: true };
  assert.equal((await invoke(owner, mine)).code, 502);
});
