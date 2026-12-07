import { randomUUID } from "node:crypto";
import {
  ActionRowBuilder,
  ApplicationCommandType,
  AttachmentBuilder,
  ButtonBuilder,
  ButtonStyle,
  Client,
  Events,
  GatewayIntentBits,
  MessageFlags,
  ModalBuilder,
  Partials,
  PermissionFlagsBits,
  TextInputBuilder,
  TextInputStyle,
  REST,
  Routes
} from "discord.js";
import { AttentionAlertError, AttentionAlertManager } from "./attention-alerts.mjs";
import { claimWorkerWithRetry, WorkerLeaseSupervisor } from "./worker-lease.mjs";
import { readConfig } from "./config.mjs";
import { AttentionAlertRepository } from "./repository.mjs";
import { buildDiscordLeaveRequestRecord, LeaveRequestValidationError, validateLeaveRequestFields } from "./leave-requests.mjs";
import { buildDiscordResignationRequestRecord, ResignationRequestValidationError, validateResignationRequestFields } from "./resignation-requests.mjs";
import { isTargetVoiceEntry, sendVoiceEntryDm } from "./voice-entry-alert.mjs";
import { fetchBotControlSettings } from "./control-settings.mjs";
import { ServerLogDispatcher } from "./server-logs.mjs";
import { renderWelcomeImage, renderWelcomeText } from "./welcome-image.mjs";
import { ensureOpsAiPanel, handleOpsAiInteraction, handleOpsAiMessage, maintainOpsAiChannelMutes } from "./ops-ai.mjs";
import { clearDiscordChannelHistory } from "./ops-ai-moderation.mjs";

const COMMAND_NAME = "S.W.A.T. Attention Alert";
const LEAVE_PANEL_BUTTON_ID = "swat_leave_request_open";
const LEAVE_MODAL_ID = "swat_leave_request_submit";
const RESIGNATION_PANEL_BUTTON_ID = "swat_resignation_request_open";
const RESIGNATION_MODAL_ID = "swat_resignation_request_submit";
const config = readConfig();
const repository = new AttentionAlertRepository({
  baseUrl: config.supabaseUrl,
  serviceRoleKey: config.supabaseServiceRoleKey
});
const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildVoiceStates,
    GatewayIntentBits.GuildMembers,
    GatewayIntentBits.GuildModeration,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.GuildExpressions,
    GatewayIntentBits.GuildIntegrations,
    GatewayIntentBits.GuildWebhooks,
    GatewayIntentBits.GuildInvites,
    GatewayIntentBits.GuildScheduledEvents,
    GatewayIntentBits.AutoModerationConfiguration,
    GatewayIntentBits.AutoModerationExecution
  ],
  partials: [Partials.Channel, Partials.Message, Partials.GuildMember]
});
let leaseHealthy = false;
let manager;
let swatRoleIds = new Set();
let stopPollTimer = null;
let voicePresenceTimer = null;
let voiceAlertReconcileTimer = null;
let lastVoicePresenceDiagnosticAt = 0;
let welcomeSettingsTimer = null;
let opsAiMuteTimer = null;
let opsAiHistoryCleanupTimer = null;
let opsAiHistoryCleanupBusy = false;
let welcomeSettingsRefreshBusy = false;
let welcomeSettings = null;
let botControlSettings = null;
let leaseSupervisor = null;
let stopping = false;
const instanceId = randomUUID();

function safeLog(level, event, values = {}) {
  const details = Object.fromEntries(Object.entries(values).filter(([key, value]) =>
    !/token|secret|password|key/i.test(key) && value !== undefined
  ));
  const method = console[level] || console.log;
  method(event, details);
}

const serverLogDispatcher = new ServerLogDispatcher({
  client,
  guildId: config.guildId,
  getSettings: () => botControlSettings?.logging,
  onError: details => safeLog("warn", "discord_server_log_delivery_failed", details)
});
serverLogDispatcher.attach();

async function refreshWelcomeSettings() {
  if (welcomeSettingsRefreshBusy) return;
  welcomeSettingsRefreshBusy = true;
  try {
    const settings = await fetchBotControlSettings({
      supabaseUrl: config.supabaseUrl,
      serviceRoleKey: config.supabaseServiceRoleKey,
      fallbackChannelId: config.serverLogChannelId
    });
    botControlSettings = settings;
    welcomeSettings = settings.welcome;
  } catch (error) {
    safeLog("warn", "welcome_settings_refresh_failed", { status: error?.status || null });
  } finally {
    welcomeSettingsRefreshBusy = false;
  }
}

async function validateServerLogConfiguration(guild, botMember) {
  const logging = botControlSettings?.logging;
  if (!logging) {
    safeLog("warn", "server_log_settings_unavailable", { guildId: guild.id });
    return;
  }
  if (logging.enabled === false) return;

  const channelIds = new Set();
  if (logging.defaultChannelId) channelIds.add(String(logging.defaultChannelId));
  for (const category of Object.values(logging.categories || {})) {
    if (category?.enabled !== false && category?.channelId) channelIds.add(String(category.channelId));
  }
  if (!channelIds.size) {
    safeLog("warn", "server_log_channel_not_configured", { guildId: guild.id });
    return;
  }

  for (const channelId of channelIds) {
    try {
      const channel = await guild.channels.fetch(channelId);
      if (!channel?.isTextBased?.() || !channel.send) {
        safeLog("warn", "server_log_channel_unavailable", { guildId: guild.id, channelId });
        continue;
      }
      const permissions = channel.permissionsFor(botMember);
      const missing = [
        [PermissionFlagsBits.ViewChannel, "ViewChannel"],
        [PermissionFlagsBits.SendMessages, "SendMessages"],
        [PermissionFlagsBits.EmbedLinks, "EmbedLinks"]
      ].filter(([permission]) => !permissions?.has(permission)).map(([, name]) => name);
      if (missing.length) {
        safeLog("warn", "server_log_channel_permissions_missing", { guildId: guild.id, channelId, permissions: missing });
      }
    } catch (error) {
      safeLog("warn", "server_log_channel_check_failed", {
        guildId: guild.id,
        channelId,
        status: error?.status || error?.code || null
      });
    }
  }
}

function welcomeMemberContext(member) {
  return {
    id: String(member.id),
    username: String(member.user?.username || "New member"),
    displayName: String(member.displayName || member.user?.globalName || member.user?.username || "New member"),
    serverName: String(member.guild?.name || "S.W.A.T. REDLINE"),
    memberCount: Number(member.guild?.memberCount || 0),
    avatarUrl: member.displayAvatarURL({ extension: "png", size: 512 })
  };
}

async function welcomeTextChannel(guild, channelId) {
  if (!channelId) return null;
  const channel = await guild.channels.fetch(channelId).catch(() => null);
  return channel?.isTextBased?.() && typeof channel.send === "function" ? channel : null;
}

async function sendWelcome(member) {
  if (!leaseHealthy || !member?.guild || member.guild.id !== config.guildId || member.user?.bot) return;
  if (!welcomeSettings) await refreshWelcomeSettings();
  const settings = welcomeSettings;
  if (!settings?.enabled || !settings.channelId) return;

  const channel = await welcomeTextChannel(member.guild, settings.channelId);
  if (!channel) {
    safeLog("warn", "welcome_channel_unavailable", { guildId: member.guild.id, channelId: settings.channelId });
    return;
  }
  const context = welcomeMemberContext(member);
  let content = renderWelcomeText(settings.message, context);
  let image = null;
  if (settings.image?.enabled !== false) {
    try {
      image = await renderWelcomeImage(settings.image, context);
    } catch (error) {
      safeLog("error", "welcome_image_render_failed", { guildId: member.guild.id, userId: member.id, status: error?.status || null });
    }
  }
  const memberMention = `<@${member.id}>`;
  content = content.replace(new RegExp("<@!?" + String(member.id) + ">", "g"), " ")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  content = content ? memberMention + "\n" + content : memberMention;
  if (!leaseHealthy || stopping) return;

  await channel.send({
    ...(content ? { content } : {}),
    ...(image ? { files: [new AttachmentBuilder(image, { name: "welcome.png" })] } : {}),
    allowedMentions: { parse: [], users: content.includes("<@" + member.id + ">") ? [member.id] : [], repliedUser: false }
  }).catch(error => {
    safeLog("error", "welcome_message_send_failed", { guildId: member.guild.id, userId: member.id, channelId: settings.channelId, status: error?.status || null });
  });
}

async function sendGoodbye(member) {
  if (!leaseHealthy || !member?.guild || member.guild.id !== config.guildId || member.user?.bot) return;
  if (!welcomeSettings) await refreshWelcomeSettings();
  const settings = welcomeSettings;
  if (!settings?.goodbyeEnabled || !settings.goodbyeChannelId || !settings.goodbyeMessage) return;

  const channel = await welcomeTextChannel(member.guild, settings.goodbyeChannelId);
  if (!channel) {
    safeLog("warn", "goodbye_channel_unavailable", { guildId: member.guild.id, channelId: settings.goodbyeChannelId });
    return;
  }
  const context = welcomeMemberContext(member);
  const content = renderWelcomeText(settings.goodbyeMessage, context);
  if (!leaseHealthy || stopping) return;
  await channel.send({
    content,
    allowedMentions: { parse: [], users: content.includes("<@" + member.id + ">") ? [member.id] : [], repliedUser: false }
  }).catch(error => {
    safeLog("error", "goodbye_message_send_failed", { guildId: member.guild.id, userId: member.id, channelId: settings.goodbyeChannelId, status: error?.status || null });
  });
}

function roleIds(interaction) {
  const roles = interaction.member?.roles;
  if (Array.isArray(roles)) return roles.map(String);
  if (roles?.cache) return [...roles.cache.keys()].map(String);
  return [];
}

async function registerContextCommand(applicationId) {
  const rest = new REST({ version: "10" }).setToken(config.token);
  await rest.post(Routes.applicationGuildCommands(applicationId, config.guildId), {
    body: {
      name: COMMAND_NAME,
      type: ApplicationCommandType.User,
      default_member_permissions: PermissionFlagsBits.MoveMembers.toString()
    }
  });
}


function isSwatRoleName(name) {
  const normalized = String(name || "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
  return normalized.includes("swat") &&
    !/(warning|website|admin|manager|bot)/.test(normalized);
}

async function loadSwatRoleIds(guild) {
  const roles = await guild.roles.fetch();
  const ids = new Set([...roles.values()].filter(role => isSwatRoleName(role.name)).map(role => String(role.id)));
  safeLog(ids.size ? "info" : "warn", "attendance_swat_roles_loaded", {
    guildId: guild.id,
    roleCount: ids.size,
    normalizedNames: [...roles.values()].filter(role => ids.has(String(role.id))).map(role => role.name).slice(0, 12)
  });
  return ids;
}

function hasCurrentSwatRole(interaction, profile) {
  const current = new Set(roleIds(interaction));
  if (swatRoleIds.size) return [...swatRoleIds].some(id => current.has(id));
  const saved = Array.isArray(profile?.discord_roles) ? profile.discord_roles.map(String) : [];
  return saved.some(id => current.has(id));
}

function buildLeaveRequestModal() {
  const militaryName = new TextInputBuilder()
    .setCustomId("military_name")
    .setLabel("اسمك العسكري داخل المدينة")
    .setStyle(TextInputStyle.Short)
    .setMinLength(2)
    .setMaxLength(100)
    .setPlaceholder("مثال: Alpha 17")
    .setRequired(true);
  const reason = new TextInputBuilder()
    .setCustomId("leave_reason")
    .setLabel("سبب طلبك للإجازة")
    .setStyle(TextInputStyle.Paragraph)
    .setMinLength(3)
    .setMaxLength(1000)
    .setPlaceholder("اكتب سبب الإجازة بالتفصيل...")
    .setRequired(true);
  const duration = new TextInputBuilder()
    .setCustomId("duration_days")
    .setLabel("مدة الإجازة (عدد الأيام)")
    .setStyle(TextInputStyle.Short)
    .setMinLength(1)
    .setMaxLength(10)
    .setPlaceholder("مثال: 5")
    .setRequired(true);

  return new ModalBuilder()
    .setCustomId(LEAVE_MODAL_ID)
    .setTitle("طلب إجازة S.W.A.T")
    .addComponents(
      new ActionRowBuilder().addComponents(militaryName),
      new ActionRowBuilder().addComponents(reason),
      new ActionRowBuilder().addComponents(duration)
    );
}

async function ensureLeaveRequestPanel(guild) {
  const channel = await guild.channels.fetch(config.leaveRequestChannelId).catch(() => null);
  if (!channel || !channel.isTextBased?.() || !channel.messages || typeof channel.send !== "function") {
    throw new Error("leave_request_channel_unavailable");
  }
  const permissions = channel.permissionsFor(guild.members.me);
  const required = [
    PermissionFlagsBits.ViewChannel,
    PermissionFlagsBits.ReadMessageHistory,
    PermissionFlagsBits.SendMessages
  ];
  if (!permissions?.has(required)) throw new Error("leave_request_channel_permissions_missing");

  const recent = await channel.messages.fetch({ limit: 100 });
  const existing = recent.find(message =>
    message.author?.id === client.user.id &&
    message.components?.some(row => row.components?.some(component => component.customId === LEAVE_PANEL_BUTTON_ID))
  );
  if (existing) {
    safeLog("info", "leave_request_panel_ready", { guildId: guild.id, channelId: channel.id, messageId: existing.id });
    return existing;
  }

  const panel = await channel.send({
    content: [
      "**📋 طلب إجازة S.W.A.T**",
      "اضغط الزر الأخضر بالأسفل، واملأ البيانات الثلاثة. سيصل طلبك إلى الإدارة لمراجعته من الموقع.",
      "لن تُحتسب الإجازة إلا بعد اعتمادها من الإدارة."
    ].join("\n"),
    components: [
      new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setCustomId(LEAVE_PANEL_BUTTON_ID)
          .setLabel("طلب إجازة")
          .setEmoji("🟢")
          .setStyle(ButtonStyle.Success)
      )
    ]
  });
  safeLog("info", "leave_request_panel_created", { guildId: guild.id, channelId: channel.id, messageId: panel.id });
  return panel;
}

function buildResignationRequestModal() {
  const memberName = new TextInputBuilder()
    .setCustomId("resignation_name")
    .setLabel("اسمك")
    .setStyle(TextInputStyle.Short)
    .setMinLength(2)
    .setMaxLength(100)
    .setPlaceholder("اكتب اسمك داخل S.W.A.T")
    .setRequired(true);
  const reason = new TextInputBuilder()
    .setCustomId("resignation_reason")
    .setLabel("سبب استقالتك")
    .setStyle(TextInputStyle.Paragraph)
    .setMinLength(3)
    .setMaxLength(2000)
    .setPlaceholder("اكتب سبب طلب الاستقالة...")
    .setRequired(true);
  return new ModalBuilder()
    .setCustomId(RESIGNATION_MODAL_ID)
    .setTitle("طلب استقالة S.W.A.T")
    .addComponents(new ActionRowBuilder().addComponents(memberName), new ActionRowBuilder().addComponents(reason));
}

async function ensureResignationRequestPanel(guild) {
  const channel = await guild.channels.fetch(config.resignationRequestChannelId).catch(() => null);
  if (!channel || !channel.isTextBased?.() || !channel.messages || typeof channel.send !== "function") {
    throw new Error("resignation_request_channel_unavailable");
  }
  const permissions = channel.permissionsFor(guild.members.me);
  const required = [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.ReadMessageHistory, PermissionFlagsBits.SendMessages];
  if (!permissions?.has(required)) throw new Error("resignation_request_channel_permissions_missing");
  const recent = await channel.messages.fetch({ limit: 100 });
  const existing = recent.find(message => message.author?.id === client.user.id &&
    message.components?.some(row => row.components?.some(component => component.customId === RESIGNATION_PANEL_BUTTON_ID)));
  if (existing) {
    safeLog("info", "resignation_request_panel_ready", { guildId: guild.id, channelId: channel.id, messageId: existing.id });
    return existing;
  }
  const panel = await channel.send({
    content: ["**📄 طلب استقالة S.W.A.T**", "لإرسال طلب استقالة، اضغط الزر بالأسفل واكتب اسمك وسبب الاستقالة فقط. يصل الطلب إلى الإدارة لمراجعته من الموقع."].join("\n"),
    components: [new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId(RESIGNATION_PANEL_BUTTON_ID).setLabel("طلب الاستقالة").setEmoji("📄").setStyle(ButtonStyle.Danger)
    )]
  });
  safeLog("info", "resignation_request_panel_created", { guildId: guild.id, channelId: channel.id, messageId: panel.id });
  return panel;
}

async function prepareAdminAlertsChannel(guild) {
  const channel = await guild.channels.fetch(config.adminAlertsChannelId).catch(() => null);
  if (!channel || !channel.isTextBased?.() || !channel.messages || typeof channel.send !== "function") {
    throw new Error("admin_alerts_channel_unavailable");
  }
  const managerRole = await guild.roles.fetch(config.managerRoleId).catch(() => null);
  if (!managerRole) throw new Error("admin_alerts_manager_role_unavailable");
  const botMember = guild.members.me || await guild.members.fetchMe();
  const channelPermissions = channel.permissionsFor(botMember);
  if (!channelPermissions?.has(PermissionFlagsBits.ManageChannels)) {
    throw new Error("admin_alerts_channel_manage_channels_missing");
  }
  await channel.permissionOverwrites.set([
    {
      id: guild.id,
      type: 0,
      deny: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory]
    },
    {
      id: managerRole.id,
      type: 0,
      allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory, PermissionFlagsBits.EmbedLinks]
    },
    {
      id: client.user.id,
      type: 1,
      allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory, PermissionFlagsBits.EmbedLinks, PermissionFlagsBits.ManageMessages]
    }
  ], "S.W.A.T. REDLINE admin alerts channel privacy");
  const refreshedChannel = await guild.channels.fetch(channel.id, { force: true });
  if (!refreshedChannel || !refreshedChannel.permissionOverwrites?.cache) {
    throw new Error("admin_alerts_channel_overwrites_unavailable_after_update");
  }
  const overwrites = refreshedChannel.permissionOverwrites.cache;
  const everyoneOverwrite = overwrites.get(guild.id);
  const managerOverwrite = overwrites.get(managerRole.id);
  const botOverwrite = overwrites.get(client.user.id);
  if (!everyoneOverwrite?.deny.has(PermissionFlagsBits.ViewChannel) ||
      !managerOverwrite?.allow.has(PermissionFlagsBits.ViewChannel) ||
      !managerOverwrite?.allow.has(PermissionFlagsBits.ReadMessageHistory) ||
      !botOverwrite?.allow.has(PermissionFlagsBits.ViewChannel) ||
      !botOverwrite?.allow.has(PermissionFlagsBits.ManageMessages)) {
    throw new Error("admin_alerts_channel_privacy_verification_failed");
  }
  const required = [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.ReadMessageHistory, PermissionFlagsBits.SendMessages, PermissionFlagsBits.EmbedLinks];
  const current = refreshedChannel.permissionsFor(botMember);
  if (!current?.has(required)) throw new Error("admin_alerts_channel_permissions_missing");
  safeLog("info", "admin_alerts_channel_privacy_verified", { channelId: refreshedChannel.id, managerRoleId: managerRole.id });
  return refreshedChannel;
}

async function clearAdminAlertsChannelHistoryOnce(guild, channel) {
  if (!config.clearAdminAlertsHistoryOnStartup) return { skipped: true, deleted: 0 };
  const permissions = channel.permissionsFor(guild.members.me || await guild.members.fetchMe());
  const required = [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.ReadMessageHistory, PermissionFlagsBits.ManageMessages];
  if (!permissions?.has(required)) throw new Error("admin_alerts_cleanup_permissions_missing");
  const fourteenDays = 14 * 24 * 60 * 60 * 1000;
  let before;
  let deleted = 0;
  let failed = 0;
  while (true) {
    const page = await channel.messages.fetch({ limit: 100, ...(before ? { before } : {}) });
    if (!page.size) break;
    const oldest = page.last();
    before = oldest?.id;
    const recent = page.filter(message => Date.now() - message.createdTimestamp < fourteenDays);
    const old = page.filter(message => Date.now() - message.createdTimestamp >= fourteenDays);
    if (recent.size) {
      try { const removed = await channel.bulkDelete(recent, true); deleted += removed.size; }
      catch (error) { failed += recent.size; safeLog("warn", "admin_alerts_recent_bulk_delete_failed", { status: error?.status || null }); }
    }
    for (const message of old.values()) {
      try { await message.delete(); deleted++; }
      catch (error) { failed++; safeLog("warn", "admin_alerts_old_message_delete_failed", { messageId: message.id, status: error?.status || null }); }
    }
    if (page.size < 100) break;
  }
  safeLog(failed ? "warn" : "info", "admin_alerts_history_cleanup_completed", { channelId: channel.id, deleted, failed });
  if (failed) throw new Error("admin_alerts_cleanup_incomplete_" + failed);
  return { deleted, failed };
}

async function clearOpsAiChannelHistoryOnce(guild) {
  if (!leaseHealthy || stopping || opsAiHistoryCleanupBusy) return;
  opsAiHistoryCleanupBusy = true;
  try {
    const channel = await guild.channels.fetch(config.opsAiChannelId).catch(() => null);
    if (!channel || String(channel.guildId) !== String(guild.id) || !channel.isTextBased?.() || !channel.messages?.fetch) {
      throw new Error("ops_ai_cleanup_channel_unavailable");
    }
    const bot = guild.members.me || await guild.members.fetchMe();
    const permissions = channel.permissionsFor(bot);
    if (!permissions?.has([PermissionFlagsBits.ViewChannel, PermissionFlagsBits.ReadMessageHistory, PermissionFlagsBits.ManageMessages])) {
      throw new Error("ops_ai_cleanup_permissions_missing");
    }
    const result = await clearDiscordChannelHistory(channel);
    safeLog(result.failed ? "warn" : "info", "ops_ai_hourly_history_cleanup_completed", {
      channelId: channel.id,
      scanned: result.scanned,
      deleted: result.deleted,
      failed: result.failed
    });
  } catch (error) {
    safeLog("error", "ops_ai_hourly_history_cleanup_failed", {
      channelId: config.opsAiChannelId,
      status: error?.status || error?.code || null,
      message: error?.message || "unknown"
    });
  } finally {
    opsAiHistoryCleanupBusy = false;
  }
}

async function reconcileResolvedVoiceMissingAlerts(channel) {
  if (!leaseHealthy || stopping || !channel?.messages) return;
  try {
    const [alerts, records] = await Promise.all([
      repository.listSentVoiceMissingAlerts(),
      repository.listRecentVoiceAttendanceRecords()
    ]);
    const recordByKey = new Map((records || []).map(record => [
      String(record.discord_user_id) + ":" + String(record.attendance_date),
      record
    ]));
    let edited = 0;
    let failed = 0;

    for (const alert of alerts || []) {
      const match = String(alert.alert_key || "").match(/^voice-missing:(\d{15,22}):(\d{4}-\d{2}-\d{2})$/);
      if (!match || !/^\d{15,22}$/.test(String(alert.discord_message_id || ""))) continue;
      const record = recordByKey.get(match[1] + ":" + match[2]);
      if (!record || !record.voice_joined_at ||
          !["verified"].includes(String(record.voice_verification_status || "")) ||
          String(record.voice_check_status || "") !== "confirmed") continue;

      const firstSeenMs = Date.parse(record.first_seen_at || "");
      const joinedMs = Date.parse(record.voice_joined_at || "");
      if (!Number.isFinite(firstSeenMs) || !Number.isFinite(joinedMs) ||
          joinedMs < firstSeenMs || joinedMs > firstSeenMs + 24 * 60 * 60 * 1000) continue;

      try {
        const message = await channel.messages.fetch(String(alert.discord_message_id)).catch(() => null);
        if (!message || !message.embeds?.[0]) continue;
        const embed = message.embeds[0].toJSON();
        if (String(embed.title || "").includes("تم التحقق من الدخول الصوتي")) continue;
        embed.title = "✅ تم التحقق من الدخول الصوتي";
        embed.description = "تم رصد دخول العضو إلى روم صوتية خلال 24 ساعة كاملة من وقت البصمة. التنبيه السابق صدر قبل اكتمال التحقق، ولا يتطلب أي إجراء.";
        embed.color = 0x2EAD72;
        const fields = Array.isArray(embed.fields) ? embed.fields.slice() : [];
        const stateIndex = fields.findIndex(field => String(field.name || "").includes("حالة التحقق"));
        const resolvedField = {
          name: "حالة التحقق",
          value: "تم رصد الدخول الصوتي خلال 24 ساعة من وقت البصمة",
          inline: false
        };
        if (stateIndex >= 0) fields[stateIndex] = resolvedField;
        else fields.push(resolvedField);
        embed.fields = fields;
        embed.footer = { ...(embed.footer || {}), text: "تم تصحيح التنبيه تلقائيًا بعد تأكيد سجل الدخول الصوتي." };
        await message.edit({ embeds: [embed] });
        edited++;
      } catch (error) {
        failed++;
        safeLog("warn", "voice_missing_alert_reconciliation_failed", {
          messageId: alert.discord_message_id,
          status: error?.status || null
        });
      }
    }
    if (edited || failed) safeLog(failed ? "warn" : "info", "voice_missing_alerts_reconciled", { edited, failed });
  } catch (error) {
    safeLog("warn", "voice_missing_alert_reconciliation_scan_failed", {
      status: error?.status || null,
      operation: error?.operation || null
    });
  }
}

async function captureVoiceAttendancePresence(guild) {
  if (!leaseHealthy || stopping || !guild || !swatRoleIds.size) return;
  try {
    const pendingRows = await repository.listPendingVoiceAttendance(new Date());
    const pendingIds = new Set((pendingRows || []).map(row => String(row.discord_user_id || "")).filter(id => /^\d{15,22}$/.test(id)));
    if (!pendingIds.size) return;

    const observedAt = new Date();
    let recorded = 0;
    let failed = 0;
    let pendingVoiceStates = 0;
    let memberLookupFailed = 0;
    let swatRoleMismatch = 0;
    for (const state of guild.voiceStates.cache.values()) {
      const userId = String(state.id || state.member?.id || "");
      if (!pendingIds.has(userId) || !state.channelId || state.channelId === guild.afkChannelId) continue;
      pendingVoiceStates++;
      let member = state.member || guild.members.cache.get(userId);
      if (!member || ![...swatRoleIds].some(roleId => member.roles?.cache?.has(roleId))) {
        member = await guild.members.fetch({ user: userId, force: true }).catch(() => null);
      }
      if (!member) {
        memberLookupFailed++;
        continue;
      }
      if (member.user?.bot) continue;
      if (![...swatRoleIds].some(roleId => member.roles?.cache?.has(roleId))) {
        swatRoleMismatch++;
        continue;
      }
      try {
        const result = await repository.recordAttendanceVoicePresenceSnapshot(userId, state.channelId, observedAt);
        if (result?.recorded) recorded++;
      } catch {
        failed++;
      }
    }
    if (recorded || failed) safeLog(failed ? "warn" : "info", "attendance_voice_presence_snapshot", { recorded, failed, pendingMembers: pendingIds.size });
    else if (Date.now() - lastVoicePresenceDiagnosticAt >= 5 * 60 * 1000) {
      lastVoicePresenceDiagnosticAt = Date.now();
      safeLog("info", "attendance_voice_presence_scan", {
        pendingMembers: pendingIds.size,
        cachedVoiceStates: guild.voiceStates.cache.size,
        pendingVoiceStates,
        memberLookupFailed,
        swatRoleMismatch,
        swatRoleCount: swatRoleIds.size
      });
    }
  } catch (error) {
    safeLog("warn", "attendance_voice_presence_snapshot_failed", { status: error?.status || null, operation: error?.operation || null });
  }
}

async function handleVoiceStateUpdate(oldState, newState) {
  if (!leaseHealthy || stopping || newState.guild?.id !== config.guildId) return;
  if (!newState.channelId || newState.channelId === oldState.channelId) return;
  const userId = String(newState.id || newState.member?.id || "");
  if (!/^\d{15,22}$/.test(userId)) return;

  if (isTargetVoiceEntry({
    userId,
    targetUserId: config.voiceAlertTargetId,
    guildId: newState.guild.id,
    expectedGuildId: config.guildId,
    oldChannelId: oldState.channelId,
    newChannelId: newState.channelId
  })) {
    const enteredAt = new Date(newState.joinedTimestamp || Date.now());
    const channelName = newState.channel?.name ||
      newState.guild.channels.cache.get(newState.channelId)?.name ||
      "روم صوتي";
    try {
      await sendVoiceEntryDm({
        client,
        recipientId: config.voiceAlertOwnerId,
        channelName,
        enteredAt
      });
    } catch {
      // A failed private delivery is intentionally not written to an event log.
    }
  }

  // Preserve the existing attendance behavior, which excludes the AFK channel.
  if (newState.channelId === newState.guild.afkChannelId) return;
  try {
    let member = newState.member || newState.guild.members.cache.get(userId);
    if (!member) member = await newState.guild.members.fetch(userId).catch(() => null);
    if (!member || ![...swatRoleIds].some(roleId => member.roles.cache.has(roleId))) return;
    const joinedAt = new Date(newState.joinedTimestamp || Date.now());
    const record = await repository.recordAttendanceVoiceJoinEvent(userId, newState.channelId, joinedAt);
    if (record?.recorded) safeLog("info", "attendance_voice_event_recorded", {
      userId,
      attendanceDate: record.attendance_date,
      channelId: newState.channelId,
      joinedAt: joinedAt.toISOString()
    });
  } catch (error) {
    safeLog("warn", "attendance_voice_verification_failed", {
      userId,
      channelId: newState.channelId,
      status: error?.status || null,
      operation: error?.operation || null
    });
  }
}

async function handleLeaveRequestButton(interaction) {
  if (!interaction.inGuild() || interaction.guildId !== config.guildId ||
      interaction.channelId !== config.leaveRequestChannelId) {
    await interaction.reply({ content: "زر طلب الإجازة متاح من روم الإجازات فقط.", flags: MessageFlags.Ephemeral }).catch(() => {});
    return;
  }
  try {
    await interaction.showModal(buildLeaveRequestModal());
  } catch (error) {
    safeLog("warn", "leave_request_modal_open_failed", { userId: interaction.user?.id || "", status: error?.status || null });
  }
}

async function handleLeaveRequestModal(interaction) {
  const deferred = await interaction.deferReply({ flags: MessageFlags.Ephemeral }).then(() => true).catch(() => false);
  if (!deferred) {
    safeLog("warn", "leave_request_modal_expired", { userId: interaction.user?.id || "" });
    return;
  }

  try {
    if (!interaction.inGuild() || interaction.guildId !== config.guildId ||
        interaction.channelId !== config.leaveRequestChannelId) {
      throw new LeaveRequestValidationError("أرسل طلب الإجازة من روم الإجازات المحددة في السيرفر.", "wrong_leave_channel");
    }

    const profile = await repository.getActiveStaffProfile(interaction.user.id);
    if (!profile) {
      throw new LeaveRequestValidationError("لا يوجد لك حساب S.W.A.T نشط في الموقع. راجع الإدارة لتفعيل حسابك.", "inactive_staff_profile");
    }
    if (!hasCurrentSwatRole(interaction, profile)) {
      throw new LeaveRequestValidationError("يجب أن تحمل رتبة S.W.A.T الحالية في Discord لتقديم طلب إجازة.", "missing_swat_role");
    }

    const duplicate = await repository.findLeaveRequestByInteraction(interaction.id);
    if (duplicate) {
      await interaction.editReply("✅ تم استلام هذا الطلب بالفعل. يمكنك متابعة حالته من صفحة **الإجازات** في الموقع.");
      return;
    }

    const values = validateLeaveRequestFields({
      militaryName: interaction.fields.getTextInputValue("military_name"),
      reason: interaction.fields.getTextInputValue("leave_reason"),
      durationDays: interaction.fields.getTextInputValue("duration_days")
    });
    const pending = await repository.findPendingLeaveRequest(interaction.user.id);
    if (pending) {
      await interaction.editReply("لديك بالفعل طلب إجازة قيد المراجعة. تابع حالته من صفحة الإجازات في الموقع.");
      return;
    }

    const record = buildDiscordLeaveRequestRecord({
      interactionId: interaction.id,
      userId: interaction.user.id,
      guildId: interaction.guildId,
      channelId: interaction.channelId,
      profile,
      avatarUrl: interaction.user.displayAvatarURL({ extension: "png", size: 256 }),
      militaryName: values.militaryName,
      reason: values.reason,
      durationDays: values.durationDays
    });
    const created = await repository.createLeaveRequest(record);
    await interaction.editReply("✅ تم استلام طلب الإجازة وإرساله إلى الإدارة. يمكنك متابعة القرار من صفحة **الإجازات** في الموقع.");
    safeLog("info", "leave_request_submitted", {
      requestId: created.id,
      userId: interaction.user.id,
      durationDays: values.durationDays,
      channelId: interaction.channelId
    });
  } catch (error) {
    const message = error instanceof LeaveRequestValidationError
      ? error.message
      : "تعذر تسجيل طلب الإجازة حاليًا. حاول مرة أخرى بعد قليل أو راجع الإدارة.";
    await interaction.editReply(message).catch(() => {});
    if (!(error instanceof LeaveRequestValidationError)) {
      safeLog("error", "leave_request_submission_failed", {
        userId: interaction.user?.id || "",
        status: error?.status || null,
        operation: error?.operation || null
      });
    }
  }
}

async function handleResignationRequestButton(interaction) {
  if (!interaction.inGuild() || interaction.guildId !== config.guildId || interaction.channelId !== config.resignationRequestChannelId) {
    await interaction.reply({ content: "زر طلب الاستقالة متاح من روم طلب الاستقالات فقط.", flags: MessageFlags.Ephemeral }).catch(() => {});
    return;
  }
  try {
    await interaction.showModal(buildResignationRequestModal());
  } catch (error) {
    safeLog("warn", "resignation_request_modal_open_failed", { userId: interaction.user?.id || "", status: error?.status || null });
    if (!interaction.replied && !interaction.deferred) {
      await interaction.reply({
        content: "تعذّر فتح نموذج طلب الاستقالة الآن. حاول مرة أخرى بعد قليل.",
        flags: MessageFlags.Ephemeral
      }).catch(() => {});
    }
  }
}

async function handleResignationRequestModal(interaction) {
  const deferred = await interaction.deferReply({ flags: MessageFlags.Ephemeral }).then(() => true).catch(() => false);
  if (!deferred) {
    safeLog("warn", "resignation_request_modal_expired", { userId: interaction.user?.id || "" });
    return;
  }
  try {
    if (!interaction.inGuild() || interaction.guildId !== config.guildId || interaction.channelId !== config.resignationRequestChannelId) {
      throw new ResignationRequestValidationError("أرسل طلب الاستقالة من روم الاستقالات المحددة في السيرفر.", "wrong_resignation_channel");
    }
    const profile = await repository.getActiveStaffProfile(interaction.user.id);
    if (!profile) throw new ResignationRequestValidationError("لا يوجد لك حساب S.W.A.T نشط في الموقع. راجع الإدارة لتفعيل حسابك.", "inactive_staff_profile");
    if (!hasCurrentSwatRole(interaction, profile)) throw new ResignationRequestValidationError("يجب أن تحمل رتبة S.W.A.T الحالية في Discord لتقديم طلب استقالة.", "missing_swat_role");
    if (await repository.findResignationRequestByInteraction(interaction.id)) {
      await interaction.editReply("✅ تم استلام طلب الاستقالة بالفعل. تابع حالته من صفحة **الاستقالات** في الموقع.");
      return;
    }
    if (await repository.findPendingResignationRequest(interaction.user.id)) {
      await interaction.editReply("لديك بالفعل طلب استقالة قيد المراجعة. تابع حالته من صفحة الاستقالات في الموقع.");
      return;
    }
    const values = validateResignationRequestFields({
      memberName: interaction.fields.getTextInputValue("resignation_name"),
      reason: interaction.fields.getTextInputValue("resignation_reason")
    });
    const record = buildDiscordResignationRequestRecord({
      interactionId: interaction.id,
      userId: interaction.user.id,
      guildId: interaction.guildId,
      channelId: interaction.channelId,
      profile,
      avatarUrl: interaction.user.displayAvatarURL({ extension: "png", size: 256 }),
      memberName: values.memberName,
      reason: values.reason
    });
    const created = await repository.createResignationRequest(record);
    await interaction.editReply("✅ تم استلام طلب الاستقالة وإرساله إلى الإدارة للمراجعة. يمكنك متابعة القرار من صفحة **الاستقالات** في الموقع.");
    safeLog("info", "resignation_request_submitted", { requestId: created.id, userId: interaction.user.id, channelId: interaction.channelId });
  } catch (error) {
    const message = error instanceof ResignationRequestValidationError
      ? error.message
      : Number(error?.status) === 409
        ? "لديك طلب استقالة قيد المراجعة بالفعل. تابع حالته من الموقع."
        : "تعذر تسجيل طلب الاستقالة حاليًا. حاول مرة أخرى بعد قليل أو راجع الإدارة.";
    await interaction.editReply(message).catch(() => {});
    if (!(error instanceof ResignationRequestValidationError) && Number(error?.status) !== 409) {
      safeLog("error", "resignation_request_submission_failed", { userId: interaction.user?.id || "", status: error?.status || null, operation: error?.operation || null });
    }
  }
}

function replyText(error) {
  if (error instanceof AttentionAlertError) return error.message;
  if (error?.status === 409 || error?.code === "already_active") return "يوجد تنبيه نشط لهذا العضو بالفعل.";
  return "تعذر بدء تنبيه الانتباه. تحقق من اتصال البوت والصلاحيات ثم حاول مجددًا.";
}

function startLeaseRenewal() {
  if (leaseSupervisor) return;
  leaseSupervisor = new WorkerLeaseSupervisor({
    repository,
    instanceId,
    intervalMs: 10_000,
    retryGraceMs: 45_000,
    onRetry(error, elapsedMs) {
      safeLog("warn", "attention_alert_worker_lease_renewal_retry", {
        status: error?.status || null,
        secondsSinceConfirmation: Math.floor(elapsedMs / 1_000)
      });
    },
    onLost: async error => {
      leaseHealthy = false;
      process.exitCode = 1;
      safeLog("error", "attention_alert_worker_lease_lost", { status: error?.status || null });
      await shutdown("lease_lost");
    }
  });
  leaseSupervisor.start();
}

client.once(Events.ClientReady, async readyClient => {
  try {
    const claimed = await claimWorkerWithRetry(repository, instanceId, {
      attempts: 24,
      intervalMs: 3_000,
      onRetry(error, attempt, reason) {
        if (attempt === 1 || attempt % 5 === 0) {
          safeLog("warn", "attention_alert_worker_claim_retry", {
            attempt,
            reason,
            status: error?.status || null
          });
        }
      }
    });
    if (!claimed) {
      safeLog("error", "attention_alert_worker_lease_unavailable", { guildId: config.guildId });
      client.destroy();
      process.exitCode = 1;
      return;
    }
    leaseHealthy = true;
    startLeaseRenewal();
    manager = new AttentionAlertManager({
      client,
      repository,
      config,
      leaseGuard: () => leaseHealthy
    });

    await manager.interruptStaleAlerts();
    if (!leaseHealthy || stopping) throw new Error("worker_lease_lost_during_startup");
    const guild = await readyClient.guilds.fetch(config.guildId).catch(() => null);
    if (!guild) throw new Error("bot_not_in_configured_guild");
    if (!leaseHealthy || stopping) throw new Error("worker_lease_lost_during_startup");
    const botMember = guild.members.me || await guild.members.fetchMe().catch(() => null);
    if (!botMember) throw new Error("bot_member_lookup_failed");
    if (!leaseHealthy || stopping) throw new Error("worker_lease_lost_during_startup");
    if (!botMember.permissions.has(PermissionFlagsBits.ViewAuditLog)) {
      safeLog("warn", "server_log_audit_permission_missing", { guildId: guild.id });
    }
    await refreshWelcomeSettings();
    await validateServerLogConfiguration(guild, botMember);
    try {
      const adminAlertsChannel = await prepareAdminAlertsChannel(guild);
      if (config.clearAdminAlertsHistoryOnStartup) {
        try { await clearAdminAlertsChannelHistoryOnce(guild, adminAlertsChannel); }
        catch (cleanupError) {
          safeLog("error", "admin_alerts_history_cleanup_failed", { status: cleanupError?.status || null, message: cleanupError?.message || "unknown" });
        }
      }
      await reconcileResolvedVoiceMissingAlerts(adminAlertsChannel);
    } catch (adminChannelError) {
      safeLog("warn", "admin_alerts_channel_startup_failed", { status: adminChannelError?.status || null, message: adminChannelError?.message || "unknown" });
    }
    if (!leaseHealthy || stopping) throw new Error("worker_lease_lost_during_startup");
    try {
      swatRoleIds = await loadSwatRoleIds(guild);
      await ensureLeaveRequestPanel(guild);
      try {
        await ensureResignationRequestPanel(guild);
      } catch (resignationPanelError) {
        safeLog("warn", "resignation_request_panel_startup_failed", {
          guildId: guild.id,
          channelId: config.resignationRequestChannelId,
          status: resignationPanelError?.status || null,
          message: resignationPanelError?.message || "unknown"
        });
      }
      await captureVoiceAttendancePresence(guild);
      voicePresenceTimer = setInterval(() => {
        const currentGuild = client.guilds.cache.get(config.guildId);
        if (currentGuild) void captureVoiceAttendancePresence(currentGuild);
      }, 60_000);
      voicePresenceTimer.unref?.();
      voiceAlertReconcileTimer = setInterval(() => {
        if (!leaseHealthy || stopping) return;
        const currentGuild = client.guilds.cache.get(config.guildId);
        const channel = currentGuild?.channels.cache.get(config.adminAlertsChannelId);
        if (channel) void reconcileResolvedVoiceMissingAlerts(channel);
      }, 5 * 60 * 1000);
      voiceAlertReconcileTimer.unref?.();
    } catch (leavePanelError) {
      safeLog("warn", "leave_request_panel_startup_failed", {
        guildId: guild.id,
        channelId: config.leaveRequestChannelId,
        status: leavePanelError?.status || null,
        message: leavePanelError?.message || "unknown"
      });
    }
    if (!leaseHealthy || stopping) throw new Error("worker_lease_lost_during_startup");
    await registerContextCommand(readyClient.application.id);
    try {
      await ensureOpsAiPanel(readyClient, config, (event, details) => safeLog("info", event, details));
    } catch (opsAiError) {
      safeLog("error", "ops_ai_panel_startup_failed", { channelId: config.opsAiChannelId, status: opsAiError?.status || null, message: opsAiError?.message || "unknown" });
    }
    void clearOpsAiChannelHistoryOnce(guild);
    opsAiHistoryCleanupTimer = setInterval(() => { void clearOpsAiChannelHistoryOnce(guild); }, 60 * 60 * 1000);
    opsAiHistoryCleanupTimer.unref?.();
    opsAiMuteTimer = setInterval(() => {
      if(!leaseHealthy||stopping)return;
      void maintainOpsAiChannelMutes(client,config,(event,details)=>safeLog("warn",event,details)).catch(error=>safeLog("warn","ops_ai_channel_mute_reconcile_failed",{status:error?.status||error?.code||null}));
    },15_000);
    opsAiMuteTimer.unref?.();
    if (!leaseHealthy || stopping) throw new Error("worker_lease_lost_during_startup");
    welcomeSettingsTimer = setInterval(() => { void refreshWelcomeSettings(); }, 15_000);
    welcomeSettingsTimer.unref?.();
    stopPollTimer = setInterval(() => { void manager.pollStopRequests(); }, config.stopPollMs);
    stopPollTimer.unref?.();
    safeLog("info", "attention_alert_worker_ready", { guildId: config.guildId, botId: readyClient.user.id });
  } catch (error) {
    safeLog("error", "attention_alert_worker_start_failed", { status: error?.status || null, message: error?.message || "unknown" });
    await shutdown("startup_failed");
    process.exitCode = 1;
  }
});

client.on(Events.GuildMemberAdd, member => { void sendWelcome(member); });
client.on(Events.GuildMemberRemove, member => { void sendGoodbye(member); });
client.on(Events.MessageCreate, message => {
  if(!leaseHealthy||stopping)return;
  void handleOpsAiMessage(message,{config,roleId:config.websiteAdminRoleId,log:(event,details)=>safeLog("warn",event,details)});
});

client.on(Events.InteractionCreate, async interaction => {
  if (await handleOpsAiInteraction(interaction, { config, roleId: config.websiteAdminRoleId, log: (event, details) => safeLog("warn", event, details) })) return;
  if (interaction.isButton() && interaction.customId === LEAVE_PANEL_BUTTON_ID) {
    await handleLeaveRequestButton(interaction);
    return;
  }
  if (interaction.isModalSubmit() && interaction.customId === LEAVE_MODAL_ID) {
    await handleLeaveRequestModal(interaction);
    return;
  }
  if (interaction.isButton() && interaction.customId === RESIGNATION_PANEL_BUTTON_ID) {
    await handleResignationRequestButton(interaction);
    return;
  }
  if (interaction.isModalSubmit() && interaction.customId === RESIGNATION_MODAL_ID) {
    await handleResignationRequestModal(interaction);
    return;
  }
  if (!interaction.isUserContextMenuCommand() || interaction.commandName !== COMMAND_NAME) return;
  if (!interaction.deferred && !interaction.replied) {
    const deferred = await interaction.deferReply({ flags: MessageFlags.Ephemeral }).then(() => true).catch(() => false);
    if (!deferred) {
      safeLog("warn", "attention_alert_interaction_expired", { moderatorId: interaction.user?.id || "" });
      return;
    }
  }

  try {
    if (!leaseHealthy || !manager) throw new AttentionAlertError("عامل التنبيه غير جاهز حاليًا. حاول بعد قليل.", "worker_unavailable");
    if (!interaction.inGuild() || interaction.guildId !== config.guildId) {
      throw new AttentionAlertError("هذا الأمر متاح في سيرفر S.W.A.T. REDLINE فقط.");
    }
    if (!interaction.memberPermissions?.has(PermissionFlagsBits.MoveMembers)) {
      throw new AttentionAlertError("تحتاج إلى صلاحية Move Members لاستخدام التنبيه.");
    }
    const guild = interaction.guild;
    const target = await guild.members.fetch(interaction.targetId).catch(() => null);
    if (!target) throw new AttentionAlertError("تعذر العثور على العضو في السيرفر.");

    const started = await manager.start({
      guild,
      member: target,
      moderator: interaction.user,
      moderatorRoleIds: roleIds(interaction),
      moderatorIsAdministrator: interaction.memberPermissions.has(PermissionFlagsBits.Administrator),
      moderatorCanMoveMembers: interaction.memberPermissions.has(PermissionFlagsBits.MoveMembers)
    });
    const targetName = String(target.displayName || target.user.username || "Discord user").replace(/[\r\n]/g, " ").slice(0, 80);
    await interaction.editReply({
      content: `بدأ S.W.A.T. Attention Alert للعضو ${targetName}. أوقفه من لوحة الموقع عند الحاجة.`,
      allowedMentions: { parse: [] }
    });
    safeLog("info", "attention_alert_command_accepted", { alertId: started.id, guildId: guild.id, targetId: target.id, moderatorId: interaction.user.id });
  } catch (error) {
    await interaction.editReply({ content: replyText(error) }).catch(() => {});
    if (!(error instanceof AttentionAlertError)) {
      safeLog("error", "attention_alert_command_rejected", { guildId: interaction.guildId || "", moderatorId: interaction.user?.id || "", status: error?.status || null });
    }
  }
});

client.on(Events.VoiceStateUpdate, (oldState, newState) => { void handleVoiceStateUpdate(oldState, newState); });
client.on(Events.Error, error => safeLog("error", "discord_gateway_error", { message: error?.message || "unknown" }));
client.on(Events.Warn, message => safeLog("warn", "discord_gateway_warning", { message }));

async function shutdown(reason = "bot_shutdown") {
  if (stopping) return;
  stopping = true;
  clearInterval(stopPollTimer);
  clearInterval(voicePresenceTimer);
  clearInterval(voiceAlertReconcileTimer);
  clearInterval(welcomeSettingsTimer);
  clearInterval(opsAiMuteTimer);
  clearInterval(opsAiHistoryCleanupTimer);
  serverLogDispatcher.detach();
  leaseSupervisor?.stop();
  if (manager) await manager.stopAll(reason);
  if (leaseHealthy) {
    await repository.releaseWorker(instanceId).catch(error => {
      safeLog("error", "attention_alert_worker_lease_release_failed", { status: error?.status || null });
    });
  }
  leaseHealthy = false;
  client.destroy();
}

process.once("SIGINT", () => { void shutdown("bot_shutdown"); });
process.once("SIGTERM", () => { void shutdown("bot_shutdown"); });

client.login(config.token).catch(error => {
  safeLog("error", "discord_gateway_login_failed", { message: error?.message || "unknown", status: error?.status || null });
  process.exitCode = 1;
  client.destroy();
});
