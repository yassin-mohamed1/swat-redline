import crypto from "node:crypto";
import { requireSameOrigin } from "../lib/request-security.js";
import { discordApiRequest } from "../lib/discord-rest.js";
import { forwardAuditToDiscord } from "../lib/audit-log.js";
import { isWebsiteAdmin } from "../lib/portal-admin.js";
import { deliverPendingAdminAlerts, queueAdminAlert } from "../lib/admin-alerts.js";
import { resignationIdPattern } from "../lib/resignation-publication.js";

const WARNING_LEVELS = [1, 2];
const RESIGNATION_PRESERVED_ROLE_IDS = Object.freeze(["1561666360717606993", "1569390325364162650"]);
export const config = { api: { bodyParser: { sizeLimit: "5mb" } } };

function cookies(header = "") {
  const out = {};
  for (const part of header.split(";")) {
    const i = part.indexOf("=");
    if (i < 0) continue;
    try { out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim()); } catch {}
  }
  return out;
}
function readSession(req) {
  const secret = process.env.SESSION_SECRET, raw = cookies(req.headers.cookie || "").swat_session;
  if (!secret || !raw || !raw.includes(".")) return null;
  const i = raw.lastIndexOf("."), payload = raw.slice(0, i), signature = raw.slice(i + 1);
  const expected = crypto.createHmac("sha256", secret).update(payload).digest();
  let received;
  try { received = Buffer.from(signature, "base64url"); } catch { return null; }
  if (received.length !== expected.length || !crypto.timingSafeEqual(received, expected)) return null;
  let user;
  try { user = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")); } catch { return null; }
  const isOwner = Boolean(process.env.DISCORD_OWNER_ID && user.id === process.env.DISCORD_OWNER_ID);
  if (!user.id || !user.username || !user.issuedAt ||
      Date.now() - user.issuedAt > 8 * 60 * 60 * 1000 || user.issuedAt > Date.now() + 60000 ||
      (!isOwner && user.roleId !== process.env.DISCORD_ROLE_ID)) return null;
  return { id: user.id, username: user.username, displayName: user.displayName || user.username, isOwner };
}
function json(res, status, body) { return res.status(status).json(body); }
function getConfig() {
  const base = process.env.SUPABASE_URL?.replace(/\/+$/, "");
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const token = process.env.DISCORD_BOT_TOKEN;
  const guildId = process.env.DISCORD_GUILD_ID;
  const channelId = process.env.DISCORD_WARNINGS_CHANNEL_ID;
  const adminAlertsChannelId = process.env.DISCORD_ADMIN_ALERTS_CHANNEL_ID;
  const managerRoleId = process.env.DISCORD_WARNING_MANAGER_ROLE_ID;
  const botRoleId = process.env.DISCORD_BOT_ROLE_ID;
  const notificationRoleId = process.env.DISCORD_NOTIFICATION_ROLE_ID;
  const swatRoleId = process.env.DISCORD_ROLE_ID;
  const warningRoles = {
    1: process.env.DISCORD_WARNING_ROLE_1_ID,
    2: process.env.DISCORD_WARNING_ROLE_2_ID
  };
  if (!base || !key || !token || !guildId || !channelId || !managerRoleId ||
      !/^\d{15,22}$/.test(String(swatRoleId || "")) ||
      WARNING_LEVELS.some(level => !/^\d{15,22}$/.test(String(warningRoles[level] || "")))) {
    return { error: "لم يتم إعداد نظام التحذيرات بالكامل." };
  }
  if (!/^\d{17,20}$/.test(String(notificationRoleId || ""))) {
    return { error: "تعذر تحديد رتبة SWAT الخاصة بمنشن الإعلانات. راجع إعداد DISCORD_NOTIFICATION_ROLE_ID." };
  }
  return { base, key, token, guildId, channelId, adminAlertsChannelId, managerRoleId, botRoleId, notificationRoleId, warningRoles, swatRoleId };
}
async function db(cfg, path, init = {}) {
  return fetch(cfg.base + "/rest/v1/" + path, { ...init, headers: {
    apikey: cfg.key, Authorization: "Bearer " + cfg.key, "Content-Type": "application/json",
    ...(init.headers || {})
  }});
}
async function memberPrivateNotificationsEnabled(cfg, discordUserId) {
  const query = new URLSearchParams({
    discord_user_id: "eq." + String(discordUserId),
    select: "notifications_enabled",
    limit: "1"
  });
  const response = await db(cfg, "staff_profiles?" + query.toString());
  if (!response.ok) {
    console.error("Warning DM preference lookup failed:", response.status, (await response.text()).slice(0, 250));
    throw Object.assign(new Error("تعذّر التحقق من إعداد استقبال الرسائل الخاصة للعضو."), { status: 503 });
  }
  const rows = await response.json();
  // A member without a portal profile has not opted out; existing profiles default to enabled.
  return !rows.length || rows[0].notifications_enabled !== false;
}
async function rpc(cfg, name, body) {
  const r = await db(cfg, "rpc/" + name, { method: "POST", body: JSON.stringify(body) });
  if (!r.ok) {
    const detail = (await r.text()).slice(0, 500);
    const error = new Error("فشل تنفيذ عملية قاعدة البيانات.");
    error.detail = detail;
    throw error;
  }
  return r.json();
}
async function discord(cfg, path, init = {}) {
  return discordApiRequest(cfg.token,path,init,{maxRetries:3,maxRetryWaitMs:8000});
}
function decodeMessageCardImage(value) {
  const imageData = String(value || "");
  const comma = imageData.indexOf(",");
  const header = comma > 0 ? imageData.slice(0, comma).toLowerCase() : "";
  const encoded = comma > 0 ? imageData.slice(comma + 1) : "";
  if (header !== "data:image/png;base64" || !encoded || encoded.length > 4200000 ||
      !/^[A-Za-z0-9+/]+={0,2}$/.test(encoded)) {
    throw Object.assign(new Error("صورة الرسالة غير صالحة أو أكبر من الحد المسموح."), { status: 413 });
  }
  const bytes = Buffer.from(encoded, "base64");
  if (bytes.length < 24 || bytes.length > 3100000 || bytes.subarray(0, 8).toString("hex") !== "89504e470d0a1a0a" ||
      bytes.readUInt32BE(16) !== 1672 || bytes.readUInt32BE(20) !== 941) {
    throw Object.assign(new Error("يجب أن تكون صورة الرسالة PNG بالمقاس الصحيح 1672 × 941."), { status: 413 });
  }
  return bytes;
}
function disciplinaryCardFilename(cardType) {
  if (cardType === "warning1") return "redline-warning-1.png";
  if (cardType === "warning2") return "redline-warning-2.png";
  return "redline-fired.png";
}
function disciplinaryMessageBody(payload, cardImageBytes, cardType) {
  if (!cardImageBytes) return JSON.stringify(payload);
  const filename = disciplinaryCardFilename(cardType);
  const messagePayload = {
    ...payload,
    embeds: (payload.embeds || []).map(embed => ({
      ...embed,
      thumbnail: undefined,
      image: { url: "attachment://" + filename }
    }))
  };
  const form = new FormData();
  form.append("payload_json", JSON.stringify(messagePayload));
  form.append("files[0]", new Blob([cardImageBytes], { type: "image/png" }), filename);
  return form;
}
function discordName(member) {
  return member.nick || member.user?.global_name || member.user?.username || "Discord user";
}
function discordAvatarUrl(member, guildId) {
  const user = member?.user || {};
  const userId = String(user.id || "");
  const guildHash = member?.avatar;
  const userHash = user.avatar;
  const validHash = value => typeof value === "string" && /^[a-zA-Z0-9_]+$/.test(value);
  if (validHash(guildHash) && /^\d{15,22}$/.test(userId)) {
    const ext = guildHash.startsWith("a_") ? "gif" : "png";
    return "https://cdn.discordapp.com/guilds/" + guildId + "/users/" + userId + "/avatars/" + guildHash + "." + ext + "?size=256";
  }
  if (validHash(userHash) && /^\d{15,22}$/.test(userId)) {
    const ext = userHash.startsWith("a_") ? "gif" : "png";
    return "https://cdn.discordapp.com/avatars/" + userId + "/" + userHash + "." + ext + "?size=256";
  }
  if (/^\d{15,22}$/.test(userId)) {
    const defaultIndex = Number((BigInt(userId) >> 22n) % 6n);
    return "https://cdn.discordapp.com/embed/avatars/" + defaultIndex + ".png";
  }
  return null;
}
async function requireActiveStaff(cfg, user) {
  if (user.isOwner) return;
  const q = new URLSearchParams({ discord_user_id: "eq." + user.id, select: "is_active,is_banned", limit: "1" });
  const profile = await db(cfg, "staff_profiles?" + q);
  if (!profile.ok) throw Object.assign(new Error("تعذّر التحقق من حساب الموظف."), { status: 503 });
  const rows = await profile.json();
  if (!rows[0] || rows[0].is_active === false || rows[0].is_banned) {
    throw Object.assign(new Error("يجب أن يكون حساب الموظف نشطًا."), { status: 403 });
  }
}
async function requireManager(cfg, user) {
  await requireActiveStaff(cfg, user);
  if (user.isOwner || await isWebsiteAdmin(user)) return;
  throw Object.assign(new Error("يجب امتلاك رتبة Website Admin لإدارة التحذيرات."), { status: 403 });
}
async function prepareResignationRoleRemoval(cfg, targetId) {
  if (targetId === process.env.DISCORD_OWNER_ID) throw Object.assign(new Error("لا يمكن اعتماد استقالة مالك السيرفر."), { status: 403 });
  const [member, guild] = await Promise.all([discord(cfg, "/guilds/" + cfg.guildId + "/members/" + targetId), loadGuildRoleData(cfg)]);
  const keep = new Set(RESIGNATION_PRESERVED_ROLE_IDS), roles = [...new Set(member.roles || [])];
  if (RESIGNATION_PRESERVED_ROLE_IDS.some(id => !guild.byId.has(id))) throw Object.assign(new Error("رتب Activated وFamily غير موجودة."), { status: 409 });
  const blocked = roles.filter(id => !keep.has(id)).map(id => guild.byId.get(id)).some(role => !role || role.managed || role.position >= guild.botTop.position);
  if (blocked) throw Object.assign(new Error("رتبة البوت لا تسمح بإزالة كل رتب العضو."), { status: 409 });
  return { originalRoles: roles, preservedRoles: roles.filter(id => keep.has(id)), removedRoleCount: roles.filter(id => !keep.has(id)).length };
}
async function applyResignationRoleRemoval(cfg, id, plan) {
  await discord(cfg, "/guilds/" + cfg.guildId + "/members/" + id, { method: "PATCH", body: JSON.stringify({ roles: plan.preservedRoles }) });
  const member = await discord(cfg, "/guilds/" + cfg.guildId + "/members/" + id);
  if ((member.roles || []).some(role => !RESIGNATION_PRESERVED_ROLE_IDS.includes(role))) throw Object.assign(new Error("Discord لم يؤكد إزالة كل الرتب."), { status: 502 });
  return { removedRoleCount: plan.removedRoleCount, preservedRoleIds: RESIGNATION_PRESERVED_ROLE_IDS, remainingRoleIds: member.roles || [] };
}
async function attentionAlertsApi(req, res, user) {
  if (req.method !== "GET" && req.method !== "POST") {
    res.setHeader("Allow", "GET, POST");
    return json(res, 405, { error: "طريقة الطلب غير مسموح بها." });
  }
  if (req.method === "POST" && !requireSameOrigin(req, res)) return;
  const base = process.env.SUPABASE_URL?.replace(/\/+$/, "");
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const guildId = String(process.env.DISCORD_GUILD_ID || "");
  if (!base || !key || !/^\d{15,22}$/.test(guildId)) {
    return json(res, 503, { error: "إعدادات قاعدة البيانات أو السيرفر غير مكتملة." });
  }
  const cfg = { base, key };
  try {
    if (req.method === "POST") {
      if (!requireSameOrigin(req, res)) return;
      const input = typeof req.body === "string" ? (() => { try { return JSON.parse(req.body); } catch { return {}; } })() : (req.body || {});
      if (input.action === "submit_resignation_request") {
        await requireActiveStaff(cfg, user);
        return await submitResignationRequest(cfg, user, input, res);
      }
      await requireManager(cfg, user);
      if (input.action === "review_resignation_request") return await reviewResignationRequest(cfg, user, input, res);
    } else await requireManager(cfg, user);
    if (req.method === "GET") {
      const query = new URLSearchParams({
        guild_id: `eq.${guildId}`,
        status: "eq.active",
        select: "id,discord_user_id,member_name,original_channel_id,original_channel_name,alert_channel_id,alert_channel_name,started_by_discord_id,started_by_name,started_at,stop_requested_at,stop_requested_by_name",
        order: "started_at.asc",
        limit: "100"
      });
      const response = await db(cfg, `attention_alerts?${query}`);
      if (!response.ok) throw Object.assign(new Error("تعذر تحميل التنبيهات النشطة."), { status: response.status });
      return json(res, 200, { alerts: await response.json() });
    }

    const body = typeof req.body === "string" ? (() => { try { return JSON.parse(req.body); } catch { return {}; } })() : (req.body || {});
    const alertId = String(body.alert_id || "");
    if (body.action !== "stop" || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(alertId)) {
      return json(res, 400, { error: "طلب إيقاف التنبيه غير صالح." });
    }
    const query = new URLSearchParams({
      id: `eq.${alertId}`,
      guild_id: `eq.${guildId}`,
      status: "eq.active",
      stop_requested_at: "is.null",
      select: "id,discord_user_id,member_name,started_at,stop_requested_at"
    });
    const stopped = await db(cfg, `attention_alerts?${query}`, {
      method: "PATCH",
      headers: { Prefer: "return=representation" },
      body: JSON.stringify({
        stop_requested_at: new Date().toISOString(),
        stop_requested_by_discord_id: user.id,
        stop_requested_by_name: user.displayName
      })
    });
    if (!stopped.ok) throw Object.assign(new Error("تعذر إرسال طلب إيقاف التنبيه."), { status: stopped.status });
    const stoppedRows = await stopped.json();
    if (stoppedRows.length) return json(res, 200, { alert: stoppedRows[0], stop_requested: true });

    const currentQuery = new URLSearchParams({
      id: `eq.${alertId}`,
      guild_id: `eq.${guildId}`,
      select: "id,status,stop_requested_at",
      limit: "1"
    });
    const currentResponse = await db(cfg, `attention_alerts?${currentQuery}`);
    if (!currentResponse.ok) throw Object.assign(new Error("تعذر التحقق من حالة التنبيه."), { status: currentResponse.status });
    const current = await currentResponse.json();
    if (!current[0]) return json(res, 404, { error: "التنبيه غير موجود." });
    if (current[0].status !== "active") return json(res, 200, { alert: current[0], stop_requested: false, already_stopped: true });
    return json(res, 200, { alert: current[0], stop_requested: false, already_requested: true });
  } catch (error) {
    console.error("Attention alert API failed:", error?.status || error?.message || "unknown");
    return json(res, Number(error?.status) === 404 ? 404 : Number(error?.status) === 401 || Number(error?.status) === 403 ? Number(error.status) : 502, { error: error?.message || "تعذر إكمال طلب تنبيه الانتباه." });
  }
}
function unionPermissions(roleList) {
  return roleList.reduce((value, role) => value | BigInt(role?.permissions || "0"), 0n);
}
function channelPermissions(base, overwrites, memberId, memberRoles) {
  const administrator = (base & (1n << 3n)) !== 0n;
  if (administrator) return (1n << 60n) - 1n;
  let value = base;
  const everyone = overwrites.find(item => item.type === 0 && item.id === memberRoles.guildId);
  if (everyone) value = (value & ~BigInt(everyone.deny || "0")) | BigInt(everyone.allow || "0");
  const roleOverwrites = overwrites.filter(item => item.type === 0 && memberRoles.ids.includes(item.id));
  const deny = roleOverwrites.reduce((sum, item) => sum | BigInt(item.deny || "0"), 0n);
  const allow = roleOverwrites.reduce((sum, item) => sum | BigInt(item.allow || "0"), 0n);
  value = (value & ~deny) | allow;
  const memberOverwrite = overwrites.find(item => item.type === 1 && item.id === memberId);
  if (memberOverwrite) value = (value & ~BigInt(memberOverwrite.deny || "0")) | BigInt(memberOverwrite.allow || "0");
  return value;
}
async function warningDiagnostics(cfg, user) {
  await requireActiveStaff(cfg, user);
  const [roles, accountMember, botUser] = await Promise.all([
    discord(cfg, "/guilds/" + cfg.guildId + "/roles"),
    discord(cfg, "/guilds/" + cfg.guildId + "/members/" + user.id),
    discord(cfg, "/users/@me")
  ]);
  const botMember = await discord(cfg, "/guilds/" + cfg.guildId + "/members/" + botUser.id);
  const byId = new Map(roles.map(role => [role.id, role]));
  const memberRoles = (accountMember.roles || []).map(id => byId.get(id)).filter(Boolean);
  const botRoles = (botMember.roles || []).map(id => byId.get(id)).filter(Boolean);
  const botTop = botRoles.reduce((top, role) => !top || role.position > top.position ? role : top, null);
  const managerRole = byId.get(cfg.managerRoleId);
  const botRole = cfg.botRoleId ? byId.get(cfg.botRoleId) : null;
  const warningRoles = Object.entries(cfg.warningRoles).map(([level,id]) => {
    const role = byId.get(id);
    return { level: Number(level), id, exists: Boolean(role), name: role?.name || null,
      position: role?.position ?? null, manageableByBot: Boolean(role && !role.managed && botTop && role.position < botTop.position) };
  });
  const guildBase = unionPermissions(roles.filter(role => role.id === cfg.guildId || (botMember.roles || []).includes(role.id)));
  const botPerms = channelPermissions(guildBase, [], botUser.id, { guildId: cfg.guildId, ids: botMember.roles || [] });
  let channel = null, channelError = null, channelPerms = 0n;
  try {
    channel = await discord(cfg, "/channels/" + cfg.channelId);
    channelPerms = channelPermissions(guildBase, channel.permission_overwrites || [], botUser.id,
      { guildId: cfg.guildId, ids: botMember.roles || [] });
  } catch (error) {
    channelError = error.code || error.message || "channel_unavailable";
  }
  const bit = (flag) => (channelPerms & (1n << BigInt(flag))) !== 0n;
  return {
    account: { id: user.id, isConfiguredOwner: user.isOwner,
      assignedRoles: memberRoles.map(role => ({ id: role.id, name: role.name })) },
    managerAuthorization: { requiredRoleId: cfg.managerRoleId,
      roleExists: Boolean(managerRole), roleName: managerRole?.name || null,
      accountHasRole: (accountMember.roles || []).includes(cfg.managerRoleId) },
    bot: { id: botUser.id, username: botUser.username,
      configuredRoleId: cfg.botRoleId || null,
      configuredRoleExists: Boolean(botRole),
      configuredRoleAssigned: Boolean(cfg.botRoleId && (botMember.roles || []).includes(cfg.botRoleId)),
      configuredRoleName: botRole?.name || null, configuredRolePosition: botRole?.position ?? null,
      topRoleId: botTop?.id || null, topRoleName: botTop?.name || null,
      topRolePosition: botTop?.position ?? null,
      hasManageRoles: (botPerms & (1n << 28n)) !== 0n || (botPerms & (1n << 3n)) !== 0n },
    warningRoles,
    announcements: { channelId: cfg.channelId, channelName: channel?.name || null,
      channelAccessible: Boolean(channel), channelError,
      canViewChannel: bit(10), canSendMessages: bit(11), canEmbedLinks: bit(14) }
  };
}

function riyadhDateKey(value) {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Riyadh", year: "numeric", month: "2-digit", day: "2-digit"
  }).formatToParts(value instanceof Date ? value : new Date(value));
  const get = type => parts.find(part => part.type === type)?.value || "";
  return get("year") + "-" + get("month") + "-" + get("day");
}
function dateOrdinal(value) {
  const match = String(value || "").slice(0, 10).match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return null;
  return Math.floor(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])) / 86400000);
}
async function attendanceRows(cfg, offset, discordUserIds = null) {
  const query = new URLSearchParams({
    select: "discord_user_id,attendance_date,first_seen_at,created_at",
    order: "attendance_date.desc,first_seen_at.desc",
    limit: "1000",
    offset: String(offset)
  });
  if (Array.isArray(discordUserIds) && discordUserIds.length) {
    query.set("discord_user_id", "in.(" + discordUserIds.map(id => '"' + String(id) + '"').join(",") + ")");
  }
  const response = await db(cfg, "attendance_records?" + query.toString());
  if (!response.ok) throw new Error("تعذّر تحميل سجل البصمات.");
  return response.json();
}
async function attendanceDayOverrides(cfg, discordUserIds) {
  if (!Array.isArray(discordUserIds) || !discordUserIds.length) return [];
  const query = new URLSearchParams({
    discord_user_id: "in.(" + discordUserIds.map(id => '"' + String(id) + '"').join(",") + ")",
    select: "discord_user_id,attendance_date,status,updated_at,actor_discord_id,actor_name",
    order: "attendance_date.desc,updated_at.desc",
    limit: "10000"
  });
  const response = await db(cfg, "attendance_day_overrides?" + query.toString());
  if (!response.ok) throw new Error("تعذّر تحميل تعديلات أيام البصمة.");
  return response.json();
}
async function attendanceAbsenceCountOverrides(cfg, discordUserIds) {
  if (!Array.isArray(discordUserIds) || !discordUserIds.length) return [];
  const query = new URLSearchParams({
    discord_user_id: "in.(" + discordUserIds.map(id => '"' + String(id) + '"').join(",") + ")",
    select: "discord_user_id,absence_days,effective_date,bypass_disciplinary_cooldown,updated_at",
    limit: "1000"
  });
  const response = await db(cfg, "attendance_absence_count_overrides?" + query.toString());
  if (!response.ok) throw new Error("تعذّر تحميل تعديلات عداد الغياب.");
  return response.json();
}
async function mapConcurrent(items, limit, worker) {
  const results = new Array(items.length);
  let next = 0;
  const workers = Array.from({ length: Math.min(Math.max(1, limit), items.length) }, async () => {
    while (true) {
      const index = next++;
      if (index >= items.length) return;
      results[index] = await worker(items[index], index);
    }
  });
  await Promise.all(workers);
  return results;
}
async function getGuildMemberOrNull(cfg, discordUserId) {
  try {
    return await discord(cfg, "/guilds/" + encodeURIComponent(cfg.guildId) + "/members/" + encodeURIComponent(discordUserId));
  } catch (error) {
    if (Number(error?.status) === 404) return null;
    throw error;
  }
}
async function listAttendanceDashboard(cfg) {
  const staffQuery = new URLSearchParams({
    select: "discord_user_id,display_name,username,avatar_url,is_active,is_banned,created_at,attendance_restarted_at",
    is_banned: "eq.false", order: "display_name.asc", limit: "1000"
  });
  const subjectQuery = new URLSearchParams({
    select: "discord_user_id,warning_level,status,last_reason,last_action_at,warning_expires_at", limit: "1000"
  });
  const attendanceStateQuery = new URLSearchParams({
    channel_id: "eq." + (process.env.ATTENDANCE_CHANNEL_ID || "1569735227146768434"),
    select: "initialized_at", limit: "1"
  });
  const swatAssignmentQuery = new URLSearchParams({
    department: "eq.swat", status: "eq.assigned",
    select: "discord_user_id,created_at", limit: "1000"
  });
  const manualOverrideQuery = new URLSearchParams({
    status: "eq.completed",
    or: "(details.like.*ATTENDANCE_POLICY_ACTION*,details.like.*عداد الغياب بعد الإجراء:*,details.like.*زر المرحلة التالية في سجل البصمة اليومية*,details.like.*الإجراء صادر من نظام البصمة اليومية في S.W.A.T. REDLINE*,details.like.*تم تفعيل هذه المرحلة يدويًا من لوحة البصمة*)",
    select: "discord_user_id,warning_level,completed_at,details",
    order: "completed_at.desc",
    limit: "2000"
  });
  const [staffResponse, subjectResponse, stateResponse, exemptionResponse, leaveResponse, manualOverrideResponse, swatAssignmentResponse, absenceCountOverrideResponse] = await Promise.all([
    db(cfg, "staff_profiles?" + staffQuery.toString()),
    db(cfg, "disciplinary_subjects?" + subjectQuery.toString()),
    db(cfg, "attendance_sync_state?" + attendanceStateQuery.toString()),
    db(cfg, "attendance_exemptions?select=discord_user_id,enabled,reason,updated_at&limit=1000"),
    db(cfg, "attendance_leave_requests?status=eq.approved&select=discord_user_id,start_date,end_date,cutoff_date&order=end_date.desc&limit=2000"),
    db(cfg, "disciplinary_actions?" + manualOverrideQuery.toString()),
    db(cfg, "staff_department_assignments?" + swatAssignmentQuery.toString()),
    db(cfg, "attendance_absence_count_overrides?select=discord_user_id,absence_days,effective_date,bypass_disciplinary_cooldown,updated_at&limit=1000")
  ]);
  if (!staffResponse.ok || !subjectResponse.ok || !stateResponse.ok ||
      !exemptionResponse.ok || !leaveResponse.ok || !manualOverrideResponse.ok || !swatAssignmentResponse.ok || !absenceCountOverrideResponse.ok) {
    throw new Error("تعذّر تحميل الأعضاء أو حالات التحذيرات أو إعدادات واستثناءات البصمة.");
  }
  const allStaff = await staffResponse.json();
  const subjects = await subjectResponse.json();
  const stateRows = await stateResponse.json();
  const exemptionRows = await exemptionResponse.json();
  const approvedLeaveRows = await leaveResponse.json();
  const manualOverrideRows = await manualOverrideResponse.json();
  const swatAssignmentRows = await swatAssignmentResponse.json();
  const absenceCountOverrideRows = await absenceCountOverrideResponse.json();
  const subjectById = new Map(subjects.map(subject => [String(subject.discord_user_id), subject]));
  const exemptionById = new Map(exemptionRows.map(row => [String(row.discord_user_id), row]));
  const attendanceActionById = new Map();
  for (const action of manualOverrideRows) {
    const id = String(action.discord_user_id || "");
    const details = String(action.details || "");
    const isAttendanceAction = details.includes("ATTENDANCE_POLICY_ACTION") ||
      details.includes("عداد الغياب بعد الإجراء:") ||
      details.includes("زر المرحلة التالية في سجل البصمة اليومية") ||
      details.includes("الإجراء صادر من نظام البصمة اليومية في S.W.A.T. REDLINE") ||
      details.includes("تم تفعيل هذه المرحلة يدويًا من لوحة البصمة");
    if (id && isAttendanceAction && !attendanceActionById.has(id)) attendanceActionById.set(id, action);
  }
  const absenceCountOverrideById = new Map(absenceCountOverrideRows.map(row => [String(row.discord_user_id), row]));
  const swatAssignmentById = new Map(swatAssignmentRows.map(row => [String(row.discord_user_id), row]));
  const leavesById = new Map();
  for (const leave of approvedLeaveRows) {
    const id = String(leave.discord_user_id || "");
    if (!id) continue;
    if (!leavesById.has(id)) leavesById.set(id, []);
    leavesById.get(id).push(leave);
  }
  const attendanceStartedAt = stateRows[0]?.initialized_at || new Date().toISOString();
  const candidates = allStaff.filter(profile => profile.is_banned !== true &&
    (profile.is_active === true || subjectById.get(String(profile.discord_user_id))?.status === "dismissed"));
  const targetIds = new Set(candidates.filter(profile => profile.is_active === true).map(profile => String(profile.discord_user_id)));
  const liveMembersById = new Map();
  let memberCursor = null, memberPage = 0, membersExhausted = false;
  while (targetIds.size && memberPage < 50) {
    const memberQuery = new URLSearchParams({ limit: "1000" });
    if (memberCursor) memberQuery.set("after", memberCursor);
    const batch = await discord(cfg, "/guilds/" + encodeURIComponent(cfg.guildId) + "/members?" + memberQuery.toString());
    if (!Array.isArray(batch)) throw new Error("Discord returned an invalid member list for attendance.");
    if (!batch.length) { membersExhausted = true; break; }
    for (const member of batch) {
      const id = String(member?.user?.id || "");
      if (targetIds.has(id)) {
        liveMembersById.set(id, member);
        targetIds.delete(id);
      }
    }
    memberCursor = String(batch[batch.length - 1]?.user?.id || "");
    if (batch.length < 1000) { membersExhausted = true; break; }
    if (!/^\d{15,22}$/.test(memberCursor)) throw new Error("Discord returned an invalid attendance member cursor.");
    const pendingAboveCursor = [...targetIds].some(id => BigInt(id) > BigInt(memberCursor));
    if (!pendingAboveCursor) break;
    memberPage++;
  }
  if (!membersExhausted && memberPage >= 50 &&
      [...targetIds].some(id => !memberCursor || BigInt(id) > BigInt(memberCursor))) {
    throw new Error("Discord member scan exceeded 50 pages; attendance discipline was safely deferred.");
  }
  const membership = candidates.map(profile => {
    const id = String(profile.discord_user_id);
    const subject = subjectById.get(id) || null;
    const member = liveMembersById.get(id) || null;
    const isSwatMember = Boolean(member && Array.isArray(member.roles) && member.roles.includes(cfg.swatRoleId));
    const isOwner = Boolean(process.env.DISCORD_OWNER_ID && id === String(process.env.DISCORD_OWNER_ID));
    const swatAssignment = swatAssignmentById.get(id) || null;
    return { profile, subject, is_swat_member: isSwatMember,
      discord_warning_level: isSwatMember ? warningLevelFromDiscordRoles(member?.roles, cfg) : null,
      is_owner: isOwner,
      swat_assignment_started_at: swatAssignment?.created_at || null,
      guild_joined_at: member?.joined_at || null,
      discord_membership_status: isOwner ? "owner_exempt" : !member ? "not_in_guild" : isSwatMember ? "active_swat" : "missing_swat_role" };
  });
  const visible = membership;
  const visibleIds = visible.map(item => String(item.profile.discord_user_id));
  const recordsByMember = new Map();
  for (let offset = 0, page = 0; visibleIds.length && page < 50; page++, offset += 1000) {
    const rows = await attendanceRows(cfg, offset, visibleIds);
    for (const row of rows) {
      const id = String(row.discord_user_id || "");
      if (!id) continue;
      if (!recordsByMember.has(id)) recordsByMember.set(id, []);
      recordsByMember.get(id).push(row);
    }
    if (rows.length < 1000) break;
    if (page === 49) throw new Error("سجل البصمات أكبر من الحد المسموح للتحميل؛ يلزم تقسيم التقرير.");
  }
  const dayOverrideRows = await attendanceDayOverrides(cfg, visibleIds);
  const overridesByMember = new Map();
  for (const row of dayOverrideRows) {
    const id = String(row.discord_user_id || "");
    const date = String(row.attendance_date || "").slice(0, 10);
    if (!id || !date) continue;
    if (!overridesByMember.has(id)) overridesByMember.set(id, []);
    overridesByMember.get(id).push(row);
  }
  const now = new Date(), nowMs = now.getTime();
  const today = riyadhDateKey(now), todayOrdinal = dateOrdinal(today), weekStartOrdinal = todayOrdinal - 6;
  const members = visible.map(({profile,subject,is_swat_member,discord_warning_level,is_owner,discord_membership_status,swat_assignment_started_at,guild_joined_at}) => {
    const id = String(profile.discord_user_id);
    const stamps = recordsByMember.get(id) || [];
    const actualByDate = new Map();
    for (const stamp of stamps) {
      const date = String(stamp.attendance_date || "").slice(0,10);
      if (date && !actualByDate.has(date)) actualByDate.set(date,stamp);
    }
    const overrideRows = overridesByMember.get(id) || [];
    const overrideByDate = new Map(overrideRows.map(row => [String(row.attendance_date).slice(0,10), row]));
    const effectiveByDate = new Map(actualByDate);
    for (const [date, override] of overrideByDate) {
      const actual = actualByDate.get(date) || null;
      const actualAt = Date.parse(actual?.first_seen_at || "");
      const overrideAt = Date.parse(override.updated_at || "");
      if (actual && Number.isFinite(actualAt) && Number.isFinite(overrideAt) && actualAt > overrideAt) continue;
      if (override.status === "absent") effectiveByDate.delete(date);
      else if (override.status === "present") {
        effectiveByDate.set(date, actual || {
          discord_user_id: id, attendance_date: date,
          first_seen_at: date + "T00:00:00+03:00",
          created_at: override.updated_at, is_admin_override: true
        });
      }
    }
    const registeredMs = Date.parse(profile.created_at || now.toISOString());
    const restartedMs = Date.parse(profile.attendance_restarted_at || "");
    const assignmentMs = Date.parse(swat_assignment_started_at || "");
    const guildJoinedMs = Date.parse(guild_joined_at || "");
    const systemMs = Date.parse(attendanceStartedAt);
    const baselineCandidates = [
      { at: registeredMs, source: "member_registration" },
      { at: restartedMs, source: "swat_role_added" },
      { at: assignmentMs, source: "swat_assignment" },
      { at: guildJoinedMs, source: "discord_join" },
      { at: systemMs, source: "system_activation" }
    ].filter(item => Number.isFinite(item.at));
    const eligibility = baselineCandidates.sort((a,b)=>b.at-a.at)[0] || {at:nowMs,source:"system_activation"};
    const registrationBaselineMs = eligibility.at;
    const eligibilityDate = riyadhDateKey(new Date(registrationBaselineMs));
    const eligibilityOrdinal = dateOrdinal(eligibilityDate) ?? todayOrdinal;
    const allDaily = [...effectiveByDate.entries()].sort((a,b)=>dateOrdinal(b[0])-dateOrdinal(a[0]));
    const daily = allDaily.filter(([date]) => {
      const ordinal = dateOrdinal(date);
      return ordinal !== null && ordinal >= eligibilityOrdinal;
    });
    const last = daily[0]?.[1] || null, first = daily[daily.length-1]?.[1] || null;
    const lastDate = daily[0]?.[0] || null;
    const lastAttendanceMs = last ? Date.parse(last.first_seen_at || "") : NaN;
    const originalBaselineMs = Math.max(
      registrationBaselineMs,
      Number.isFinite(lastAttendanceMs) ? lastAttendanceMs : -Infinity
    );
    const exemption = exemptionById.get(id) || null;
    const isAttendanceExempt = exemption?.enabled === true;
    const leaveRows = leavesById.get(id) || [];
    const currentLeave = leaveRows.find(leave => {
      const start = String(leave.start_date || "");
      const cutoff = String(leave.cutoff_date || "");
      const stillCoversToday = cutoff
        ? cutoff > today
        : String(leave.end_date || "") >= today;
      return start <= today && stillCoversToday;
    }) || null;
    const currentLeaveEnd = currentLeave
      ? (currentLeave.cutoff_date
        ? new Date(Date.parse(String(currentLeave.cutoff_date) + "T00:00:00.000Z") - 86400000).toISOString().slice(0,10)
        : currentLeave.end_date || null)
      : null;
    const leaveEndDates = leaveRows
      .map(leave => {
        const start = String(leave.start_date || "");
        const cutoff = String(leave.cutoff_date || "");
        if (cutoff) {
          if (start && cutoff <= start) return "";
          return new Date(Date.parse(cutoff + "T00:00:00.000Z") - 86400000).toISOString().slice(0,10);
        }
        return String(leave.end_date || "");
      })
      .filter(date => /^\d{4}-\d{2}-\d{2}$/.test(date) && date <= today);
    const latestLeaveEnd = leaveEndDates.length ? leaveEndDates.sort().at(-1) : null;
    let baselineMs = Number.isFinite(originalBaselineMs) ? originalBaselineMs : nowMs;
    let baselineSource = Number.isFinite(lastAttendanceMs) && lastAttendanceMs >= registrationBaselineMs
      ? "last_attendance"
      : eligibility.source;
    if (latestLeaveEnd) {
      const leaveEndMs = Date.parse(latestLeaveEnd + "T20:59:59.999Z");
      if (Number.isFinite(leaveEndMs) && leaveEndMs >= baselineMs) {
        baselineMs = leaveEndMs;
        baselineSource = "approved_leave_end";
      }
    }
    if (exemption && exemption.enabled === false) {
      const exemptionEndedMs = Date.parse(exemption.updated_at || "");
      if (Number.isFinite(exemptionEndedMs) && exemptionEndedMs >= baselineMs) {
        baselineMs = exemptionEndedMs;
        baselineSource = "exemption_ended";
      }
    }
    const isOnApprovedLeave = Boolean(currentLeave);
    if (isAttendanceExempt || isOnApprovedLeave) baselineMs = nowMs;
    const safeBaselineMs = Number.isFinite(baselineMs) ? Math.min(baselineMs,nowMs) : nowMs;
    let daysSinceLast = (isAttendanceExempt || isOnApprovedLeave)
      ? 0
      : Math.max(0,Math.floor((nowMs-safeBaselineMs)/86400000));
    const absenceCountOverride = absenceCountOverrideById.get(id) || null;
    const absenceCountOverrideUpdatedAtMs = Date.parse(absenceCountOverride?.updated_at || "");
    const absenceCountOverrideEffectiveOrdinal = dateOrdinal(absenceCountOverride?.effective_date);
    const absenceCountOverrideActive = Boolean(!isAttendanceExempt && !isOnApprovedLeave && absenceCountOverride &&
      absenceCountOverrideEffectiveOrdinal !== null && absenceCountOverrideEffectiveOrdinal <= todayOrdinal &&
      (!Number.isFinite(lastAttendanceMs) || !Number.isFinite(absenceCountOverrideUpdatedAtMs) || lastAttendanceMs <= absenceCountOverrideUpdatedAtMs));
    let absenceStartedAt = (isAttendanceExempt || isOnApprovedLeave)
      ? null
      : new Date(safeBaselineMs).toISOString();
    let absenceBaseline = isAttendanceExempt ? "exempt"
      : isOnApprovedLeave ? "approved_leave"
      : baselineSource;
    if (absenceCountOverrideActive) {
      daysSinceLast = Math.max(0, Number(absenceCountOverride.absence_days || 0) + todayOrdinal - absenceCountOverrideEffectiveOrdinal);
      const startOrdinal = absenceCountOverrideEffectiveOrdinal - Number(absenceCountOverride.absence_days || 0);
      absenceStartedAt = new Date(startOrdinal * 86400000).toISOString().slice(0, 10) + "T00:00:00+03:00";
      absenceBaseline = "owner_absence_count_override";
    }
    const displayDaysSinceLast = daysSinceLast;
    const latestAttendanceAction = attendanceActionById.get(id) || null;
    const attendanceActionAtMs = Date.parse(latestAttendanceAction?.completed_at || "");
    const currentAbsenceBaselineMs = absenceCountOverrideActive
      ? Math.max(safeBaselineMs, Number.isFinite(absenceCountOverrideUpdatedAtMs) ? absenceCountOverrideUpdatedAtMs : -Infinity)
      : safeBaselineMs;
    const lastAttendanceDisciplineAt = !isAttendanceExempt && !isOnApprovedLeave &&
      Number.isFinite(attendanceActionAtMs) && attendanceActionAtMs >= currentAbsenceBaselineMs &&
      (!Number.isFinite(lastAttendanceMs) || attendanceActionAtMs >= lastAttendanceMs)
      ? latestAttendanceAction.completed_at
      : null;
    const weekCount = daily.filter(([date])=>{const ordinal=dateOrdinal(date);return ordinal!==null&&ordinal>=weekStartOrdinal&&ordinal<=todayOrdinal;}).length;
    const windowDays = Math.max(0, Math.min(7, todayOrdinal - Math.max(weekStartOrdinal, eligibilityOrdinal) + 1));
    const attendanceDayEntries = Array.from({length:7},(_,index)=>{
      const ordinal = weekStartOrdinal + index;
      const date = new Date(ordinal * 86400000).toISOString().slice(0,10);
      const actual = actualByDate.get(date) || null;
      const override = overrideByDate.get(date) || null;
      const actualAt = Date.parse(actual?.first_seen_at || "");
      const overrideAt = Date.parse(override?.updated_at || "");
      const appliedOverride = override && (!actual || !Number.isFinite(actualAt) || !Number.isFinite(overrideAt) || actualAt <= overrideAt)
        ? override.status : "actual";
      const effectivePresent = effectiveByDate.has(date) && Number.isFinite(Date.parse(effectiveByDate.get(date)?.first_seen_at || "")) &&
        Date.parse(effectiveByDate.get(date)?.first_seen_at || "") >= registrationBaselineMs;
      return {attendance_date:date,eligible:ordinal>=eligibilityOrdinal,actual_present:Boolean(actual),override_status:appliedOverride,
        effective_status:effectivePresent?"present":"absent"};
    });
    const latestOverrideUpdatedAt = overrideRows.reduce((latest,row)=>{
      const value=Date.parse(row.updated_at||"");return Number.isFinite(value)&&value>latest.ms?{ms:value,at:row.updated_at}:{...latest};
    },{ms:0,at:null}).at;
    let streak=0,previousOrdinal=null;
    for(const [date] of daily){const ordinal=dateOrdinal(date);if(ordinal===null)continue;if(previousOrdinal===null)streak=1;else if(previousOrdinal-ordinal===1)streak++;else break;previousOrdinal=ordinal;}
    return {
      discord_user_id:id,display_name:profile.display_name||profile.username||"Discord member",username:profile.username||"",
      avatar_url:profile.avatar_url||null,registered_at:profile.created_at||null,is_swat_member,discord_membership_status,is_dismissed:!is_swat_member&&subject?.status==="dismissed",
      is_owner,
      attendance_profile_created_at:profile.created_at||null,attendance_restarted_at:profile.attendance_restarted_at||null,
      swat_assignment_started_at:swat_assignment_started_at||null,guild_joined_at:guild_joined_at||null,
      is_attendance_exempt:isAttendanceExempt,attendance_exemption_reason:exemption?.reason||null,
      is_on_approved_leave:isOnApprovedLeave,approved_leave_end_date:currentLeaveEnd,
      today_present:lastDate===today,has_ever_attended:Boolean(last),last_attendance_at:last?.first_seen_at||null,
      last_actual_attendance_at:stamps[0]?.first_seen_at||null,attendance_overrides_updated_at:latestOverrideUpdatedAt,
      absence_count_override_updated_at:absenceCountOverride?.updated_at||null,
      absence_count_override_active:absenceCountOverrideActive,
      absence_count_override_base_days:absenceCountOverrideActive?Number(absenceCountOverride.absence_days||0):null,
      absence_count_override_effective_date:absenceCountOverrideActive?absenceCountOverride.effective_date:null,
      absence_count_override_bypass_cooldown:Boolean(absenceCountOverrideActive&&absenceCountOverride.bypass_disciplinary_cooldown===true&&!lastAttendanceDisciplineAt),
      attendance_eligible_since:new Date(registrationBaselineMs).toISOString(),attendance_day_entries:attendanceDayEntries,
      last_attendance_date:lastDate,first_attendance_at:first?.first_seen_at||null,absence_started_at:absenceStartedAt,
      absence_baseline:absenceBaseline,days_since_last:daysSinceLast,weeks_since_last:Math.floor(daysSinceLast/7),
      display_days_since_last:displayDaysSinceLast,
      last_attendance_discipline_at:lastAttendanceDisciplineAt,
      last_seven_days:weekCount,last_seven_window_days:windowDays,total_days:daily.length,current_streak_days:streak,
      warning_level:is_swat_member?Number(discord_warning_level||0):Number(subject?.warning_level||0),
      warning_status:is_swat_member?(Number(discord_warning_level||0)>0?"active":"clear"):(subject?.status||"clear"),
      warning_reason:subject?.last_reason||null,warning_updated_at:subject?.last_action_at||null,
      warning_expires_at:subject?.warning_expires_at||null
    };
  });
  const activeSwat=members.filter(member=>member.is_swat_member);
  return {generated_at:now.toISOString(),attendance_started_at:attendanceStartedAt,timezone:"Asia/Riyadh",
    channel_id:process.env.ATTENDANCE_CHANNEL_ID||"1569735227146768434",total_members:activeSwat.length,
    visible_members:members.length,dismissed_members:members.filter(member=>member.is_dismissed).length,
    exempt_members:activeSwat.filter(member=>member.is_attendance_exempt).length,
    unmatched_members:members.filter(member=>!member.is_swat_member&&!member.is_dismissed&&!member.is_owner).length,members};
}

async function isAttendanceExempt(cfg, discordUserId) {
  const q = new URLSearchParams({
    discord_user_id: "eq." + String(discordUserId),
    enabled: "eq.true",
    select: "discord_user_id",
    limit: "1"
  });
  const response = await db(cfg, "attendance_exemptions?" + q.toString());
  if (!response.ok) throw new Error("تعذّر إعادة التحقق من إعفاء العضو من البصمة.");
  return (await response.json()).length > 0;
}

async function listData(cfg, includeArchived = false) {
  const subjectQuery =
    "disciplinary_subjects?select=discord_user_id,display_name,username,avatar_url,warning_level,status,last_reason,last_action_at,warning_expires_at,is_archived,archived_at,archived_by_name,archive_reason,created_at,updated_at&order=updated_at.desc" +
    (includeArchived ? "" : "&is_archived=eq.false");
  const [staffResponse, subjectResponse, actionResponse] = await Promise.all([
    db(cfg, "staff_profiles?select=discord_user_id,display_name,username,avatar_url,is_active,is_banned&order=display_name.asc"),
    db(cfg, subjectQuery),
    db(cfg, "disciplinary_actions?select=id,discord_user_id,target_name,action_type,warning_level,reason,details,actor_name,status,role_sync_status,dm_status,dm_channel_id,dm_message_id,channel_status,channel_message_id,warning_expires_at,expired_at,voided_at,void_reason,voided_by_discord_id,voided_by_name,completed_at,created_at&order=created_at.desc&limit=500")
  ]);
  if (!staffResponse.ok || !subjectResponse.ok || !actionResponse.ok) throw new Error("تعذّر تحميل سجلات التحذيرات.");
  return { members: await staffResponse.json(), subjects: await subjectResponse.json(), actions: await actionResponse.json() };
}
async function loadGuildRoleData(cfg) {
  const [roles, botUser] = await Promise.all([
    discord(cfg, "/guilds/" + cfg.guildId + "/roles"),
    discord(cfg, "/users/@me")
  ]);
  const botMember = await discord(cfg, "/guilds/" + cfg.guildId + "/members/" + botUser.id);
  const byId = new Map(roles.map(role => [role.id, role]));
  const botTop = (botMember.roles || []).map(id => byId.get(id)).filter(Boolean)
    .reduce((top, role) => !top || role.position > top.position ? role : top, null);
  if (!botTop) throw Object.assign(new Error("تعذّر تحديد رتبة البوت في هذا السيرفر."), { status: 503 });
  if (cfg.botRoleId && (!byId.has(cfg.botRoleId) || !(botMember.roles || []).includes(cfg.botRoleId))) {
    throw Object.assign(new Error("رتبة البوت المحددة غير موجودة أو غير مُسندة إلى حساب البوت. راجع إعداد معرّف رتبة البوت."), { status: 503 });
  }
  const guildPermissions = unionPermissions(
    roles.filter(role => role.id === cfg.guildId || (botMember.roles || []).includes(role.id))
  );
  const hasManageRoles = (guildPermissions & (1n << 28n)) !== 0n ||
    (guildPermissions & (1n << 3n)) !== 0n;
  if (!hasManageRoles) {
    throw Object.assign(new Error(
      "البوت لا يمتلك صلاحية إدارة الرتب. افتح إعدادات السيرفر ثم الرتب، واختر رتبة البوت وفعّل صلاحية إدارة الرتب ثم احفظ. اترك رتبة البوت أعلى من رتبتي الإنذار الأول والإنذار الثاني."
    ), { status: 409 });
  }
  return { roles, byId, botTop };
}
function cronAuthorized(req) {
  // The existing Supabase scheduler shares ANNOUNCEMENT_SYNC_SECRET; prefer a dedicated CRON_SECRET when configured.
  const expected = process.env.CRON_SECRET || process.env.ANNOUNCEMENT_SYNC_SECRET;
  const header = String(req.headers.authorization || "");
  if (!expected || !header.startsWith("Bearer ")) return false;
  const supplied = header.slice(7);
  const a = Buffer.from(expected), b = Buffer.from(supplied);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
async function latestAttendanceForMember(cfg, discordUserId) {
  const q=new URLSearchParams({discord_user_id:"eq."+String(discordUserId),select:"attendance_date,first_seen_at",order:"attendance_date.desc,first_seen_at.desc",limit:"1"});
  const r=await db(cfg,"attendance_records?"+q.toString());
  if(!r.ok)throw new Error("تعذّر التحقق من آخر بصمة للعضو.");
  return (await r.json())[0]||null;
}
async function latestAttendanceOverrideAt(cfg, discordUserId) {
  const q=new URLSearchParams({discord_user_id:"eq."+String(discordUserId),select:"updated_at",order:"updated_at.desc",limit:"1"});
  const r=await db(cfg,"attendance_day_overrides?"+q.toString());
  if(!r.ok)throw new Error("تعذّر التحقق من آخر تعديل يدوي للبصمة.");
  return (await r.json())[0]?.updated_at||null;
}
async function latestAttendanceAbsenceCountOverrideAt(cfg, discordUserId) {
  const q=new URLSearchParams({discord_user_id:"eq."+String(discordUserId),select:"updated_at",limit:"1"});
  const r=await db(cfg,"attendance_absence_count_overrides?"+q.toString());
  if(!r.ok)throw new Error("تعذّر التحقق من آخر تعديل لعداد الغياب.");
  return (await r.json())[0]?.updated_at||null;
}
async function latestAttendanceEligibilityMarkers(cfg, discordUserId) {
  const profileQuery=new URLSearchParams({discord_user_id:"eq."+String(discordUserId),select:"created_at,attendance_restarted_at",limit:"1"});
  const assignmentQuery=new URLSearchParams({discord_user_id:"eq."+String(discordUserId),department:"eq.swat",status:"eq.assigned",select:"created_at",limit:"1"});
  const [profileResponse,assignmentResponse]=await Promise.all([
    db(cfg,"staff_profiles?"+profileQuery.toString()),
    db(cfg,"staff_department_assignments?"+assignmentQuery.toString())
  ]);
  if(!profileResponse.ok||!assignmentResponse.ok)throw new Error("تعذّر إعادة التحقق من تاريخ أهلية العضو للبصمة.");
  const [profiles,assignments]=await Promise.all([profileResponse.json(),assignmentResponse.json()]);
  return {
    profile_created_at:profiles[0]?.created_at||null,
    attendance_restarted_at:profiles[0]?.attendance_restarted_at||null,
    swat_assignment_started_at:assignments[0]?.created_at||null
  };
}
async function currentDisciplinaryState(cfg, discordUserId) {
  const q=new URLSearchParams({discord_user_id:"eq."+String(discordUserId),select:"discord_user_id,warning_level,status,last_reason,last_action_at,warning_expires_at",limit:"1"});
  const r=await db(cfg,"disciplinary_subjects?"+q.toString());
  if(!r.ok)throw new Error("تعذّر تحميل حالة التحذيرات الحالية.");
  return (await r.json())[0]||{warning_level:0,status:"clear"};
}
function warningLevelFromDiscordRoles(roles, cfg) {
  const memberRoles = new Set(Array.isArray(roles) ? roles.map(String) : []);
  if (memberRoles.has(String(cfg.warningRoles[2]))) return 2;
  if (memberRoles.has(String(cfg.warningRoles[1]))) return 1;
  return 0;
}
function attendanceDisciplineDueAt(member) {
  const absenceStartMs = Date.parse(member?.absence_started_at || "");
  if (!Number.isFinite(absenceStartMs)) return Infinity;
  let dueAtMs = absenceStartMs + 7 * 86400000;
  const lastAttendanceActionMs = Date.parse(member?.last_attendance_discipline_at || "");
  if (member?.absence_count_override_bypass_cooldown !== true && Number.isFinite(lastAttendanceActionMs)) {
    dueAtMs = Math.max(dueAtMs, lastAttendanceActionMs + 7 * 86400000);
  }
  return dueAtMs;
}
function elapsedAbsenceDays(lastAttendance, profileCreatedAt, systemStartedAt, now=new Date()) {
  const lastMs=lastAttendance?Date.parse(lastAttendance.first_seen_at):NaN;
  const createdMs=Date.parse(profileCreatedAt||now.toISOString()), startedMs=Date.parse(systemStartedAt||now.toISOString());
  const baselineMs=Number.isFinite(lastMs)?lastMs:Math.max(Number.isFinite(createdMs)?createdMs:now.getTime(),Number.isFinite(startedMs)?startedMs:now.getTime());
  return {days:Math.max(0,Math.floor(Math.max(0,now.getTime()-baselineMs)/86400000)),startedAt:new Date(Math.min(baselineMs,now.getTime())).toISOString()};
}
async function applyAutomaticAttendanceAction(cfg, actor, discordUserId, stage, absenceDays, absenceStartedAt, manualOverride = null, absenceCountOverride = null, providedCardImageBytes = null, expectedWarningLevel = Number(stage) - 1) {
  const actionType=stage===3?"dismissal":"warning", level=stage===3?3:stage;
  const target=await getGuildMemberOrNull(cfg,discordUserId);
  if(!target)return {skipped:"member_left_server"};
  if(!Array.isArray(target.roles))return {skipped:"member_roles_unavailable"};
  if(discordUserId===process.env.DISCORD_OWNER_ID)return {skipped:"protected_owner"};
  const initialWarningLevel=warningLevelFromDiscordRoles(target.roles,cfg);
  const targetName=discordName(target);
  const targetProfile={id:discordUserId,name:targetName,avatarUrl:discordAvatarUrl(target,cfg.guildId)};
  const reason="عدم تسجيل البصمة اليومية لمدة 7 أيام متتالية أو أكثر.";
  const details=[
    "ATTENDANCE_POLICY_ACTION",
    "source="+(manualOverride?"attendance_dashboard":"attendance_automation"),
    "absence_days="+Math.max(0,Math.floor(Number(absenceDays)||0)),
    "absence_started_at="+String(absenceStartedAt||""),
    "previous_warning_level="+Number(expectedWarningLevel),
    absenceCountOverride?"owner_absence_count_override=true":""
  ].filter(Boolean).join("; ");
  let dmAllowed=false,dmStatus="skipped",dmError=null;
  try{dmAllowed=await memberPrivateNotificationsEnabled(cfg,discordUserId);}
  catch(error){
    dmStatus="failed";
    dmError=String(error.code||error.message||"dm_preference_lookup_failed").slice(0,100);
    console.warn("Automatic attendance warning DM preference lookup failed:",dmError);
  }
  const startInput={
    p_request_id:manualOverride?.requestId||crypto.randomUUID(),p_discord_user_id:discordUserId,p_target_name:targetName,
    p_username:target.user?.username||"",p_avatar_url:targetProfile.avatarUrl,p_action_type:actionType,
    p_warning_level:level,p_reason:reason,p_details:details,p_actor_discord_id:actor.id,p_actor_name:actor.displayName
  };
  const startFunction="begin_attendance_policy_action";
  let resumedPendingAction=null;
  let start;
  if(!manualOverride){
    const pendingQuery=new URLSearchParams({
      discord_user_id:"eq."+discordUserId,
      status:"eq.pending",
      action_type:"eq."+actionType,
      warning_level:"eq."+level,
      actor_discord_id:"eq."+actor.id,
      select:"id,request_id,created_at,reason,details,dm_channel_id,dm_message_id,channel_message_id",
      limit:"2"
    });
    const pendingResponse=await db(cfg,"disciplinary_actions?"+pendingQuery.toString());
    if(!pendingResponse.ok)throw new Error("تعذّر استعادة الإجراء التأديبي المعلّق.");
    const pendingRows=await pendingResponse.json();
    if(pendingRows.length>1)throw new Error("multiple_automation_actions_pending");
    if(pendingRows.length===1){
      resumedPendingAction=pendingRows[0];
      const pendingDetails=String(resumedPendingAction.details||"");
      if(!pendingDetails.includes("ATTENDANCE_POLICY_ACTION")&&!pendingDetails.includes("الإجراء صادر من نظام البصمة اليومية في S.W.A.T. REDLINE"))throw new Error("pending_non_attendance_action_found");
      start={duplicate:true,action_id:resumedPendingAction.id,status:"pending"};
    }
  }
  const pendingRoleUpdateAlreadyApplied=Boolean(resumedPendingAction)&&actionType==="warning"&&initialWarningLevel===level;
  const pendingDismissalAlreadyApplied=Boolean(resumedPendingAction)&&actionType==="dismissal"&&
    !target.roles.includes(cfg.swatRoleId)&&target.roles.length===0;
  if(!target.roles.includes(cfg.swatRoleId)&&!pendingDismissalAlreadyApplied)return {skipped:"swat_role_removed"};
  if(initialWarningLevel!==Number(expectedWarningLevel)&&!pendingRoleUpdateAlreadyApplied&&!pendingDismissalAlreadyApplied) {
    throw Object.assign(new Error("تغيّرت رتبة التحذير في Discord؛ حدّث سجل البصمة ثم أعد المحاولة."),{status:409,code:"attendance_warning_role_changed"});
  }
  if(!start)start=await rpc(cfg,startFunction,startInput);
  if(start.duplicate&&start.status==="completed")return {duplicate:true,action_id:start.action_id};
  if(start.duplicate&&start.status!=="pending")throw new Error("disciplinary_action_already_pending");
  const pendingCreatedMs=Date.parse(resumedPendingAction?.created_at||"");
  const actionBaseMs=Number.isFinite(pendingCreatedMs)?pendingCreatedMs:Date.now();
  const expiresAt=actionType==="warning"?new Date(actionBaseMs+warningValidityDays(level)*86400000).toISOString():null;
  const cardType=actionType==="dismissal"?"dismissal":level===1?"warning1":"warning2";
  let cardImageBytes=providedCardImageBytes;
  try{if(!cardImageBytes)cardImageBytes=await renderDisciplinaryCard(cfg,targetProfile,cardType);}
  catch(error){console.error("Automatic attendance disciplinary card rendering failed:",error?.status||error?.message||"unknown");}
  let roleResult;
  try{roleResult=await updateMemberRoles(cfg,discordUserId,level,actionType==="dismissal",Number(expectedWarningLevel),pendingRoleUpdateAlreadyApplied||pendingDismissalAlreadyApplied);}
  catch(error){
    const roleError=String(error.code||error.message||"role_sync_failed").slice(0,100);
    await rpc(cfg,"complete_disciplinary_action_v2",{p_action_id:start.action_id,p_role_sync_status:"failed",p_dm_status:dmStatus,p_dm_channel_id:null,p_dm_message_id:null,p_channel_status:"failed",p_channel_message_id:null,p_warning_expires_at:null,p_error_code:(dmStatus==="failed"?"role_sync_failed:"+roleError+";dm_failed:"+dmError:roleError).slice(0,120)});
    throw error;
  }
  let dmResult=null;
  if(dmAllowed){
    try{
      // Keep attendance automation notices in the standard format; the absence calculation stays in the internal record.
      dmResult=await sendOrReuseDirectNotice(cfg,discordUserId,disciplinaryNoticeEmbed(actionType,level,targetProfile,reason,"","S.W.A.T. REDLINE • نظام البصمة الآلي",start.action_id,expiresAt,true),start.action_id,cardImageBytes,cardType);
      dmStatus="sent";
    }
    catch(error){
      dmStatus="failed";
      dmError=String(error.code||error.message||"dm_delivery_failed").slice(0,100);
      console.warn("Automatic attendance warning DM failed; continuing with the warning:",dmError);
    }
  }
  let channelMessage;
  try{
    const existingAnnouncement=await findDisciplinaryMessage(cfg,cfg.channelId,start.action_id);
    channelMessage=existingAnnouncement||await sendAnnouncement(cfg,announcementEmbed(actionType,level,targetProfile,reason,"","S.W.A.T. REDLINE • نظام البصمة الآلي",start.action_id,expiresAt,true),discordUserId,cardImageBytes,cardType);
  }
  catch(error){
    let rollbackFailed=false;try{await restoreMemberRoles(cfg,discordUserId,roleResult.originalRoles);}catch{rollbackFailed=true;}
    if(dmResult){try{await deleteDirectNotice(cfg,dmResult);}catch{}}
    const channelError=String(error.code||error.message||"channel_delivery_failed").slice(0,80);
    const finalDmStatus=dmStatus==="sent"?"failed":dmStatus;
    await rpc(cfg,"complete_disciplinary_action_v2",{p_action_id:start.action_id,p_role_sync_status:rollbackFailed?"succeeded":"failed",p_dm_status:finalDmStatus,p_dm_channel_id:dmResult?.channelId||null,p_dm_message_id:dmResult?.messageId||null,p_channel_status:"failed",p_channel_message_id:null,p_warning_expires_at:null,p_error_code:((rollbackFailed?"announcement_rollback_failed:":"announcement_failed:")+channelError+(dmStatus==="failed"&&dmError?";dm_failed:"+dmError:"")).slice(0,120)});
    throw error;
  }
  const completionInput={p_action_id:start.action_id,p_role_sync_status:"succeeded",p_dm_status:dmStatus,p_dm_channel_id:dmResult?.channelId||null,p_dm_message_id:dmResult?.messageId||null,p_channel_status:"sent",p_channel_message_id:channelMessage.id||null,p_warning_expires_at:expiresAt,p_error_code:dmStatus==="failed"?"dm_failed:"+dmError:null};
  let completion;
  try{completion=await rpc(cfg,"complete_disciplinary_action_v2",completionInput);}catch{completion=await rpc(cfg,"complete_disciplinary_action_v2",completionInput);}
  try{
    await forwardAuditToDiscord(actor,{action:actionType==="dismissal"?"delete":"create",entity_type:"disciplinary_action",entity_id:start.action_id,details:{
      type:manualOverride?"تفعيل إداري لمرحلة الغياب":actionType==="dismissal"?"فصل تلقائي بسبب الغياب":"تحذير تلقائي بسبب الغياب",
      detail:manualOverride
        ?"تم تفعيل "+(actionType==="dismissal"?"الفصل":"الإنذار "+level)+" يدويًا للفرد "+targetName+" من سجل البصمة، دون تعديل سجل الحضور أو تاريخ آخر بصمة."
        :(actionType==="dismissal"?"تم فصل ":"تم إصدار إنذار تلقائي للمستخدم ")+targetName+(actionType==="warning"?" • المستوى "+level:"")+" بسبب الغياب عن البصمة.",
      target_discord_id:discordUserId,automatic_attendance_action:!manualOverride,manual_attendance_stage_override:Boolean(manualOverride),absence_days:absenceDays
    }});
  }catch(error){console.error("Automatic attendance audit forwarding failed:",error?.message||"unknown");}
  return {ok:completion.status==="completed",action_id:start.action_id,action_type:actionType,warning_level:actionType==="warning"?level:null,dm_status:dmStatus,dm_error:dmError,channel_status:"sent",removed_role_count:roleResult.removedRoleCount||0,manual_override:Boolean(manualOverride),display_absence_days:Math.max(0,Math.floor(Number(absenceDays)||0))};
}
async function processAttendanceAdminNotifications(cfg, dashboard) {
  if (!/^\d{15,22}$/.test(String(cfg.adminAlertsChannelId || ""))) {
    return { skipped: "admin_alert_channel_not_configured" };
  }
  const adminConfig = {
    base: cfg.base,
    key: cfg.key,
    token: cfg.token,
    adminAlertsChannelId: cfg.adminAlertsChannelId
  };
  let warningRemindersQueued = 0;
  let voiceMissesQueued = 0;
  const activeMembers = (dashboard.members || []).filter(member =>
    member.is_swat_member && !member.is_attendance_exempt && !member.is_on_approved_leave &&
    member.discord_user_id !== process.env.DISCORD_OWNER_ID
  );
  const activeMemberIds = new Set(activeMembers.map(member => String(member.discord_user_id)));

  for (const member of activeMembers) {
    const currentLevel = Number(member.warning_level || 0);
    const stage = currentLevel + 1;
    if (stage < 1 || stage > 3 || !member.absence_started_at) continue;
    const dueAtMs = attendanceDisciplineDueAt(member);
    const reminderAtMs = dueAtMs - 86400000;
    const days = Number(member.days_since_last || 0);
    if (!Number.isFinite(dueAtMs) || days < 7 || Date.now() < reminderAtMs || Date.now() >= dueAtMs) continue;
    const dueAt = new Date(dueAtMs);
    const stageLabel = stage === 1 ? "الإنذار الأول" : stage === 2 ? "الإنذار الثاني" : "الفصل التلقائي";
    const result = await queueAdminAlert(adminConfig, {
      alertKey: "warning-due:" + member.discord_user_id + ":" + stage + ":" + dueAtMs,
      alertType: "warning_due",
      discordUserId: member.discord_user_id,
      payload: {
        title: "⏰ تنبيه إداري مسبق — إجراء متوقع غدًا",
        description: "يوجد عضو اقترب من استحقاق إجراء الغياب. هذا تنبيه للمراجعة المسبقة فقط، ولم يُنفذ الإجراء بعد.",
        color: 0xD9A441,
        fields: [
          { name: "العضو", value: String(member.display_name || member.username || "عضو"), inline: true },
          { name: "الإجراء المتوقع", value: stageLabel, inline: true },
          { name: "أيام الغياب حتى الآن", value: String(days) + " أيام", inline: true },
          { name: "آخر بصمة", value: member.last_attendance_at ? formatRiyadhDate(member.last_attendance_at) : "لا توجد بصمة سابقة", inline: true },
          { name: "موعد الاستحقاق المتوقع", value: formatRiyadhDate(dueAt), inline: true }
        ],
        url: process.env.SITE_URL || "https://swat-redline.swat-redline.workers.dev",
        buttonLabel: "مراجعة سجل الحضور"
      }
    });
    if (result.queued) warningRemindersQueued++;
  }

  const voiceQuery = new URLSearchParams({
    voice_verification_status: "eq.pending",
    voice_check_status: "eq.pending",
    voice_joined_at: "is.null",
    voice_check_deadline_at: "lte." + new Date().toISOString(),
    select: "id,discord_user_id,display_name,attendance_date,first_seen_at,voice_check_deadline_at",
    order: "voice_check_deadline_at.asc",
    limit: "200"
  });
  const voiceResponse = await db(cfg, "attendance_records?" + voiceQuery.toString());
  if (!voiceResponse.ok) throw new Error("تعذّر تحميل سجلات التحقق الصوتي المنتهية.");
  const missedRows = await voiceResponse.json();
  for (const row of missedRows) {
    if (!activeMemberIds.has(String(row.discord_user_id))) {
      const legacyQuery = new URLSearchParams({
        id: "eq." + row.id,
        voice_verification_status: "eq.pending",
        voice_check_status: "eq.pending",
        voice_joined_at: "is.null"
      });
      await db(cfg, "attendance_records?" + legacyQuery.toString(), {
        method: "PATCH",
        headers: { Prefer: "return=minimal" },
        body: JSON.stringify({ voice_verification_status: "legacy", voice_check_status: "not_required" })
      });
      continue;
    }
    const result = await queueAdminAlert(adminConfig, {
      alertKey: "voice-missing:" + row.discord_user_id + ":" + row.attendance_date,
      alertType: "voice_missing",
      discordUserId: row.discord_user_id,
      payload: {
        title: "⚠️ تنبيه حضور — لم يتم رصد دخول صوتي",
        description: "سجّل العضو بصمته اليومية، لكن لم يُرصد دخوله إلى أي روم صوتية مؤهلة خلال 24 ساعة كاملة من وقت البصمة. لم يتم تسجيل أو حفظ أي صوت.",
        color: 0xC94C4C,
        fields: [
          { name: "العضو", value: String(row.display_name || "عضو"), inline: true },
          { name: "تاريخ البصمة", value: String(row.attendance_date), inline: true },
          { name: "وقت البصمة", value: row.first_seen_at ? formatRiyadhDate(row.first_seen_at) : "غير متاح", inline: true },
          { name: "حالة التحقق", value: "لم يتم رصد دخول صوتي خلال 24 ساعة من وقت البصمة", inline: false }
        ],
        url: process.env.SITE_URL || "https://swat-redline.swat-redline.workers.dev",
        buttonLabel: "مراجعة سجل الحضور"
      }
    });
    const patchQuery = new URLSearchParams({
      id: "eq." + row.id,
      voice_verification_status: "eq.pending",
      voice_check_status: "eq.pending",
      voice_joined_at: "is.null"
    });
    const marked = await db(cfg, "attendance_records?" + patchQuery.toString(), {
      method: "PATCH",
      headers: { Prefer: "return=minimal" },
      body: JSON.stringify({
        voice_verification_status: "notified",
        voice_check_status: "alerted",
        voice_alerted_at: new Date().toISOString(),
        voice_alert_queued_at: new Date().toISOString()
      })
    });
    if (!marked.ok) throw new Error("تعذّر تثبيت حالة تنبيه الحضور الصوتي.");
    if (result.queued) voiceMissesQueued++;
  }

  const delivery = await deliverPendingAdminAlerts(adminConfig, { limit: 20 });
  return { warning_reminders_queued: warningRemindersQueued, voice_misses_queued: voiceMissesQueued, delivery };
}

async function processAutomaticAttendanceDiscipline(cfg) {
  const dashboard = await listAttendanceDashboard(cfg);
  let adminNotifications = null;
  try { adminNotifications = await processAttendanceAdminNotifications(cfg, dashboard); }
  catch (error) { console.error("S.W.A.T. admin attendance notifications failed:", error?.detail || error?.message || "unknown"); }
  const candidates = dashboard.members
    .filter(member => member.is_swat_member && !member.is_attendance_exempt && !member.is_on_approved_leave &&
      member.discord_user_id !== process.env.DISCORD_OWNER_ID)
    .map(member => {
      const currentLevel = Number(member.warning_level || 0);
      return { ...member, next_stage: currentLevel + 1, next_allowed_at_ms: attendanceDisciplineDueAt(member) };
    })
    .filter(member => member.next_stage >= 1 && member.next_stage <= 3 &&
      Number(member.days_since_last) >= 7 &&
      Date.now() >= member.next_allowed_at_ms)
    .sort((a, b) => Number(b.days_since_last) - Number(a.days_since_last));

  if (!candidates.length) {
    return { ok: true, scanned: dashboard.total_members, due: 0, processed: 0, warnings: 0, dismissed: 0, failed: 0, admin_notifications: adminNotifications };
  }

  const botUser = await discord(cfg, "/users/@me");
  const actor = { id: botUser.id, displayName: "S.W.A.T. REDLINE • Attendance Automation" };
  let processed = 0, warnings = 0, dismissed = 0, failed = 0;
  const results = [];

  // Limit the amount of Discord work per minute, but keep scanning the full due queue.
  for (const initialCandidate of candidates) {
    if (processed >= 3) break;
    let candidate = initialCandidate;
    let [latestStamp, latestOverrideAt, latestAbsenceCountOverrideAt] = await Promise.all([
      latestAttendanceForMember(cfg, candidate.discord_user_id),
      latestAttendanceOverrideAt(cfg, candidate.discord_user_id),
      latestAttendanceAbsenceCountOverrideAt(cfg, candidate.discord_user_id)
    ]);
    if ((latestStamp?.first_seen_at || null) !== (candidate.last_actual_attendance_at || null) ||
        (latestOverrideAt || null) !== (candidate.attendance_overrides_updated_at || null) ||
        (latestAbsenceCountOverrideAt || null) !== (candidate.absence_count_override_updated_at || null)) {
      const refreshedDashboard = await listAttendanceDashboard(cfg);
      const refreshed = refreshedDashboard.members.find(member => String(member.discord_user_id) === String(candidate.discord_user_id));
      if (!refreshed || !refreshed.is_swat_member || refreshed.is_attendance_exempt ||
          refreshed.is_on_approved_leave || refreshed.discord_user_id === process.env.DISCORD_OWNER_ID) continue;
      const refreshedLevel = Number(refreshed.warning_level || 0);
      candidate = { ...refreshed, next_stage: refreshedLevel + 1 };
      if (candidate.next_stage < 1 || candidate.next_stage > 3 ||
          Number(candidate.days_since_last) < 7 || Date.now() < attendanceDisciplineDueAt(candidate)) continue;
      [latestStamp, latestOverrideAt, latestAbsenceCountOverrideAt] = await Promise.all([
        latestAttendanceForMember(cfg, candidate.discord_user_id),
        latestAttendanceOverrideAt(cfg, candidate.discord_user_id),
        latestAttendanceAbsenceCountOverrideAt(cfg, candidate.discord_user_id)
      ]);
    }
    const stage = candidate.next_stage;
    const absence = {
      days: Number(candidate.days_since_last) || 0,
      startedAt: candidate.absence_started_at || new Date().toISOString()
    };
    if (absence.days < 7 || Date.now() < attendanceDisciplineDueAt(candidate)) continue;

    const eventBucket = Math.max(1, Math.floor(absence.days / 7));
    const eventKey = "attendance:" + candidate.discord_user_id + ":" + stage + ":" + absence.startedAt + ":" + eventBucket;
    const claim = await rpc(cfg, "claim_swat_attendance_discipline", {
      p_event_key: eventKey,
      p_discord_user_id: candidate.discord_user_id,
      p_stage: stage
    });
    if (!claim.claimed) continue;

    try {
      const latestMember = await getGuildMemberOrNull(cfg, candidate.discord_user_id);
      if (!latestMember || !Array.isArray(latestMember.roles) ||
          !latestMember.roles.includes(cfg.swatRoleId)) {
        await rpc(cfg, "complete_swat_attendance_discipline", {
          p_event_key: eventKey, p_success: true, p_error_code: null
        });
        continue;
      }
      const liveWarningLevel = warningLevelFromDiscordRoles(latestMember.roles, cfg);
      if (liveWarningLevel !== Number(candidate.warning_level || 0) || liveWarningLevel + 1 !== stage) {
        await rpc(cfg, "complete_swat_attendance_discipline", {
          p_event_key: eventKey, p_success: true, p_error_code: null
        });
        continue;
      }

      // Re-check exemptions and approved leave immediately before any disciplinary change.
      if (await isAttendanceExempt(cfg, candidate.discord_user_id)) {
        await rpc(cfg, "complete_swat_attendance_discipline", {
          p_event_key: eventKey, p_success: true, p_error_code: null
        });
        continue;
      }
      const liveLeaveQuery = new URLSearchParams({
        discord_user_id: "eq." + candidate.discord_user_id,
        status: "eq.approved",
        start_date: "lte." + riyadhDateKey(new Date()),
        end_date: "gte." + riyadhDateKey(new Date()),
        or: "(cutoff_date.is.null,cutoff_date.gt." + riyadhDateKey(new Date()) + ")",
        select: "id",
        limit: "1"
      });
      const liveLeaveResponse = await db(cfg, "attendance_leave_requests?" + liveLeaveQuery.toString());
      if (!liveLeaveResponse.ok) throw new Error("تعذّر التحقق من الإجازة الحالية قبل الإجراء التأديبي.");
      if ((await liveLeaveResponse.json()).length) {
        await rpc(cfg, "complete_swat_attendance_discipline", {
          p_event_key: eventKey, p_success: true, p_error_code: null
        });
        continue;
      }

      // Re-check the stamp immediately before any role or disciplinary change.
      const [finalStamp, finalOverrideAt, finalAbsenceCountOverrideAt, finalEligibilityMarkers] = await Promise.all([
        latestAttendanceForMember(cfg, candidate.discord_user_id),
        latestAttendanceOverrideAt(cfg, candidate.discord_user_id),
        latestAttendanceAbsenceCountOverrideAt(cfg, candidate.discord_user_id),
        latestAttendanceEligibilityMarkers(cfg, candidate.discord_user_id)
      ]);
      if ((finalStamp?.first_seen_at || null) !== (latestStamp?.first_seen_at || null) ||
          (finalOverrideAt || null) !== (latestOverrideAt || null) ||
          (finalAbsenceCountOverrideAt || null) !== (latestAbsenceCountOverrideAt || null) ||
          finalEligibilityMarkers.profile_created_at !== (candidate.attendance_profile_created_at || null) ||
          finalEligibilityMarkers.attendance_restarted_at !== (candidate.attendance_restarted_at || null) ||
          finalEligibilityMarkers.swat_assignment_started_at !== (candidate.swat_assignment_started_at || null) ||
          (latestMember.joined_at || null) !== (candidate.guild_joined_at || null)) {
        await rpc(cfg, "complete_swat_attendance_discipline", {
          p_event_key: eventKey, p_success: false, p_error_code: "attendance_state_changed_before_action"
        });
        continue;
      }

      const action = await applyAutomaticAttendanceAction(
        cfg, actor, candidate.discord_user_id, stage, absence.days, absence.startedAt, null,
        candidate.absence_count_override_active ? {
          effective_date: candidate.absence_count_override_effective_date,
          base_days: candidate.absence_count_override_base_days
        } : null,
        null,
        liveWarningLevel
      );
      if (action.skipped) {
        await rpc(cfg, "complete_swat_attendance_discipline", {
          p_event_key: eventKey, p_success: true, p_error_code: null
        });
        continue;
      }
      await rpc(cfg, "complete_swat_attendance_discipline", {
        p_event_key: eventKey, p_success: true, p_error_code: null
      });
      processed++;
      if (stage === 3) dismissed++;
      else warnings++;
      results.push({
        discord_user_id: candidate.discord_user_id,
        stage,
        action_type: action.action_type,
        action_id: action.action_id,
        dm_status: action.dm_status,
        dm_error: action.dm_error || null
      });
    } catch (error) {
      failed++;
      const code = String(error.code || error.detail || error.message || "attendance_disciplinary_failed").slice(0, 120);
      try {
        await rpc(cfg, "complete_swat_attendance_discipline", {
          p_event_key: eventKey, p_success: false, p_error_code: code
        });
      } catch (claimError) {
        console.error("Attendance discipline claim release failed:", claimError?.detail || claimError?.message || "unknown");
      }
      results.push({
        discord_user_id: candidate.discord_user_id,
        stage,
        status: "retry_scheduled",
        error: code
      });
    }
  }
  return {
    ok: failed === 0,
    scanned: dashboard.total_members,
    due: candidates.length,
    processed,
    warnings,
    dismissed,
    failed,
    admin_notifications: adminNotifications,
    results
  };
}
async function processExpiredWarningRoles(cfg) {
  const due = await rpc(cfg, "claim_expired_warning_roles", { p_limit: 25 });
  if (!Array.isArray(due) || due.length === 0) {
    return { ok: true, processed: 0, removed: 0, failed: 0 };
  }
  let hierarchy;
  try {
    hierarchy = await loadGuildRoleData(cfg);
  } catch (error) {
    for (const item of due) {
      await rpc(cfg, "complete_expired_warning_role", {
        p_discord_user_id: item.discord_user_id,
        p_warning_level: item.warning_level,
        p_warning_expires_at: item.warning_expires_at,
        p_success: false,
        p_error_code: String(error.code || error.message || "bot_hierarchy_failed").slice(0, 120)
      });
    }
    return { ok: false, processed: due.length, removed: 0, failed: due.length, error: "تعذّر التحقق من ترتيب رتب البوت." };
  }

  let removed = 0, failed = 0;
  const results = [];
  for (const item of due) {
    try {
      let member;
      try {
        member = await discord(cfg, "/guilds/" + cfg.guildId + "/members/" + item.discord_user_id);
      } catch (error) {
        if (error.status === 404) {
          await rpc(cfg, "complete_expired_warning_role", {
            p_discord_user_id: item.discord_user_id,
            p_warning_level: item.warning_level,
            p_warning_expires_at: item.warning_expires_at,
            p_success: true,
            p_error_code: null
          });
          results.push({ discord_user_id: item.discord_user_id, status: "member_left_server" });
          continue;
        }
        throw error;
      }

      const roleId = cfg.warningRoles[Number(item.warning_level)];
      const role = hierarchy.byId.get(roleId);
      if (!role || role.managed || role.position >= hierarchy.botTop.position) {
        throw new Error("لا يستطيع البوت إدارة رتبة الإنذار المنتهي رقم " + item.warning_level + " role.");
      }

      const roles = new Set(member.roles || []);
      const hadRole = roles.has(roleId);
      if (hadRole) {
        roles.delete(roleId);
        await discord(cfg, "/guilds/" + cfg.guildId + "/members/" + item.discord_user_id, {
          method: "PATCH",
          body: JSON.stringify({ roles: [...roles] })
        });
        removed++;
      }

      await rpc(cfg, "complete_expired_warning_role", {
        p_discord_user_id: item.discord_user_id,
        p_warning_level: item.warning_level,
        p_warning_expires_at: item.warning_expires_at,
        p_success: true,
        p_error_code: null
      });
      results.push({ discord_user_id: item.discord_user_id, status: hadRole ? "role_removed" : "role_already_absent" });
    } catch (error) {
      failed++;
      const code = String(error.code || error.message || "warning_expiry_failed").slice(0, 120);
      await rpc(cfg, "complete_expired_warning_role", {
        p_discord_user_id: item.discord_user_id,
        p_warning_level: item.warning_level,
        p_warning_expires_at: item.warning_expires_at,
        p_success: false,
        p_error_code: code
      });
      results.push({ discord_user_id: item.discord_user_id, status: "retry_scheduled", error: code });
    }
  }
  return { ok: failed === 0, processed: due.length, removed, failed, results };
}
async function updateMemberRoles(cfg, targetId, level, dismiss, expectedWarningLevel = null, allowAlreadyApplied = false) {
  const [member, guild] = await Promise.all([
    discord(cfg, "/guilds/" + cfg.guildId + "/members/" + targetId),
    loadGuildRoleData(cfg)
  ]);
  const originalRoles = [...(member.roles || [])];
  const currentWarningLevel = warningLevelFromDiscordRoles(originalRoles, cfg);
  const alreadyApplied = dismiss ? originalRoles.length === 0 : currentWarningLevel === Number(level);
  if (expectedWarningLevel !== null && currentWarningLevel !== Number(expectedWarningLevel) &&
      !(allowAlreadyApplied && alreadyApplied)) {
    throw Object.assign(new Error("تغيّرت رتبة التحذير في Discord قبل تطبيق الإجراء."), { status: 409, code: "attendance_warning_role_changed" });
  }
  const current = new Set(originalRoles);
  const warningIds = Object.values(cfg.warningRoles);
  if (!dismiss) {
    const targetRole = cfg.warningRoles[level], role = guild.byId.get(targetRole);
    const unmanageableWarningRoles = warningIds.filter(id => {
      const configuredRole = guild.byId.get(id);
      return !configuredRole || configuredRole.managed || configuredRole.position >= guild.botTop.position;
    });
    if (!role) throw Object.assign(new Error("رتبة الإنذار المحددة غير موجودة في سيرفر ديسكورد."), { status: 503 });
    if (unmanageableWarningRoles.length) {
      throw Object.assign(new Error("ارفع رتبة البوت في إعدادات السيرفر لتكون أعلى من رتبتي الإنذار الأول والإنذار الثاني."), { status: 409 });
    }
    for (const id of warningIds) current.delete(id);
    current.add(targetRole);
  } else {
    if (targetId === process.env.DISCORD_OWNER_ID) {
      throw Object.assign(new Error("لا يمكن فصل مالك السيرفر المحمي."), { status: 403 });
    }
    const unmanageable = originalRoles.map(id => guild.byId.get(id)).filter(role =>
      !role || role.managed || role.position >= guild.botTop.position
    );
    if (unmanageable.length) {
      const names = unmanageable.map(role => role?.name || "Unknown/managed role").join(", ");
      throw Object.assign(new Error("The member cannot be fired because the bot cannot remove these roles: " + names + ". Move the bot higher or remove managed roles manually first."), { status: 409 });
    }
    for (const id of originalRoles) current.delete(id);
  }
  const roles = [...current];
  await discord(cfg, "/guilds/" + cfg.guildId + "/members/" + targetId, {
    method: "PATCH", body: JSON.stringify({ roles })
  });
  return {
    member, originalRoles, appliedRoles: roles,
    removedRoleCount: originalRoles.filter(id => !current.has(id)).length
  };
}

async function pendingDisciplinaryAction(cfg, targetId) {
  const query = new URLSearchParams({
    discord_user_id: "eq." + String(targetId),
    status: "eq.pending",
    select: "id,action_type,warning_level,created_at,role_sync_status,dm_status,channel_status",
    order: "created_at.desc",
    limit: "1"
  });
  const response = await db(cfg, "disciplinary_actions?" + query.toString());
  if (!response.ok) return null;
  const rows = await response.json();
  const row = Array.isArray(rows) ? rows[0] : null;
  if (!row) return null;
  return {
    id: row.id,
    discord_user_id: String(targetId),
    status: "pending",
    action_type: row.action_type,
    warning_level: Number(row.warning_level || 0),
    created_at: row.created_at,
    role_sync_status: row.role_sync_status,
    dm_status: row.dm_status,
    channel_status: row.channel_status
  };
}
async function restoreMemberRoles(cfg, targetId, originalRoles) {
  await discord(cfg, "/guilds/" + cfg.guildId + "/members/" + targetId, {
    method: "PATCH", body: JSON.stringify({ roles: originalRoles })
  });
}
async function syncWarningLevel(cfg, targetId, desiredLevel) {
  if (![0,1,2].includes(Number(desiredLevel))) {
    throw Object.assign(new Error("مستوى الإنذار المطلوب غير صالح."), { status: 400 });
  }
  const [member, guild] = await Promise.all([
    discord(cfg, "/guilds/" + cfg.guildId + "/members/" + targetId),
    loadGuildRoleData(cfg)
  ]);
  const originalRoles = [...(member.roles || [])];
  const current = new Set(originalRoles);
  const warningIds = [...new Set(Object.values(cfg.warningRoles))];
  for (const id of warningIds) {
    const role = guild.byId.get(id);
    if (!role || role.managed || role.position >= guild.botTop.position) {
      throw Object.assign(new Error("لا يستطيع البوت إدارة رتب التحذيرات الحالية. راجع ترتيب الرتب وصلاحيات البوت."), { status: 409 });
    }
    current.delete(id);
  }
  if (Number(desiredLevel) > 0) current.add(cfg.warningRoles[Number(desiredLevel)]);
  const roles = [...current];
  await discord(cfg, "/guilds/" + cfg.guildId + "/members/" + targetId, {
    method: "PATCH", body: JSON.stringify({ roles })
  });
  return {
    member, originalRoles, appliedRoles: roles,
    removedWarningRoleCount: originalRoles.filter(id => warningIds.includes(id)).length
  };
}
function warningValidityDays(level) {
  return Number(level) === 2 ? 60 : 30;
}
function formatRiyadhDate(value) {
  return new Intl.DateTimeFormat("ar-SA", {
    timeZone: "Asia/Riyadh",
    calendar: "gregory",
    numberingSystem: "latn",
    dateStyle: "long",
    timeStyle: "short"
  }).format(new Date(value)) + " بتوقيت الرياض";
}
function buildDisciplinaryEmbed(action, level, target, reason, details, actor, actionId, expiresAt, attendanceAutomation = false) {
  const dismissed = action === "dismissal";
  const actionLabel = dismissed ? "FIRED" : "WARNING " + level;
  const fields = [
    { name: "العضو", value: String(target.name || "Discord member").slice(0, 200), inline: true },
    { name: "Discord ID", value: target.id, inline: true },
    { name: "الإجراء التأديبي", value: actionLabel, inline: true },
    { name: "سبب الإجراء", value: String(reason).slice(0, 1000), inline: false },
    ...(details ? [{ name: "تفاصيل إضافية", value: String(details).slice(0, 1000), inline: false }] : []),
    { name: "صدر بواسطة", value: String(actor).slice(0, 150), inline: true },
    { name: "الرقم المرجعي", value: String(actionId), inline: true }
  ];
  if (dismissed) {
    fields.push({ name: "الحالة", value: "تم فصل العضو وإزالة الرتب التي يستطيع البوت إزالتها.", inline: false });
  } else {
    fields.push({ name: "مدة الإنذار", value: warningValidityDays(level) + " يومًا", inline: true });
    fields.push({ name: "تاريخ الانتهاء", value: formatRiyadhDate(expiresAt), inline: true });
  }
  return {
    ...(target.avatarUrl ? { thumbnail: { url: target.avatarUrl } } : {}),
    author: { name: "S.W.A.T. REDLINE • OFFICIAL DISCIPLINARY RECORD" },
    title: dismissed ? "⛔ MEMBER FIRED" : "⚠️ OFFICIAL " + actionLabel,
    description: attendanceAutomation
      ? (dismissed
        ? "أصدر نظام البصمة هذا القرار تلقائيًا بعد رصد عدم تسجيل بصمة يومية لمدة 7 أيام متتالية أو أكثر."
        : "أصدر نظام البصمة هذا الإنذار تلقائيًا بعد رصد عدم تسجيل بصمة يومية لمدة 7 أيام متتالية أو أكثر.")
      : dismissed
        ? "تم تسجيل قرار فصل العضو من إدارة S.W.A.T. REDLINE."
        : "تم إصدار وتسجيل إنذار رسمي وفقًا للوائح S.W.A.T. REDLINE.",
    color: dismissed ? 0xB4232D : 0xD99A24,
    fields,
    footer: { text: "S.W.A.T. REDLINE • DISCIPLINARY & COMPLIANCE" },
    timestamp: new Date().toISOString()
  };
}
function disciplinaryNoticeEmbed(action, level, target, reason, details, actor, actionId, expiresAt, attendanceAutomation = false) {
  return buildDisciplinaryEmbed(action, level, target, reason, details, actor, actionId, expiresAt, attendanceAutomation);
}
async function findDisciplinaryMessage(cfg, channelId, actionId) {
  const messages = await discord(cfg, "/channels/" + encodeURIComponent(channelId) + "/messages?limit=50");
  if (!Array.isArray(messages)) throw new Error("Discord message history response was invalid.");
  return messages.find(message => (message.embeds || []).some(embed =>
    (embed.fields || []).some(field => field.name === "الرقم المرجعي" && String(field.value) === String(actionId))
  )) || null;
}
async function sendDirectNotice(cfg, targetId, embed, cardImageBytes = null, cardType = "dismissal") {
  const dm = await discord(cfg, "/users/@me/channels", {
    method: "POST", body: JSON.stringify({ recipient_id: targetId })
  });
  if (!dm?.id) throw Object.assign(new Error("لم يتمكن ديسكورد من إنشاء محادثة خاصة مع هذا العضو."), { code: "dm_channel_missing" });
  const sent = await discord(cfg, "/channels/" + dm.id + "/messages", {
    method: "POST",
    body: disciplinaryMessageBody({ embeds: [embed], components: portalLinkComponents(), allowed_mentions: { parse: [] } }, cardImageBytes, cardType)
  });
  if (!sent?.id) throw Object.assign(new Error("لم يؤكد ديسكورد إرسال الرسالة الخاصة."), { code: "dm_message_missing" });
  return { channelId: dm.id, messageId: sent.id };
}
async function sendOrReuseDirectNotice(cfg, targetId, embed, actionId, cardImageBytes = null, cardType = "dismissal") {
  const dm = await discord(cfg, "/users/@me/channels", {
    method: "POST", body: JSON.stringify({ recipient_id: targetId })
  });
  if (!dm?.id) throw Object.assign(new Error("لم يتمكن ديسكورد من إنشاء محادثة خاصة مع هذا العضو."), { code: "dm_channel_missing" });
  const existing = await findDisciplinaryMessage(cfg, dm.id, actionId);
  if (existing?.id) return { channelId: dm.id, messageId: existing.id, reused: true };
  const sent = await discord(cfg, "/channels/" + dm.id + "/messages", {
    method: "POST",
    body: disciplinaryMessageBody({ embeds: [embed], components: portalLinkComponents(), allowed_mentions: { parse: [] } }, cardImageBytes, cardType)
  });
  if (!sent?.id) throw Object.assign(new Error("لم يؤكد ديسكورد إرسال الرسالة الخاصة."), { code: "dm_message_missing" });
  return { channelId: dm.id, messageId: sent.id, reused: false };
}
async function deleteDirectNotice(cfg, dm) {
  if (!dm?.channelId || !dm?.messageId) return;
  await discord(cfg, "/channels/" + dm.channelId + "/messages/" + dm.messageId, { method: "DELETE" });
}
function announcementEmbed(action, level, target, reason, details, actor, actionId, expiresAt, attendanceAutomation = false) {
  return buildDisciplinaryEmbed(action, level, target, reason, details, actor, actionId, expiresAt, attendanceAutomation);
}
function portalLinkComponents() {
  const configuredHost = process.env.SITE_URL || "swat-redline.swat-redline.workers.dev";
  const url = /^https?:\/\//i.test(configuredHost) ? configuredHost : "https://" + configuredHost;
  return [{
    type: 1,
    components: [{
      type: 2,
      style: 5,
      label: "فتح بوابة S.W.A.T. REDLINE",
      url
    }]
  }];
}
async function loadDisciplinaryMentionSettings(cfg) {
  const query = new URLSearchParams({
    select: "key,value",
    key: "in.(notificationRoleMentionDisabled,disciplinaryTargetMentionEnabled)"
  });
  const response = await db(cfg, "site_settings?" + query.toString());
  if (!response.ok) {
    throw Object.assign(new Error("Could not load disciplinary mention settings."), { status: 503 });
  }
  const rows = await response.json();
  const values = Object.fromEntries(rows.map(row => [row.key, row.value]));
  return {
    swatRoleMentionEnabled: values.notificationRoleMentionDisabled === false,
    targetMentionEnabled: values.disciplinaryTargetMentionEnabled !== false
  };
}
async function sendAnnouncement(cfg, embed, targetId, cardImageBytes = null, cardType = "dismissal") {
  const mentionSettings = await loadDisciplinaryMentionSettings(cfg);
  const roleMention = mentionSettings.swatRoleMentionEnabled ? "<@&" + cfg.notificationRoleId + ">" : null;
  const memberMention = mentionSettings.targetMentionEnabled ? "<@" + targetId + ">" : null;
  const content = [roleMention, memberMention].filter(Boolean).join(" ");
  return discord(cfg, "/channels/" + cfg.channelId + "/messages", {
    method: "POST",
    body: disciplinaryMessageBody({
      ...(content ? { content } : {}),
      embeds: [embed],
      components: portalLinkComponents(),
      allowed_mentions: {
        parse: [],
        roles: mentionSettings.swatRoleMentionEnabled ? [cfg.notificationRoleId] : [],
        users: mentionSettings.targetMentionEnabled ? [targetId] : []
      }
    }, cardImageBytes, cardType)
  });
}
async function renderDisciplinaryCard(cfg, targetProfile, cardType) {
  const response = await fetch(cfg.base + "/functions/v1/render-disciplinary-card", {
    method: "POST",
    headers: { apikey: cfg.key, Authorization: "Bearer " + cfg.key, "Content-Type": "application/json" },
    body: JSON.stringify({ card_type: cardType, member_name: targetProfile.name, avatar_url: targetProfile.avatarUrl }),
    signal: AbortSignal.timeout(30000)
  });
  if (!response.ok) {
    const detail = (await response.text()).slice(0, 220);
    throw Object.assign(new Error("card_renderer_http_" + response.status), { status: response.status, detail });
  }
  const result = await response.json();
  if (!result || result.ok !== true || result.card_type !== cardType || typeof result.image_base64 !== "string") {
    throw new Error("card_renderer_response_invalid");
  }
  return decodeMessageCardImage("data:image/png;base64," + result.image_base64);
}
async function resumePendingDisciplinaryAction(cfg, user, targetId, actionId) {
  const query = new URLSearchParams({
    id: "eq." + actionId,
    discord_user_id: "eq." + targetId,
    status: "eq.pending",
    select: "id,discord_user_id,target_name,action_type,warning_level,reason,details,actor_discord_id,actor_name,status,created_at,warning_expires_at,dm_channel_id,dm_message_id,channel_message_id"
  });
  const response = await db(cfg, "disciplinary_actions?" + query.toString());
  if (!response.ok) throw Object.assign(new Error("تعذّر تحميل الإجراء التأديبي المعلّق."), { status: 503 });
  const action = (await response.json())[0];
  if (!action) throw Object.assign(new Error("لم يعد هذا الإجراء معلّقًا. حدّث السجل قبل إصدار إجراء جديد."), { status: 409 });
  if (!user.isOwner && String(action.actor_discord_id) !== String(user.id)) {
    throw Object.assign(new Error("استكمال الطلب المعلّق متاح لمن بدأه أو لمالك السيرفر فقط."), { status: 403 });
  }

  const level = Number(action.warning_level);
  const actionType = action.action_type;
  if (!((actionType === "warning" && WARNING_LEVELS.includes(level)) || (actionType === "dismissal" && level === 3))) {
    throw Object.assign(new Error("بيانات الإجراء المعلّق غير صالحة."), { status: 409 });
  }
  if (targetId === process.env.DISCORD_OWNER_ID) {
    throw Object.assign(new Error("لا يمكن اتخاذ إجراء تأديبي ضد المالك المحمي."), { status: 403 });
  }

  const member = await getGuildMemberOrNull(cfg, targetId);
  if (!member?.user?.id || !Array.isArray(member.roles)) {
    throw Object.assign(new Error("تعذّر التحقق من عضوية الهدف الحالية في Discord."), { status: 404 });
  }
  const targetProfile = {
    id: targetId,
    name: discordName(member) || action.target_name || "Discord member",
    avatarUrl: discordAvatarUrl(member, cfg.guildId)
  };
  const actorName = String(action.actor_name || user.displayName || user.username || "S.W.A.T. Admin");
  const reason = String(action.reason || "");
  const details = String(action.details || "");
  const attendancePolicyAction = details.includes("ATTENDANCE_POLICY_ACTION");
  const subject = await currentDisciplinaryState(cfg, targetId);
  const expectedLevel = Number(subject.warning_level || 0) + 1;
  if (!attendancePolicyAction && (subject.status === "dismissed" || expectedLevel !== level ||
      (actionType === "dismissal" && Number(subject.warning_level || 0) !== 2))) {
    throw Object.assign(new Error("تغيّرت حالة العضو منذ إنشاء الطلب؛ لم أغيّر الرتب أو السجل. حدّث الحالة وراجعها يدويًا."), { status: 409 });
  }
  if (attendancePolicyAction) {
    const liveWarningLevel = warningLevelFromDiscordRoles(member.roles, cfg);
    const alreadyApplied = actionType === "warning"
      ? liveWarningLevel === level
      : !member.roles.includes(cfg.swatRoleId) && member.roles.length === 0;
    const stillAtExpectedStage = actionType === "warning"
      ? member.roles.includes(cfg.swatRoleId) && liveWarningLevel === level - 1
      : member.roles.includes(cfg.swatRoleId) && liveWarningLevel === 2;
    if (!alreadyApplied && !stillAtExpectedStage) {
      throw Object.assign(new Error("تغيّرت رتب Discord منذ إنشاء طلب البصمة؛ لم أرسل إعلانًا جديدًا."), { status: 409 });
    }
  }
  if (!reason.trim()) throw Object.assign(new Error("سبب الإجراء المعلّق غير موجود؛ لم يتم استكماله."), { status: 409 });

  const cardType = actionType === "dismissal" ? "dismissal" : level === 1 ? "warning1" : "warning2";
  const createdMs = Date.parse(action.created_at || "");
  const expiresAt = actionType === "warning"
    ? action.warning_expires_at || new Date((Number.isFinite(createdMs) ? createdMs : Date.now()) + warningValidityDays(level) * 86400000).toISOString()
    : null;
  if (expiresAt && Date.parse(expiresAt) <= Date.now()) {
    throw Object.assign(new Error("انتهت مدة الطلب المعلّق قبل استكماله؛ لم أرسل إعلانًا جديدًا. يلزم مراجعة السجل يدويًا."), { status: 409 });
  }
  let cardImageBytes = null;
  try {
    cardImageBytes = await renderDisciplinaryCard(cfg, targetProfile, cardType);
  } catch (error) {
    if (actionType === "dismissal") {
      throw Object.assign(new Error("تعذّر تجهيز بطاقة FIRED؛ لم تُستكمل إزالة الرتب."), { status: 503, detail: error.message });
    }
    console.warn("Pending warning card rendering failed; resuming without an image:", error?.status || error?.message || "unknown");
  }

  const roleSyncStatus = "succeeded";
  let removedRoleCount = 0;
  if (actionType === "warning") {
    if (!member.roles.includes(cfg.swatRoleId)) {
      throw Object.assign(new Error("العضو لا يحمل رتبة S.W.A.T الحالية في Discord؛ لم أغيّر الرتب أو أكملت السجل."), { status: 409 });
    }
    const warningRoleIds = [...new Set(Object.values(cfg.warningRoles).map(String))];
    const currentWarningRoleIds = member.roles.filter(roleId => warningRoleIds.includes(String(roleId)));
    const expectedRoleId = String(cfg.warningRoles[level]);
    const previousLevel = attendancePolicyAction ? level - 1 : Number(subject.warning_level || 0);
    const previousRoleId = previousLevel > 0 ? String(cfg.warningRoles[previousLevel]) : null;
    const hasExpectedRole = currentWarningRoleIds.length === 1 && String(currentWarningRoleIds[0]) === expectedRoleId;
    const hasPreviousRole = currentWarningRoleIds.length === 1 && previousRoleId && String(currentWarningRoleIds[0]) === previousRoleId;
    if (currentWarningRoleIds.length > 1 || (currentWarningRoleIds.length === 1 && !hasExpectedRole && !hasPreviousRole)) {
      throw Object.assign(new Error("رتب الإنذار الحالية لا تطابق هذا الطلب؛ لم أغيّرها. راجع رتب العضو في Discord قبل المتابعة."), { status: 409 });
    }
    const roleData = await loadGuildRoleData(cfg);
    const unmanageableWarningRole = warningRoleIds.some(roleId => {
      const role = roleData.byId.get(roleId);
      return !role || role.managed || role.position >= roleData.botTop.position;
    });
    if (unmanageableWarningRole) {
      throw Object.assign(new Error("رتبة إنذار واحدة على الأقل أعلى من رتبة البوت أو غير قابلة للإدارة؛ لم يُعتمد الطلب."), { status: 409 });
    }
    if (!hasExpectedRole) {
      const roleResult = await updateMemberRoles(cfg, targetId, level, false, attendancePolicyAction ? level - 1 : null);
      removedRoleCount = roleResult.removedRoleCount || 0;
    }
  } else if (member.roles.length > 0) {
    const roleResult = await updateMemberRoles(cfg, targetId, 3, true, attendancePolicyAction ? 2 : null);
    removedRoleCount = roleResult.removedRoleCount || 0;
  }

  let dmStatus = "skipped", dmError = null, dmResult = null;
  let dmAllowed = false;
  try {
    dmAllowed = await memberPrivateNotificationsEnabled(cfg, targetId);
  } catch (error) {
    dmStatus = "failed";
    dmError = String(error.code || error.message || "dm_preference_lookup_failed").slice(0, 100);
  }
  const noticeEmbed = attendancePolicyAction
    ? disciplinaryNoticeEmbed(actionType, level, targetProfile, "عدم تسجيل البصمة اليومية لمدة 7 أيام متتالية أو أكثر.", "", "S.W.A.T. REDLINE • نظام البصمة الآلي", action.id, expiresAt, true)
    : disciplinaryNoticeEmbed(actionType, level, targetProfile, reason, details, actorName, action.id, expiresAt);
  if (dmAllowed) {
    try {
      dmResult = await sendOrReuseDirectNotice(cfg, targetId, noticeEmbed, action.id, cardImageBytes, cardType);
      dmStatus = "sent";
    } catch (error) {
      dmStatus = "failed";
      dmError = String(error.code || error.message || "dm_delivery_failed").slice(0, 100);
      console.warn("Pending disciplinary DM could not be reconciled:", dmError);
    }
  }

  let channelMessage;
  try {
    channelMessage = await findDisciplinaryMessage(cfg, cfg.channelId, action.id);
    if (!channelMessage) {
      channelMessage = await sendAnnouncement(cfg,
        attendancePolicyAction
          ? announcementEmbed(actionType, level, targetProfile, "عدم تسجيل البصمة اليومية لمدة 7 أيام متتالية أو أكثر.", "", "S.W.A.T. REDLINE • نظام البصمة الآلي", action.id, expiresAt, true)
          : announcementEmbed(actionType, level, targetProfile, reason, details, actorName, action.id, expiresAt),
        targetId, cardImageBytes, cardType);
    }
    if (!channelMessage?.id) throw new Error("لم يؤكد Discord وجود إعلان الإجراء أو إرساله.");
  } catch (error) {
    throw Object.assign(new Error("تمت مطابقة الرتبة، لكن تعذّر التحقق من إعلان قناة التحذيرات. بقي الطلب معلّقًا؛ أعد الاستكمال بعد إصلاح اتصال القناة."), {
      status: 502,
      detail: String(error.code || error.message || "channel_reconciliation_failed").slice(0, 120)
    });
  }

  const completionInput = {
    p_action_id: action.id,
    p_role_sync_status: roleSyncStatus,
    p_dm_status: dmStatus,
    p_dm_channel_id: dmResult?.channelId || action.dm_channel_id || null,
    p_dm_message_id: dmResult?.messageId || action.dm_message_id || null,
    p_channel_status: "sent",
    p_channel_message_id: channelMessage.id || action.channel_message_id || null,
    p_warning_expires_at: expiresAt,
    p_error_code: dmStatus === "failed" ? "dm_failed:" + dmError : null
  };
  let completion;
  try {
    completion = await rpc(cfg, "complete_disciplinary_action_v2", completionInput);
  } catch {
    completion = await rpc(cfg, "complete_disciplinary_action_v2", completionInput);
  }
  if (completion?.status !== "completed") {
    throw Object.assign(new Error("تمت مطابقة Discord لكن قاعدة البيانات لم تؤكد إغلاق الطلب؛ حدّث السجل قبل أي إجراء آخر."), { status: 502 });
  }

  try {
    await forwardAuditToDiscord(user, {
      action: actionType === "dismissal" ? "delete" : "create",
      entity_type: "disciplinary_action",
      entity_id: action.id,
      details: {
        type: "استكمال إجراء تأديبي معلّق",
        detail: "تم استكمال " + (actionType === "dismissal" ? "قرار الفصل" : "الإنذار " + level) + " للعضو " + targetProfile.name + " بعد التحقق من Discord.",
        target_discord_id: targetId,
        resumed_pending_action: true
      }
    });
  } catch (error) {
    console.error("Pending disciplinary completion audit forwarding failed:", error?.message || "unknown");
  }
  return {
    ok: true,
    resumed: true,
    action_id: action.id,
    action_type: actionType,
    warning_level: actionType === "warning" ? level : null,
    dm_status: dmStatus,
    dm_error: dmError,
    channel_status: "sent",
    removed_role_count: removedRoleCount,
    message: actionType === "dismissal" ? "تم استكمال طلب الفصل المعلّق." : "تم استكمال " + (level === 1 ? "الإنذار الأول" : "الإنذار الثاني") + " المعلّق وتحديث سجل العضو."
  };
}
async function appendAttendanceAdminAudit(cfg, user, event) {
  const row = await db(cfg, "audit_logs", {
    method: "POST",
    headers: { Prefer: "return=minimal" },
    body: JSON.stringify({
      actor_discord_id: user.id,
      actor_name: user.displayName,
      action: event.action || "update",
      entity_type: event.entity_type || "attendance",
      entity_id: event.entity_id || null,
      details: event.details || {}
    })
  });
  if (!row.ok) {
    console.error("Attendance administration audit append failed:", row.status);
    return false;
  }
  await forwardAuditToDiscord(user, event);
  return true;
}

async function appendAudit(cfg, user, action, subjectId, actionId, extra) {
  const r = await db(cfg, "audit_logs", {
    method: "POST", headers: { Prefer: "return=minimal" },
    body: JSON.stringify({
      actor_discord_id: user.id, actor_name: user.displayName,
      action: action === "dismissal" ? "delete" : "create",
      entity_type: "disciplinary_action", entity_id: actionId,
      details: { target_discord_id: subjectId, action_type: action, ...extra }
    })
  });
  if (!r.ok) console.error("Disciplinary audit append failed:", r.status);
}
async function listResignationRequests(cfg, res, discordUserId) {
  const fields = "id,discord_user_id,display_name,member_name,reason,status,source,avatar_url,submitted_at,created_at,reviewed_by_name,review_note,reviewed_at,dm_status,publish_status,publication_channel_id,publication_message_id";
  const query = new URLSearchParams({
    select: discordUserId ? fields : fields + ",discord_message_url",
    order: "created_at.desc,id.desc",
    limit: discordUserId ? "100" : "500"
  });
  if (discordUserId) query.set("discord_user_id", "eq." + discordUserId);
  const response = await db(cfg, "resignation_requests?" + query);
  if (!response.ok) return json(res, 502, { error: "تعذّر تحميل طلبات الاستقالة." });
  const requests = await response.json();
  if (!Array.isArray(requests)) return json(res, 502, { error: "تعذّر قراءة قائمة طلبات الاستقالة." });
  return json(res, 200, { requests });
}

async function submitResignationRequest(cfg, user, body, res) {
  const memberName = typeof body.member_name === "string" ? body.member_name.trim().replace(/\s+/g, " ") : "";
  const reason = typeof body.reason === "string" ? body.reason.trim() : "";
  if (memberName.length < 2 || memberName.length > 100 || reason.length < 3 || reason.length > 2000) {
    return json(res, 400, { error: "اكتب الاسم العسكري من حرفين إلى 100 حرف وسبب الاستقالة من 3 إلى 2000 حرف." });
  }
  const query = new URLSearchParams({
    discord_user_id: "eq." + user.id, select: "display_name,username,avatar_url,is_active,is_banned", limit: "1"
  });
  const profileResponse = await db(cfg, "staff_profiles?" + query);
  if (!profileResponse.ok) return json(res, 503, { error: "تعذّر التحقق من ملف العضو." });
  const [profile] = await profileResponse.json();
  if (!profile?.is_active || profile.is_banned) return json(res, 403, { error: "يجب أن يكون حساب الموظف نشطًا." });
  const member = await getGuildMemberOrNull(cfg, user.id);
  if (!member) return json(res, 409, { error: "حسابك غير موجود حاليًا في سيرفر Discord." });
  const insert = await db(cfg, "resignation_requests", {
    method: "POST", headers: { Prefer: "return=representation" },
    body: JSON.stringify({
      discord_user_id: user.id, display_name: profile.display_name || profile.username || memberName,
      member_name: memberName, reason, status: "pending", source: "website",
      avatar_url: profile.avatar_url || discordAvatarUrl(member, cfg.guildId), submitted_at: new Date().toISOString()
    })
  });
  if (insert.status === 409) return json(res, 409, { error: "عندك طلب استقالة قيد المراجعة بالفعل. هتلاقيه في طلباتك." });
  if (!insert.ok) return json(res, 502, { error: "تعذّر تسجيل طلب الاستقالة." });
  const [request] = await insert.json();
  if (!request?.id) return json(res, 502, { error: "تعذّر تأكيد حفظ طلب الاستقالة." });
  try {
    await appendAttendanceAdminAudit(cfg, user, {
      action: "create", entity_type: "resignation_request", entity_id: request.id,
      details: { type: "تسجيل طلب استقالة", target_discord_id: user.id, source: "website" }
    });
  } catch (error) { console.error("Resignation request audit failed:", error?.status || "unknown"); }
  return json(res, 201, { ok: true, request });
}

async function reviewResignationRequest(cfg, user, body, res) {
  const id = String(body.id || ""), status = String(body.status || ""), note = typeof body.review_note === "string" ? body.review_note.trim() : "";
  if (!resignationIdPattern.test(id) || !["approved", "rejected"].includes(status) || (status === "rejected" && note.length < 3) || note.length > 1000) return json(res, 400, { error: "بيانات قرار الاستقالة غير صحيحة." });
  const response = await db(cfg, "resignation_requests?id=eq." + encodeURIComponent(id) + "&status=eq.pending&select=id,discord_user_id,display_name,member_name,reason,reviewed_at&limit=1");
  if (!response.ok) return json(res, 503, { error: "تعذّر تحميل طلب الاستقالة." });
  const [row] = await response.json();
  if (!row) return json(res, 409, { error: "الطلب غير موجود أو تمت مراجعته." });
  const stamp = new Date().toISOString();
  if (status === "rejected") {
    const update = await db(cfg, "resignation_requests?id=eq." + id + "&status=eq.pending", { method: "PATCH", headers: { Prefer: "return=representation" }, body: JSON.stringify({ status, reviewed_by_discord_id: user.id, reviewed_by_name: user.displayName, review_note: note, reviewed_at: stamp, updated_at: stamp, dm_status: "not_sent" }) });
    if (!update.ok || !(await update.json())[0]) return json(res, 409, { error: "تعذّر حفظ قرار الرفض." });
    return json(res, 200, { ok: true, request: { ...row, status, reviewed_by_name: user.displayName, review_note: note, reviewed_at: stamp, dm_status: "not_sent" } });
  }
  const plan = await prepareResignationRoleRemoval(cfg, row.discord_user_id);
  const claim = await db(cfg, "resignation_requests?id=eq." + id + "&status=eq.pending&reviewed_at=is.null", { method: "PATCH", headers: { Prefer: "return=representation" }, body: JSON.stringify({ reviewed_at: stamp, reviewed_by_discord_id: user.id, reviewed_by_name: user.displayName, updated_at: stamp }) });
  if (!claim.ok || !(await claim.json())[0]) return json(res, 409, { error: "تعذّر حجز اعتماد الطلب. حدّث القائمة." });
  let cleanup, roleRemovalStarted = false;
  try {
    roleRemovalStarted = true;
    cleanup = await applyResignationRoleRemoval(cfg, row.discord_user_id, plan);
    const retired = await rpc(cfg, "complete_resignation_approval", { p_request_id: id, p_claim: stamp, p_actor_id: user.id, p_actor_name: user.displayName || user.username, p_remaining_roles: cleanup.remainingRoleIds });
    let dmStatus = "not_sent", dmError = null;
    try {
      await sendDirectNotice(cfg, row.discord_user_id, { title: "تم اعتماد طلب الاستقالة", description: "تم اعتماد طلب استقالتك من S.W.A.T. REDLINE.", color: 0xD99A24, footer: { text: "S.W.A.T. REDLINE • RESIGNATION" }, timestamp: new Date().toISOString() });
      dmStatus = "sent";
    } catch (error) { dmStatus = "failed"; dmError = String(error?.code || error?.status || "delivery_failed").slice(0, 80); }
    await db(cfg, "resignation_requests?id=eq." + encodeURIComponent(id), { method: "PATCH", body: JSON.stringify({ dm_status: dmStatus, dm_error: dmError }) }).catch(() => null);
    return json(res, 200, { ok: true, request: { ...row, ...retired, publish_status: "not_published", dm_status: dmStatus }, publish_required: true });
  } catch (error) {
    if (roleRemovalStarted) await discord(cfg, "/guilds/" + cfg.guildId + "/members/" + row.discord_user_id, { method: "PATCH", body: JSON.stringify({ roles: plan.originalRoles }) }).catch(() => {});
    await db(cfg, "resignation_requests?id=eq." + id + "&reviewed_at=eq." + encodeURIComponent(stamp), { method: "PATCH", body: JSON.stringify({ reviewed_at: null, reviewed_by_discord_id: null, reviewed_by_name: null, updated_at: new Date().toISOString() }) }).catch(() => {});
    throw error;
  }
}

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  const requestUrl = new URL(req.url, "https://portal.invalid");
  if (requestUrl.searchParams.get("task") === "expire") {
    if (req.method !== "POST") {
      res.setHeader("Allow", "POST");
      return json(res, 405, { error: "طريقة الطلب غير مسموح بها." });
    }
    if (!cronAuthorized(req)) return json(res, 401, { error: "يلزم التحقق من صلاحية مهمة الجدولة." });
    const cronCfg = getConfig();
    if (cronCfg.error) return json(res, 503, { error: cronCfg.error });
    try {
      const expiry = await processExpiredWarningRoles(cronCfg);
      const attendance = await processAutomaticAttendanceDiscipline(cronCfg);
      return json(res, 200, {
        ok: expiry.ok !== false && attendance.ok !== false,
        warning_role_expiry: expiry,
        attendance_discipline: attendance
      });
    } catch (error) {
      console.error("Warning/attendance automation cron failed:", error?.detail || error?.message || "unknown");
      return json(res, 502, { error: "فشلت معالجة انتهاء صلاحية الإنذارات أو إجراءات الغياب التلقائية." });
    }
  }
  const user = readSession(req);
  if (!user) return json(res, 401, { error: "يجب تسجيل الدخول أولًا." });
  if (requestUrl.searchParams.get("attention_alerts") === "1") {
    return attentionAlertsApi(req, res, user);
  }
  const cfg = getConfig();
  if (cfg.error) return json(res, 503, { error: cfg.error });
  try {
    const params = new URL(req.url, "https://portal.invalid").searchParams;
    if (req.method === "GET" && params.get("diagnostics") === "1") {
      await requireManager(cfg, user);
      const diagnostics = await warningDiagnostics(cfg, user);
      return json(res, 200, diagnostics);
    }
    if (req.method === "GET" && params.get("my_leave_requests") === "1") {
      await requireActiveStaff(cfg, user);
      const q = new URLSearchParams({
        discord_user_id: "eq." + user.id,
        select: "id,reason,military_name,requested_duration_days,start_date,end_date,status,review_note,reviewed_at,cutoff_date,cut_reason,cut_dm_status,created_at",
        order: "created_at.desc",
        limit: "100"
      });
      const response = await db(cfg, "attendance_leave_requests?" + q.toString());
      if (!response.ok) throw new Error("تعذّر تحميل طلبات إجازتك.");
      return json(res, 200, { requests: await response.json() });
    }
    if (req.method === "GET" && params.get("my_resignation_requests") === "1") {
      await requireActiveStaff(cfg, user);
      return await listResignationRequests(cfg, res, user.id);
    }
    if (req.method === "GET" && params.get("resignation_requests") === "1") {
      await requireManager(cfg, user);
      return await listResignationRequests(cfg, res);
    }
    if (req.method === "POST") {
      if (!requireSameOrigin(req, res)) return;
      const input = typeof req.body === "string" ? (() => { try { return JSON.parse(req.body); } catch { return {}; } })() : (req.body || {});
      if (input.action === "submit_resignation_request") {
        await requireActiveStaff(cfg, user);
        return await submitResignationRequest(cfg, user, input, res);
      }
      await requireManager(cfg, user);
      if (input.action === "review_resignation_request") return await reviewResignationRequest(cfg, user, input, res);
    } else await requireManager(cfg, user);
    if (req.method === "GET" && new URL(req.url, "https://portal.invalid").searchParams.get("access") === "1") {
      return json(res, 200, { authorized: true });
    }
    if (req.method === "GET" && params.get("dismissal_card_member") === "1") {
      const targetId = String(params.get("discord_user_id") || "").trim();
      if (!/^\d{15,22}$/.test(targetId)) {
        return json(res, 400, { error: "معرّف عضو Discord غير صالح." });
      }
      try {
        const member = await discord(cfg, "/guilds/" + cfg.guildId + "/members/" + targetId);
        if (!member?.user?.id) {
          return json(res, 502, { error: "لم يرجع Discord بيانات العضو المطلوبة." });
        }
        return json(res, 200, {
          member: {
            id: String(member.user.id),
            name: discordName(member),
            avatar_url: discordAvatarUrl(member, cfg.guildId)
          }
        });
      } catch (error) {
        const status = Number(error?.status || 0);
        if (status === 404) {
          return json(res, 404, { error: "هذا العضو غير موجود حاليًا في سيرفر Discord." });
        }
        console.error("Disciplinary card member lookup failed:", status, error?.code || error?.message || "unknown");
        return json(res, 502, {
          error: status === 403
            ? "البوت لا يستطيع قراءة هذا العضو من Discord. تحقق من صلاحياته وعضويته في السيرفر."
            : "تعذّر جلب صورة واسم العضو من Discord. حاول مرة أخرى بعد قليل."
        });
      }
    }
    if (req.method === "GET" && params.get("attendance") === "1") {
      const data = await listAttendanceDashboard(cfg);
      return json(res, 200, {
        ...data,
        owner_attendance_controls: Boolean(user.isOwner && user.id === process.env.DISCORD_OWNER_ID)
      });
    }
    if (req.method === "GET" && params.get("leave_requests") === "1") {
      const q = new URLSearchParams({
        select: "id,discord_user_id,display_name,military_name,requested_duration_days,avatar_url,reason,start_date,end_date,approved_duration_days,status,source,discord_channel_id,discord_message_id,discord_message_url,discord_interaction_id,submitted_at,acknowledgement_message_id,reviewed_by_discord_id,reviewed_by_name,review_note,reviewed_at,dm_status,dm_error,cutoff_date,cut_by_discord_id,cut_by_name,cut_at,cut_reason,cut_dm_status,cut_dm_error,created_at",
        order: "created_at.desc",
        limit: "500"
      });
      const response = await db(cfg, "attendance_leave_requests?" + q.toString());
      if (!response.ok) throw new Error("تعذّر تحميل طلبات الإجازة.");
      return json(res, 200, { requests: await response.json() });
    }
    if (req.method === "GET") {
      const data = await listData(cfg, params.get("include_archived") === "1");
      return json(res, 200, data);
    }
    if (req.method !== "POST") {
      res.setHeader("Allow", "GET, POST");
      return json(res, 405, { error: "طريقة الطلب غير مسموح بها." });
    }
    const body = typeof req.body === "string" ? (() => { try { return JSON.parse(req.body); } catch { return {}; } })() : (req.body || {});
    if (body.action === "submit_attendance_leave") await requireActiveStaff(cfg, user);
    else await requireManager(cfg, user);

    if (body.action === "resume_pending") {
      const targetId = String(body.discord_user_id || "");
      const actionId = String(body.action_id || "");
      if (!/^\d{15,22}$/.test(targetId) ||
          !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(actionId)) {
        return json(res, 400, { ok: false, error: "بيانات الإجراء المعلّق غير صحيحة." });
      }
      try {
        const result = await resumePendingDisciplinaryAction(cfg, user, targetId, actionId);
        return json(res, 200, result);
      } catch (error) {
        console.error("Pending disciplinary action recovery failed:", error?.detail || error?.message || "unknown");
        return json(res, error.status || 502, { ok: false, error: error.message || "تعذّر استكمال الإجراء المعلّق." });
      }
    }

    if (body.action === "save_attendance_absence_count_override") {
      if (!user.isOwner || !process.env.DISCORD_OWNER_ID || user.id !== process.env.DISCORD_OWNER_ID) {
        return json(res, 403, { error: "تعديل عداد الغياب متاح لمالك السيرفر فقط." });
      }
      const targetId = String(body.discord_user_id || "");
      const absenceDays = Number(body.absence_days);
      const bypassCooldown = body.bypass_disciplinary_cooldown === true;
      const today = riyadhDateKey(new Date());
      if (!/^\d{15,22}$/.test(targetId) || targetId === process.env.DISCORD_OWNER_ID ||
          !Number.isInteger(absenceDays) || absenceDays < 0 || absenceDays > 90) {
        return json(res, 400, { error: "اختر عضوًا نشطًا وأدخل عدد غياب صحيحًا من 0 إلى 90." });
      }
      const profileQuery = new URLSearchParams({
        discord_user_id: "eq." + targetId, is_active: "eq.true", is_banned: "eq.false",
        select: "discord_user_id,display_name,username", limit: "1"
      });
      const profileResponse = await db(cfg, "staff_profiles?" + profileQuery.toString());
      if (!profileResponse.ok) return json(res, 503, { error: "تعذّر التحقق من ملف العضو." });
      const profile = (await profileResponse.json())[0];
      if (!profile) return json(res, 404, { error: "لا يمكن تعديل إلا ملف موظف نشط." });
      const member = await getGuildMemberOrNull(cfg, targetId);
      if (!member || !Array.isArray(member.roles) || !member.roles.includes(cfg.swatRoleId)) {
        return json(res, 409, { error: "العضو لا يحمل رتبة S.W.A.T الحالية في Discord." });
      }
      if (await isAttendanceExempt(cfg, targetId)) {
        return json(res, 409, { error: "ألغِ إعفاء البصمة قبل تعديل عداد الغياب." });
      }
      const leaveQuery = new URLSearchParams({
        discord_user_id: "eq." + targetId, status: "eq.approved",
        start_date: "lte." + today, end_date: "gte." + today,
        or: "(cutoff_date.is.null,cutoff_date.gt." + today + ")",
        select: "id", limit: "1"
      });
      const leaveResponse = await db(cfg, "attendance_leave_requests?" + leaveQuery.toString());
      if (!leaveResponse.ok) return json(res, 503, { error: "تعذّر التحقق من الإجازة الحالية." });
      if ((await leaveResponse.json()).length) {
        return json(res, 409, { error: "لا يمكن تعديل عداد الغياب أثناء إجازة معتمدة." });
      }
      const latestStamp = await latestAttendanceForMember(cfg, targetId);
      if (latestStamp && String(latestStamp.attendance_date || "").slice(0, 10) === today) {
        return json(res, 409, { error: "للعضو بصمة فعلية اليوم؛ لا يمكن تسجيل اليوم كغياب." });
      }
      const saved = await rpc(cfg, "save_swat_attendance_absence_count_override", {
        p_discord_user_id: targetId,
        p_absence_days: absenceDays,
        p_effective_date: today,
        p_bypass_disciplinary_cooldown: bypassCooldown,
        p_actor_discord_id: user.id,
        p_actor_name: user.displayName || user.username
      });
      try {
        await appendAttendanceAdminAudit(cfg, user, {
          action: "update",
          entity_type: "attendance_absence_count_override",
          entity_id: targetId,
          details: {
            type: "تصحيح عداد الغياب بواسطة مالك السيرفر",
            detail: "ضُبط عداد الغياب للعضو " + (profile.display_name || profile.username || targetId) +
              " إلى " + absenceDays + " يومًا من " + today + " بتوقيت الرياض. لم تُنشأ بصمة فعلية؛ تم تسجيل اليوم غيابًا يدويًا." +
              (bypassCooldown ? " سُمِح للمرحلة التالية بتجاوز مهلة السبعة أيام لهذا التصحيح فقط." : ""),
            target_discord_id: targetId,
            absence_days: absenceDays,
            effective_date: today,
            bypass_disciplinary_cooldown: bypassCooldown
          }
        });
      } catch (auditError) {
        console.error("Attendance absence count audit forwarding failed:", auditError?.message || "unknown");
      }
      return json(res, 200, {
        ok: true,
        absence_days: absenceDays,
        effective_date: today,
        bypass_disciplinary_cooldown: bypassCooldown,
        next_automatic_evaluation: "within_one_minute"
      });
    }

    if (body.action === "save_attendance_day_overrides") {
      if (!user.isOwner || !process.env.DISCORD_OWNER_ID || user.id !== process.env.DISCORD_OWNER_ID) {
        return json(res, 403, { error: "تعديل أيام البصمة متاح لمالك السيرفر فقط." });
      }
      const targetId = String(body.discord_user_id || "");
      const suppliedRows = Array.isArray(body.days) ? body.days : null;
      const today = riyadhDateKey(new Date());
      const todayOrdinal = dateOrdinal(today);
      const expectedDates = Array.from({ length: 7 }, (_, index) =>
        new Date((todayOrdinal - 6 + index) * 86400000).toISOString().slice(0, 10)
      );
      if (!/^\d{15,22}$/.test(targetId) || !suppliedRows || suppliedRows.length !== 7) {
        return json(res, 400, { error: "اختر عضوًا وأرسل حالة الأيام السبعة كاملة." });
      }
      const normalizedRows = suppliedRows.map(row => ({
        attendance_date: String(row?.attendance_date || ""),
        status: String(row?.status || "")
      })).sort((a, b) => a.attendance_date.localeCompare(b.attendance_date));
      if (normalizedRows.some((row, index) => row.attendance_date !== expectedDates[index] ||
          !["actual", "present", "absent"].includes(row.status))) {
        return json(res, 400, { error: "يجب أن تغطي التعديلات آخر سبعة أيام بتوقيت الرياض فقط." });
      }
      const profileQuery = new URLSearchParams({
        discord_user_id: "eq." + targetId,
        is_active: "eq.true",
        is_banned: "eq.false",
        select: "discord_user_id,display_name,username,created_at,attendance_restarted_at",
        limit: "1"
      });
      const assignmentQuery = new URLSearchParams({
        discord_user_id: "eq." + targetId, department: "eq.swat", status: "eq.assigned",
        select: "created_at", limit: "1"
      });
      const stateQuery = new URLSearchParams({
        channel_id: "eq." + (process.env.ATTENDANCE_CHANNEL_ID || "1569735227146768434"),
        select: "initialized_at", limit: "1"
      });
      const [profileResponse, assignmentResponse, stateResponse] = await Promise.all([
        db(cfg, "staff_profiles?" + profileQuery.toString()),
        db(cfg, "staff_department_assignments?" + assignmentQuery.toString()),
        db(cfg, "attendance_sync_state?" + stateQuery.toString())
      ]);
      if (!profileResponse.ok || !assignmentResponse.ok || !stateResponse.ok) {
        return json(res, 503, { error: "تعذّر التحقق من ملف العضو أو تاريخ انضمامه إلى S.W.A.T." });
      }
      const [profileRows, assignmentRows, stateRows] = await Promise.all([
        profileResponse.json(), assignmentResponse.json(), stateResponse.json()
      ]);
      const profile = profileRows[0];
      if (!profile) return json(res, 404, { error: "لا يمكن تعديل إلا ملف موظف نشط." });
      const member = await getGuildMemberOrNull(cfg, targetId);
      if (!member || !Array.isArray(member.roles) || !member.roles.includes(cfg.swatRoleId)) {
        return json(res, 409, { error: "العضو لا يحمل رتبة S.W.A.T الحالية في Discord." });
      }
      const baselineMs = Math.max(
        Date.parse(profile.created_at || "") || 0,
        Date.parse(profile.attendance_restarted_at || "") || 0,
        Date.parse(assignmentRows[0]?.created_at || "") || 0,
        Date.parse(member.joined_at || "") || 0,
        Date.parse(stateRows[0]?.initialized_at || "") || 0
      );
      const eligibleFrom = riyadhDateKey(new Date(baselineMs || Date.now()));
      if (normalizedRows.some(row => row.attendance_date < eligibleFrom && row.status !== "actual")) {
        return json(res, 409, { error: "لا يمكن تعديل أيام سابقة على تاريخ انضمام العضو إلى S.W.A.T." });
      }
      const saved = await rpc(cfg, "save_swat_attendance_day_overrides", {
        p_discord_user_id: targetId,
        p_actor_discord_id: user.id,
        p_actor_name: user.displayName || user.username,
        p_rows: normalizedRows
      });
      try {
        await appendAttendanceAdminAudit(cfg, user, {
          action: "update",
          entity_type: "attendance_day_overrides",
          entity_id: targetId,
          details: {
            type: "تصحيح أيام البصمة بواسطة مالك السيرفر",
            detail: "تم تصحيح سجل آخر سبعة أيام للعضو " + (profile.display_name || profile.username || targetId) + ". يعيد المجدول تقييم المرحلة التأديبية تلقائيًا.",
            target_discord_id: targetId,
            attendance_days: normalizedRows
          }
        });
      } catch (auditError) {
        console.error("Attendance day override audit forwarding failed:", auditError?.message || "unknown");
      }
      return json(res, 200, {
        ok: true,
        saved: Number(saved?.saved || 0),
        reset_to_actual: Number(saved?.reset_to_actual || 0),
        next_automatic_evaluation: "within_one_minute"
      });
    }

    if (body.action === "save_attendance_exemptions") {
      const selectedIds = Array.isArray(body.discord_user_ids)
        ? [...new Set(body.discord_user_ids.map(value => String(value || "")))]
        : null;
      const reason = typeof body.reason === "string" ? body.reason.trim() : "";
      if (!selectedIds || selectedIds.length > 100 || selectedIds.some(id => !/^\d{15,22}$/.test(id)) ||
          reason.length > 1000) {
        return json(res, 400, { error: "قائمة الأعضاء أو سبب الإعفاء غير صالح." });
      }
      const staffQuery = new URLSearchParams({
        select: "discord_user_id,display_name,username,is_active,is_banned",
        is_active: "eq.true",
        is_banned: "eq.false",
        order: "display_name.asc",
        limit: "1000"
      });
      const [staffResponse, existingResponse] = await Promise.all([
        db(cfg, "staff_profiles?" + staffQuery.toString()),
        db(cfg, "attendance_exemptions?select=discord_user_id,reason,enabled&limit=1000")
      ]);
      if (!staffResponse.ok || !existingResponse.ok) {
        return json(res, 503, { error: "تعذّر تحميل الأعضاء أو إعدادات الإعفاء الحالية." });
      }
      const [staffRows, existingRows] = await Promise.all([staffResponse.json(), existingResponse.json()]);
      const existingById = new Map(existingRows.map(row => [String(row.discord_user_id), row]));
      const membership = await mapConcurrent(staffRows, 8, async profile => {
        const member = await getGuildMemberOrNull(cfg, profile.discord_user_id);
        return member && Array.isArray(member.roles) && member.roles.includes(cfg.swatRoleId)
          ? profile : null;
      });
      const currentSwat = membership.filter(Boolean);
      const currentIds = new Set(currentSwat.map(profile => String(profile.discord_user_id)));
      if (selectedIds.some(id => !currentIds.has(id))) {
        return json(res, 409, { error: "تغيرت عضوية أحد الأشخاص في رتبة S.W.A.T. حدّث القائمة ثم أعد الحفظ." });
      }
      const selected = new Set(selectedIds);
      const updatedAt = new Date().toISOString();
      // Only persist state transitions (or an explicitly supplied reason change).
      // In particular, do not refresh timestamps for unchanged non-exempt staff:
      // their absence clock must never reset when somebody else's exemption is saved.
      const rows = currentSwat.flatMap(profile => {
        const id = String(profile.discord_user_id);
        const enabled = selected.has(id);
        const previous = existingById.get(id);
        const wasEnabled = previous?.enabled === true;
        const reasonChanged = enabled && Boolean(reason) && reason !== String(previous?.reason || "");
        if (!previous && !enabled) return [];
        if (wasEnabled === enabled && !reasonChanged) return [];
        return [{
          discord_user_id: id,
          enabled,
          reason: enabled ? (reason || previous?.reason || "") : (previous?.reason || ""),
          created_by_discord_id: user.id,
          created_by_name: user.displayName,
          updated_at: updatedAt
        }];
      });
      if (rows.length) {
        const saveResponse = await db(cfg, "attendance_exemptions?on_conflict=discord_user_id", {
          method: "POST",
          headers: { Prefer: "resolution=merge-duplicates,return=minimal" },
          body: JSON.stringify(rows)
        });
        if (!saveResponse.ok) {
          console.error("Attendance exemptions batch save failed:", saveResponse.status, (await saveResponse.text()).slice(0,300));
          return json(res, 502, { error: "تعذّر حفظ إعدادات الإعفاء." });
        }
      }
      await appendAttendanceAdminAudit(cfg, user, {
        action: "update",
        entity_type: "attendance_exemptions",
        entity_id: "swat-members",
        details: {
          type: "تحديث قائمة المعفيين من البصمة",
          detail: "تم تحديث إعدادات إعفاء البصمة. عدد المعفيين الحالي: " + selected.size + ".",
          exempt_member_ids: selectedIds,
          exempt_count: selected.size
        }
      });
      return json(res, 200, { ok: true, exempt_count: selected.size, managed_members: rows.length });
    }

    if (body.action === "set_attendance_exemption") {
      const targetId = String(body.discord_user_id || "");
      const enabled = body.enabled === true;
      const reason = typeof body.reason === "string" ? body.reason.trim() : "";
      if (!/^\d{15,22}$/.test(targetId) || reason.length > 1000) {
        return json(res, 400, { error: "راجع معرّف العضو وسبب الإعفاء." });
      }
      if (targetId === process.env.DISCORD_OWNER_ID) {
        return json(res, 403, { error: "لا يمكن تغيير حالة إعفاء المالك المحمي." });
      }
      const profileQuery = new URLSearchParams({
        discord_user_id: "eq." + targetId,
        select: "discord_user_id,display_name,username,is_active,is_banned",
        limit: "1"
      });
      const profileResponse = await db(cfg, "staff_profiles?" + profileQuery.toString());
      if (!profileResponse.ok) return json(res, 503, { error: "تعذّر التحقق من ملف العضو." });
      const profile = (await profileResponse.json())[0];
      if (!profile || profile.is_active !== true || profile.is_banned === true) {
        return json(res, 404, { error: "لا يمكن إدارة الإعفاء إلا لعضو S.W.A.T نشط." });
      }
      const discordMember = await getGuildMemberOrNull(cfg, targetId);
      if (!discordMember || !Array.isArray(discordMember.roles) || !discordMember.roles.includes(cfg.swatRoleId)) {
        return json(res, 409, { error: "العضو لا يحمل رتبة S.W.A.T الحالية في Discord." });
      }
      const now = new Date().toISOString();
      const writeResponse = enabled
        ? await db(cfg, "attendance_exemptions?on_conflict=discord_user_id", {
            method: "POST",
            headers: { Prefer: "resolution=merge-duplicates,return=representation" },
            body: JSON.stringify({
              discord_user_id: targetId,
              reason,
              enabled: true,
              created_by_discord_id: user.id,
              created_by_name: user.displayName,
              updated_at: now
            })
          })
        : await db(cfg, "attendance_exemptions?discord_user_id=eq." + targetId + "&enabled=eq.true", {
            method: "PATCH",
            headers: { Prefer: "return=representation" },
            body: JSON.stringify({
              enabled: false,
              created_by_discord_id: user.id,
              created_by_name: user.displayName,
              updated_at: now
            })
          });
      if (!writeResponse.ok) {
        console.error("Attendance exemption save failed:", writeResponse.status, (await writeResponse.text()).slice(0,300));
        return json(res, 502, { error: "تعذّر حفظ إعداد الإعفاء." });
      }
      await appendAttendanceAdminAudit(cfg, user, {
        action: "update",
        entity_type: "attendance_exemption",
        entity_id: targetId,
        details: {
          type: enabled ? "تفعيل إعفاء البصمة" : "إلغاء إعفاء البصمة",
          detail: (enabled ? "تم إعفاء " : "تم إلغاء إعفاء ") + (profile.display_name || profile.username || targetId) + " من إلزامية البصمة.",
          target_discord_id: targetId,
          enabled,
          reason
        }
      });
      return json(res, 200, { ok: true, discord_user_id: targetId, enabled });
    }

    if (body.action === "create_attendance_leave" || body.action === "submit_attendance_leave") {
      const selfRequest = body.action === "submit_attendance_leave";
      const targetId = selfRequest ? user.id : String(body.discord_user_id || "");
      const reason = typeof body.reason === "string" ? body.reason.trim() : "";
      const startDate = String(body.start_date || "");
      const endDate = String(body.end_date || "");
      const isValidDate = value => {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
        const parsed = new Date(value + "T00:00:00.000Z");
        return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0,10) === value;
      };
      if (!/^\d{15,22}$/.test(targetId) || reason.length < 3 || reason.length > 1000 ||
          !isValidDate(startDate) || !isValidDate(endDate) || endDate < startDate) {
        return json(res, 400, { error: "راجع العضو وسبب الإجازة وتاريخ البداية والنهاية." });
      }
      const profileQuery = new URLSearchParams({
        discord_user_id: "eq." + targetId,
        select: "discord_user_id,display_name,username,is_active,is_banned",
        limit: "1"
      });
      const profileResponse = await db(cfg, "staff_profiles?" + profileQuery.toString());
      if (!profileResponse.ok) return json(res, 503, { error: "تعذّر التحقق من ملف العضو." });
      const profile = (await profileResponse.json())[0];
      if (!profile || profile.is_active !== true || profile.is_banned === true) {
        return json(res, 404, { error: "لا يمكن تسجيل إجازة إلا لعضو S.W.A.T نشط." });
      }
      const discordMember = await getGuildMemberOrNull(cfg, targetId);
      if (!discordMember || !Array.isArray(discordMember.roles) || !discordMember.roles.includes(cfg.swatRoleId)) {
        return json(res, 409, { error: "العضو لا يحمل رتبة S.W.A.T الحالية في Discord." });
      }
      const insertResponse = await db(cfg, "attendance_leave_requests", {
        method: "POST",
        headers: { Prefer: "return=representation" },
        body: JSON.stringify({
          discord_user_id: targetId,
          display_name: profile.display_name || profile.username || "SWAT Member",
          reason,
          start_date: startDate,
          end_date: endDate,
          status: "pending"
        })
      });
      if (!insertResponse.ok) {
        console.error("Attendance leave creation failed:", insertResponse.status, (await insertResponse.text()).slice(0,300));
        return json(res, 502, { error: "تعذّر تسجيل طلب الإجازة." });
      }
      const created = (await insertResponse.json())[0];
      try { await appendAttendanceAdminAudit(cfg, user, {
        action: "create",
        entity_type: "attendance_leave_request",
        entity_id: created?.id || targetId,
        details: {
          type: "تسجيل طلب إجازة",
          detail: "تم تسجيل طلب إجازة لـ " + (profile.display_name || profile.username || targetId) + ".",
          target_discord_id: targetId,
          start_date: startDate,
          end_date: endDate
        }
      }); } catch (auditError) { console.error("Leave request audit forwarding failed:", auditError?.message || "unknown"); }
      return json(res, 200, { ok: true, request: created });
    }

    if (body.action === "review_attendance_leave") {
      const requestId = String(body.id || "");
      const status = String(body.status || "");
      const note = typeof body.review_note === "string" ? body.review_note.trim() : "";
      const startDate = String(body.start_date || "");
      const durationDays = Number(body.duration_days);
      const isValidDate = value => {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
        const parsed = new Date(value + "T00:00:00.000Z");
        return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0,10) === value;
      };

      if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(requestId) ||
          !["approved","rejected"].includes(status) || note.length > 1000) {
        return json(res, 400, { error: "بيانات مراجعة الإجازة غير صحيحة." });
      }
      if (status === "rejected" && note.length < 3) {
        return json(res, 400, { error: "اكتب سبب رفض واضحًا لا يقل عن 3 أحرف." });
      }
      if (status === "approved" &&
          (!isValidDate(startDate) || !Number.isInteger(durationDays) || durationDays < 1 || durationDays > 365)) {
        return json(res, 400, { error: "حدد تاريخ بداية صحيحًا ومدة إجازة من يوم إلى 365 يومًا." });
      }
      if (status === "approved" && startDate < riyadhDateKey(new Date())) {
        return json(res, 400, { error: "لا يمكن اعتماد إجازة بتاريخ بداية سابق لليوم بتوقيت الرياض." });
      }

      const pendingQuery = new URLSearchParams({
        id: "eq." + requestId,
        status: "eq.pending",
        select: "id,discord_user_id,display_name,military_name,requested_duration_days,reason,source",
        limit: "1"
      });
      const pendingResponse = await db(cfg, "attendance_leave_requests?" + pendingQuery.toString());
      if (!pendingResponse.ok) {
        return json(res, 503, { error: "تعذّر تحميل طلب الإجازة قبل اتخاذ القرار." });
      }
      const pending = (await pendingResponse.json())[0];
      if (!pending) return json(res, 409, { error: "تمت مراجعة هذا الطلب بالفعل أو لم يعد موجودًا." });

      let endDate = null;
      if (status === "approved") {
        const parts = startDate.split("-").map(Number);
        endDate = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2] + durationDays - 1)).toISOString().slice(0,10);

        const overlapQuery = new URLSearchParams({
          discord_user_id: "eq." + pending.discord_user_id,
          status: "eq.approved",
          start_date: "lte." + endDate,
          end_date: "gte." + startDate,
          or: "(cutoff_date.is.null,cutoff_date.gt." + startDate + ")",
          select: "id,start_date,end_date,cutoff_date",
          limit: "1"
        });
        const overlapResponse = await db(cfg, "attendance_leave_requests?" + overlapQuery.toString());
        if (!overlapResponse.ok) {
          return json(res, 503, { error: "تعذّر التحقق من تعارض الإجازة مع إجازة معتمدة أخرى." });
        }
        if ((await overlapResponse.json()).length) {
          return json(res, 409, { error: "لدى هذا الموظف إجازة معتمدة تتداخل مع التاريخ المحدد. اختر تاريخًا آخر." });
        }
      }

      const updateBody = {
        status,
        start_date: status === "approved" ? startDate : null,
        end_date: status === "approved" ? endDate : null,
        approved_duration_days: status === "approved" ? durationDays : null,
        reviewed_by_discord_id: user.id,
        reviewed_by_name: user.displayName,
        review_note: status === "rejected" ? note : null,
        reviewed_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
        dm_status: "not_sent",
        dm_error: null
      };
      const updateResponse = await db(cfg,
        "attendance_leave_requests?id=eq." + encodeURIComponent(requestId) + "&status=eq.pending",
        {
          method: "PATCH",
          headers: { Prefer: "return=representation" },
          body: JSON.stringify(updateBody)
        }
      );
      if (!updateResponse.ok) {
        console.error("Attendance leave review failed:", updateResponse.status, (await updateResponse.text()).slice(0,300));
        return json(res, 502, { error: "تعذّر حفظ قرار الإجازة." });
      }
      const updated = (await updateResponse.json())[0];
      if (!updated) return json(res, 409, { error: "تم اتخاذ قرار على هذا الطلب بالفعل." });

      try {
        await forwardAuditToDiscord(user, {
          action: "update",
          entity_type: "attendance_leave_request",
          entity_id: requestId,
          details: {
            type: status === "approved" ? "قبول طلب إجازة" : "رفض طلب إجازة",
            detail: (status === "approved" ? "تمت الموافقة على إجازة " : "تم رفض إجازة ") + updated.display_name + ".",
            target_discord_id: updated.discord_user_id,
            status,
            start_date: updated.start_date,
            end_date: updated.end_date,
            military_name: updated.military_name,
            requested_duration_days: updated.requested_duration_days,
            approved_duration_days: updated.approved_duration_days,
            review_note: note
          }
        });
      } catch (auditError) {
        console.error("Leave review audit forwarding failed:", auditError?.message || "unknown");
      }

      let dmStatus = "failed";
      let dmError = null;
      try {
        // Leave decisions are essential transactional notices; always attempt a DM.
          const formatDate = value => new Intl.DateTimeFormat("ar-SA", {
            timeZone: "Asia/Riyadh",
            year: "numeric",
            month: "long",
            day: "numeric"
          }).format(new Date(String(value) + "T12:00:00+03:00"));
          const embed = {
            title: status === "approved" ? "✅ تمت الموافقة على إجازتك" : "❌ تم رفض طلب الإجازة",
            description: status === "approved"
              ? "أنت حاليًا في إجازة معتمدة من **" + formatDate(updated.start_date) + "** إلى **" + formatDate(updated.end_date) + "** (شاملة يوم البداية والنهاية).\n\nخلال هذه الفترة لن تُطلب منك بصمة يومية، ولن تُحتسب عليك أيام غياب أو تُتخذ ضدك إجراءات غياب تلقائية."
              : "تم رفض طلب الإجازة المقدم من قبلك.\n\n**سبب الرفض:** " + note,
            color: status === "approved" ? 0x239B72 : 0xD92735,
            fields: [
              { name: "الاسم العسكري", value: String(updated.military_name || "—").slice(0, 100), inline: true },
              { name: "المدة المطلوبة", value: updated.requested_duration_days ? String(updated.requested_duration_days) + " يوم" : "—", inline: true },
              { name: "المدة المعتمدة", value: status === "approved" ? String(updated.approved_duration_days) + " يوم" : "—", inline: true },
              { name: "سبب الطلب", value: String(updated.reason || "—").slice(0, 1000), inline: false },
              { name: "قرار الإدارة", value: String(updated.reviewed_by_name || "الإدارة"), inline: true }
            ],
            footer: { text: "S.W.A.T. REDLINE • ATTENDANCE & LEAVE" },
            timestamp: new Date().toISOString()
          };
          await sendDirectNotice(cfg, updated.discord_user_id, embed);
          dmStatus = "sent";
      } catch (dmErrorValue) {
        dmStatus = "failed";
        dmError = String(dmErrorValue?.code || dmErrorValue?.message || "dm_delivery_failed").slice(0, 120);
        console.error("Leave decision DM failed:", dmError);
      }

      try {
        await db(cfg, "attendance_leave_requests?id=eq." + encodeURIComponent(requestId), {
          method: "PATCH",
          headers: { Prefer: "return=minimal" },
          body: JSON.stringify({ dm_status: dmStatus, dm_error: dmError, updated_at: new Date().toISOString() })
        });
      } catch (dmStatusSaveError) {
        console.error("Leave DM status save failed:", dmStatusSaveError?.message || "unknown");
      }

      return json(res, 200, {
        ok: true,
        request: { ...updated, dm_status: dmStatus, dm_error: dmError },
        dm_status: dmStatus,
        dm_error: dmError
      });
    }

    if (body.action === "cut_attendance_leave") {
      const requestId = String(body.id || "");
      const cutoffDate = String(body.cutoff_date || "");
      const reason = typeof body.reason === "string" ? body.reason.trim() : "";
      const isValidDate = value => {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
        const parsed = new Date(value + "T00:00:00.000Z");
        return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0,10) === value;
      };
      if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(requestId) ||
          !isValidDate(cutoffDate) || reason.length < 3 || reason.length > 1000) {
        return json(res, 400, { error: "بيانات إلغاء أو قطع الإجازة غير صحيحة." });
      }
      const existingQuery = new URLSearchParams({ id: "eq." + requestId, select: "id,discord_user_id,display_name,status,start_date,end_date,cutoff_date", limit: "1" });
      const existingResponse = await db(cfg, "attendance_leave_requests?" + existingQuery.toString());
      if (!existingResponse.ok) return json(res, 503, { error: "تعذّر تحميل طلب الإجازة المراد تعديله." });
      const existing = (await existingResponse.json())[0];
      if (!existing) return json(res, 404, { error: "طلب الإجازة غير موجود." });
      if (existing.status !== "approved" || existing.cutoff_date) return json(res, 409, { error: "لا يمكن إلغاء أو قطع إلا إجازة معتمدة لم يسبق تعديلها." });
      const today = riyadhDateKey(new Date());
      const startDate = String(existing.start_date || ""), endDate = String(existing.end_date || "");
      if (!isValidDate(startDate) || !isValidDate(endDate) || endDate < today) return json(res, 409, { error: "انتهت هذه الإجازة بالفعل ولا يمكن قطعها الآن." });
      const cancelled = cutoffDate <= startDate;
      if (cutoffDate < today || cutoffDate > endDate ||
          (cancelled && (startDate < today || cutoffDate !== startDate))) {
        return json(res, 400, { error: "اختر أول يوم لا تُحسب فيه الإجازة من اليوم وحتى نهاية الفترة. للإلغاء الكامل اختر تاريخ بداية الإجازة." });
      }
      const now = new Date().toISOString();
      const writeResponse = await db(cfg, "attendance_leave_requests?id=eq." + encodeURIComponent(requestId) + "&status=eq.approved&cutoff_date=is.null", {
        method: "PATCH", headers: { Prefer: "return=representation" },
        body: JSON.stringify({ status: cancelled ? "cancelled" : "approved", cutoff_date: cutoffDate, cut_by_discord_id: user.id, cut_by_name: user.displayName, cut_at: now, cut_reason: reason, cut_dm_status: "not_sent", cut_dm_error: null, updated_at: now })
      });
      if (!writeResponse.ok) {
        console.error("Attendance leave cutoff save failed:", writeResponse.status, (await writeResponse.text()).slice(0,300));
        return json(res, 502, { error: "تعذّر حفظ إلغاء أو قطع الإجازة." });
      }
      const updated = (await writeResponse.json())[0];
      if (!updated) return json(res, 409, { error: "تم تعديل الإجازة بالفعل؛ حدّث القائمة ثم حاول مرة أخرى." });
      let cutDmStatus = "sent", cutDmError = null;
      try {
        await sendDirectNotice(cfg, existing.discord_user_id, {
          title: cancelled ? "تم إلغاء إجازتك" : "تم قطع إجازتك",
          description: cancelled
            ? "تم إلغاء إجازتك دون احتساب أي يوم منها."
            : "تم قطع إجازتك اعتبارًا من " + cutoffDate + ". لا تُحسب إجازة من هذا التاريخ فصاعدًا.",
          color: cancelled ? 0xed6673 : 0xf0b44d,
          fields: [
            { name: "الفترة الأصلية", value: startDate + " إلى " + endDate, inline: false },
            { name: cancelled ? "الحالة" : "أول يوم غير مشمول", value: cancelled ? "ملغاة" : cutoffDate, inline: true },
            { name: "السبب", value: reason.slice(0,1000), inline: false }
          ],
          timestamp: now
        });
      } catch (error) { cutDmStatus = "failed"; cutDmError = String(error?.message || "فشل إرسال رسالة Discord الخاصة").slice(0,1000); }
      const dmSaveResponse = await db(cfg, "attendance_leave_requests?id=eq." + encodeURIComponent(requestId), {
        method: "PATCH", headers: { Prefer: "return=minimal" },
        body: JSON.stringify({ cut_dm_status: cutDmStatus, cut_dm_error: cutDmError, updated_at: new Date().toISOString() })
      });
      if (!dmSaveResponse.ok) console.error("Leave cutoff DM status save failed:", dmSaveResponse.status, (await dmSaveResponse.text()).slice(0,300));
      try {
        await appendAttendanceAdminAudit(cfg, user, {
          action: "update", entity_type: "attendance_leave_request", entity_id: requestId,
          details: {
            type: cancelled ? "إلغاء إجازة معتمدة" : "قطع إجازة معتمدة",
            detail: (cancelled ? "تم إلغاء إجازة " : "تم قطع إجازة ") + (existing.display_name || existing.discord_user_id) + " عند " + cutoffDate + ".",
            target_discord_id: existing.discord_user_id, original_start_date: startDate, original_end_date: endDate,
            cutoff_date: cutoffDate, reason, cut_dm_status: cutDmStatus
          }
        });
      } catch (auditError) { console.error("Leave cutoff audit forwarding failed:", auditError?.message || "unknown"); }
      return json(res, 200, { ok: true, request: { ...updated, cut_dm_status: cutDmStatus, cut_dm_error: cutDmError }, cut_dm_status: cutDmStatus, cut_dm_error: cutDmError });
    }

    if (body.action === "archive_subject" || body.action === "restore_subject") {
      const targetId = String(body.discord_user_id || "");
      const reason = typeof body.reason === "string" ? body.reason.trim() : "";
      const shouldArchive = body.action === "archive_subject";
      if (!/^\d{15,22}$/.test(targetId) || !reason || reason.length > 1000) {
        return json(res, 400, { error: "راجع معرّف العضو وسبب إزالة العضو من القائمة." });
      }
      if (targetId === process.env.DISCORD_OWNER_ID) {
        return json(res, 403, { error: "لا يمكن إزالة مالك السيرفر المحمي من قائمة الحالات." });
      }
      try {
        const result = await rpc(cfg, "set_disciplinary_subject_archive", {
          p_discord_user_id: targetId,
          p_is_archived: shouldArchive,
          p_reason: reason,
          p_actor_discord_id: user.id,
          p_actor_name: user.displayName
        });
        await forwardAuditToDiscord(user, {
          action: "update",
          entity_type: "disciplinary_subject",
          entity_id: targetId,
          details: {
            type: shouldArchive ? "إزالة عضو من قائمة الحالات" : "استعادة عضو إلى قائمة الحالات",
            detail: (shouldArchive ? "تمت إزالة " : "تمت استعادة ") + targetId + (shouldArchive ? " من قائمة الحالات الحالية مع الاحتفاظ بالتاريخ." : " إلى قائمة الحالات الحالية."),
            target_discord_id: targetId,
            reason
          }
        });
        return json(res, 200, { ok: true, is_archived: result.is_archived, before: result.before, after: result.after });
      } catch (error) {
        return json(res, error.status || 502, {
          error: error.message || "تعذّر تحديث ظهور العضو في قائمة الحالات."
        });
      }
    }

    if (body.action === "adjust_state") {
      const targetId = String(body.discord_user_id || "");
      const desiredLevel = Number(body.warning_level);
      const reason = typeof body.reason === "string" ? body.reason.trim() : "";
      const requestedName = typeof body.display_name === "string" ? body.display_name.trim() : "";
      if (!/^\d{15,22}$/.test(targetId) || ![0,1,2].includes(desiredLevel) ||
          !reason || reason.length > 1000 || requestedName.length > 100) {
        return json(res, 400, { error: "راجع معرّف العضو والحالة وسبب التعديل." });
      }
      if (targetId === process.env.DISCORD_OWNER_ID) {
        return json(res, 403, { error: "لا يمكن تعديل الحالة التأديبية للمالك المحمي." });
      }
      const target = await discord(cfg, "/guilds/" + cfg.guildId + "/members/" + targetId);
      const targetName = requestedName || discordName(target);
      const targetAvatar = discordAvatarUrl(target, cfg.guildId);
      const desiredStatus = "active";
      const expiresAt = desiredLevel === 1 || desiredLevel === 2
        ? new Date(Date.now() + warningValidityDays(desiredLevel) * 24 * 60 * 60 * 1000).toISOString()
        : null;
      let roleResult;
      try {
        roleResult = await syncWarningLevel(cfg, targetId, desiredLevel);
      } catch (error) {
        return json(res, error.status || 502, { error: error.message || "تعذّر تعديل رتب العضو في Discord." });
      }
      try {
        const result = await rpc(cfg, "set_disciplinary_subject_state", {
          p_discord_user_id: targetId,
          p_display_name: targetName,
          p_username: target.user?.username || "",
          p_avatar_url: targetAvatar,
          p_warning_level: desiredLevel,
          p_status: desiredStatus,
          p_reason: reason,
          p_warning_expires_at: expiresAt,
          p_actor_discord_id: user.id,
          p_actor_name: user.displayName
        });
        await forwardAuditToDiscord(user,{action:"update",entity_type:"disciplinary_subject",entity_id:targetId,
          details:{type:"تعديل حالة التحذيرات",detail:"تم تعديل حالة التحذيرات للفرد "+targetName+" إلى المستوى "+desiredLevel+".",target_discord_id:targetId}});
        return json(res, 200, {
          ok: true,
          discord_roles_updated: true,
          state: { warning_level: desiredLevel, status: desiredStatus, warning_expires_at: expiresAt },
          before: result.before,
          removed_warning_role_count: roleResult.removedWarningRoleCount ?? roleResult.removedRoleCount ?? 0
        });
      } catch (error) {
        let rollbackFailed = false;
        try { await restoreMemberRoles(cfg, targetId, roleResult.originalRoles); }
        catch (rollbackError) {
          rollbackFailed = true;
          console.error("Role rollback failed after disciplinary state save failure:", rollbackError.code || rollbackError.message);
        }
        return json(res, 502, {
          error: rollbackFailed
            ? "فشل حفظ الحالة وفشل التراجع عن رتب Discord. يلزم فحص العضو يدويًا."
            : "تعذّر حفظ التعديل في سجل الموقع. تم التراجع عن تغيير رتب Discord.",
          rollback_failed: rollbackFailed
        });
      }
    }

    if (body.action === "void_action") {
      const actionId = String(body.action_id || "");
      const reason = typeof body.reason === "string" ? body.reason.trim() : "";
      if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(actionId) ||
          !reason || reason.length > 1000) {
        return json(res, 400, { error: "راجع رقم الإجراء وسبب الإلغاء." });
      }

      const actionResponse = await db(cfg,
        "disciplinary_actions?id=eq." + encodeURIComponent(actionId) +
        "&select=id,discord_user_id,target_name,action_type,warning_level,status,dm_channel_id,dm_message_id,channel_message_id&limit=1");
      if (!actionResponse.ok) return json(res, 503, { error: "تعذّر تحميل سجل التحذير المطلوب إلغاؤه." });
      const records = await actionResponse.json();
      const record = records[0];
      if (!record || record.status !== "completed" || record.action_type !== "warning") {
        return json(res, 404, { error: "سجل التحذير غير موجود أو سبق إلغاؤه أو لا يمكن إلغاؤه من هذه الشاشة." });
      }
      if (record.discord_user_id === process.env.DISCORD_OWNER_ID) {
        return json(res, 403, { error: "لا يمكن إلغاء إجراء يخص مالك السيرفر المحمي." });
      }

      let result;
      try {
        result = await rpc(cfg, "void_disciplinary_action_record", {
          p_action_id: actionId,
          p_reason: reason,
          p_actor_discord_id: user.id,
          p_actor_name: user.displayName
        });
      } catch (error) {
        console.error("Disciplinary warning void RPC failed:", error?.detail || error?.message || "unknown");
        return json(res, 502, { error: "تعذّر إلغاء سجل التحذير في قاعدة البيانات." });
      }

      let rolesSynced = true;
      let roleSyncError = null;
      if (result.was_current) {
        try {
          if (result.subject_state?.status === "dismissed") {
            await updateMemberRoles(cfg, record.discord_user_id, 3, true);
          } else {
            await syncWarningLevel(cfg, record.discord_user_id, Number(result.subject_state?.warning_level || 0));
          }
        } catch (error) {
          rolesSynced = false;
          roleSyncError = String(error.code || error.message || "warning_role_sync_failed").slice(0, 120);
          console.error("Warning role sync after void failed:", roleSyncError);
        }
      }

      let deletedChannelMessage = false;
      let deletedDmMessage = false;
      const messageDeleteFailures = [];
      if (record.channel_message_id) {
        try {
          await discord(cfg, "/channels/" + cfg.channelId + "/messages/" + record.channel_message_id, { method: "DELETE" });
          deletedChannelMessage = true;
        } catch (error) {
          if (Number(error?.status) !== 404) {
            messageDeleteFailures.push({ message: "channel", code: String(error.code || error.status || "delete_failed").slice(0, 80) });
          } else {
            deletedChannelMessage = true;
          }
        }
      }
      if (record.dm_channel_id && record.dm_message_id) {
        try {
          await discord(cfg, "/channels/" + record.dm_channel_id + "/messages/" + record.dm_message_id, { method: "DELETE" });
          deletedDmMessage = true;
        } catch (error) {
          if (Number(error?.status) !== 404) {
            messageDeleteFailures.push({ message: "dm", code: String(error.code || error.status || "delete_failed").slice(0, 80) });
          } else {
            deletedDmMessage = true;
          }
        }
      }

      await forwardAuditToDiscord(user, {
        action: "delete",
        entity_type: "disciplinary_action",
        entity_id: actionId,
        details: {
          type: "إلغاء سجل تحذير",
          detail: "تم إلغاء سجل التحذير للعضو " + (record.target_name || record.discord_user_id) + ".",
          target_discord_id: record.discord_user_id,
          void_reason: reason,
          roles_synced: rolesSynced,
          discord_message_delete_failures: messageDeleteFailures
        }
      });

      return json(res, 200, {
        ok: true,
        voided: true,
        was_current: Boolean(result.was_current),
        subject_state: result.subject_state || null,
        roles_synced: rolesSynced,
        role_sync_error: roleSyncError,
        deleted_channel_message: deletedChannelMessage,
        deleted_dm_message: deletedDmMessage,
        message_delete_failures: messageDeleteFailures
      });
    }

    if (body.action === "edit_action") {
      const actionId = String(body.action_id || "");
      const targetName = typeof body.target_name === "string" ? body.target_name.trim() : "";
      const reason = typeof body.reason === "string" ? body.reason.trim() : "";
      const details = typeof body.details === "string" ? body.details.trim() : "";
      const requestedLevel = Number(body.warning_level);
      if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(actionId) ||
          !targetName || targetName.length > 100 || ![1,2].includes(requestedLevel) ||
          !reason || reason.length > 1000 || details.length > 3000) {
        return json(res, 400, { error: "راجع اسم العضو ومستوى الإنذار والسبب والتفاصيل." });
      }

      const actionResponse = await db(cfg,
        "disciplinary_actions?id=eq." + encodeURIComponent(actionId) +
        "&select=id,discord_user_id,target_name,action_type,warning_level,reason,details,actor_name,status,dm_channel_id,dm_message_id,channel_message_id,warning_expires_at,expired_at,completed_at&limit=1");
      if (!actionResponse.ok) return json(res, 503, { error: "تعذّر تحميل السجل المطلوب تعديله." });
      const actionRows = await actionResponse.json();
      const record = actionRows[0];
      if (!record || record.status !== "completed" || record.action_type !== "warning") {
        return json(res, 404, { error: "سجل الإنذار غير موجود أو سبق إلغاؤه أو لا يمكن تعديله." });
      }
      if (record.discord_user_id === process.env.DISCORD_OWNER_ID) {
        return json(res, 403, { error: "لا يمكن تعديل سجل يخص مالك السيرفر المحمي." });
      }

      const subjectResponse = await db(cfg,
        "disciplinary_subjects?discord_user_id=eq." + encodeURIComponent(record.discord_user_id) +
        "&select=avatar_url,display_name,warning_level,status,last_action_at,warning_expires_at&limit=1");
      if (!subjectResponse.ok) return json(res, 503, { error: "تعذّر تحميل بيانات العضو." });
      const subjectRows = await subjectResponse.json();
      const subject = subjectRows[0] || {};
      const wasCurrent =
        subject.status === "active" &&
        Number(subject.warning_level) === Number(record.warning_level) &&
        subject.last_action_at && record.completed_at &&
        Date.parse(subject.last_action_at) === Date.parse(record.completed_at) &&
        !record.expired_at &&
        (!record.warning_expires_at || Date.parse(record.warning_expires_at) > Date.now());

      const newExpiry = wasCurrent
        ? new Date(Date.now() + warningValidityDays(requestedLevel) * 24 * 60 * 60 * 1000).toISOString()
        : record.warning_expires_at || null;

      let roleResult = null;
      if (wasCurrent) {
        try {
          roleResult = await syncWarningLevel(cfg, record.discord_user_id, requestedLevel);
        } catch (error) {
          return json(res, error.status || 502, {
            error: error.message || "تعذّر مزامنة رتبة الإنذار المطلوبة في Discord. لم يتم تعديل سجل الموقع."
          });
        }
      }

      let databaseResult;
      try {
        databaseResult = await rpc(cfg, "edit_disciplinary_action_record_v2", {
          p_action_id: actionId,
          p_target_name: targetName,
          p_warning_level: requestedLevel,
          p_reason: reason,
          p_details: details,
          p_warning_expires_at: newExpiry,
          p_actor_discord_id: user.id,
          p_actor_name: user.displayName
        });
      } catch (error) {
        let rollbackFailed = false;
        if (roleResult?.originalRoles) {
          try { await restoreMemberRoles(cfg, record.discord_user_id, roleResult.originalRoles); }
          catch (rollbackError) {
            rollbackFailed = true;
            console.error("Warning role rollback after record edit failed:", rollbackError.code || rollbackError.message);
          }
        }
        return json(res, 502, {
          error: rollbackFailed
            ? "فشل حفظ التعديل وتعذّر استعادة رتب Discord. يلزم فحص العضو يدويًا."
            : "تعذّر حفظ تعديل سجل التحذير. لم تُعتمد التغييرات.",
          rollback_failed: rollbackFailed
        });
      }

      const targetProfile = {
        id: record.discord_user_id,
        name: targetName,
        avatarUrl: subject.avatar_url || null
      };
      const expiresAt = databaseResult.warning_expires_at || newExpiry;
      const revisedEmbed = disciplinaryNoticeEmbed("warning", requestedLevel, targetProfile, reason, details, record.actor_name, record.id, expiresAt);
      const channelPath = record.channel_message_id
        ? "/channels/" + cfg.channelId + "/messages/" + record.channel_message_id
        : null;
      const dmPath = record.dm_channel_id && record.dm_message_id
        ? "/channels/" + record.dm_channel_id + "/messages/" + record.dm_message_id
        : null;
      let channelUpdated = false;
      let dmUpdated = false;
      const discordMessageFailures = [];
      for (const [kind, path] of [["channel",channelPath],["dm",dmPath]]) {
        if (!path) continue;
        try {
          await discord(cfg, path, { method: "PATCH", body: JSON.stringify({ embeds: [revisedEmbed] }) });
          if (kind === "channel") channelUpdated = true;
          else dmUpdated = true;
        } catch (error) {
          discordMessageFailures.push({
            message: kind,
            code: String(error.code || error.status || "message_update_failed").slice(0, 80)
          });
        }
      }

      await forwardAuditToDiscord(user, {
        action: "update",
        entity_type: "disciplinary_action",
        entity_id: actionId,
        details: {
          type: "تعديل سجل تحذير",
          detail: "تم تعديل اسم العضو ومستوى التحذير وبيانات الإجراء التأديبي للفرد " + targetName + ".",
          target_discord_id: record.discord_user_id,
          was_current: Boolean(databaseResult.was_current),
          discord_message_failures: discordMessageFailures
        }
      });

      return json(res, 200, {
        ok: true,
        action_id: actionId,
        was_current: Boolean(databaseResult.was_current),
        subject_warning_level: databaseResult.subject_warning_level,
        warning_expires_at: databaseResult.warning_expires_at,
        discord_messages_updated: channelUpdated || dmUpdated,
        discord_message_failures: discordMessageFailures,
        discord_roles_updated: Boolean(roleResult)
      });
    }

    if (body.action === "advance_attendance_discipline") {
      const targetId = String(body.discord_user_id || "");
      const stage = Number(body.stage);
      const requestId = String(body.request_id || "");
      if (!/^\d{15,22}$/.test(targetId) || ![1,2,3].includes(stage) ||
          !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(requestId)) {
        return json(res, 400, { error: "بيانات العضو أو مرحلة الغياب غير صحيحة." });
      }
      if (targetId === process.env.DISCORD_OWNER_ID) {
        return json(res, 403, { error: "لا يمكن اتخاذ إجراء تأديبي ضد المالك المحمي." });
      }
      const today = riyadhDateKey(new Date());
      const latestStamp = await latestAttendanceForMember(cfg, targetId);
      if (latestStamp?.attendance_date === today) {
        return json(res, 409, { error: "العضو سجّل بصمته اليوم؛ لا يمكن تقديم مرحلة الغياب." });
      }
      if (await isAttendanceExempt(cfg, targetId)) {
        return json(res, 409, { error: "العضو معفى حاليًا من البصمة؛ ألغِ الإعفاء أولًا إذا كان ذلك مقصودًا." });
      }
      const activeLeaveQuery = new URLSearchParams({
        discord_user_id: "eq." + targetId,
        status: "eq.approved",
        start_date: "lte." + today,
        end_date: "gte." + today,
        or: "(cutoff_date.is.null,cutoff_date.gt." + today + ")",
        select: "id",
        limit: "1"
      });
      const leaveResponse = await db(cfg, "attendance_leave_requests?" + activeLeaveQuery.toString());
      if (!leaveResponse.ok) throw new Error("تعذّر التحقق من الإجازة الحالية قبل تفعيل المرحلة.");
      if ((await leaveResponse.json()).length) {
        return json(res, 409, { error: "الإجازة ما زالت سارية؛ لا يمكن تقديم مرحلة الغياب الآن." });
      }
      const cardType=stage===3?"dismissal":stage===1?"warning1":"warning2";
      let cardImageBytes=null;
      if(body.image_data){
        if(body.card_type!==cardType)return json(res,400,{error:"نوع قالب الرسالة لا يطابق مرحلة الغياب."});
        try{cardImageBytes=decodeMessageCardImage(body.image_data);}
        catch(error){return json(res,error.status||400,{error:error.message||"تعذّر التحقق من صورة الرسالة."});}
      }
      if(stage===3&&!cardImageBytes)return json(res,400,{error:"يجب تجهيز بطاقة FIRED قبل تنفيذ الفصل."});
      const attendanceSnapshot=await listAttendanceDashboard(cfg);
      const currentAttendance=attendanceSnapshot.members.find(member=>String(member.discord_user_id)===targetId);
      if(!currentAttendance)return json(res,409,{error:"تعذّر قراءة عداد غياب العضو الحالي؛ حدّث سجل البصمة ثم أعد المحاولة."});
      if(!currentAttendance.is_swat_member)return json(res,409,{error:"العضو لا يحمل رتبة S.W.A.T الحالية في Discord."});
      const expectedStage=Number(currentAttendance.warning_level||0)+1;
      if(stage!==expectedStage)return json(res,409,{error:"رتب التحذير الحالية في Discord تغيّرت. حدّث سجل البصمة ثم حاول بالمرحلة التالية."});
      const currentAbsenceDays=Math.max(0,Math.floor(Number(currentAttendance.display_days_since_last??currentAttendance.days_since_last)||0));
      const actor = { id: user.id, displayName: user.displayName };
      let action;
      try {
        action = await applyAutomaticAttendanceAction(
          cfg, actor, targetId, stage, currentAbsenceDays,
          latestStamp?.first_seen_at || new Date().toISOString(),
          { requestId, lastAttendanceAt: latestStamp?.first_seen_at || null }, null, cardImageBytes, Number(currentAttendance.warning_level||0)
        );
      } catch (error) {
        const detail = String(error.detail || error.code || "");
        if (detail.includes("attendance_warning_role_changed")) {
          return json(res, 409, { error: "تغيّرت حالة التحذير أثناء تنفيذ الطلب. حدّث سجل البصمة ثم حاول مجددًا." });
        }
        if (detail.includes("disciplinary_action_already_pending")) {
          return json(res, 409, { error: "يوجد إجراء تأديبي قيد التنفيذ لهذا العضو؛ حدّث القائمة بعد اكتماله." });
        }
        throw error;
      }
      if (action.skipped) return json(res, 409, { error: "لم يَعُد العضو مستوفيًا لشروط تنفيذ الإجراء." });
      if (action.duplicate) return json(res, 200, { ok: true, duplicate: true, action_id: action.action_id });
      if (!action.ok) throw new Error("لم يكتمل تسجيل الإجراء التأديبي.");
      return json(res, 200, {
        ok: true,
        action_id: action.action_id,
        action_type: action.action_type,
        warning_level: action.warning_level,
        stage,
        simulated_absence_days: action.display_absence_days,
        last_attendance_at: latestStamp?.first_seen_at || null,
        dm_status: action.dm_status,
        dm_error: action.dm_error,
        channel_status: action.channel_status,
        manual_override: true
      });
    }

    const actionType = body.action === "dismiss" ? "dismissal" : body.action === "issue" ? "warning" : "";
    const targetId = String(body.discord_user_id || "");
    const reason = typeof body.reason === "string" ? body.reason.trim() : "";
    const details = typeof body.details === "string" ? body.details.trim() : "";
    const level = Number(body.warning_level);
    const requestId = String(body.request_id || "");
    const validActionLevel = actionType === "warning"
      ? WARNING_LEVELS.includes(level)
      : actionType === "dismissal" && level === 3;
    if (!actionType || !validActionLevel || !/^\d{15,22}$/.test(targetId) ||
        !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(requestId) ||
        !reason || reason.length > 1000 || details.length > 3000) {
      return json(res, 400, { error: "راجع معرّف العضو والإجراء والسبب ومعرّف الطلب." });
    }
    const cardType = actionType === "dismissal" ? "dismissal" : level === 1 ? "warning1" : "warning2";
    let cardImageBytes = null;
    if (body.image_data) {
      if (body.card_type !== cardType) return json(res, 400, { error: "نوع قالب الرسالة لا يطابق مستوى الإجراء." });
      try { cardImageBytes = decodeMessageCardImage(body.image_data); }
      catch (error) { return json(res, error.status || 400, { error: error.message || "تعذّر التحقق من صورة الرسالة." }); }
    }
    if (actionType === "dismissal" && !cardImageBytes && body.ops_ai_cardless !== true) {
      return json(res, 400, { error: "يجب تجهيز بطاقة FIRED قبل تنفيذ الفصل." });
    }
    const target = await discord(cfg, "/guilds/" + cfg.guildId + "/members/" + targetId);
    const targetName = discordName(target);
    const targetProfile = { id: targetId, name: targetName, avatarUrl: discordAvatarUrl(target, cfg.guildId) };
    if (targetId === process.env.DISCORD_OWNER_ID) return json(res, 403, { error: "لا يمكن اتخاذ إجراء تأديبي ضد المالك المحمي من خلال هذه الأداة." });
    let dmAllowed = false;
    let dmStatus = "skipped";
    let dmError = null;
    try {
      dmAllowed = await memberPrivateNotificationsEnabled(cfg, targetId);
    } catch (preferenceError) {
      dmStatus = "failed";
      dmError = String(preferenceError.code || preferenceError.message || "dm_preference_lookup_failed").slice(0, 100);
      console.warn("Disciplinary DM preference lookup failed; continuing without a DM:", dmError);
    }

    let start;
    try {
      start = await rpc(cfg, "begin_disciplinary_action", {
        p_request_id: requestId,
        p_discord_user_id: targetId,
        p_target_name: targetName,
        p_username: target.user?.username || "",
        p_avatar_url: targetProfile.avatarUrl,
        p_action_type: actionType,
        p_warning_level: level,
        p_reason: reason,
        p_details: details,
        p_actor_discord_id: user.id,
        p_actor_name: user.displayName
      });
    } catch (error) {
      const detail = String(error?.detail || "");
      if (actionType === "dismissal" && detail.includes("member_already_dismissed_start_with_warning_one")) {
        return json(res, 409, { ok: false, already_dismissed: true, error: "العضو مفصول بالفعل؛ لم يتم إرسال إجراء جديد." });
      }
      if (!detail.includes("disciplinary_action_already_pending")) throw error;
      const pending = await pendingDisciplinaryAction(cfg, targetId).catch(() => null);
      const label = pending?.action_type === "dismissal"
        ? "يوجد طلب فصل سابق لهذا العضو ما زال معلّقًا"
        : "يوجد إجراء تأديبي سابق لهذا العضو ما زال معلّقًا";
      return json(res, 409, {
        ok: false,
        error: label + ". لم يُرسل هذا الطلب الجديد؛ راجع حالة Discord والإجراء السابق قبل المحاولة مجددًا.",
        pending_action: pending
      });
    }
    if (start.duplicate) {
      return json(res, start.status === "completed" ? 200 : 409, {
        ok: start.status === "completed", duplicate: true, status: start.status,
        error: start.status === "pending" ? "This request is already being processed. Check the record before retrying." : undefined
      });
    }

    const expiresAt = actionType === "warning" ? new Date(Date.now() + warningValidityDays(level) * 24 * 60 * 60 * 1000).toISOString() : null;
    let roleResult = null;
    let dmResult = null;
    let channelMessage = null;

    try {
      roleResult = await updateMemberRoles(cfg, targetId, level, actionType === "dismissal");
    } catch (error) {
      const errorCode = String(error.code || error.message || "role_sync_failed").slice(0, 120);
      await rpc(cfg, "complete_disciplinary_action_v2", {
        p_action_id: start.action_id, p_role_sync_status: "failed", p_dm_status: dmStatus,
        p_dm_channel_id: null, p_dm_message_id: null, p_channel_status: "failed",
        p_channel_message_id: null, p_warning_expires_at: null,
        p_error_code: (errorCode + (dmStatus === "failed" && dmError ? ";dm_failed:" + dmError : "")).slice(0, 120)
      });
      return json(res, error.status || 502, { ok: false, status: "failed", error: error.message || "Discord roles could not be updated." });
    }

    if (dmAllowed) {
      try {
        dmResult = await sendDirectNotice(cfg, targetId,
          disciplinaryNoticeEmbed(actionType, level, targetProfile, reason, details, user.displayName, start.action_id, expiresAt), cardImageBytes, cardType);
        dmStatus = "sent";
      } catch (error) {
        dmStatus = "failed";
        dmError = String(error.code || error.message || "dm_delivery_failed").slice(0, 100);
        console.warn("Disciplinary DM failed; continuing with the warning action:", dmError);
      }
    }

    try {
      channelMessage = await sendAnnouncement(cfg,
        announcementEmbed(actionType, level, targetProfile, reason, details, user.displayName, start.action_id, expiresAt), targetId, cardImageBytes, cardType);
    } catch (error) {
      const errorCode = String(error.code || error.message || "channel_delivery_failed").slice(0, 100);
      let rollbackFailed = false;
      try { await restoreMemberRoles(cfg, targetId, roleResult.originalRoles); }
      catch (rollbackError) {
        rollbackFailed = true;
        console.error("Role rollback failed after announcement delivery failure:", rollbackError.code || rollbackError.message);
      }
      if (dmResult) {
        try { await deleteDirectNotice(cfg, dmResult); }
        catch (deleteError) { console.error("Could not withdraw private notice after channel failure:", deleteError.code || deleteError.message); }
      }
      await rpc(cfg, "complete_disciplinary_action_v2", {
        p_action_id: start.action_id, p_role_sync_status: rollbackFailed ? "succeeded" : "failed",
        p_dm_status: dmStatus,
        p_dm_channel_id: dmResult?.channelId || null, p_dm_message_id: dmResult?.messageId || null,
        p_channel_status: "failed", p_channel_message_id: null, p_warning_expires_at: null,
        p_error_code: ((rollbackFailed ? "channel_failed_rollback_failed:" : "channel_failed:") + errorCode +
          (dmStatus === "failed" && dmError ? ";dm_failed:" + dmError : "")).slice(0, 120)
      });
      return json(res, 502, {
        ok: false, status: "failed",
        error: "تعذّر نشر الإشعار في قناة التحذيرات. تم التراجع عن تغيير الرتبة ومحاولة حذف الرسالة الخاصة.",
        code: errorCode
      });
    }

    const completion = await rpc(cfg, "complete_disciplinary_action_v2", {
      p_action_id: start.action_id,
      p_role_sync_status: "succeeded",
      p_dm_status: dmStatus,
      p_dm_channel_id: dmResult?.channelId || null,
      p_dm_message_id: dmResult?.messageId || null,
      p_channel_status: "sent",
      p_channel_message_id: channelMessage.id || null,
      p_warning_expires_at: expiresAt,
      p_error_code: dmStatus === "failed" ? "dm_failed:" + dmError : null
    });
    await forwardAuditToDiscord(user,{action:"create",entity_type:"disciplinary_action",entity_id:start.action_id,
      details:{type:actionType==="dismissal"?"فصل عضو":"إصدار تحذير",
        detail:(actionType==="dismissal"?"تم فصل ":"تم إصدار إنذار للمستخدم ")+targetName+(actionType==="warning"?" • المستوى "+level:"")+".",
        target_discord_id:targetId}});
    return json(res, 200, {
      ok: true, status: completion.status, action_id: start.action_id,
      dm_status: dmStatus,
      dm_error: dmError,
      dm_message_id: dmResult?.messageId || null,
      channel_status: "sent", channel_message_id: channelMessage.id || null,
      warning_level: level, action_type: actionType, expires_at: expiresAt
    });
  } catch (error) {
    console.error("Warnings API failed:", error?.detail || error?.message || "unknown");
    return json(res, error.status || 502, { error: error.message || "Warnings service failed." });
  }
}
