import crypto from "node:crypto";
import { requireSameOrigin } from "../lib/request-security.js";
import { forwardAuditEventsToDiscord } from "../lib/audit-log.js";
import { isWebsiteAdmin, requireActivePortalStaff } from "../lib/portal-admin.js";

function cookies(header = "") {
  const out = {};
  for (const part of header.split(";")) {
    const i = part.indexOf("=");
    if (i < 0) continue;
    const key = part.slice(0, i).trim();
    try { out[key] = decodeURIComponent(part.slice(i + 1).trim()); } catch {}
  }
  return out;
}

function readSession(req) {
  const secret = process.env.SESSION_SECRET;
  const raw = cookies(req.headers.cookie || "").swat_session;
  if (!secret || !raw || !raw.includes(".")) return null;

  const split = raw.lastIndexOf(".");
  const payload = raw.slice(0, split);
  const signature = raw.slice(split + 1);
  const expected = crypto.createHmac("sha256", secret).update(payload).digest();
  let received;
  try { received = Buffer.from(signature, "base64url"); } catch { return null; }
  if (received.length !== expected.length || !crypto.timingSafeEqual(received, expected)) return null;

  let user;
  try { user = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")); } catch { return null; }
  const isOwner = Boolean(process.env.DISCORD_OWNER_ID && user.id === process.env.DISCORD_OWNER_ID);
  if (!user.id || !user.username || !user.issuedAt ||
      Date.now() - user.issuedAt > 8 * 60 * 60 * 1000 ||
      user.issuedAt > Date.now() + 60_000 ||
      (!isOwner && user.roleId !== process.env.DISCORD_ROLE_ID)) return null;
  return { ...user, isOwner };
}

async function isActiveStaff(user) {
  if (user.isOwner) return true;
  const base = process.env.SUPABASE_URL?.replace(/\/+$/, "");
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!base || !key) return true; // Preserve compatibility if staff-profile storage is not configured.
  const query = new URLSearchParams({
    discord_user_id: `eq.${user.id}`,
    select: "is_active,is_banned",
    limit: "1"
  });
  try {
    const response = await fetch(`${base}/rest/v1/staff_profiles?${query}`, {
      headers: { apikey: key, Authorization: `Bearer ${key}` }
    });
    if (!response.ok) return false;
    const rows = await response.json();
    return Boolean(rows[0]) && rows[0].is_active !== false && !rows[0].is_banned;
  } catch {
    return false;
  }
}

async function logSupabaseFailure(operation, response) {
  let detail = "";
  try { detail = (await response.text()).slice(0, 1000); } catch {}
  console.error(`Supabase app_state ${operation} failed:`, response.status, detail);
}

async function readCurrentState(endpoint, serviceKey) {
  const response = await fetch(endpoint + "?id=eq.main&select=data,updated_at", {
    headers: { apikey: serviceKey, Authorization: "Bearer " + serviceKey }
  });
  if (!response.ok) return null;
  const rows = await response.json();
  return rows[0] || null;
}


const STATE_COLLECTION_LABELS = {
  people: "دليل الأفراد",
  cases: "القضايا",
  investigations: "التحقيقات",
  tasks: "المهام",
  operations: "العمليات",
  reports: "التقارير",
  announcements: "الإعلانات والاجتماعات",
  siteNotices: "التنبيهات والتعاميم الرسمية",
  rules: "القوانين والأوامر",
  dailyCommands: "الأوامر اليومية"
};
function stateItemId(item,index) {
  const value=item?.id??item?.uuid??item?.reference??item?.ref??item?.code??item?.slug??item?.number;
  return value===undefined||value===null||value===""?"row-"+index:String(value).slice(0,180);
}
function stateItemLabel(item,id) {
  for(const key of ["title","name","displayName","fullName","subject","code","number","plate","caseNumber","reportName"]) {
    const value=item?.[key];
    if(typeof value==="string"&&value.trim())return value.trim().slice(0,120);
    if(typeof value==="number")return String(value);
  }
  return "عنصر "+String(id).slice(0,40);
}
function buildStateAuditEvents(beforeData,afterData,user) {
  const events=[];
  const collectionKeys=Object.keys(STATE_COLLECTION_LABELS);
  for(const collection of collectionKeys) {
    const before=Array.isArray(beforeData?.[collection])?beforeData[collection]:[];
    const after=Array.isArray(afterData?.[collection])?afterData[collection]:[];
    const beforeMap=new Map(before.map((item,index)=>[stateItemId(item,index),item]));
    const afterMap=new Map(after.map((item,index)=>[stateItemId(item,index),item]));
    const ids=new Set([...beforeMap.keys(),...afterMap.keys()]);
    for(const id of ids) {
      const oldItem=beforeMap.get(id),newItem=afterMap.get(id);
      if(oldItem&&newItem&&JSON.stringify(oldItem)===JSON.stringify(newItem))continue;
      const action=!oldItem?"create":!newItem?"delete":"update";
      const type=action==="create"?"إضافة":action==="delete"?"حذف":"تعديل";
      const label=stateItemLabel(newItem||oldItem,id);
      const collectionLabel=STATE_COLLECTION_LABELS[collection];
      const detail=action==="create"
        ?"إضافة «"+label+"» إلى "+collectionLabel
        :action==="delete"
          ?"حذف «"+label+"» من "+collectionLabel
          :"تعديل «"+label+"» في "+collectionLabel;
      events.push({
        actor_discord_id:user.id,
        actor_name:user.displayName||user.username||"Discord user",
        action,
        entity_type:"portal_"+collection,
        entity_id:id,
        details:{
          type,
          detail,
          ref:id,
          collection,
          collection_label:collectionLabel,
          target_name:label,
          before_summary:oldItem?stateItemLabel(oldItem,id):null,
          after_summary:newItem?stateItemLabel(newItem,id):null
        }
      });
    }
  }
  return events;
}
async function appendStateAuditEvents(supabaseUrl,serviceKey,events) {
  if(!events.length)return {count:0,ok:true};
  let count=0;
  for(let offset=0;offset<events.length;offset+=50){
    const batch=events.slice(offset,offset+50);
    const response=await fetch(supabaseUrl+"/rest/v1/audit_logs",{
      method:"POST",
      headers:{
        apikey:serviceKey,
        Authorization:"Bearer "+serviceKey,
        "Content-Type":"application/json",
        Prefer:"return=minimal"
      },
      body:JSON.stringify(batch)
    });
    if(!response.ok) {
      const detail=(await response.text()).slice(0,500);
      console.error("Automatic app-state audit write failed:",response.status,detail);
      return {count,ok:false};
    }
    count+=batch.length;
    await forwardAuditEventsToDiscord(batch);
  }
  return {count,ok:true};
}

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("Content-Type", "application/json; charset=utf-8");

  const user = readSession(req);
  if (!user) return res.status(401).json({ error: "Unauthorized" });
  if (!await isActiveStaff(user)) return res.status(403).json({ error: "الحساب غير نشط أو تعذّر التحقق منه." });

  if (req.method === "PUT" && !requireSameOrigin(req, res)) return;

  const supabaseUrl = process.env.SUPABASE_URL?.replace(/\/+$/, "");
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseUrl || !serviceKey) return res.status(503).json({ error: "قاعدة البيانات المشتركة غير مُعدّة بعد." });

  const endpoint = supabaseUrl + "/rest/v1/app_state";
  const headers = {
    apikey: serviceKey,
    Authorization: "Bearer " + serviceKey,
    "Content-Type": "application/json"
  };

  try {
    if (req.method === "GET") {
      const response = await fetch(endpoint + "?id=eq.main&select=data,updated_at,updated_by", {
        headers: { apikey: serviceKey, Authorization: "Bearer " + serviceKey }
      });
      if (!response.ok) {
        await logSupabaseFailure("read", response);
        return res.status(502).json({ error: "تعذّر قراءة البيانات المشتركة من قاعدة البيانات." });
      }
      const rows = await response.json();
      if (!rows.length) return res.status(200).json({ data: null, updated_at: null });
      return res.status(200).json(rows[0]);
    }

    if (req.method === "PUT") {
      const body = typeof req.body === "string"
        ? (() => { try { return JSON.parse(req.body); } catch { return {}; } })()
        : (req.body || {});
      const data = body.data;
      const expectedUpdatedAt = typeof body.expected_updated_at === "string" ? body.expected_updated_at : "";
      if (!data || typeof data !== "object" || Array.isArray(data)) {
        return res.status(400).json({ error: "A valid data object is required." });
      }
      if (!expectedUpdatedAt || !Number.isFinite(Date.parse(expectedUpdatedAt))) {
        return res.status(400).json({ error: "نسخة البيانات الحالية مطلوبة. حدّث الصفحة وحاول مرة أخرى." });
      }

      // The audit feed is append-only through /api/audit/log; clients cannot rewrite it
      // by submitting a stale copy of the whole shared-state document.
      const allowed = ["people", "cases", "investigations", "tasks", "operations", "reports", "announcements", "siteNotices", "rules", "dailyCommands", "deletedRuleIds"];
      const current = await readCurrentState(endpoint, serviceKey);
      if (!current) return res.status(503).json({ error: "سجل البيانات المشتركة غير متاح حاليًا. لم يُحفظ التعديل." });
      if (current.updated_at !== expectedUpdatedAt) {
        return res.status(409).json({
          error: "تغيّرت البيانات المشتركة من جلسة أخرى. حدّث الصفحة قبل الحفظ حتى لا تستبدل تعديلات عضو آخر. لم يُحفظ تعديلك.",
          current_updated_at: current.updated_at
        });
      }

      // Merge keys that older open browser tabs do not know about instead of
      // silently deleting newer collections such as cases or rule tombstones.
      const safeData = {};
      for (const key of allowed) {
        if (Array.isArray(data[key])) safeData[key] = data[key];
        else if (Array.isArray(current.data?.[key])) safeData[key] = current.data[key];
      }

      // Official site notices are a privileged collection. Publication status
      // is read from the server-side delivery ledger and is never persisted from
      // the browser as part of the notice's editable content.
      if (Object.prototype.hasOwnProperty.call(data, "siteNotices")) {
        if (!Array.isArray(data.siteNotices)) {
          return res.status(400).json({ error: "The official notices collection must be an array." });
        }
        if (data.siteNotices.length > 500) {
          return res.status(400).json({ error: "The official notices archive has reached its safe record limit." });
        }
        const normalizeNotice = notice => ({
          id: String(notice?.id || ""),
          title: String(notice?.title || "").trim(),
          description: String(notice?.description || "").trim(),
          owner: String(notice?.owner || "").trim().slice(0, 120),
          createdByDiscordId: notice?.createdByDiscordId ? String(notice.createdByDiscordId) : null,
          createdAt: String(notice?.createdAt || "")
        });
        const incomingNotices = data.siteNotices.map(normalizeNotice);
        const ids = new Set();
        for (const notice of incomingNotices) {
          if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(notice.id) ||
              ids.has(notice.id) || !notice.title || notice.title.length > 256 ||
              !notice.description || notice.description.length > 4000 ||
              !notice.createdAt || !Number.isFinite(Date.parse(notice.createdAt)) ||
              (notice.createdByDiscordId && !/^\d{15,22}$/.test(notice.createdByDiscordId))) {
            return res.status(400).json({ error: "An official notice contains an invalid ID, title, description, owner, or creation timestamp." });
          }
          ids.add(notice.id);
        }
        const previousNotices = Array.isArray(current.data?.siteNotices) ? current.data.siteNotices.map(normalizeNotice) : [];
        const changedNotices = JSON.stringify(previousNotices) !== JSON.stringify(incomingNotices);
        if (changedNotices) {
          let canManageNotices = Boolean(user.isOwner);
          try {
            if (!canManageNotices) {
              canManageNotices = await isWebsiteAdmin(user);
              if (canManageNotices) await requireActivePortalStaff(user);
            }
          } catch (error) {
            return res.status(error.status || 503).json({
              error: error.message || "Could not verify official notice management access."
            });
          }
          if (!canManageNotices) {
            return res.status(403).json({ error: "Only the portal owner or Website Admin may manage official notices." });
          }
        }
        safeData.siteNotices = incomingNotices;
      }



      // A deleted rule ID remains tombstoned so stale tabs cannot resurrect it.
      const incomingDeleted = Array.isArray(data.deletedRuleIds) ? data.deletedRuleIds : [];
      const currentDeleted = Array.isArray(current.data?.deletedRuleIds) ? current.data.deletedRuleIds : [];
      const deletedRuleIds = [...new Set([...currentDeleted, ...incomingDeleted]
        .filter(value => typeof value === "string" && value.trim())
        .map(value => value.trim()))].slice(-5000);
      safeData.deletedRuleIds = deletedRuleIds;
      if (Array.isArray(safeData.rules) && deletedRuleIds.length) {
        const deleted = new Set(deletedRuleIds);
        safeData.rules = safeData.rules.filter(rule => !deleted.has(String(rule?.id || "")));
      }

      // Laws, circulars and daily commands are an official library: only the
      // owner or Website Admin may change them, enforced here and not only by
      // hiding buttons. The comparison is normalized so a member's tab that
      // merely re-serialises the same rules can still save other collections.
      const normalizeRule = rule => Array.isArray(rule)
        ? { id: String(rule[0] || ""), title: String(rule[1] || ""), description: String(rule[2] || ""), body: "", type: "notice" }
        : { id: String(rule?.id || ""), title: String(rule?.title || ""), description: String(rule?.description || ""), body: String(rule?.body || ""), type: String(rule?.type || "notice") };
      const normalizeCommand = command => String(typeof command === "string" ? command : command?.text || "");
      // Each snapshot is filtered by its own tombstones, so a new tombstone
      // always shows up as a library change instead of being masked.
      const currentDeletedSet = new Set(currentDeleted
        .filter(value => typeof value === "string" && value.trim())
        .map(value => value.trim()));
      const libraryOf = (source, tombstones) => JSON.stringify({
        rules: (Array.isArray(source?.rules) ? source.rules : [])
          .map(normalizeRule)
          .filter(rule => !tombstones.has(rule.id))
          .sort((a, b) => a.id.localeCompare(b.id)),
        dailyCommands: (Array.isArray(source?.dailyCommands) ? source.dailyCommands : []).map(normalizeCommand)
      });
      const addedTombstone = deletedRuleIds.some(id => !currentDeletedSet.has(id));
      const libraryChanged = addedTombstone ||
        libraryOf(current.data, currentDeletedSet) !== libraryOf(safeData, new Set(deletedRuleIds));
      if (libraryChanged) {
        let canManageLibrary = Boolean(user.isOwner);
        try {
          if (!canManageLibrary) {
            canManageLibrary = await isWebsiteAdmin(user);
            if (canManageLibrary) await requireActivePortalStaff(user);
          }
        } catch (error) {
          return res.status(error.status || 503).json({
            error: error.message || "تعذر التحقق من صلاحية إدارة القوانين والأوامر. لم يُحفظ أي تعديل."
          });
        }
        if (!canManageLibrary) {
          return res.status(403).json({
            error: "إضافة أو تعديل أو حذف القوانين والتعاميم وأوامر اليوم متاحة لمالك الموقع وWebsite Admin فقط. لم يُحفظ أي تعديل.",
            code: "rules_admin_required"
          });
        }
      }

      // Preserve the legacy audit history without accepting client-supplied replacements.
      if (Array.isArray(current.data?.audit)) safeData.audit = current.data.audit;

      const filter = new URLSearchParams({
        id: "eq.main",
        updated_at: `eq.${expectedUpdatedAt}`
      });
      const nextUpdatedAt = new Date(Math.max(Date.now(), Date.parse(expectedUpdatedAt) + 1)).toISOString();
      const response = await fetch(endpoint + "?" + filter.toString(), {
        method: "PATCH",
        headers: { ...headers, Prefer: "return=representation" },
        body: JSON.stringify({
          data: safeData,
          updated_at: nextUpdatedAt,
          updated_by: user.displayName || user.username
        })
      });
      if (!response.ok) {
        await logSupabaseFailure("write", response);
        return res.status(502).json({ error: "تعذّر حفظ البيانات في قاعدة البيانات المشتركة. لم يُحفظ التعديل؛ حاول مرة أخرى بعد قليل." });
      }
      const rows = await response.json();
      if (!rows.length) {
        const latest = await readCurrentState(endpoint, serviceKey);
        return res.status(409).json({
          error: "تغيّرت البيانات المشتركة من جلسة أخرى. حدّث الصفحة قبل الحفظ حتى لا تستبدل تعديلات عضو آخر. لم يُحفظ تعديلك.",
          current_updated_at: latest?.updated_at || null
        });
      }
      const auditEvents=buildStateAuditEvents(current.data,safeData,user);
      const auditResult=await appendStateAuditEvents(supabaseUrl,serviceKey,auditEvents);
      return res.status(200).json({
        ok: true,
        updated_by: user.displayName || user.username,
        updated_at: rows[0].updated_at,
        audit_logged_count:auditResult.count,
        audit_log_ok:auditResult.ok
      });
    }

    res.setHeader("Allow", "GET, PUT");
    return res.status(405).json({ error: "Method not allowed" });
  } catch (error) {
    console.error("Supabase app_state request failed:", error?.message || "Unknown error");
    return res.status(500).json({ error: "فشل طلب قاعدة البيانات المشتركة. لم يُحفظ التعديل." });
  }
}
