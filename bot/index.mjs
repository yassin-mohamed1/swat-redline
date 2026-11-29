import { randomUUID } from "node:crypto";
import {
  ActionRowBuilder,
  ApplicationCommandType,
  ButtonBuilder,
  ButtonStyle,
  Client,
  Events,
  GatewayIntentBits,
  Partials,
  MessageFlags,
  ModalBuilder,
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
import { createGuildLogService } from "./guild-logs.mjs";
import { fetchBotControlSettings, normalizeBotControlSettings } from "./control-settings.mjs";
import { createWelcomeAutomation } from "./welcome-automation.mjs";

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
    GatewayIntentBits.GuildMembers,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
    GatewayIntentBits.GuildModeration,
    GatewayIntentBits.GuildVoiceStates
  ],
  partials: [Partials.Channel, Partials.Message]
});
let leaseHealthy = false;
let manager;
let swatRoleIds = new Set();
const swatMembershipSyncInFlight = new Set();
let stopPollTimer = null;
let controlSettingsTimer = null;
let leaseSupervisor = null;
let stopping = false;
const instanceId = randomUUID();
let botControlSettings = normalizeBotControlSettings({}, config.logChannelId);
const guildLogs = createGuildLogService({
  client,
  guildId: config.guildId,
  channelId: config.logChannelId,
  enabled: () => leaseHealthy && !stopping,
  getSettings: () => botControlSettings.logging,
  logger: console
});
const welcomeAutomation = createWelcomeAutomation({
  client,
  guildId: config.guildId,
  getSettings: () => botControlSettings.welcome,
  logger: console
});

async function refreshBotControlSettings() {
  try {
    const nextSettings = await fetchBotControlSettings({
      supabaseUrl: config.supabaseUrl,
      serviceRoleKey: config.supabaseServiceRoleKey,
      fallbackChannelId: config.logChannelId
    });
    botControlSettings = nextSettings;
    const logChannels = await guildLogs.verifyChannels();
    safeLog("info", "bot_control_settings_refreshed", {
      loggingEnabled: Boolean(nextSettings.logging.enabled),
      welcomeEnabled: Boolean(nextSettings.welcome.enabled),
      goodbyeEnabled: Boolean(nextSettings.welcome.goodbyeEnabled),
      validLogChannels: logChannels.results.filter(item => item.ok).length,
      checkedLogChannels: logChannels.results.length
    });
    return true;
  } catch (error) {
    safeLog("warn", "bot_control_settings_refresh_failed", {
      status: error?.status || null,
      message: error?.message || "unknown"
    });
    return false;
  }
}

function safeLog(level, event, values = {}) {
  const details = Object.fromEntries(Object.entries(values).filter(([key, value]) =>
    !/token|secret|password|key/i.test(key) && value !== undefined
  ));
  const method = console[level] || console.log;
  method(event, details);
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
  const normalized = String(name || "");
  return /s\s*\.?\s*w\s*\.?\s*a\s*\.?\s*t/i.test(normalized) &&
    !/(warning|website|admin|manager|bot)/i.test(normalized);
}

async function loadSwatRoleIds(guild) {
  const roles = await guild.roles.fetch();
  return new Set([...roles.values()].filter(role => isSwatRoleName(role.name)).map(role => String(role.id)));
}

async function validateSwatAccessRole(guild) {
  const [role, botMember] = await Promise.all([
    guild.roles.fetch(config.swatRoleId),
    guild.members.fetchMe()
  ]);
  if (!role || role.managed) throw new Error("swat_access_role_unavailable_or_managed");
  if (!botMember.permissions.has(PermissionFlagsBits.ManageRoles) &&
      !botMember.permissions.has(PermissionFlagsBits.Administrator)) {
    throw new Error("swat_access_role_manage_roles_permission_missing");
  }
  if (role.position >= botMember.roles.highest.position) {
    throw new Error("swat_access_role_is_not_below_bot_highest_role");
  }
  return role;
}

function hasCurrentSwatRole(interaction, profile) {
  const current = new Set(roleIds(interaction));
  if (swatRoleIds.size) return [...swatRoleIds].some(id => current.has(id));
  const saved = Array.isArray(profile?.discord_roles) ? profile.discord_roles.map(String) : [];
  return saved.some(id => current.has(id));
}

async function syncSwatMemberRole(member, { grantIfMissing = false } = {}) {
  const userId = String(member?.user?.id || member?.id || "");
  if (!/^\d{15,22}$/.test(userId) || member?.user?.bot === true ||
      String(member?.guild?.id || member?.guildId || "") !== config.guildId) return;
  if (!/^\d{15,22}$/.test(config.swatRoleId)) {
    safeLog("error", "swat_access_role_not_configured", { userId });
    return;
  }
  if (swatMembershipSyncInFlight.has(userId)) return;
  swatMembershipSyncInFlight.add(userId);
  try {
    const existing = await repository.getStaffProfileState(userId);
    if (existing?.is_banned) {
      if (member.roles?.cache?.has(config.swatRoleId)) {
        await member.roles.remove(config.swatRoleId, "Portal access is disabled for this banned account.");
      }
      safeLog("warn", "swat_access_role_blocked_for_banned_member", { userId });
      return;
    }

    // GuildMemberAdd fires for a genuine server re-entry, not for a gateway reconnect.
    // End an old active cycle first so a missed member-remove event cannot restore stale attendance.
    if (grantIfMissing && existing?.is_active === true) {
      await repository.deactivateStaffProfileAfterSwatRoleRemoval(member);
    }

    let liveMember = member;
    if (!member.roles?.cache?.has(config.swatRoleId)) {
      if (!grantIfMissing) return;
      liveMember = await member.roles.add(
        config.swatRoleId,
        "Automatic S.W.A.T. portal access role for a new server member."
      );
    }

    const result = await repository.syncSwatStaffProfile(liveMember, config.swatRoleId);
    if (result.skipped === "banned") {
      if (liveMember.roles?.cache?.has(config.swatRoleId)) {
        await liveMember.roles.remove(config.swatRoleId, "Portal access is disabled for this banned account.");
      }
      safeLog("warn", "swat_access_role_blocked_for_banned_member", { userId });
      return;
    }
    safeLog("info", "swat_member_profile_synced", {
      userId,
      created: Boolean(result.created),
      registrationSource: result.profile?.registration_source || null
    });
  } catch (error) {
    safeLog("warn", "swat_member_role_sync_failed", {
      userId,
      status: error?.status || null,
      operation: error?.operation || null,
      code: error?.code || error?.message || "unknown"
    });
  } finally {
    swatMembershipSyncInFlight.delete(userId);
  }
}

async function deactivateSwatMemberRole(member) {
  const userId = String(member?.user?.id || member?.id || "");
  if (!/^\d{15,22}$/.test(userId) || member?.user?.bot === true) return;
  try {
    const result = await repository.deactivateStaffProfileAfterSwatRoleRemoval(member);
    if (result.updated) {
      safeLog("info", "swat_member_profile_deactivated_after_role_removal", { userId });
    }
  } catch (error) {
    safeLog("warn", "swat_member_profile_deactivation_failed", {
      userId,
      status: error?.status || null,
      operation: error?.operation || null,
      code: error?.code || error?.message || "unknown"
    });
  }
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
  const memberName = new TextInputBuilder().setCustomId("resignation_name").setLabel("اسمك").setStyle(TextInputStyle.Short).setMinLength(2).setMaxLength(100).setPlaceholder("اكتب اسمك داخل S.W.A.T").setRequired(true);
  const reason = new TextInputBuilder().setCustomId("resignation_reason").setLabel("سبب استقالتك").setStyle(TextInputStyle.Paragraph).setMinLength(3).setMaxLength(2000).setPlaceholder("اكتب سبب طلب الاستقالة...").setRequired(true);
  return new ModalBuilder().setCustomId(RESIGNATION_MODAL_ID).setTitle("طلب استقالة S.W.A.T").addComponents(
    new ActionRowBuilder().addComponents(memberName),
    new ActionRowBuilder().addComponents(reason)
  );
}

async function ensureResignationRequestPanel(guild) {
  const channel = await guild.channels.fetch(config.resignationRequestChannelId).catch(() => null);
  if (!channel || !channel.isTextBased?.() || !channel.messages || typeof channel.send !== "function") throw new Error("resignation_request_channel_unavailable");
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
    components: [new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId(RESIGNATION_PANEL_BUTTON_ID).setLabel("طلب الاستقالة").setEmoji("📄").setStyle(ButtonStyle.Danger))]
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

async function handleVoiceStateUpdate(oldState, newState) {
  if (!leaseHealthy || stopping || newState.guild?.id !== config.guildId) return;
  if (oldState.channelId !== newState.channelId) void guildLogs.voiceStateUpdated(oldState, newState);
  if (!newState.channelId || newState.channelId === oldState.channelId) return;

  const userId = String(newState.id || newState.member?.id || "");
  if (!/^\d{15,22}$/.test(userId) || newState.member?.user?.bot === true) return;

  if (isTargetVoiceEntry({
    userId,
    targetUserId: config.voiceAlertTargetId,
    guildId: newState.guild.id,
    expectedGuildId: config.guildId,
    oldChannelId: oldState.channelId,
    newChannelId: newState.channelId
  })) {
    const enteredAt = new Date();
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

  // Voice verification is based on the event itself, not on role-name matching or member-cache state.
  // All guild voice channels, including AFK and channel switches, count as an entry event.
  const joinedAt = new Date();
  try {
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
  try { await interaction.showModal(buildResignationRequestModal()); }
  catch (error) { safeLog("warn", "resignation_request_modal_open_failed", { userId: interaction.user?.id || "", status: error?.status || null }); }
}

async function handleResignationRequestModal(interaction) {
  const deferred = await interaction.deferReply({ flags: MessageFlags.Ephemeral }).then(() => true).catch(() => false);
  if (!deferred) { safeLog("warn", "resignation_request_modal_expired", { userId: interaction.user?.id || "" }); return; }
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
      interactionId: interaction.id, userId: interaction.user.id, guildId: interaction.guildId,
      channelId: interaction.channelId, profile,
      avatarUrl: interaction.user.displayAvatarURL({ extension: "png", size: 256 }),
      memberName: values.memberName, reason: values.reason
    });
    const created = await repository.createResignationRequest(record);
    await interaction.editReply("✅ تم استلام طلب الاستقالة وإرساله إلى الإدارة للمراجعة. يمكنك متابعة القرار من صفحة **الاستقالات** في الموقع.");
    safeLog("info", "resignation_request_submitted", { requestId: created.id, userId: interaction.user.id, channelId: interaction.channelId });
  } catch (error) {
    const message = error instanceof ResignationRequestValidationError ? error.message
      : Number(error?.status) === 409 ? "لديك طلب استقالة قيد المراجعة بالفعل. تابع حالته من الموقع."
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
    intervalMs: 5_000,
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
    await refreshBotControlSettings();
    const logChannelStatus = await guildLogs.verifyChannels();
    safeLog(logChannelStatus.ok ? "info" : "warn", "discord_guild_log_channels_checked", {
      checked: logChannelStatus.results.length,
      available: logChannelStatus.results.filter(item => item.ok).length,
      unavailable: logChannelStatus.results.filter(item => !item.ok).map(item => ({ category: item.category, reason: item.reason }))
    });
    if (!botMember.permissions.has(PermissionFlagsBits.ViewAuditLog)) {
      safeLog("warn", "discord_guild_log_audit_permission_missing", { requiredPermission: "View Audit Log" });
    }
    if (!leaseHealthy || stopping) throw new Error("worker_lease_lost_during_startup");
    try {
      const adminAlertsChannel = await prepareAdminAlertsChannel(guild);
      if (config.clearAdminAlertsHistoryOnStartup) {
        try { await clearAdminAlertsChannelHistoryOnce(guild, adminAlertsChannel); }
        catch (cleanupError) {
          safeLog("error", "admin_alerts_history_cleanup_failed", { status: cleanupError?.status || null, message: cleanupError?.message || "unknown" });
        }
      }
    } catch (adminChannelError) {
      safeLog("warn", "admin_alerts_channel_startup_failed", { status: adminChannelError?.status || null, message: adminChannelError?.message || "unknown" });
    }
    if (!leaseHealthy || stopping) throw new Error("worker_lease_lost_during_startup");
    try {
      swatRoleIds = await loadSwatRoleIds(guild);
      try {
        const accessRole = await validateSwatAccessRole(guild);
        safeLog("info", "swat_access_role_grant_ready", {
          roleId: accessRole.id,
          rolePosition: accessRole.position
        });
      } catch (roleError) {
        safeLog("warn", "swat_access_role_grant_unavailable", {
          roleId: config.swatRoleId,
          reason: roleError?.message || "unknown"
        });
      }
      await ensureLeaveRequestPanel(guild);
      await ensureResignationRequestPanel(guild);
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
    if (!leaseHealthy || stopping) throw new Error("worker_lease_lost_during_startup");
    stopPollTimer = setInterval(() => { void manager.pollStopRequests(); }, config.stopPollMs);
    stopPollTimer.unref?.();
    controlSettingsTimer = setInterval(() => { void refreshBotControlSettings(); }, 15_000);
    controlSettingsTimer.unref?.();
    safeLog("info", "attention_alert_worker_ready", { guildId: config.guildId, botId: readyClient.user.id });
  } catch (error) {
    safeLog("error", "attention_alert_worker_start_failed", { status: error?.status || null, message: error?.message || "unknown" });
    await shutdown("startup_failed");
    process.exitCode = 1;
  }
});

client.on(Events.InteractionCreate, async interaction => {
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

client.on(Events.MessageDelete, message => {
  if (!leaseHealthy || stopping) return;
  void guildLogs.messageDeleted(message);
});
client.on(Events.MessageUpdate, (oldMessage, newMessage) => {
  if (!leaseHealthy || stopping) return;
  void guildLogs.messageUpdated(oldMessage, newMessage);
});
client.on(Events.MessageBulkDelete, (messages, channel) => {
  if (!leaseHealthy || stopping) return;
  void guildLogs.messagesBulkDeleted(messages, channel);
});
client.on(Events.GuildMemberAdd, member => {
  if (!leaseHealthy || stopping) return;
  void guildLogs.memberJoined(member);
  void welcomeAutomation.memberJoined(member);
  void syncSwatMemberRole(member, { grantIfMissing: true });
});
client.on(Events.GuildMemberUpdate, (oldMember, newMember) => {
  if (!leaseHealthy || stopping || newMember.guild?.id !== config.guildId) return;
  const hadSwatRole = Boolean(oldMember.roles?.cache?.has(config.swatRoleId));
  const hasSwatRole = Boolean(newMember.roles?.cache?.has(config.swatRoleId));
  if (hadSwatRole === hasSwatRole) return;
  if (hasSwatRole) void syncSwatMemberRole(newMember);
  else void deactivateSwatMemberRole(newMember);
});
client.on(Events.GuildMemberRemove, member => {
  if (!leaseHealthy || stopping) return;
  void guildLogs.memberLeft(member);
  void welcomeAutomation.memberLeft(member);
  void deactivateSwatMemberRole(member);
});
client.on(Events.GuildAuditLogEntryCreate, (entry, guild) => {
  if (!leaseHealthy || stopping) return;
  void guildLogs.auditLogEntry(entry, guild);
});
client.on(Events.VoiceStateUpdate, (oldState, newState) => { void handleVoiceStateUpdate(oldState, newState); });
client.on(Events.Error, error => safeLog("error", "discord_gateway_error", { message: error?.message || "unknown" }));
client.on(Events.Warn, message => safeLog("warn", "discord_gateway_warning", { message }));

async function shutdown(reason = "bot_shutdown") {
  if (stopping) return;
  stopping = true;
  clearInterval(stopPollTimer);
  clearInterval(controlSettingsTimer);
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
