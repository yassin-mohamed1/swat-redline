import test from "node:test";
import assert from "node:assert/strict";
import { getOpsAiPublicKnowledge } from "./ops-ai-knowledge.mjs";

test("public rank question reads current assignments and distinguishes an empty rank", async () => {
  const previousFetch = globalThis.fetch;
  const calls = [];
  globalThis.fetch = async (url, options) => {
    calls.push({ url: String(url), method: options.method || "GET" });
    const rows = String(url).includes("staff_department_assignments")
      ? [{ discord_user_id: "1", department: "sheriff", display_name: "Officer A", city_rank_key: "sheriff_major_general", status: "assigned" }]
      : String(url).includes("staff_profiles")
        ? [{ discord_user_id: "1", is_active: true, is_banned: false }]
        : String(url).includes("staff_department_city_ranks")
          ? [{ department: "sheriff", rank_key: "sheriff_minister", label: "وزير", is_active: true }, { department: "sheriff", rank_key: "sheriff_major_general", label: "لواء", is_active: true }]
          : [];
    return new Response(JSON.stringify(rows), { status: 200 });
  };
  try {
    const facts = await getOpsAiPublicKnowledge("مين واخد رتبة الوزير في الشريف؟", { supabaseUrl: "https://example.supabase.co", supabaseServiceRoleKey: "secret" });
    assert.match(facts, /sheriff_minister/);
    assert.match(facts, /Officer A/);
    assert.doesNotMatch(facts, /"name":"Officer A","department":"sheriff","rank":"وزير"/);
    assert.ok(calls.every(call => call.method === "GET"));
    assert.ok(calls.every(call => !call.url.includes("secret")));
    assert.ok(calls.every(call => !call.url.includes("app_state")));
  } finally { globalThis.fetch = previousFetch; }
});

test("casual banter does not read the database", async () => {
  const previousFetch = globalThis.fetch;
  globalThis.fetch = () => { throw new Error("Unexpected read"); };
  try {
    assert.equal(await getOpsAiPublicKnowledge("يا رخم اهزر معايا", {}), "");
  } finally { globalThis.fetch = previousFetch; }
});

test("announcements expose published entries without drafts or other state", async () => {
  const previousFetch = globalThis.fetch;
  globalThis.fetch = async () => new Response(JSON.stringify([{ data: {
    announcements: [{ title: "Visible", body: "Meeting", sentAt: "2026-12-07" }, { title: "Private draft", body: "Secret", sentAt: null }],
    reports: [{ title: "Sensitive report" }]
  } }]), { status: 200 });
  try {
    const facts = await getOpsAiPublicKnowledge("ما هي الإعلانات؟", { supabaseUrl: "https://example.supabase.co", supabaseServiceRoleKey: "secret" });
    assert.match(facts, /Visible/);
    assert.doesNotMatch(facts, /Private draft|Sensitive report|Secret/);
  } finally { globalThis.fetch = previousFetch; }
});
