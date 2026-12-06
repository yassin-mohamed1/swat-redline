import { AuditLogEvent } from "discord.js";
import { LOG_CATEGORIES } from "./control-settings.mjs";

const CATEGORY_TITLES = Object.freeze({
  messages: "الرسائل",
  members: "الأعضاء",
  voice: "الرومات الصوتية",
  roles: "الرتب",
  moderation: "الإشراف والعقوبات",
  channels: "القنوات والصلاحيات",
  server: "إعدادات السيرفر",
  audit: "سجل الإدارة والتكاملات"
});

const EVENT_TITLES = Object.freeze({
  messageDelete: "حذف رسالة",
  messageUpdate: "تعديل رسالة",
  messageBulkDelete: "حذف مجموعة رسائل",
  messageDeleteAudit: "سجل حذف رسالة",
  messageBulkDeleteAudit: "سجل حذف رسائل جماعي",
  messagePin: "تثبيت رسالة",
  messageUnpin: "إزالة تثبيت رسالة",
  memberJoin: "دخول عضو",
  memberLeave: "مغادرة عضو",
  memberNicknameUpdate: "تغيير اسم العضو",
  memberUpdate: "تعديل بيانات عضو",
  voiceJoin: "دخول روم صوتي",
  voiceLeave: "مغادرة روم صوتي",
  voiceMove: "انتقال بين الرومات الصوتية",
  memberRoleUpdate: "تعديل رتب عضو",
  roleCreate: "إنشاء رتبة",
  roleUpdate: "تعديل رتبة",
  roleDelete: "حذف رتبة",
  rolePositionUpdate: "تغيير ترتيب الرتب",
  kick: "طرد عضو",
  memberPrune: "تنظيف أعضاء غير نشطين",
  ban: "حظر عضو",
  unban: "إلغاء حظر عضو",
  timeout: "تقييد عضو مؤقتًا",
  memberMove: "نقل عضو صوتيًا بواسطة الإشراف",
  memberDisconnect: "فصل عضو صوتيًا",
  botAdd: "إضافة بوت",
  channelCreate: "إنشاء قناة",
  channelUpdate: "تعديل قناة",
  channelDelete: "حذف قناة",
  channelOverwriteCreate: "إضافة صلاحيات قناة",
  channelOverwriteUpdate: "تعديل صلاحيات قناة",
  channelOverwriteDelete: "حذف صلاحيات قناة",
  channelPositionUpdate: "تغيير ترتيب القنوات",
  guildUpdate: "تعديل إعدادات السيرفر",
  inviteCreate: "إنشاء دعوة",
  inviteUpdate: "تعديل دعوة",
  inviteDelete: "حذف دعوة",
  webhookCreate: "إنشاء Webhook",
  webhookUpdate: "تعديل Webhook",
  webhookDelete: "حذف Webhook",
  emojiCreate: "إضافة Emoji",
  emojiUpdate: "تعديل Emoji",
  emojiDelete: "حذف Emoji",
  integrationCreate: "إضافة تكامل",
  integrationUpdate: "تعديل تكامل",
  integrationDelete: "حذف تكامل",
  stageInstanceCreate: "إنشاء Stage",
  stageInstanceUpdate: "تعديل Stage",
  stageInstanceDelete: "حذف Stage",
  stickerCreate: "إضافة ملصق",
  stickerUpdate: "تعديل ملصق",
  stickerDelete: "حذف ملصق",
  guildScheduledEventCreate: "إنشاء فعالية",
  guildScheduledEventUpdate: "تعديل فعالية",
  guildScheduledEventDelete: "حذف فعالية",
  threadCreate: "إنشاء Thread",
  threadUpdate: "تعديل Thread",
  threadDelete: "حذف Thread",
  applicationCommandPermissionUpdate: "تعديل صلاحيات أمر تطبيق",
  soundboardSoundCreate: "إضافة صوت إلى Soundboard",
  soundboardSoundUpdate: "تعديل صوت Soundboard",
  soundboardSoundDelete: "حذف صوت Soundboard",
  autoModerationRuleCreate: "إنشاء قاعدة AutoMod",
  autoModerationRuleUpdate: "تعديل قاعدة AutoMod",
  autoModerationRuleDelete: "حذف قاعدة AutoMod",
  autoModerationBlockMessage: "حظر رسالة بواسطة AutoMod",
  autoModerationFlagToChannel: "إرسال تنبيه AutoMod إلى قناة",
  autoModerationUserCommunicationDisabled: "تقييد عضو بواسطة AutoMod",
  autoModerationQuarantineUser: "عزل عضو بواسطة AutoMod",
  creatorMonetizationRequestCreated: "طلب تحقيق الدخل",
  creatorMonetizationTermsAccepted: "قبول شروط تحقيق الدخل",
  onboardingPromptCreate: "إضافة سؤال إعداد السيرفر",
  onboardingPromptUpdate: "تعديل سؤال إعداد السيرفر",
  onboardingPromptDelete: "حذف سؤال إعداد السيرفر",
  onboardingCreate: "إنشاء إعداد الترحيب",
  onboardingUpdate: "تعديل إعداد الترحيب",
  homeSettingsCreate: "إنشاء إعدادات صفحة السيرفر",
  homeSettingsUpdate: "تعديل إعدادات صفحة السيرفر",
  voiceChannelStatusCreate: "إضافة حالة روم صوتي",
  voiceChannelStatusDelete: "حذف حالة روم صوتي",
  auditLogOther: "حدث إداري آخر"
});

const CATEGORY_FOR_EVENT = new Map(
  Object.entries(LOG_CATEGORIES).flatMap(([category, events]) => events.map(event => [event, category]))
);

const AUDIT_EVENT_FOR_ACTION = new Map([
  [AuditLogEvent.GuildUpdate, "guildUpdate"],
  [AuditLogEvent.ChannelCreate, "channelCreate"],
  [AuditLogEvent.ChannelUpdate, "channelUpdate"],
  [AuditLogEvent.ChannelDelete, "channelDelete"],
  [AuditLogEvent.ChannelOverwriteCreate, "channelOverwriteCreate"],
  [AuditLogEvent.ChannelOverwriteUpdate, "channelOverwriteUpdate"],
  [AuditLogEvent.ChannelOverwriteDelete, "channelOverwriteDelete"],
  [AuditLogEvent.ChannelPositionUpdate, "channelPositionUpdate"],
  [AuditLogEvent.MemberKick, "kick"],
  [AuditLogEvent.MemberPrune, "memberPrune"],
  [AuditLogEvent.MemberBanAdd, "ban"],
  [AuditLogEvent.MemberBanRemove, "unban"],
  [AuditLogEvent.MemberUpdate, "memberUpdate"],
  [AuditLogEvent.MemberRoleUpdate, "memberRoleUpdate"],
  [AuditLogEvent.MemberMove, "memberMove"],
  [AuditLogEvent.MemberDisconnect, "memberDisconnect"],
  [AuditLogEvent.BotAdd, "botAdd"],
  [AuditLogEvent.RoleCreate, "roleCreate"],
  [AuditLogEvent.RoleUpdate, "roleUpdate"],
  [AuditLogEvent.RoleDelete, "roleDelete"],
  [AuditLogEvent.RolePositionUpdate, "rolePositionUpdate"],
  [AuditLogEvent.InviteCreate, "inviteCreate"],
  [AuditLogEvent.InviteUpdate, "inviteUpdate"],
  [AuditLogEvent.InviteDelete, "inviteDelete"],
  [AuditLogEvent.MessageDelete, "messageDeleteAudit"],
  [AuditLogEvent.MessageBulkDelete, "messageBulkDeleteAudit"],
  [AuditLogEvent.MessagePin, "messagePin"],
  [AuditLogEvent.MessageUnpin, "messageUnpin"],
  [AuditLogEvent.WebhookCreate, "webhookCreate"],
  [AuditLogEvent.WebhookUpdate, "webhookUpdate"],
  [AuditLogEvent.WebhookDelete, "webhookDelete"],
  [AuditLogEvent.EmojiCreate, "emojiCreate"],
  [AuditLogEvent.EmojiUpdate, "emojiUpdate"],
  [AuditLogEvent.EmojiDelete, "emojiDelete"],
  [AuditLogEvent.IntegrationCreate, "integrationCreate"],
  [AuditLogEvent.IntegrationUpdate, "integrationUpdate"],
  [AuditLogEvent.IntegrationDelete, "integrationDelete"],
  [AuditLogEvent.StageInstanceCreate, "stageInstanceCreate"],
  [AuditLogEvent.StageInstanceUpdate, "stageInstanceUpdate"],
  [AuditLogEvent.StageInstanceDelete, "stageInstanceDelete"],
  [AuditLogEvent.StickerCreate, "stickerCreate"],
  [AuditLogEvent.StickerUpdate, "stickerUpdate"],
  [AuditLogEvent.StickerDelete, "stickerDelete"],
  [AuditLogEvent.GuildScheduledEventCreate, "guildScheduledEventCreate"],
  [AuditLogEvent.GuildScheduledEventUpdate, "guildScheduledEventUpdate"],
  [AuditLogEvent.GuildScheduledEventDelete, "guildScheduledEventDelete"],
  [AuditLogEvent.ThreadCreate, "threadCreate"],
  [AuditLogEvent.ThreadUpdate, "threadUpdate"],
  [AuditLogEvent.ThreadDelete, "threadDelete"],
  [AuditLogEvent.ApplicationCommandPermissionUpdate, "applicationCommandPermissionUpdate"],
  [AuditLogEvent.SoundboardSoundCreate, "soundboardSoundCreate"],
  [AuditLogEvent.SoundboardSoundUpdate, "soundboardSoundUpdate"],
  [AuditLogEvent.SoundboardSoundDelete, "soundboardSoundDelete"],
  [AuditLogEvent.AutoModerationRuleCreate, "autoModerationRuleCreate"],
  [AuditLogEvent.AutoModerationRuleUpdate, "autoModerationRuleUpdate"],
  [AuditLogEvent.AutoModerationRuleDelete, "autoModerationRuleDelete"],
  [AuditLogEvent.AutoModerationBlockMessage, "autoModerationBlockMessage"],
  [AuditLogEvent.AutoModerationFlagToChannel, "autoModerationFlagToChannel"],
  [AuditLogEvent.AutoModerationUserCommunicationDisabled, "autoModerationUserCommunicationDisabled"],
  [AuditLogEvent.AutoModerationQuarantineUser, "autoModerationQuarantineUser"],
  [AuditLogEvent.CreatorMonetizationRequestCreated, "creatorMonetizationRequestCreated"],
  [AuditLogEvent.CreatorMonetizationTermsAccepted, "creatorMonetizationTermsAccepted"],
  [AuditLogEvent.OnboardingPromptCreate, "onboardingPromptCreate"],
  [AuditLogEvent.OnboardingPromptUpdate, "onboardingPromptUpdate"],
  [AuditLogEvent.OnboardingPromptDelete, "onboardingPromptDelete"],
  [AuditLogEvent.OnboardingCreate, "onboardingCreate"],
  [AuditLogEvent.OnboardingUpdate, "onboardingUpdate"],
  [AuditLogEvent.HomeSettingsCreate, "homeSettingsCreate"],
  [AuditLogEvent.HomeSettingsUpdate, "homeSettingsUpdate"],
  [AuditLogEvent.VoiceChannelStatusCreate, "voiceChannelStatusCreate"],
  [AuditLogEvent.VoiceChannelStatusDelete, "voiceChannelStatusDelete"]
]);

const AUDIT_ENRICHABLE_EVENTS = new Set(AUDIT_EVENT_FOR_ACTION.values());
const EVENT_COLORS = Object.freeze({
  messages: 0x9b59b6,
  members: 0x2ecc71,
  voice: 0x3498db,
  roles: 0xf1c40f,
  moderation: 0xe74c3c,
  channels: 0x5865f2,
  server: 0x95a5a6,
  audit: 0x8e44ad
});

function clean(value, max = 900) {
  const text = String(value ?? "—")
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(/@everyone/gi, "＠everyone")
    .replace(/@here/gi, "＠here")
    .replace(/\b\d{17,22}\b/g, "معرّف غير معروض")
    .replace(/\s+/g, " ")
    .trim();
  return text.length > max ? text.slice(0, max - 1) + "…" : text || "—";
}

function userLabel(value) {
  const user = value?.user || value;
  if (!user || typeof user !== "object") return "عضو غير معروف";
  const name = user.displayName || user.globalName || user.username || user.tag;
  return name ? clean(name, 100) : "عضو غير معروف";
}

function channelLabel(value, fallbackId = "") {
  const id = value?.id || fallbackId;
  if (!id) return "قناة غير معروفة";
  return value?.name ? "#" + clean(value.name, 80) : "قناة غير معروفة";
}

function entityLabel(value, fallbackId = "") {
  if (!value && !fallbackId) return "غير متاح";
  const name = value?.displayName || value?.globalName || value?.username || value?.tag || value?.name || value?.code;
  return name ? clean(name, 100) : "عنصر غير معروف";
}

function hasEntityLabel(value) {
  const item = value?.user || value;
  return Boolean(item?.displayName || item?.globalName || item?.username || item?.tag || item?.name || item?.code);
}

function auditValue(value) {
  if (value == null) return "—";
  if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") return clean(value, 180);
  if (Array.isArray(value)) return clean(value.map(auditValue).join("، "), 350);
  if (typeof value === "object") {
    if (value.id || value.name) return entityLabel(value, value.id);
    return clean(Object.keys(value).slice(0, 5).join("، "), 180);
  }
  return "—";
}

function auditChanges(entry) {
  const changes = Array.isArray(entry?.changes) ? entry.changes : [];
  return changes.slice(0, 6).map(change => {
    const key = clean(change.key || "تغيير", 70);
    const before = auditValue(change.old);
    const after = auditValue(change.new);
    return `${key}: ${before} ← ${after}`;
  }).join("\n");
}

function auditEventKey(entry) {
  if (entry?.action === AuditLogEvent.MemberUpdate) {
    const changedKeys = new Set((Array.isArray(entry.changes) ? entry.changes : []).map(change => String(change?.key || "")));
    if (changedKeys.has("roles")) return "memberRoleUpdate";
    if (changedKeys.has("nick")) return "memberNicknameUpdate";
    if (changedKeys.has("communication_disabled_until")) return "timeout";
  }
  return AUDIT_EVENT_FOR_ACTION.get(entry?.action) || "auditLogOther";
}

function eventKeyForTarget(eventKey, payload) {
  const targetId = payload?.targetId || payload?.target?.id || payload?.channelId || payload?.channel?.id || payload?.guildId || "unknown";
  return `${eventKey}:${targetId}`;
}

function payloadFromAuditEntry(entry, guild, eventKey) {
  const targetId = String(entry?.targetId || entry?.target?.id || "");
  const extraChannel = entry?.extra?.channel;
  const channelId = String(extraChannel?.id || entry?.extra?.channelId || "");
  const details = [
    entry?.reason ? `السبب: ${clean(entry.reason, 500)}` : "",
    auditChanges(entry),
    entry?.extra?.count != null ? `عدد العناصر: ${clean(entry.extra.count, 30)}` : ""
  ].filter(Boolean).join("\n");
  const userTargetEvents = new Set(["memberJoin","memberLeave","memberNicknameUpdate","memberUpdate","memberRoleUpdate","kick","memberPrune","ban","unban","timeout","memberMove","memberDisconnect","botAdd","messageDeleteAudit","messageBulkDeleteAudit"]);
  const cachedMember = userTargetEvents.has(eventKey) && targetId
    ? guild?.members?.cache?.get(targetId) || guild?.client?.users?.cache?.get(targetId) || null
    : null;
  const target = hasEntityLabel(entry?.target) ? entry.target : cachedMember || entry?.target || null;
  const executorId = String(entry?.executor?.id || "");
  const cachedExecutor = executorId ? guild?.members?.cache?.get(executorId) || guild?.client?.users?.cache?.get(executorId) || null : null;
  const actor = hasEntityLabel(entry?.executor) ? entry.executor : cachedExecutor || entry?.executor || null;
  return {
    guildId: String(guild?.id || ""),
    target,
    targetId,
    actor,
    channel: extraChannel || null,
    channelId,
    details: details || `إجراء Discord رقم ${clean(entry?.action, 20)}.`
  };
}

export class ServerLogDispatcher {
  constructor({ client, guildId, getSettings = () => null, onError = () => {} } = {}) {
    this.client = client;
    this.guildId = String(guildId || "");
    this.getSettings = getSettings;
    this.onError = onError;
    this.handlers = [];
    this.pending = new Map();
    this.recentAuditMatches = new Map();
    this.pinsByChannel = new Map();
    this.attached = false;
  }

  attach() {
    if (this.attached || !this.client) return;
    this.attached = true;
    const listen = (event, handler) => {
      this.client.on(event, handler);
      this.handlers.push([event, handler]);
    };

    listen("guildMemberAdd", member => {
      if (!this.isGuild(member?.guild?.id)) return;
      const eventKey = member.user?.bot ? "botAdd" : "memberJoin";
      this.record(eventKey, {
        guildId: member.guild.id,
        target: member,
        targetId: member.id,
        details: member.user?.bot ? "انضم بوت إلى السيرفر." : `إجمالي الأعضاء الآن: ${member.guild.memberCount || "—"}.`
      });
    });

    listen("guildMemberRemove", member => {
      if (!this.isGuild(member?.guild?.id)) return;
      this.record("memberLeave", {
        guildId: member.guild.id,
        target: member,
        targetId: member.id,
        details: "غادر العضو السيرفر."
      });
    });

    listen("guildMemberUpdate", (oldMember, newMember) => this.onMemberUpdate(oldMember, newMember));
    listen("voiceStateUpdate", (oldState, newState) => this.onVoiceUpdate(oldState, newState));
    listen("messageDelete", message => this.onMessageDelete(message));
    listen("messageDeleteBulk", (messages, channel) => this.onMessageBulkDelete(messages, channel));
    listen("messageUpdate", (oldMessage, newMessage) => this.onMessageUpdate(oldMessage, newMessage));
    listen("guildBanAdd", ban => this.onBan(ban, "ban"));
    listen("guildBanRemove", ban => this.onBan(ban, "unban"));
    listen("guildUpdate", (oldGuild, newGuild) => this.onGuildUpdate(oldGuild, newGuild));
    listen("channelCreate", channel => this.onChannelCreate(channel));
    listen("channelDelete", channel => this.onChannelDelete(channel));
    listen("channelUpdate", (oldChannel, newChannel) => this.onChannelUpdate(oldChannel, newChannel));
    listen("roleCreate", role => this.onRoleCreate(role));
    listen("roleDelete", role => this.onRoleDelete(role));
    listen("roleUpdate", (oldRole, newRole) => this.onRoleUpdate(oldRole, newRole));
    listen("emojiCreate", emoji => this.onNamedGuildEntity(emoji, "emojiCreate", "إضافة Emoji"));
    listen("emojiDelete", emoji => this.onNamedGuildEntity(emoji, "emojiDelete", "حذف Emoji"));
    listen("emojiUpdate", (oldEmoji, newEmoji) => this.onNamedGuildEntity(newEmoji, "emojiUpdate", "تعديل Emoji"));
    listen("stickerCreate", sticker => this.onNamedGuildEntity(sticker, "stickerCreate", "إضافة ملصق"));
    listen("stickerDelete", sticker => this.onNamedGuildEntity(sticker, "stickerDelete", "حذف ملصق"));
    listen("stickerUpdate", (oldSticker, newSticker) => this.onNamedGuildEntity(newSticker, "stickerUpdate", "تعديل ملصق"));
    listen("stageInstanceCreate", stage => this.onNamedGuildEntity(stage, "stageInstanceCreate", "إنشاء Stage"));
    listen("stageInstanceDelete", stage => this.onNamedGuildEntity(stage, "stageInstanceDelete", "حذف Stage"));
    listen("stageInstanceUpdate", (oldStage, newStage) => this.onNamedGuildEntity(newStage, "stageInstanceUpdate", "تعديل Stage"));
    listen("guildScheduledEventCreate", item => this.onNamedGuildEntity(item, "guildScheduledEventCreate", "إنشاء فعالية"));
    listen("guildScheduledEventDelete", item => this.onNamedGuildEntity(item, "guildScheduledEventDelete", "حذف فعالية"));
    listen("guildScheduledEventUpdate", (oldItem, newItem) => this.onNamedGuildEntity(newItem, "guildScheduledEventUpdate", "تعديل فعالية"));
    listen("guildSoundboardSoundCreate", item => this.onNamedGuildEntity(item, "soundboardSoundCreate", "إضافة صوت Soundboard"));
    listen("guildSoundboardSoundDelete", item => this.onNamedGuildEntity(item, "soundboardSoundDelete", "حذف صوت Soundboard"));
    listen("guildSoundboardSoundUpdate", (oldItem, newItem) => this.onNamedGuildEntity(newItem, "soundboardSoundUpdate", "تعديل صوت Soundboard"));
    listen("threadCreate", (thread, newlyCreated) => {
      if (newlyCreated) this.onNamedGuildEntity(thread, "threadCreate", "إنشاء Thread");
    });
    listen("threadDelete", thread => this.onNamedGuildEntity(thread, "threadDelete", "حذف Thread"));
    listen("threadUpdate", (oldThread, newThread) => this.onNamedGuildEntity(newThread, "threadUpdate", "تعديل Thread"));
    listen("autoModerationRuleCreate", rule => this.onNamedGuildEntity(rule, "autoModerationRuleCreate", "إنشاء قاعدة AutoMod"));
    listen("autoModerationRuleDelete", rule => this.onNamedGuildEntity(rule, "autoModerationRuleDelete", "حذف قاعدة AutoMod"));
    listen("autoModerationRuleUpdate", (oldRule, newRule) => this.onNamedGuildEntity(newRule, "autoModerationRuleUpdate", "تعديل قاعدة AutoMod"));
    listen("guildAuditLogEntryCreate", (entry, guild) => this.onAuditEntry(entry, guild));
    listen("channelPinsUpdate", (channel, date) => this.onPinsUpdate(channel, date));
  }

  detach() {
    for (const [event, handler] of this.handlers) this.client?.removeListener(event, handler);
    for (const events of this.pending.values()) for (const item of events) clearTimeout(item.timer);
    this.pending.clear();
    this.handlers = [];
    this.attached = false;
  }

  isGuild(id) {
    return Boolean(id && String(id) === this.guildId);
  }

  settingsFor(eventKey) {
    const settings = this.getSettings?.() || {};
    const categoryKey = CATEGORY_FOR_EVENT.get(eventKey);
    const category = settings.categories?.[categoryKey] || {};
    if (settings.enabled === false || category.enabled === false || settings.events?.[eventKey] === false) return null;
    const channelId = String(category.channelId || settings.defaultChannelId || "").trim();
    return /^\d{15,22}$/.test(channelId) ? { channelId } : null;
  }

  record(eventKey, payload = {}) {
    if (!this.isGuild(payload.guildId) || !CATEGORY_FOR_EVENT.has(eventKey) || !this.settingsFor(eventKey)) return;
    const normalized = { ...payload, eventKey };
    if (AUDIT_ENRICHABLE_EVENTS.has(eventKey)) {
      this.queueForAudit(normalized);
      return;
    }
    void this.deliver(normalized);
  }

  queueForAudit(payload) {
    const key = eventKeyForTarget(payload.eventKey, payload);
    const item = { payload, timer: null };
    const queue = this.pending.get(key) || [];
    item.timer = setTimeout(() => {
      const current = this.pending.get(key) || [];
      const index = current.indexOf(item);
      if (index >= 0) current.splice(index, 1);
      if (!current.length) this.pending.delete(key);
      else this.pending.set(key, current);
      this.recentAuditMatches.set(key, Date.now());
      void this.deliver(payload);
    }, 1800);
    item.timer.unref?.();
    queue.push(item);
    this.pending.set(key, queue);
  }

  onAuditEntry(entry, guild) {
    if (!this.isGuild(guild?.id)) return;
    const eventKey = auditEventKey(entry);
    if (!CATEGORY_FOR_EVENT.has(eventKey)) return;
    const payload = payloadFromAuditEntry(entry, guild, eventKey);
    const key = eventKeyForTarget(eventKey, payload);
    const queue = this.pending.get(key) || [];
    const pending = queue.shift();
    if (pending) {
      clearTimeout(pending.timer);
      if (!queue.length) this.pending.delete(key);
      else this.pending.set(key, queue);
      this.recentAuditMatches.set(key, Date.now());
      void this.deliver({ ...pending.payload, ...payload, eventKey });
      return;
    }
    const last = this.recentAuditMatches.get(key) || 0;
    if (Date.now() - last < 8000) return;
    this.recentAuditMatches.set(key, Date.now());
    void this.deliver({ ...payload, eventKey });
  }

  async deliver(payload) {
    const { eventKey } = payload;
    const destination = this.settingsFor(eventKey);
    if (!destination) return;
    try {
      const channel = await this.client.channels.fetch(destination.channelId);
      if (!channel?.isTextBased?.() || !channel.send || String(channel.guildId || "") !== this.guildId) {
        this.onError({ eventKey, channelId: destination.channelId, reason: "log_channel_unavailable" });
        return;
      }
      const categoryKey = CATEGORY_FOR_EVENT.get(eventKey);
      const fields = [];
      if (payload.actor || payload.target || payload.targetId) {
        fields.push({ name: "المنفّذ", value: userLabel(payload.actor), inline: false });
      }
      if (payload.target || payload.targetId) {
        fields.push({ name: "الهدف", value: entityLabel(payload.target, payload.targetId), inline: false });
      }
      if (payload.channel || payload.channelId) {
        fields.push({ name: "القناة", value: channelLabel(payload.channel, payload.channelId), inline: false });
      }
      if (payload.details) fields.push({ name: "التفاصيل", value: clean(payload.details, 950), inline: false });
      const embed = {
        color: EVENT_COLORS[categoryKey] || 0x5865f2,
        title: `${CATEGORY_TITLES[categoryKey] || "السجل"}: ${EVENT_TITLES[eventKey] || clean(eventKey, 80)}`,
        fields: fields.slice(0, 8),
        footer: { text: "S.W.A.T. REDLINE • SERVER LOGS" },
        timestamp: new Date().toISOString()
      };
      await channel.send({ embeds: [embed], allowedMentions: { parse: [] } });
    } catch (error) {
      this.onError({
        eventKey,
        channelId: destination.channelId,
        status: error?.status || error?.code || null,
        reason: "log_delivery_failed"
      });
    }
  }

  onMessageDelete(message) {
    const guildId = message?.guildId || message?.guild?.id;
    if (!this.isGuild(guildId) || message?.author?.bot) return;
    const channelId = message?.channelId || message?.channel?.id;
    this.record("messageDelete", {
      guildId,
      target: message?.author || null,
      targetId: message?.author?.id || message?.id,
      channel: message?.channel || null,
      channelId,
      details: `معرّف الرسالة: ${clean(message?.id, 24)}. لا يتضمن السجل نص الرسالة.`
    });
  }

  onMessageBulkDelete(messages, channel) {
    if (!this.isGuild(channel?.guildId || channel?.guild?.id)) return;
    const items = Array.from(messages?.values?.() || messages || []);
    if (items.length && items.every(message => message?.author?.bot)) return;
    this.record("messageBulkDelete", {
      guildId: channel.guildId || channel.guild.id,
      channel,
      channelId: channel.id,
      details: `عدد الرسائل المحذوفة: ${items.length}.`
    });
  }

  onMessageUpdate(oldMessage, newMessage) {
    const guildId = newMessage?.guildId || newMessage?.guild?.id;
    if (!this.isGuild(guildId) || newMessage?.author?.bot) return;
    const oldPinned = oldMessage?.pinned;
    const newPinned = newMessage?.pinned;
    if (typeof oldPinned === "boolean" && typeof newPinned === "boolean" && oldPinned !== newPinned) {
      this.record(newPinned ? "messagePin" : "messageUnpin", {
        guildId,
        target: newMessage.author || null,
        targetId: newMessage.author?.id || newMessage.id,
        channel: newMessage.channel || null,
        channelId: newMessage.channelId || newMessage.channel?.id,
        details: `معرّف الرسالة: ${clean(newMessage.id, 24)}.`
      });
      return;
    }
    const contentChanged = oldMessage?.content != null && newMessage?.content != null && oldMessage.content !== newMessage.content;
    const oldAttachments = oldMessage?.attachments?.size ?? oldMessage?.attachments?.length;
    const newAttachments = newMessage?.attachments?.size ?? newMessage?.attachments?.length;
    const attachmentsChanged = oldAttachments != null && newAttachments != null && oldAttachments !== newAttachments;
    const oldEmbeds = oldMessage?.embeds?.length;
    const newEmbeds = newMessage?.embeds?.length;
    const embedsChanged = oldEmbeds != null && newEmbeds != null && oldEmbeds !== newEmbeds;
    if (!contentChanged && !attachmentsChanged && !embedsChanged) return;
    this.record("messageUpdate", {
      guildId,
      target: newMessage.author || null,
      targetId: newMessage.author?.id || newMessage.id,
      channel: newMessage.channel || null,
      channelId: newMessage.channelId || newMessage.channel?.id,
      details: `تم رصد تعديل رسالة دون حفظ محتواها.`
    });
  }

  onMemberUpdate(oldMember, newMember) {
    if (!this.isGuild(newMember?.guild?.id)) return;
    const guildId = newMember.guild.id;
    const member = newMember;
    let emitted = false;
    if (oldMember?.nickname !== newMember?.nickname) {
      emitted = true;
      this.record("memberNicknameUpdate", {
        guildId, target: member, targetId: member.id,
        details: `الاسم السابق: ${clean(oldMember?.nickname || "الاسم الظاهر")}. الاسم الحالي: ${clean(newMember?.nickname || "الاسم الافتراضي")}.`
      });
    }
    const oldRoles = new Set(oldMember?.roles?.cache?.keys?.() || []);
    const newRoles = new Set(newMember?.roles?.cache?.keys?.() || []);
    const added = [...newRoles].filter(id => !oldRoles.has(id));
    const removed = [...oldRoles].filter(id => !newRoles.has(id));
    if (added.length || removed.length) {
      emitted = true;
      const roleName = id => clean(newMember.guild.roles.cache.get(id)?.name || oldMember?.guild?.roles?.cache?.get(id)?.name || id, 80);
      const details = [
        added.length ? `الرتب المضافة: ${added.map(roleName).join("، ")}` : "",
        removed.length ? `الرتب المحذوفة: ${removed.map(roleName).join("، ")}` : ""
      ].filter(Boolean).join("\n");
      this.record("memberRoleUpdate", { guildId, target: member, targetId: member.id, details });
    }
    const oldTimeout = oldMember?.communicationDisabledUntilTimestamp || null;
    const newTimeout = newMember?.communicationDisabledUntilTimestamp || null;
    if (oldTimeout !== newTimeout) {
      emitted = true;
      this.record("timeout", {
        guildId, target: member, targetId: member.id,
        details: newTimeout ? `ينتهي التقييد في ${new Date(newTimeout).toISOString()}.` : "تم إلغاء التقييد المؤقت."
      });
    }
    if (!emitted && (oldMember?.user?.username !== newMember?.user?.username || oldMember?.user?.globalName !== newMember?.user?.globalName)) {
      this.record("memberUpdate", { guildId, target: member, targetId: member.id, details: "تم تحديث بيانات العضو الظاهرة." });
    }
  }

  onVoiceUpdate(oldState, newState) {
    const guildId = newState?.guild?.id || oldState?.guild?.id;
    if (!this.isGuild(guildId)) return;
    const fromId = oldState?.channelId || "";
    const toId = newState?.channelId || "";
    if (fromId === toId) return;
    const member = newState?.member || oldState?.member || null;
    const eventKey = !fromId ? "voiceJoin" : !toId ? "voiceLeave" : "voiceMove";
    const from = oldState?.channel;
    const to = newState?.channel;
    const details = eventKey === "voiceJoin"
      ? `دخل ${channelLabel(to, toId)}.`
      : eventKey === "voiceLeave"
        ? `غادر ${channelLabel(from, fromId)}.`
        : `انتقل من ${channelLabel(from, fromId)} إلى ${channelLabel(to, toId)}.`;
    this.record(eventKey, { guildId, target: member, targetId: member?.id, channel: to || from, channelId: toId || fromId, details });
  }

  onBan(ban, eventKey) {
    if (!this.isGuild(ban?.guild?.id)) return;
    this.record(eventKey, {
      guildId: ban.guild.id,
      target: ban.user || null,
      targetId: ban.user?.id,
      details: ban.reason ? `السبب: ${clean(ban.reason, 500)}` : ""
    });
  }

  onGuildUpdate(oldGuild, newGuild) {
    if (!this.isGuild(newGuild?.id)) return;
    const fields = ["name", "description", "icon", "banner", "verificationLevel", "systemChannelId", "rulesChannelId", "preferredLocale"];
    const changed = fields.filter(key => oldGuild?.[key] !== newGuild?.[key]);
    if (!changed.length) return;
    this.record("guildUpdate", {
      guildId: newGuild.id, target: newGuild, targetId: newGuild.id,
      details: `الإعدادات التي تغيّرت: ${changed.join("، ")}.`
    });
  }

  onChannelCreate(channel) {
    if (!this.isGuild(channel?.guildId || channel?.guild?.id)) return;
    this.record("channelCreate", { guildId: channel.guildId || channel.guild.id, target: channel, targetId: channel.id, channel, channelId: channel.id, details: "تم إنشاء القناة." });
  }

  onChannelDelete(channel) {
    if (!this.isGuild(channel?.guildId || channel?.guild?.id)) return;
    this.record("channelDelete", { guildId: channel.guildId || channel.guild.id, target: channel, targetId: channel.id, channel, channelId: channel.id, details: "تم حذف القناة." });
  }

  onChannelUpdate(oldChannel, newChannel) {
    if (!this.isGuild(newChannel?.guildId || newChannel?.guild?.id)) return;
    const guildId = newChannel.guildId || newChannel.guild.id;
    if (oldChannel?.position !== newChannel?.position) {
      this.record("channelPositionUpdate", { guildId, target: newChannel, targetId: newChannel.id, channel: newChannel, channelId: newChannel.id, details: `الموضع السابق: ${clean(oldChannel?.position)}. الموضع الحالي: ${clean(newChannel?.position)}.` });
    }
    const fields = ["name", "topic", "nsfw", "parentId", "rateLimitPerUser", "bitrate", "userLimit", "rtcRegion"];
    const changed = fields.filter(key => oldChannel?.[key] !== newChannel?.[key]);
    if (!changed.length) return;
    this.record("channelUpdate", { guildId, target: newChannel, targetId: newChannel.id, channel: newChannel, channelId: newChannel.id, details: `الإعدادات التي تغيّرت: ${changed.join("، ")}.` });
  }

  onRoleCreate(role) {
    if (!this.isGuild(role?.guild?.id)) return;
    this.record("roleCreate", { guildId: role.guild.id, target: role, targetId: role.id, details: `تم إنشاء الرتبة ${clean(role.name, 100)}.` });
  }

  onRoleDelete(role) {
    if (!this.isGuild(role?.guild?.id)) return;
    this.record("roleDelete", { guildId: role.guild.id, target: role, targetId: role.id, details: `تم حذف الرتبة ${clean(role.name, 100)}.` });
  }

  onRoleUpdate(oldRole, newRole) {
    if (!this.isGuild(newRole?.guild?.id)) return;
    const guildId = newRole.guild.id;
    if (oldRole?.position !== newRole?.position) {
      this.record("rolePositionUpdate", { guildId, target: newRole, targetId: newRole.id, details: `الموضع السابق: ${clean(oldRole?.position)}. الموضع الحالي: ${clean(newRole?.position)}.` });
    }
    const fields = ["name", "color", "hoist", "mentionable", "unicodeEmoji"];
    const changed = fields.filter(key => oldRole?.[key] !== newRole?.[key]);
    const oldPermissions = oldRole?.permissions?.bitfield?.toString?.() || "";
    const newPermissions = newRole?.permissions?.bitfield?.toString?.() || "";
    if (oldPermissions !== newPermissions) changed.push("permissions");
    if (!changed.length) return;
    this.record("roleUpdate", { guildId, target: newRole, targetId: newRole.id, details: `الخصائص التي تغيّرت: ${changed.join("، ")}.` });
  }

  onNamedGuildEntity(entity, eventKey, description) {
    const guildId = entity?.guildId || entity?.guild?.id;
    if (!this.isGuild(guildId)) return;
    this.record(eventKey, { guildId, target: entity, targetId: entity?.id, details: description + "." });
  }

  onPinsUpdate(channel, date) {
    if (!this.isGuild(channel?.guildId || channel?.guild?.id) || typeof channel?.messages?.fetchPins !== "function") return;
    const guildId = channel.guildId || channel.guild.id;
    void channel.messages.fetchPins().then(result => {
      const pins = Array.isArray(result?.items) ? result.items : [];
      const current = new Set(pins.map(pin => String(pin?.message?.id || "")).filter(Boolean));
      const previous = this.pinsByChannel.get(channel.id);
      this.pinsByChannel.set(channel.id, current);
      if (!previous) return;
      const pinned = [...current].filter(id => !previous.has(id));
      const unpinned = [...previous].filter(id => !current.has(id));
      for (const messageId of pinned) {
        this.record("messagePin", { guildId, targetId: messageId, channel, channelId: channel.id, details: `معرّف الرسالة المثبتة: ${messageId}. ${date ? `وقت التثبيت: ${date.toISOString()}.` : ""}` });
      }
      for (const messageId of unpinned) {
        this.record("messageUnpin", { guildId, targetId: messageId, channel, channelId: channel.id, details: `معرّف الرسالة التي أزيل تثبيتها: ${messageId}.` });
      }
    }).catch(error => {
      this.onError({ eventKey: "messagePin", channelId: channel.id, status: error?.status || error?.code || null, reason: "pin_state_fetch_failed" });
    });
  }
}
