import { PermissionFlagsBits } from "discord.js";

const MUTE_PREFIX = "opsAiChannelMute.";
export const OPS_AI_CHANNEL_MUTE_MS = 5 * 60 * 1000;

// Only explicit, severe abuse aimed at the bot. Mild teasing (including
// "يا ابن الكلب") and questions quoting an insult must not trigger this.
export function isSevereOpsAiInsult(question) {
  const text = String(question || "").normalize("NFKC").toLowerCase()
    .replace(/[\u064b-\u065f\u0670\u0640]/g, "")
    .replace(/[أإآ]/g, "ا").replace(/ة/g, "ه")
    .replace(/\s+/g, " ").trim();
  if (/(?:لو حد|لو واحد|مثلا|معني|معنى|يعني ايه|هل لو|ماذا لو|قالك|شتيمه|كلمه)/.test(text)) return false;
  return /(?:يا\s+)?(?:ابن|يبن)\s+(?:ال)?(?:وسخه|متناكه|قحبه|شرموطه|عرصه)(?:\s|$|[!؟?.،])|(?:كسمك|كس\s+امك|يلعن\s+(?:امك|ابوك)|يا\s+(?:شرموط|متناك|قحب))(?:\s|$|[!؟?.،])/u.test(text);
}

function permissionsValue(overwrite, flag) {
  if (overwrite?.allow?.has(flag)) return true;
  if (overwrite?.deny?.has(flag)) return false;
  return null;
}

function database(config) {
  const base = String(config?.supabaseUrl || "").replace(/\/+$/, "");
  const key = String(config?.supabaseServiceRoleKey || "");
  if (!base || !key) throw new Error("حفظ مدة المنع غير متاح.");
  return { base, headers: { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json" } };
}

async function request(config, path, options = {}) {
  const { base, headers } = database(config);
  const response = await fetch(`${base}/rest/v1/site_settings?${path}`, {
    ...options, headers: { ...headers, ...(options.headers || {}) }, signal: AbortSignal.timeout(12000)
  });
  if (!response.ok) throw new Error("تعذر حفظ أو قراءة منع الكتابة المؤقت.");
  const body = await response.text();
  return body ? JSON.parse(body) : [];
}

const muteKey = userId => MUTE_PREFIX + String(userId);

export async function muteOpsAiChannelMember(message, config, now = Date.now()) {
  const channel = message.channel;
  const member = message.member;
  if (!channel?.permissionOverwrites || !member) throw new Error("صلاحيات الروم أو بيانات العضو غير متاحة.");
  if (member.id === message.guild?.ownerId || member.permissions?.has(PermissionFlagsBits.Administrator)) {
    return { applied: false, reason: "administrator" };
  }
  const bot = message.guild.members.me || await message.guild.members.fetchMe();
  if (!channel.permissionsFor(bot)?.has(PermissionFlagsBits.ManageRoles)) {
    return { applied: false, reason: "missing_permission" };
  }
  const userId = String(message.author.id);
  const key = muteKey(userId);
  const existing = await request(config, `key=eq.${key}&select=value&limit=1`);
  const overwrite = channel.permissionOverwrites.cache.get(userId);
  if (Number(existing[0]?.value?.expiresAt) > now && overwrite?.deny?.has(PermissionFlagsBits.SendMessages)) {
    return { applied: false, reason: "already_muted" };
  }
  const original = {
    SendMessages: permissionsValue(overwrite, PermissionFlagsBits.SendMessages),
    SendMessagesInThreads: permissionsValue(overwrite, PermissionFlagsBits.SendMessagesInThreads)
  };
  const expiresAt = now + OPS_AI_CHANNEL_MUTE_MS;
  await request(config, "on_conflict=key", {
    method: "POST", headers: { Prefer: "resolution=merge-duplicates,return=minimal" },
    body: JSON.stringify({ key, value: { channelId: String(channel.id), userId, expiresAt, original }, updated_by: "OPS AI", updated_at: new Date(now).toISOString() })
  });
  try {
    await channel.permissionOverwrites.edit(userId, { SendMessages: false, SendMessagesInThreads: false }, { reason: "Severe abuse aimed at OPS AI: five minute channel-only mute" });
  } catch (error) {
    await request(config, `key=eq.${key}`, { method: "DELETE" }).catch(() => {});
    throw error;
  }
  return { applied: true, expiresAt };
}

let reconciliationBusy = false;
export async function reconcileOpsAiChannelMutes(channel, config, now = Date.now(), log = () => {}) {
  if (reconciliationBusy || !channel?.permissionOverwrites) return;
  reconciliationBusy = true;
  try {
    const rows = await request(config, `key=like.${MUTE_PREFIX}*&select=key,value&limit=500`);
    for (const row of rows) {
      const value = row.value || {};
      if (String(value.channelId) !== String(channel.id) || !/^\d{15,22}$/.test(String(value.userId))) continue;
      if (Number(value.expiresAt) > now) continue;
      try {
        const overwrite = channel.permissionOverwrites.cache.get(String(value.userId));
        const stillMuted = overwrite?.deny?.has(PermissionFlagsBits.SendMessages);
        if (stillMuted) {
          const original = value.original || {};
          await channel.permissionOverwrites.edit(String(value.userId), {
            SendMessages: typeof original.SendMessages === "boolean" ? original.SendMessages : null,
            SendMessagesInThreads: typeof original.SendMessagesInThreads === "boolean" ? original.SendMessagesInThreads : null
          }, { reason: "OPS AI channel-only mute expired" });
        }
        await request(config, `key=eq.${row.key}`, { method: "DELETE" });
        log("ops_ai_channel_mute_expired", { userId: value.userId, channelId: channel.id });
      } catch (error) {
        log("ops_ai_channel_mute_restore_failed", { userId: value.userId, status: error?.status || error?.code || null });
      }
    }
  } finally { reconciliationBusy = false; }
}
