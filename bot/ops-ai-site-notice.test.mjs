import test from "node:test";
import assert from "node:assert/strict";
import { isSiteNoticeCreateRequest, buildSiteNoticeDraft, saveSiteNoticeDraft } from "./ops-ai-site-notice.mjs";

test("official notice requires a create instruction and validates a separate title", () => {
  assert.equal(isSiteNoticeCreateRequest("اعمل تعميم عن اجتماع الغد"), true);
  assert.equal(isSiteNoticeCreateRequest("هل تقدر تعمل تعميم؟"), false);
  assert.equal(isSiteNoticeCreateRequest("ما تعملش تعميم"), false);
  const actor = { user: { id: "111111111111111111", username: "Yassin" }, member: { displayName: "Yassin" } };
  const draft = buildSiteNoticeDraft("العنوان: اجتماع الفريق\nالتفاصيل: الحضور غدًا الساعة 8", actor);
  assert.equal(draft.title, "اجتماع الفريق");
  assert.equal(draft.createdByDiscordId, actor.user.id);
  assert.match(draft.id, /^[0-9a-f-]{36}$/);
  assert.throws(() => buildSiteNoticeDraft("حاضر يا ياسين", actor), /عنوان التعميم/);
});

test("saving a notice keeps all other site data and writes an audit", async () => {
  const oldFetch = globalThis.fetch;
  const calls = [];
  const draft = { id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", title: "اجتماع", description: "غدًا الساعة 8", owner: "Yassin", createdByDiscordId: "111111111111111111", createdAt: new Date().toISOString() };
  globalThis.fetch = async (url, options) => {
    calls.push({ url: String(url), options });
    if (String(url).includes("audit_logs")) return new Response(null, { status: 201 });
    if (options?.method === "PATCH") return new Response(JSON.stringify([{ id: "main" }]), { status: 200 });
    return new Response(JSON.stringify([{ data: { reports: [{ id: "report-1" }], siteNotices: [] }, updated_at: "2026-12-07T10:00:00.000Z" }]), { status: 200 });
  };
  try {
    await saveSiteNoticeDraft({ supabaseUrl: "https://example.supabase.co", supabaseServiceRoleKey: "test" }, draft, draft.createdByDiscordId);
    const patch = JSON.parse(calls.find(call => call.options?.method === "PATCH").options.body);
    assert.equal(patch.data.reports[0].id, "report-1");
    assert.equal(patch.data.siteNotices[0].id, draft.id);
    assert.equal(calls.filter(call => call.url.includes("audit_logs")).length, 1);
  } finally { globalThis.fetch = oldFetch; }
});
