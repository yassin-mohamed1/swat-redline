import { randomUUID } from "node:crypto";

export function isSiteNoticeCreateRequest(text) {
  const value = String(text || "");
  if (/(?:هل|تقدر|ممكن|ازاي|كيف|ما\s*(?:تعملش|تنشرش|تسجلش)|لا\s*(?:تنشئ|تنشر)|مجرد\s*(?:اكتب|صياغة)|للكوبي|للنسخ\s+فقط)/i.test(value)) return false;
  return /(?:اعمل|اعملي|أنشئ|انشئ|سجل|احفظ|أضف|اضف|ضيف|create|add|save).{0,100}(?:تعميم|تنبيه\s+رسمي|site\s*notice)|(?:تعميم|تنبيه\s+رسمي|site\s*notice).{0,100}(?:اعمل|اعملي|أنشئ|انشئ|سجل|احفظ|أضف|اضف|ضيف|create|add|save)/i.test(value);
}

export function buildSiteNoticeDraft(content, actor) {
  const value = String(content || "").trim();
  const title = String(value.match(/(?:^|\n)العنوان\s*[:：]\s*([^\n]+)/i)?.[1] || "").replace(/^[#*_\s]+|[#*_\s]+$/g, "").trim();
  const description = String(value.match(/(?:^|\n)التفاصيل\s*[:：]\s*([\s\S]+)$/i)?.[1] || "").trim();
  if (!title || !description) throw new Error("اكتب عنوان التعميم وتفاصيله بوضوح؛ ما حفظتش حاجة.");
  if (title.length > 256 || description.length > 4000) throw new Error("عنوان التعميم أو تفاصيله أطول من الحد المسموح.");
  if (/(?:تمام|حاضر|يا ياسين|أكيد|ولا يهمك)/i.test(title)) throw new Error("عنوان التعميم طلع كلام محادثة؛ ما حفظتش حاجة.");
  return {
    id: randomUUID(), title, description,
    owner: String(actor.member?.displayName || actor.user?.globalName || actor.user?.username || "OPS AI").slice(0, 120),
    createdByDiscordId: String(actor.user.id), createdAt: new Date().toISOString()
  };
}

export async function saveSiteNoticeDraft(config, draft, actorId) {
  const base = String(config.supabaseUrl || "").replace(/\/+$/, "");
  const key = String(config.supabaseServiceRoleKey || "");
  if (!base || !key) throw new Error("اتصال حفظ التعاميم بالموقع غير متاح؛ ما اتحفظش التعميم.");
  const endpoint = `${base}/rest/v1/app_state`;
  const headers = { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json" };
  for (let attempt = 0; attempt < 4; attempt++) {
    const read = await fetch(`${endpoint}?id=eq.main&select=data,updated_at&limit=1`, { headers, signal: AbortSignal.timeout(12000) });
    if (!read.ok) throw new Error("تعذر قراءة سجل التعاميم من الموقع.");
    const current = (await read.json())[0];
    if (!current?.updated_at) throw new Error("سجل بيانات الموقع الرئيسي غير متاح.");
    const data = current.data && typeof current.data === "object" ? current.data : {};
    const notices = Array.isArray(data.siteNotices) ? data.siteNotices : [];
    if (notices.some(item => String(item?.id) === draft.id)) return draft;
    if (notices.length >= 500) throw new Error("سجل التعاميم وصل للحد المسموح.");
    const filter = new URLSearchParams({ id: "eq.main", updated_at: `eq.${current.updated_at}` });
    const updatedAt = new Date(Math.max(Date.now(), Date.parse(current.updated_at) + 1)).toISOString();
    const write = await fetch(`${endpoint}?${filter}`, {
      method: "PATCH", headers: { ...headers, Prefer: "return=representation" },
      body: JSON.stringify({ data: { ...data, siteNotices: [draft, ...notices] }, updated_at: updatedAt, updated_by: draft.owner }),
      signal: AbortSignal.timeout(12000)
    });
    if (!write.ok) throw new Error("تعذر حفظ التعميم في الموقع.");
    if (!(await write.json()).length) continue;
    const audit = await fetch(`${base}/rest/v1/audit_logs`, {
      method: "POST", headers: { ...headers, Prefer: "return=minimal" },
      body: JSON.stringify({ actor_discord_id: String(actorId), actor_name: draft.owner, action: "create", entity_type: "site_notice_management", entity_id: draft.id,
        details: { type: "إنشاء تعميم من OPS AI", detail: `حفظ التعميم «${draft.title.slice(0, 160)}» في الموقع دون نشره في Discord.`, ref: draft.id, collection: "siteNotices", target_name: draft.title } }),
      signal: AbortSignal.timeout(10000)
    }).catch(() => null);
    if (!audit?.ok) console.warn("ops_ai_site_notice_audit_write_failed", { status: audit?.status || null });
    return draft;
  }
  throw new Error("تغيرت بيانات الموقع أثناء الحفظ. التعميم ما اتحفظش؛ جرّب تاني.");
}
