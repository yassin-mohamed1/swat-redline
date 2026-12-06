const DEFAULTS = Object.freeze({
  cycleMs: 5_000,
  dwellMs: 0,
  maxDurationMs: 0,
  cooldownMs: 60_000,
  stopPollMs: 1_000,
  moveTimeoutMs: 8_000
});

function snowflake(value) {
  return /^\d{15,22}$/.test(String(value || ""));
}

function numberSetting(env, name, fallback, min, max) {
  const raw = env[name];
  if (raw === undefined || raw === "") return fallback;
  const value = Number(raw);
  if (!Number.isInteger(value) || value < min || value > max) {
    throw new Error(`${name} must be an integer between ${min} and ${max}.`);
  }
  return value;
}

export function readConfig(env = process.env) {
  const config = {
    token: String(env.DISCORD_BOT_TOKEN || ""),
    guildId: String(env.DISCORD_GUILD_ID || ""),
    opsAiChannelId: String(env.OPS_AI_CHANNEL_ID || "1579041553656057928"),
    websiteAdminRoleId: String(env.DISCORD_WEBSITE_ADMIN_ROLE_ID || ""),
    discordAiAdminRoleId: String(env.DISCORD_OPS_AI_ADMIN_ROLE_ID || "1561481078445973564"),
    managerRoleId: String(env.DISCORD_WARNING_MANAGER_ROLE_ID || ""),
    leaveRequestChannelId: String(env.LEAVE_REQUEST_CHANNEL_ID || ""),
    resignationRequestChannelId: String(env.RESIGNATION_REQUEST_CHANNEL_ID || "1575682539564171324"),
    adminAlertsChannelId: String(env.DISCORD_ADMIN_ALERTS_CHANNEL_ID || ""),
    serverLogChannelId: String(env.DISCORD_LOG_CHANNEL_ID || ""),
    clearAdminAlertsHistoryOnStartup: String(env.ADMIN_ALERTS_CLEAR_HISTORY_ON_STARTUP || "").toLowerCase() === "true",
    voiceAlertOwnerId: String(env.DISCORD_VOICE_ALERT_OWNER_ID || ""),
    voiceAlertTargetId: String(env.DISCORD_VOICE_ALERT_TARGET_ID || ""),
    supabaseUrl: String(env.SUPABASE_URL || "").replace(/\/+$/, ""),
    supabaseServiceRoleKey: String(env.SUPABASE_SERVICE_ROLE_KEY || ""),
    siteUrl: String(env.SITE_URL || "https://swat-redline.swat-redline.workers.dev").replace(/\\/+$/, ""),
    cycleMs: numberSetting(env, "ATTENTION_ALERT_CYCLE_MS", DEFAULTS.cycleMs, 1_000, 60_000),
    dwellMs: numberSetting(env, "ATTENTION_ALERT_DWELL_MS", DEFAULTS.dwellMs, 0, 10_000),
    maxDurationMs: numberSetting(env, "ATTENTION_ALERT_MAX_DURATION_MS", DEFAULTS.maxDurationMs, 0, 900_000),
    cooldownMs: numberSetting(env, "ATTENTION_ALERT_COOLDOWN_MS", DEFAULTS.cooldownMs, 0, 86_400_000),
    stopPollMs: numberSetting(env, "ATTENTION_ALERT_STOP_POLL_MS", DEFAULTS.stopPollMs, 500, 10_000),
    moveTimeoutMs: numberSetting(env, "ATTENTION_ALERT_MOVE_TIMEOUT_MS", DEFAULTS.moveTimeoutMs, 1_000, 30_000)
  };

  const missing = [];
  if (config.voiceAlertOwnerId && !snowflake(config.voiceAlertOwnerId)) {
    missing.push("DISCORD_VOICE_ALERT_OWNER_ID must be a Discord user ID");
  }
  if (config.voiceAlertTargetId && !snowflake(config.voiceAlertTargetId)) {
    missing.push("DISCORD_VOICE_ALERT_TARGET_ID must be a Discord user ID");
  }
  if (Boolean(config.voiceAlertOwnerId) !== Boolean(config.voiceAlertTargetId)) {
    missing.push("DISCORD_VOICE_ALERT_OWNER_ID and DISCORD_VOICE_ALERT_TARGET_ID must be set together");
  }
  if (!config.token) missing.push("DISCORD_BOT_TOKEN");
  if (!snowflake(config.guildId)) missing.push("DISCORD_GUILD_ID");
  if (!snowflake(config.opsAiChannelId)) missing.push("OPS_AI_CHANNEL_ID");
  if (config.websiteAdminRoleId && !snowflake(config.websiteAdminRoleId)) missing.push("DISCORD_WEBSITE_ADMIN_ROLE_ID");
  if (!snowflake(config.managerRoleId)) missing.push("DISCORD_WARNING_MANAGER_ROLE_ID");
  if (!snowflake(config.leaveRequestChannelId)) missing.push("LEAVE_REQUEST_CHANNEL_ID");
  if (!snowflake(config.resignationRequestChannelId)) missing.push("RESIGNATION_REQUEST_CHANNEL_ID");
  if (!snowflake(config.adminAlertsChannelId)) missing.push("DISCORD_ADMIN_ALERTS_CHANNEL_ID");
  if (!/^https:\/\//i.test(config.supabaseUrl)) missing.push("SUPABASE_URL");
  if (!config.supabaseServiceRoleKey) missing.push("SUPABASE_SERVICE_ROLE_KEY");
  if (missing.length) throw new Error(`Missing or invalid configuration: ${missing.join(", ")}.`);
  return Object.freeze(config);
}

export { DEFAULTS as ATTENTION_ALERT_DEFAULTS };
