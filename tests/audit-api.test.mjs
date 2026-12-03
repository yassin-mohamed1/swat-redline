import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import handler from "../api/audit/log.js";

const ORIGINAL_ENV = { ...process.env };
const USER_ID = "22345678901234567";
const OWNER_ID = "12345678901234567";
const STAFF_ROLE_ID = "32345678901234567";
const ADMIN_ROLE_ID = "52345678901234567";
const GUILD_ID = "42345678901234567";

function setEnv(values) {
  for (const key of Object.keys(process.env)) if (!(key in ORIGINAL_ENV)) delete process.env[key];
  for (const [key, value] of Object.entries(ORIGINAL_ENV)) process.env[key] = value;
  for (const [key, value] of Object.entries(values)) {
    if (value === null) delete process.env[key];
    else process.env[key] = String(value);
  }
}

function cookieFor(user) {
  const payload = Buffer.from(JSON.stringify({
    id: user.id,
    username: "Supervisor",
    displayName: "Supervisor",
    roleId: STAFF_ROLE_ID,
    issuedAt: Date.now()
  })).toString("base64url");
  const signature = crypto.createHmac("sha256", process.env.SESSION_SECRET).update(payload).digest("base64url");
  return `swat_session=${payload}.${signature}`;
}

function mockResponse(body, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

test("audit GET verifies staff once and reads durable plus legacy history concurrently", async () => {
  setEnv({
    SESSION_SECRET: "test-session-secret",
    DISCORD_OWNER_ID: OWNER_ID,
    DISCORD_ROLE_ID: STAFF_ROLE_ID,
    DISCORD_WEBSITE_ADMIN_ROLE_ID: ADMIN_ROLE_ID,
    DISCORD_BOT_TOKEN: "test-bot-token",
    DISCORD_GUILD_ID: GUILD_ID,
    SUPABASE_URL: "https://database.test",
    SUPABASE_SERVICE_ROLE_KEY: "test-service-role-key"
  });

  const previousFetch = globalThis.fetch;
  let staffChecks = 0;
  let auditStarted = false;
  let stateStarted = false;
  let auditReadObservedParallel = false;
  globalThis.fetch = async input => {
    const url = String(input);
    if (url.includes("/rest/v1/staff_profiles?")) {
      staffChecks++;
      return mockResponse([{ is_active: true, is_banned: false }]);
    }
    if (url.includes(`/guilds/${GUILD_ID}/members/${USER_ID}`)) {
      return mockResponse({ roles: [ADMIN_ROLE_ID] });
    }
    if (url.includes("/rest/v1/audit_logs?")) {
      auditStarted = true;
      await new Promise(resolve => setTimeout(resolve, 5));
      auditReadObservedParallel = stateStarted;
      return mockResponse([{ id: "audit-1", action: "view", created_at: "2026-12-04T00:00:00Z" }]);
    }
    if (url.includes("/rest/v1/app_state?")) {
      stateStarted = true;
      return mockResponse([{ data: { audit: [] } }]);
    }
    throw new Error("Unexpected audit API request: " + url);
  };

  const res = {
    headers: {},
    setHeader(name, value) { this.headers[name] = value; return this; },
    status(code) { this.statusCode = code; return this; },
    json(value) { this.body = value; return this; }
  };
  const req = {
    method: "GET",
    url: "/api/audit/log",
    headers: { cookie: cookieFor({ id: USER_ID }) }
  };

  try {
    await handler(req, res);
  } finally {
    globalThis.fetch = previousFetch;
    setEnv(ORIGINAL_ENV);
  }

  assert.equal(res.statusCode, 200);
  assert.equal(staffChecks, 1, "active staff should be checked once for an audit GET");
  assert.equal(auditStarted, true);
  assert.equal(auditReadObservedParallel, true, "legacy state fetch should start before the audit read completes");
  assert.equal(res.body.events.length, 1);
  assert.equal(res.body.events[0].id, "audit-1");
});
