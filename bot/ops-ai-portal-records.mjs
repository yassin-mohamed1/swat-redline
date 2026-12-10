// Shared helpers for OPS AI records that live inside the portal's shared
// `app_state.main` document (cases, laws, operations ...).
//
// Every write is a compare-and-swap on `updated_at`, and success is only
// reported after the record is read back from the database. Callers must show
// the user the record returned here (the stored copy), never the local draft.
import { randomUUID } from "node:crypto";

function clean(value, max = 1800) {
  return String(value ?? "").replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "").slice(0, max);
}

export class PortalRecordError extends Error {
  constructor(message, code = "portal_record_failed", status = 502) {
    super(message);
    this.name = "PortalRecordError";
    this.code = code;
    this.status = status;
  }
}

/** Collision-resistant id. The old `PREFIX-<last 6 digits of ms>` repeated every ~16 minutes. */
export function newPortalRecordId(prefix) {
  const time = Date.now().toString(36).toUpperCase();
  const salt = randomUUID().replace(/-/g, "").slice(0, 6).toUpperCase();
  return String(prefix || "REC") + "-" + time + "-" + salt;
}

function connection(config) {
  const base = String(config?.supabaseUrl || "").replace(/\/+$/, "");
  const key = String(config?.supabaseServiceRoleKey || "");
  if (!base || !key) return null;
  return { base, headers: { apikey: key, Authorization: "Bearer " + key, "Content-Type": "application/json" } };
}

/**
 * Insert `record` at the top of `data[collection]` in app_state.main and verify it.
 * Returns { record: <stored copy read back from the database>, existed }.
 * Throws PortalRecordError with an Arabic message that states nothing was saved.
 */
export async function insertPortalRecord(config, { collection, record, label, actorName, actorId, audit, isBlockedId }) {
  const db = connection(config);
  if (!db) throw new PortalRecordError("اتصال حفظ " + label + " بالموقع غير مُعد. ما اتحفظش أي شيء.", "not_configured", 503);
  if (!record?.id) throw new PortalRecordError("السجل بدون رقم؛ ما اتحفظش.", "missing_id", 400);
  const endpoint = db.base + "/rest/v1/app_state";
  const findStored = data => (Array.isArray(data?.[collection]) ? data[collection] : []).find(item => String(item?.id || "") === String(record.id));
  for (let attempt = 0; attempt < 4; attempt++) {
    let read;
    try {
      read = await fetch(endpoint + "?id=eq.main&select=data,updated_at&limit=1", { headers: db.headers, signal: AbortSignal.timeout(12000) });
    } catch {
      throw new PortalRecordError("الاتصال بقاعدة البيانات فشل أثناء قراءة " + label + ". ما اتحفظش أي شيء؛ جرّب تاني بعد شوية.", "network");
    }
    if (!read.ok) throw new PortalRecordError("تعذر قراءة سجل " + label + " من الموقع (HTTP " + read.status + "). ما اتحفظش أي شيء.", "read_failed");
    const current = (await read.json())[0];
    if (!current?.updated_at) throw new PortalRecordError("سجل بيانات الموقع الرئيسي غير متاح. ما اتحفظش أي شيء.", "missing_state", 503);
    const data = current.data && typeof current.data === "object" ? current.data : {};
    const already = findStored(data);
    // Same id already stored: this is a retry of the same draft (double press), not a new record.
    if (already) return { record: already, existed: true };
    if (typeof isBlockedId === "function" && isBlockedId(data, record.id)) {
      throw new PortalRecordError("رقم السجل محجوز لسجل محذوف سابقًا. ابعت الطلب من جديد لتوليد رقم جديد.", "blocked_id", 409);
    }
    const list = Array.isArray(data[collection]) ? data[collection] : [];
    const filter = new URLSearchParams({ id: "eq.main", updated_at: "eq." + current.updated_at });
    const updatedAt = new Date(Math.max(Date.now(), Date.parse(current.updated_at) + 1)).toISOString();
    let write;
    try {
      write = await fetch(endpoint + "?" + filter, {
        method: "PATCH",
        headers: { ...db.headers, Prefer: "return=representation" },
        body: JSON.stringify({ data: { ...data, [collection]: [record, ...list] }, updated_at: updatedAt, updated_by: clean(actorName || "OPS AI", 120) }),
        signal: AbortSignal.timeout(12000)
      });
    } catch {
      throw new PortalRecordError("انقطع الاتصال أثناء حفظ " + label + ". افتح الموقع وتأكد قبل إعادة المحاولة؛ ممكن الحفظ يكون تم أو لا.", "write_unknown");
    }
    if (!write.ok) throw new PortalRecordError("تعذر حفظ " + label + " في الموقع (HTTP " + write.status + "). ما اتحفظش أي شيء.", "write_failed");
    if (!(await write.json()).length) continue; // Someone else saved first; re-read and retry.
    let stored = null;
    try {
      const verify = await fetch(endpoint + "?id=eq.main&select=data&limit=1", { headers: db.headers, signal: AbortSignal.timeout(12000) });
      if (verify.ok) stored = findStored((await verify.json())[0]?.data);
    } catch {}
    if (!stored) throw new PortalRecordError("الحفظ اتبعت لكن ما قدرتش أتأكد من ظهور " + label + " عند إعادة القراءة. راجع الموقع قبل إعادة المحاولة.", "verify_failed");
    if (audit) {
      const auditResponse = await fetch(db.base + "/rest/v1/audit_logs", {
        method: "POST",
        headers: { ...db.headers, Prefer: "return=minimal" },
        body: JSON.stringify({ actor_discord_id: String(actorId || ""), actor_name: clean(actorName || "OPS AI", 120), action: "create", entity_type: "portal_" + collection, entity_id: String(record.id), details: audit }),
        signal: AbortSignal.timeout(10000)
      }).catch(() => null);
      if (!auditResponse?.ok) console.warn("ops_ai_portal_record_audit_failed", { collection, status: auditResponse?.status || null });
    }
    return { record: stored, existed: false };
  }
  throw new PortalRecordError("بيانات الموقع اتغيرت أكتر من مرة أثناء الحفظ. ما اتحفظش أي شيء؛ جرّب تاني.", "conflict", 409);
}

// ---------------------------------------------------------------------------
// Cases

const CASE_FIELD_LABELS = [
  ["incidentTime", "وقت الواقعة"],
  ["reportTime", "وقت البلاغ"],
  ["location", "المكان"],
  ["suspectDescription", "وصف المشتبه به"],
  ["victim", "المجني عليه"],
  ["witnesses", "الشهود"],
  ["evidence", "الأدلة المتاحة"],
  ["actionsTaken", "الإجراءات المتخذة"]
];
export const CASE_FIELDS = CASE_FIELD_LABELS.map(([key]) => key);

const UNKNOWN_NAME = /(?:مش\s+(?:عارف|عارفين|معروف|معانا)\s+(?:اسمه|اسمها|اسم)|مجهول|غير\s+معروف|unknown|ما\s*نعرفش\s+اسمه)/i;
const NOT_STATED = /^(?:غير\s+(?:مذكور|محدد|معروف)|لا\s+يوجد|لا\s+توجد|n\/?a|none|unknown|-|—)?$/i;

function normalizeForMatch(value) {
  return String(value || "").normalize("NFKC").replace(/[ً-ٰٟـ]/g, "").replace(/[أإآٱ]/g, "ا").replace(/[ةه]/g, "ه").replace(/ى/g, "ي").toLowerCase();
}

/** A suspect name is only kept when the reporter actually wrote it. */
export function nameAppearsInReport(name, report) {
  const value = normalizeForMatch(name).trim();
  if (value.length < 2) return false;
  return normalizeForMatch(report).includes(value);
}

function looksLikeCopiedRequest(summary, report) {
  const s = normalizeForMatch(summary).replace(/\s+/g, " ").trim();
  const r = normalizeForMatch(report).replace(/\s+/g, " ").trim();
  if (!s) return true;
  if (/(?:عايزك|عاوزك|ارفع|افتح\s+قضي|سجل\s+قضي|فاهم|يا\s+باشا|شوف\s+كده)/i.test(summary)) return true;
  return r.length > 80 && (r.includes(s) && s.length > r.length * 0.7);
}

function guessCharge(report) {
  const stabbing = /(?:طعن|سكين|سكينة|سلاح\s+ابيض)/i.test(report);
  const robbery = /(?:سرق|سرقة|نهب|فلوس|اموال|أموال)/i.test(report);
  const shooting = /(?:ضرب\s+نار|اطلاق\s+نار|إطلاق\s+نار|رصاص|مسدس)/i.test(report);
  const kidnapping = /(?:خطف|اختطاف)/i.test(report);
  if (stabbing && robbery) return "اشتباه في طعن وسرقة";
  if (shooting) return "اشتباه في إطلاق نار";
  if (kidnapping) return "اشتباه في خطف";
  if (stabbing) return "اشتباه في طعن";
  if (robbery) return "اشتباه في سرقة";
  return "اتهام قيد التحقق";
}

function stripCommand(report) {
  return String(report || "")
    .replace(/<@!?\d{15,22}>/g, " ")
    .replace(/(?:عايزك|عاوزك|محتاجك|ممكن)\s+(?:ت)?(?:رفع|ترفع|تفتح|تسجل|تعمل|تنشئ)\s+(?:لي\s+)?قضي[ةه]\s*(?:جديدة)?\s*(?:عن|بخصوص|في)?/gi, " ")
    .replace(/^(?:ارفع|افتح|سجل|اعمل|أنشئ|انشئ)\s+(?:لي\s+)?قضي[ةه]\s*(?:جديدة)?\s*(?:عن|بخصوص|في)?/i, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Build the case record from the reporter's text plus the (optional) structured
 * JSON returned by the model. Never invents a name, picture or evidence: the
 * model output is filtered against the original report.
 */
export function buildCaseRecord({ report, extracted = null, owner, ownerId, now = new Date(), id = newPortalRecordId("CASE") }) {
  const request = clean(report, 3500).trim();
  const facts = extracted && typeof extracted === "object" ? extracted : {};
  const unknownSuspect = UNKNOWN_NAME.test(request) || !facts.suspectName;
  const suggestedName = clean(facts.suspectName, 100).trim();
  const suspectName = !unknownSuspect && nameAppearsInReport(suggestedName, request) ? suggestedName : "";
  const fields = {};
  for (const key of CASE_FIELDS) {
    const value = clean(facts[key], 600).trim();
    fields[key] = value && !NOT_STATED.test(value) ? value : "";
  }
  const charge = clean(facts.charge, 160).trim() || guessCharge(request);
  let summary = clean(facts.summary, 700).trim();
  let summarySource = "ai";
  if (summary.length < 40 || looksLikeCopiedRequest(summary, request)) {
    summarySource = "fallback";
    const parts = ["ورد بلاغ بشأن " + charge.replace(/^اشتباه في\s*/, "") + (suspectName ? " منسوب إلى «" + suspectName + "»" : " من مشتبه به مجهول الهوية") + "."];
    if (fields.incidentTime) parts.push("وقت الواقعة وفق الإفادة: " + fields.incidentTime + ".");
    if (fields.location) parts.push("المكان: " + fields.location + ".");
    if (fields.evidence) parts.push("الأدلة المذكورة: " + fields.evidence + ".");
    parts.push("التفاصيل الكاملة في خانة التفاصيل وتحتاج مراجعة المحقق.");
    summary = parts.join(" ");
  }
  const titleFromUser = request.match(/(?:بعنوان|عنوانها|اسم\s+القضية)\s*[:：]?\s*([^\n.!؟?،]+)/i)?.[1];
  const title = clean(titleFromUser || facts.title || charge.replace(/^اشتباه في\s*/, "واقعة ") + (suspectName ? " - " + suspectName : " - مشتبه مجهول"), 160).trim();
  const sections = CASE_FIELD_LABELS.map(([key, labelText]) => "• " + labelText + ": " + (key === "suspectDescription" && !fields[key] && !suspectName ? "مجهول الهوية؛ لا يوجد وصف كافٍ في البلاغ" : fields[key] || "غير مذكور في البلاغ"));
  const details = [
    "بيانات الواقعة (مستخرجة من البلاغ؛ المعلومات المروية لا تعني ثبوت التهمة):",
    ...sections,
    "",
    "نص البلاغ الأصلي للمراجعة:",
    stripCommand(request) || request
  ].join("\n");
  const stamp = now.toISOString();
  return {
    id,
    title,
    caseType: "criminal",
    status: "مفتوحة",
    personId: "",
    personName: suspectName || "شخص مجهول الهوية",
    suspectIdentity: suspectName ? "known" : "unknown",
    charge,
    priority: "متوسط",
    date: stamp.slice(0, 10),
    assignedTo: "",
    summary: clean(summary, 700),
    summarySource,
    details: clean(details, 6000),
    ...fields,
    images: [],
    owner: clean(owner || "عضو", 100),
    createdByDiscordId: String(ownerId || ""),
    source: "ops_ai",
    createdAt: stamp,
    updatedAt: stamp
  };
}

export const CASE_EXTRACTION_INSTRUCTION = "حوّل البلاغ التالي إلى بيانات قضية منظمة بالعربية الفصحى. أخرج JSON فقط بالمفاتيح: " +
  "summary (ملخص مهني من 2 إلى 4 جمل، بحد أقصى 600 حرف، مرتب زمنيًا: ماذا حدث ومتى وأين وما الأدلة المتاحة؛ لا تنسخ كلام المستخدم العامي ولا أوامره)، " +
  "title (عنوان قصير)، charge (الاشتباه)، suspectName (الاسم فقط إذا كتبه المستخدم حرفيًا، وإلا اتركه فارغًا)، suspectDescription، incidentTime، reportTime، location، victim، witnesses، evidence، actionsTaken. " +
  "اترك أي مفتاح غير مذكور في البلاغ نصًا فارغًا. لا تخترع أسماء أو صورًا أو بصمات أو أدلة أو أوقاتًا. ميّز ما رواه الشهود عن النتائج المؤكدة.";

export function parseCaseExtraction(answer) {
  try {
    const parsed = JSON.parse(String(answer || "").match(/\{[\s\S]*\}/)?.[0] || "null");
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

export function formatCasePreview(draft) {
  const lines = ["**معاينة قضية — لم تُحفظ بعد**", "**العنوان:** " + draft.title, "**المشتبه به:** " + draft.personName, "**الاشتباه:** " + draft.charge];
  for (const [key, labelText] of CASE_FIELD_LABELS) if (draft[key]) lines.push("**" + labelText + ":** " + clean(draft[key], 200));
  lines.push("**الملخص:** " + clean(draft.summary, 600));
  if (draft.summarySource === "fallback") lines.push("⚠️ ما قدرتش أجهز ملخص آلي موثوق؛ الملخص مبدئي والتفاصيل الكاملة في خانة التفاصيل.");
  lines.push("الحالة عند الحفظ: **مفتوحة**. اضغط «تأكيد وحفظ القضية» أو اكتب «نفذ»؛ مش هقول اتحفظت إلا بعد ما أقرأها من قاعدة البيانات.");
  return clean(lines.join("\n"), 1900);
}

export function formatCaseSaved(stored, existed = false) {
  return clean([
    (existed ? "ℹ️ القضية دي محفوظة بالفعل (نفس المسودة)، ما اتكررتش." : "✅ اتحفظت القضية في **مركز الملفات والقضايا** واتأكدت من ظهورها عند إعادة القراءة من قاعدة البيانات."),
    "**الرقم:** `" + stored.id + "`",
    "**الحالة:** " + (stored.status || "غير محددة"),
    "**العنوان:** " + (stored.title || "—"),
    "**المشتبه به:** " + (stored.personName || "—"),
    "**الملخص المحفوظ:** " + clean(stored.summary || "—", 500)
  ].join("\n"), 1900);
}

// ---------------------------------------------------------------------------
// Laws

export function isRuleIdTombstoned(data, id) {
  return Array.isArray(data?.deletedRuleIds) && data.deletedRuleIds.map(String).includes(String(id));
}

export function formatLawPreview(law) {
  return clean("**معاينة قانون — لم يُحفظ بعد**\n**الاسم:** " + law.title + "\n**النص:**\n" + clean(law.body, 1400) +
    "\n\nراجع النص. لو مطابق لطلبك اضغط «تأكيد وحفظ القانون»، ولو عايز تعديل ابعت طلبك من جديد بالتعديل المطلوب.", 1900);
}

export function formatLawSaved(stored, existed = false) {
  return clean((existed ? "ℹ️ القانون ده محفوظ بالفعل (نفس المسودة)، ما اتكررش." : "✅ اتحفظ القانون في **القوانين والأوامر** واتأكدت من ظهوره عند إعادة القراءة.") +
    "\n**الرقم:** `" + stored.id + "`\n**الاسم:** " + stored.title + "\nما اتبعتش لأي روم ديسكورد؛ النشر من صفحة القوانين لو محتاجه.", 1900);
}
