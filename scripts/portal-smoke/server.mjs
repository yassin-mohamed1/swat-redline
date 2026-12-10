// Local stand-in for the Cloudflare Worker: real worker.js + real API handlers,
// with Supabase and Discord replaced by an in-memory fake. No network access.
import http from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join } from "node:path";

const repo = process.argv[2];
const port = Number(process.argv[3] || 8787);
const { default: worker } = await import(join(repo, "cloudflare/worker.js"));

export const OWNER = "100000000000000001", STAFF = "100000000000000002";
const env = {
  SESSION_SECRET: "ui-test-secret", DISCORD_OWNER_ID: OWNER, DISCORD_ROLE_ID: "900000000000000002",
  DISCORD_WEBSITE_ADMIN_ROLE_ID: "900000000000000001", DISCORD_GUILD_ID: "900000000000000009", DISCORD_BOT_TOKEN: "fake",
  SUPABASE_URL: "https://db.fake.test", SUPABASE_SERVICE_ROLE_KEY: "fake",
  ASSETS: { fetch: async request => {
    const path = new URL(request.url).pathname;
    const file = join(repo, "dist", path === "/" || path === "/_redline-command" ? "index.html" : path);
    try {
      const body = await readFile(file);
      const type = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".png": "image/png", ".svg": "image/svg+xml", ".json": "application/json", ".webmanifest": "application/manifest+json", ".ico": "image/x-icon" }[extname(file)] || "application/octet-stream";
      return new Response(body, { headers: { "content-type": type } });
    } catch { return new Response("not found", { status: 404 }); }
  } }
};

const state = {
  main: { data: { people: [], cases: [], investigations: [], tasks: [], operations: [], reports: [], announcements: [], siteNotices: [], rules: [{ id: "LAW-SEED", title: "قانون تجريبي قائم", description: "", body: "نص قانون تجريبي.", type: "law" }], dailyCommands: [{ text: "أمر يومي تجريبي" }], deletedRuleIds: [] }, updated_at: "2026-12-10T00:00:00.000Z" },
  failWrites: false
};
const json = (value, status = 200) => new Response(JSON.stringify(value), { status, headers: { "content-type": "application/json" } });
const realFetch = globalThis.fetch;
globalThis.fetch = async (input, options = {}) => {
  const url = new URL(typeof input === "string" ? input : input.url);
  const method = (options.method || "GET").toUpperCase();
  if (url.hostname === "db.fake.test") {
    const table = url.pathname.replace("/rest/v1/", "");
    if (table === "app_state" && url.searchParams.get("id") === "eq.main") {
      if (method === "GET") return json([{ data: structuredClone(state.main.data), updated_at: state.main.updated_at, updated_by: "test" }]);
      if (method === "PATCH") {
        if (state.failWrites) return json({ message: "simulated outage" }, 503);
        const expected = url.searchParams.get("updated_at")?.slice(3);
        if (expected && expected !== state.main.updated_at) return json([]);
        const body = JSON.parse(options.body);
        state.main = { data: body.data, updated_at: body.updated_at };
        return json([{ updated_at: body.updated_at }]);
      }
    }
    if (table === "staff_profiles") return json([{ discord_user_id: url.searchParams.get("discord_user_id")?.slice(3), display_name: "Test Member", username: "test", is_active: true, is_banned: false }]);
    if (method === "GET") return json([]);
    return new Response(null, { status: 201 });
  }
  if (url.hostname.endsWith("discord.com")) {
    if (/\/guilds\/\d+\/members\/\d+$/.test(url.pathname)) return json({ roles: [], user: { id: url.pathname.split("/").pop() } });
    return json([]);
  }
  return new Response("blocked in test", { status: 599 });
};

http.createServer(async (req, res) => {
  if (req.url === "/__test/state") { res.setHeader("content-type", "application/json"); res.end(JSON.stringify(state.main)); return; }
  if (req.url === "/__test/fail-writes/on") { state.failWrites = true; res.end("ok"); return; }
  if (req.url === "/__test/fail-writes/off") { state.failWrites = false; res.end("ok"); return; }
  const chunks = []; for await (const chunk of req) chunks.push(chunk);
  const request = new Request("http://localhost:" + port + req.url, { method: req.method, headers: req.headers, body: ["GET", "HEAD"].includes(req.method) ? undefined : Buffer.concat(chunks) });
  try {
    const response = await worker.fetch(request, env, { waitUntil() {} });
    res.writeHead(response.status, Object.fromEntries(response.headers));
    res.end(Buffer.from(await response.arrayBuffer()));
  } catch (error) { res.writeHead(500); res.end(String(error?.stack || error)); }
}).listen(port, () => console.log("ready " + port));
void realFetch;
