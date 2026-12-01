import crypto from "node:crypto";
import { discordApiRequest } from "./discord-rest.js";

const MAX_RECIPIENTS_PER_MESSAGE = 200;
const DM_CHUNK_LIMIT = 1800;
const DM_ALREADY_HANDLED_MARKER = "\u2063\u200B\u2063\u200C\u2063\u200D\u2063";
const PERMANENT_DM_ERRORS = new Set(["50007", "50278", "10007", "10013"]);

function getRequiredSwatDmRoleId() {
  const roleId = String(process.env.DISCORD_ROLE_ID || "").trim();
  if (!/^\d{15,22}$/.test(roleId)) {
    throw new Error("announcement_required_swat_role_missing");
  }
  return roleId;
}

async function verifyAnnouncementRecipients(config, recipients) {
  const guildId = String(config.guildId || "").trim();
  if (!/^\d{15,22}$/.test(guildId)) throw new Error("announcement_role_check_guild_missing");
  const requiredRoleId = getRequiredSwatDmRoleId();

  const eligibleIds = new Set();
  let rejectedCount = 0;
  for (let offset = 0; offset < recipients.length; offset += 10) {
    const chunk = recipients.slice(offset, offset + 10);
    const results = await Promise.all(chunk.map(async row => {
      const id = String(row.discord_user_id || "");
      try {
        const member = await discordRequest(config,
          "/guilds/" + encodeURIComponent(guildId) + "/members/" + encodeURIComponent(id)
        );
        const roles = Array.isArray(member?.roles) ? member.roles.map(String) : [];
        return { id, eligible: member?.user?.bot !== true && roles.includes(requiredRoleId) };
      } catch (error) {
        if (Number(error?.status) === 404) return { id, eligible: false };
        throw error;
      }
    }));
    for (const result of results) {
      if (result.eligible) eligibleIds.add(result.id);
      else rejectedCount++;
    }
  }
  return { eligibleIds, rejectedCount, roleId: requiredRoleId };
}


function truncate(value, max = 900) {
  const text = String(value ?? "").trim();
  return text.length > max ? text.slice(0, Math.max(0, max - 1)) + "…" : text;
}

function getWebsiteSenderAttribution(message) {
  const content = String(message?.content || "").replace(DM_ALREADY_HANDLED_MARKER, "");
  const match = content.match(/^📤\s*\*\*المرسل عبر الموقع:\*\*\s*(.{1,100})\s*$/mu);
  return match?.[1]?.trim() || null;
}

function secureEquals(left, right) {
  const a = Buffer.from(String(left || ""), "utf8");
  const b = Buffer.from(String(right || ""), "utf8");
  return a.length === b.length && a.length > 0 && crypto.timingSafeEqual(a, b);
}

function getConfig() {
  const base = process.env.SUPABASE_URL?.replace(/\/+$/, "");
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const botToken = process.env.DISCORD_BOT_TOKEN;
  const channelId = process.env.DISCORD_ANNOUNCEMENT_CHANNEL_ID;
  const guildId = process.env.DISCORD_GUILD_ID || "";
  const syncSecret = process.env.ANNOUNCEMENT_SYNC_SECRET;

  if (!base || !serviceKey || !botToken || !channelId || !syncSecret) {
    return { error: "Announcement forwarder configuration is incomplete." };
  }

  if (!/^\d{17,20}$/.test(channelId)) {
    return { error: "DISCORD_ANNOUNCEMENT_CHANNEL_ID is invalid." };
  }

  return { base, serviceKey, botToken, channelId, guildId, syncSecret };
}

async function supabaseRequest(config, path, options = {}) {
  return fetch(config.base + "/rest/v1/" + path, {
    ...options,
    headers: {
      apikey: config.serviceKey,
      Authorization: "Bearer " + config.serviceKey,
      ...(options.headers || {})
    }
  });
}

async function discordRequest(config, path, options = {}) {
  try {
    return await discordApiRequest(config.botToken,path,options,{maxRetries:3,maxRetryWaitMs:8000});
  } catch(error) {
    if(error?.status===429){error.message="discord_rate_limited";error.code="rate_limited";}
    throw error;
  }
}
async function readRows(response, label) {
  if (!response.ok) {
    const detail = (await response.text()).slice(0, 250);
    throw new Error(label + "_lookup_failed_" + response.status + (detail ? ": " + detail : ""));
  }
  return response.json();
}

function chunkText(value, limit = DM_CHUNK_LIMIT) {
  const text = String(value ?? "").trim();
  if (!text) return [""];
  const chunks = [];
  let remaining = text;
  while (remaining.length > limit) {
    let cut = remaining.lastIndexOf("\n", limit);
    if (cut < Math.floor(limit * 0.55)) cut = remaining.lastIndexOf(" ", limit);
    if (cut < Math.floor(limit * 0.55)) cut = limit;
    chunks.push(remaining.slice(0, cut).trimEnd());
    remaining = remaining.slice(cut).trimStart();
  }
  if (remaining) chunks.push(remaining);
  return chunks;
}

function buildForwardParts(message, config) {
  const author = message.author || {};
  const websiteSender = getWebsiteSenderAttribution(message);
  const authorName = websiteSender || author.global_name || author.display_name || author.username || "مستخدم غير معروف";
  const authorType = websiteSender ? "" : author.bot ? " • BOT" : "";
  const lines = [];

  const bodyContent = String(message.content || "")
    .replace(DM_ALREADY_HANDLED_MARKER, "")
    .replace(DM_ALREADY_HANDLED_MARKER, "")
    .replace(/^📤\s*\*\*المرسل عبر الموقع:\*\*\s*.{1,100}\s*$/mu, "")
    .trim();
  if (bodyContent) lines.push(bodyContent);

  const attachments = Array.isArray(message.attachments) ? message.attachments : [];
  if (attachments.length) {
    lines.push("📎 المرفقات:");
    for (const attachment of attachments) {
      const name = attachment.filename || attachment.title || "ملف مرفق";
      const url = attachment.url || attachment.proxy_url || "";
      lines.push(url ? "• [" + name + "](" + url + ")" : "• " + name);
    }
  }

  const embeds = Array.isArray(message.embeds) ? message.embeds : [];
  for (const embed of embeds) {
    const embedLines = [];
    if (embed.title) embedLines.push("**" + embed.title + "**");
    if (embed.url) embedLines.push(embed.url);
    if (embed.description) embedLines.push(embed.description);
    if (Array.isArray(embed.fields)) {
      for (const field of embed.fields) {
        embedLines.push((field.name ? "**" + field.name + "**\n" : "") + String(field.value || ""));
      }
    }
    if (embed.image?.url) embedLines.push("🖼️ " + embed.image.url);
    if (embed.thumbnail?.url) embedLines.push("🖼️ " + embed.thumbnail.url);
    if (embed.video?.url) embedLines.push("🎬 " + embed.video.url);
    if (embedLines.length) lines.push(embedLines.join("\n"));
  }

  if (!lines.length) lines.push("رسالة تحتوي على مرفق أو محتوى غير نصي.");

  const messageDate = message.timestamp ? new Date(message.timestamp) : null;
  const dateText = messageDate && !Number.isNaN(messageDate.getTime())
    ? messageDate.toLocaleString("ar-SA", {
        timeZone: "Asia/Riyadh",
        dateStyle: "full",
        timeStyle: "short"
      }) + " (توقيت الرياض)"
    : "غير متاح";
  const sourceUrl = config.guildId
    ? "https://discord.com/channels/" + config.guildId + "/" + config.channelId + "/" + message.id
    : "";

  const bodyText = lines.join("\n\n");
  const chunks = chunkText(bodyText, 3800);
  return chunks.map((chunk, index) => ({
    content: "",
    embeds: [{
      author: { name: "S.W.A.T. REDLINE  •  الإشعارات الرسمية" },
      title: index === 0
        ? "📣 إعلان من روم الإعلانات"
        : "📣 استكمال الإعلان — الجزء " + (index + 1) + "/" + chunks.length,
      description: (index === 0 ? "**نص الإعلان**" : "**استكمال التفاصيل**") + "\n\n" + chunk,
      color: 0xD92735,
      fields: index === 0 ? [
        { name: "👤 المرسل", value: truncate(authorName + authorType, 120), inline: true },
        { name: "🕒 وقت الإرسال", value: truncate(dateText, 180), inline: true }
      ] : [],
      footer: { text: "S.W.A.T. REDLINE  •  SECURE COMMAND CENTER" },
      timestamp: message.timestamp || new Date().toISOString(),
      ...(sourceUrl ? { url: sourceUrl } : {})
    }]
  }));
}

async function claimDelivery(config, messageId, recipientId) {
  const query = new URLSearchParams({ on_conflict: "message_id,recipient_discord_id" });
  const response = await supabaseRequest(
    config,
    "discord_announcement_forward_deliveries?" + query.toString(),
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Prefer: "resolution=ignore-duplicates,return=representation"
      },
      body: JSON.stringify({
        message_id: messageId,
        recipient_discord_id: recipientId,
        // The unique (message_id, recipient_discord_id) key acts as a durable
        // at-most-once claim. A timed-out run cannot send to this recipient again.
        status: "failed",
        error_code: "send_in_progress",
        attempted_at: new Date().toISOString()
      })
    }
  );
  const rows = await readRows(response, "delivery_claim");
  return Array.isArray(rows) && rows.length > 0;
}

async function finishDelivery(config, messageId, recipientId, status, errorCode = null) {
  const query = new URLSearchParams({
    message_id: "eq." + messageId,
    recipient_discord_id: "eq." + recipientId,
    status: "eq.failed",
    error_code: "eq.send_in_progress"
  });
  const response = await supabaseRequest(
    config,
    "discord_announcement_forward_deliveries?" + query.toString(),
    {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Prefer: "return=representation"
      },
      body: JSON.stringify({
        status,
        error_code: errorCode,
        attempted_at: new Date().toISOString()
      })
    }
  );
  const rows = await readRows(response, "delivery_finalize");
  if (!Array.isArray(rows) || !rows.length) {
    throw new Error("delivery_claim_finalize_missing_" + messageId + "_" + recipientId);
  }
}

async function sendToRecipient(config, recipient, parts) {
  const dm = await discordRequest(config, "/users/@me/channels", {
    method: "POST",
    body: JSON.stringify({ recipient_id: recipient.discord_user_id })
  });
  if (!dm.id) throw Object.assign(new Error("discord_dm_channel_missing"), { code: "dm_channel_missing" });

  let sentParts = 0;
  for (const part of parts) {
    try {
      await discordRequest(config, "/channels/" + encodeURIComponent(dm.id) + "/messages", {
        method: "POST",
        body: JSON.stringify({
          ...(part.content ? { content: part.content } : {}),
          embeds: part.embeds,
          allowed_mentions: { parse: [] }
        })
      });
      sentParts += 1;
    } catch (error) {
      error.messagePostAttempted = true;
      error.messagesSentBeforeFailure = sentParts;
      throw error;
    }
  }
}

async function runWorkerPool(items, workerCount, worker) {
  let nextIndex = 0;
  await Promise.all(Array.from({ length: Math.min(workerCount, items.length) }, async () => {
    while (true) {
      const index = nextIndex++;
      if (index >= items.length) return;
      await worker(items[index]);
    }
  }));
}

export async function handleAnnouncementForwarder(req, res) {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("Content-Type", "application/json; charset=utf-8");

  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).json({ error: "Method not allowed." });
  }

  const config = getConfig();
  if (config.error) return res.status(503).json({ error: config.error });

  const providedSecret = req.headers["x-announcement-sync-secret"];
  if (!secureEquals(Array.isArray(providedSecret) ? providedSecret[0] : providedSecret, config.syncSecret)) {
    return res.status(401).json({ error: "Unauthorized scheduler request." });
  }

  try {
    if (req.query?.diagnostics === "channel") {
      let guild = null;
      if (config.guildId) {
        guild = await discordRequest(config, "/guilds/" + encodeURIComponent(config.guildId));
      }
      try {
        const channel = await discordRequest(config, "/channels/" + encodeURIComponent(config.channelId));
        let messageHistoryAccessible = false;
        let messageHistoryError = null;
        let recentMessageCount = null;
        try {
          const recentMessages = await discordRequest(
            config,
            "/channels/" + encodeURIComponent(config.channelId) + "/messages?limit=1"
          );
          messageHistoryAccessible = Array.isArray(recentMessages);
          recentMessageCount = Array.isArray(recentMessages) ? recentMessages.length : null;
        } catch (historyError) {
          messageHistoryError = String(historyError?.code || historyError?.message || "unknown").slice(0, 80);
        }
        return res.status(200).json({
          ok: true,
          bot_can_access_guild: Boolean(guild),
          guild_name: guild?.name || null,
          guild_id: config.guildId || null,
          channel_id: channel.id,
          channel_name: channel.name || null,
          channel_guild_id: channel.guild_id || null,
          configured_guild_matches_channel: Boolean(config.guildId && channel.guild_id === config.guildId),
          message_history_accessible: messageHistoryAccessible,
          message_history_error: messageHistoryError,
          recent_message_count: recentMessageCount
        });
      } catch (channelError) {
        return res.status(200).json({
          ok: false,
          bot_can_access_guild: Boolean(guild),
          guild_name: guild?.name || null,
          guild_id: config.guildId || null,
          channel_id: config.channelId,
          channel_access_error: String(channelError?.code || channelError?.message || "unknown").slice(0, 80),
          required_channel_permissions: ["View Channel", "Read Message History"]
        });
      }
    }

    const stateQuery = new URLSearchParams({
      channel_id: "eq." + config.channelId,
      select: "channel_id,cursor_message_id",
      limit: "1"
    });
    const stateResponse = await supabaseRequest(config, "discord_announcement_sync_state?" + stateQuery);
    const stateRows = await readRows(stateResponse, "sync_state");

    let cursor = stateRows[0]?.cursor_message_id ?? null;
    if (!stateRows.length) {
      // Establish a clean starting point. Existing channel history is not bulk-DMed.
      const latestMessages = await discordRequest(
        config,
        "/channels/" + encodeURIComponent(config.channelId) + "/messages?limit=1"
      );
      cursor = latestMessages[0]?.id || "0";
      const insertState = await supabaseRequest(config, "discord_announcement_sync_state", {
        method: "POST",
        headers: { "Content-Type": "application/json", Prefer: "return=representation" },
        body: JSON.stringify({
          channel_id: config.channelId,
          cursor_message_id: cursor,
          initialized_at: new Date().toISOString(),
          updated_at: new Date().toISOString()
        })
      });
      if (!insertState.ok && insertState.status !== 409) {
        throw new Error("sync_state_initialize_failed_" + insertState.status + ": " + (await insertState.text()).slice(0, 200));
      }
      return res.status(200).json({
        ok: true,
        initialized: true,
        baseline_message_id: cursor,
        message: "The announcement forwarder is initialized. New messages will be forwarded from now on."
      });
    }

    const newMessages = await discordRequest(
      config,
      "/channels/" + encodeURIComponent(config.channelId) +
        "/messages?after=" + encodeURIComponent(cursor || "0") + "&limit=100"
    );
    const orderedMessages = (Array.isArray(newMessages) ? newMessages : [])
      .filter(message => message?.id && BigInt(message.id) > BigInt(cursor || "0"))
      .sort((a, b) => BigInt(a.id) < BigInt(b.id) ? -1 : BigInt(a.id) > BigInt(b.id) ? 1 : 0);

    if (!orderedMessages.length) {
      return res.status(200).json({ ok: true, processed: 0, message: "No new announcement messages." });
    }

    // Process one original message per tick to keep DM delivery ordered and retryable.
    const message = orderedMessages[0];

    // Site-generated announcements are already sent to opted-in members by
    // /api/notifications/send. Skip only our own portal-styled embeds here so
    // the Discord-channel forwarder does not send every website alert twice.
    const isPortalNotification = (Array.isArray(message.embeds) ? message.embeds : []).some(embed =>
      String(embed?.author?.name || "").includes("S.W.A.T. REDLINE") &&
      String(embed?.footer?.text || "").includes("SECURE COMMAND CENTER")
    );
    const hasWebsiteSender = Boolean(getWebsiteSenderAttribution(message));
    const isUnattributedBotMessage = Boolean(message.author?.bot) && !hasWebsiteSender;
    if (isPortalNotification || isUnattributedBotMessage) {
      const cursorUpdate = await supabaseRequest(
        config,
        "discord_announcement_sync_state?channel_id=eq." + encodeURIComponent(config.channelId),
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json", Prefer: "return=minimal" },
          body: JSON.stringify({
            cursor_message_id: message.id,
            updated_at: new Date().toISOString()
          })
        }
      );
      if (!cursorUpdate.ok) throw new Error("portal_message_sync_cursor_update_failed_" + cursorUpdate.status);
      return res.status(200).json({
        ok: true,
        processed: 1,
        skipped: true,
        reason: isPortalNotification
          ? "portal_notification_already_handles_member_dms"
          : "unattributed_bot_message_suppressed",
        message_id: message.id,
        remaining_in_backlog: Math.max(0, orderedMessages.length - 1)
      });
    }

    // Discord returns empty content, embeds, and attachments when MESSAGE_CONTENT
    // privileged intent is not enabled. Do not send a misleading empty DM or
    // advance the cursor; retry this same message after the intent is enabled.
    const hasReadableContent = Boolean(String(message.content || "").trim()) ||
      (Array.isArray(message.attachments) && message.attachments.length > 0) ||
      (Array.isArray(message.embeds) && message.embeds.length > 0) ||
      (Array.isArray(message.components) && message.components.length > 0);
    if (!hasReadableContent) {
      return res.status(424).json({
        error: "Discord did not provide this message's content. Enable the MESSAGE_CONTENT privileged intent for the bot application.",
        code: "message_content_unavailable",
        message_id: message.id
      });
    }

    const author = message.author || {};
    const authorId = String(author.id || "unknown");
    const authorName = String(author.global_name || author.username || "Unknown Discord user");
    const websiteSender = getWebsiteSenderAttribution(message);
    const messageCreatedAt = Date.parse(message.timestamp || "");
    if (
      Boolean(author.bot) &&
      Boolean(websiteSender) &&
      Number.isFinite(messageCreatedAt) &&
      Date.now() - messageCreatedAt < 180000
    ) {
      return res.status(200).json({
        ok: true,
        processed: 0,
        pending_retry: true,
        reason: "website_dm_grace_period",
        message_id: message.id,
        retry_after_seconds: Math.max(1, Math.ceil((180000 - (Date.now() - messageCreatedAt)) / 1000)),
        remaining_in_backlog: Math.max(0, orderedMessages.length)
      });
    }
    if (Boolean(author.bot) && Boolean(websiteSender)) {
      const dmLinkQuery = new URLSearchParams({
        discord_message_id:"eq." + message.id,
        select:"dm_expected,dm_started_at,dm_handled_at",
        limit:"1"
      });
      const dmLinkResponse = await supabaseRequest(config,"discord_saved_message_channel_sends?" + dmLinkQuery.toString());
      const dmLinkRows = await readRows(dmLinkResponse,"website_dm_link");
      const dmLink = dmLinkRows[0];
      const dmExpectedMarker = String(message.content || "").includes(DM_ALREADY_HANDLED_MARKER);
      if (
        (dmLink?.dm_expected === true || dmExpectedMarker) &&
        !dmLink?.dm_handled_at
      ) {
        return res.status(200).json({
          ok:true,
          processed:0,
          pending_retry:true,
          reason:"website_dm_expected_not_complete",
          message_id:message.id,
          remaining_in_backlog:Math.max(0,orderedMessages.length)
        });
      }
      if (dmLink?.dm_started_at && !dmLink?.dm_handled_at) {
        return res.status(200).json({
          ok:true,
          processed:0,
          pending_retry:true,
          reason:"website_dm_delivery_in_progress",
          message_id:message.id,
          remaining_in_backlog:Math.max(0,orderedMessages.length)
        });
      }
    }

    const forwardQuery = new URLSearchParams({
      message_id: "eq." + message.id,
      select: "message_id,status,skip_auto_forward",
      limit: "1"
    });
    const forwardResponse = await supabaseRequest(config, "discord_announcement_forwards?" + forwardQuery);
    const forwardRows = await readRows(forwardResponse, "forward_record");
    const websiteAlreadyHandledDm = Boolean(forwardRows[0]?.skip_auto_forward) ||
      (Boolean(author.bot) && String(message.content || "").includes(DM_ALREADY_HANDLED_MARKER));

    if (websiteAlreadyHandledDm) {
      const now = new Date().toISOString();
      const skipRow = {
        message_id: message.id,
        channel_id: config.channelId,
        author_id: authorId,
        author_username: authorName,
        author_is_bot: Boolean(author.bot),
        message_created_at: message.timestamp || null,
        status: "sent",
        recipient_count: 0,
        sent_count: 0,
        skipped_count: 0,
        failed_count: 0,
        last_error: "Direct-message delivery was selected in the website; room auto-forward was intentionally suppressed.",
        completed_at: now,
        skip_auto_forward: true
      };
      const recordResponse = await supabaseRequest(
        config,
        "discord_announcement_forwards?on_conflict=message_id",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Prefer: "resolution=merge-duplicates,return=minimal"
          },
          body: JSON.stringify(skipRow)
        }
      );
      if (!recordResponse.ok) {
        throw new Error("website_dm_suppression_record_failed_" + recordResponse.status);
      }
      const cursorUpdate = await supabaseRequest(
        config,
        "discord_announcement_sync_state?channel_id=eq." + encodeURIComponent(config.channelId),
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json", Prefer: "return=minimal" },
          body: JSON.stringify({ cursor_message_id: message.id, updated_at: now })
        }
      );
      if (!cursorUpdate.ok) throw new Error("website_dm_suppression_cursor_failed_" + cursorUpdate.status);
      return res.status(200).json({
        ok: true,
        processed: 1,
        skipped: true,
        reason: "website_dm_already_handled",
        message_id: message.id,
        remaining_in_backlog: Math.max(0, orderedMessages.length - 1)
      });
    }

    if (!forwardRows.length) {
      const insertForward = await supabaseRequest(config, "discord_announcement_forwards", {
        method: "POST",
        headers: { "Content-Type": "application/json", Prefer: "return=minimal" },
        body: JSON.stringify({
          message_id: message.id,
          channel_id: config.channelId,
          author_id: authorId,
          author_username: authorName,
          author_is_bot: Boolean(author.bot),
          message_created_at: message.timestamp || null,
          status: "pending"
        })
      });
      if (!insertForward.ok && insertForward.status !== 409) {
        throw new Error("forward_record_create_failed_" + insertForward.status + ": " + (await insertForward.text()).slice(0, 200));
      }
    }

    const ownerDiscordId = String(process.env.DISCORD_OWNER_ID || "");
    if (!/^\d{17,20}$/.test(ownerDiscordId)) {
      throw new Error("announcement_owner_discord_id_missing");
    }

    // Use the same owner-level DM gate as manual website notifications.
    // The member's personal opt-out is authoritative for every account, including the owner.
    let memberDmEnabled = false;
    const dmSettingQuery = new URLSearchParams({
      key: "eq.notificationMemberDmEnabled",
      select: "value",
      limit: "1"
    });
    const dmSettingResponse = await supabaseRequest(config, "site_settings?" + dmSettingQuery);
    if (dmSettingResponse.ok) {
      const dmSettingRows = await dmSettingResponse.json();
      memberDmEnabled = dmSettingRows[0]?.value === true &&
        process.env.DISCORD_NOTIFICATIONS_BROADCAST_ENABLED === "true";
    } else {
      console.error("Announcement member-DM setting lookup failed:", dmSettingResponse.status);
    }

    const recipientsQuery = new URLSearchParams({
      select: "discord_user_id,display_name",
      notifications_enabled: "eq.true",
      is_active: "eq.true",
      is_banned: "eq.false",
      order: "created_at.asc",
      limit: String(MAX_RECIPIENTS_PER_MESSAGE + 1)
    });
    if (!memberDmEnabled) {
      recipientsQuery.set("discord_user_id", "eq." + ownerDiscordId);
    }
    const recipientsResponse = await supabaseRequest(config, "staff_profiles?" + recipientsQuery);
    const recipientRows = await readRows(recipientsResponse, "recipients");
    const candidateRecipients = recipientRows
      .filter(row => /^\d{15,22}$/.test(String(row.discord_user_id || "")));

    let recipients = candidateRecipients;
    let roleExcludedCount = 0;
    let roleCheck = {
      roleId: String(process.env.DISCORD_ROLE_ID || "").trim() || null,
      eligibleIds: new Set(),
      rejectedCount: 0
    };
    if (candidateRecipients.length) {
      try {
        roleCheck = await verifyAnnouncementRecipients(config, candidateRecipients);
      } catch (error) {
        console.error("Announcement S.W.A.T. role verification failed; forward blocked:", String(error?.code || error?.message || "unknown"));
        return res.status(503).json({
          error: "Could not verify current S.W.A.T. role membership. No member DMs were sent; this announcement will be retried.",
          code: String(error?.code || error?.status || "role_verification_failed")
        });
      }
      recipients = candidateRecipients.filter(row => roleCheck.eligibleIds.has(String(row.discord_user_id)));
      roleExcludedCount = roleCheck.rejectedCount;
    }

    if (recipients.length > MAX_RECIPIENTS_PER_MESSAGE) {
      return res.status(409).json({
        error: "More than " + MAX_RECIPIENTS_PER_MESSAGE + " portal members have private notifications enabled. Increase the safe batch workflow before forwarding.",
        recipient_count: recipients.length
      });
    }

    const deliveriesQuery = new URLSearchParams({
      message_id: "eq." + message.id,
      select: "recipient_discord_id,status,error_code,attempted_at"
    });
    const deliveryResponse = await supabaseRequest(config, "discord_announcement_forward_deliveries?" + deliveriesQuery);
    const deliveryRows = await readRows(deliveryResponse, "delivery_status");
    const deliveryMap = new Map(deliveryRows.map(row => [String(row.recipient_discord_id), row]));
    const parts = buildForwardParts(message, config);

    let sentCount = 0;
    let skippedCount = 0;
    let failedCount = 0;
    let activeClaimCount = 0;

    await runWorkerPool(recipients, 4, async recipient => {
      const recipientId = String(recipient.discord_user_id);
      const previous = deliveryMap.get(recipientId);

      if (previous) {
        if (previous.status === "sent") {
          sentCount++;
        } else if (previous.status === "skipped") {
          skippedCount++;
        } else if (
          previous.error_code === "send_in_progress" &&
          Number.isFinite(Date.parse(previous.attempted_at || "")) &&
          Date.now() - Date.parse(previous.attempted_at) < 10 * 60 * 1000
        ) {
          activeClaimCount++;
        } else {
          // Failed, uncertain, stale, or previously claimed deliveries are not
          // retried automatically. This is deliberately at-most-once.
          failedCount++;
        }
        return;
      }

      const claimed = await claimDelivery(config, message.id, recipientId);
      if (!claimed) {
        // Another Worker instance claimed this recipient after our snapshot.
        activeClaimCount++;
        return;
      }

      try {
        await sendToRecipient(config, recipient, parts);
        await finishDelivery(config, message.id, recipientId, "sent");
        sentCount++;
      } catch (error) {
        const code = String(error?.code || error?.message || "delivery_failed").slice(0, 80);
        const isPermanent = PERMANENT_DM_ERRORS.has(code);
        const ambiguous = Boolean(error?.messagePostAttempted) && (
          !Number(error?.status) ||
          Number(error.status) >= 500 ||
          Number(error?.messagesSentBeforeFailure || 0) > 0
        );
        const finalStatus = isPermanent ? "skipped" : "failed";
        const finalCode = ambiguous ? ("delivery_uncertain:" + code).slice(0, 80) : code;
        await finishDelivery(config, message.id, recipientId, finalStatus, finalCode);
        if (finalStatus === "skipped") skippedCount++;
        else failedCount++;
      }
    });

    if (activeClaimCount > 0) {
      const partialUpdate = await supabaseRequest(
        config,
        "discord_announcement_forwards?message_id=eq." + encodeURIComponent(message.id),
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json", Prefer: "return=minimal" },
          body: JSON.stringify({
            status: "pending",
            recipient_count: recipients.length,
            sent_count: sentCount,
            skipped_count: skippedCount,
            failed_count: failedCount,
            last_error: "Another run currently owns one or more delivery claims. No duplicate messages were sent."
          })
        }
      );
      if (!partialUpdate.ok) throw new Error("forward_active_claim_update_failed_" + partialUpdate.status);
      return res.status(200).json({
        ok: true,
        processed: 0,
        pending_retry: true,
        message_id: message.id,
        sent: sentCount,
        skipped: skippedCount,
        failed: failedCount,
        active_claims: activeClaimCount,
        message: "A previous run still owns one or more delivery claims. The next run will not resend those recipients.",
        role_required: roleCheck.roleId,
        excluded_without_role: roleExcludedCount
      });
    }

    const finalStatus = skippedCount > 0 || failedCount > 0 ? "partial" : "sent";
    const completeUpdate = await supabaseRequest(
      config,
      "discord_announcement_forwards?message_id=eq." + encodeURIComponent(message.id),
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json", Prefer: "return=minimal" },
        body: JSON.stringify({
          status: finalStatus,
          recipient_count: recipients.length,
          sent_count: sentCount,
          skipped_count: skippedCount,
          failed_count: failedCount,
          last_error: failedCount > 0
            ? "Some deliveries were not confirmed. Automatic retries are disabled to prevent duplicate messages."
            : skippedCount > 0
              ? "Some members cannot receive DMs from this bot."
              : null,
          completed_at: new Date().toISOString()
        })
      }
    );
    if (!completeUpdate.ok) throw new Error("forward_complete_update_failed_" + completeUpdate.status);

    const cursorUpdate = await supabaseRequest(
      config,
      "discord_announcement_sync_state?channel_id=eq." + encodeURIComponent(config.channelId),
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json", Prefer: "return=minimal" },
        body: JSON.stringify({
          cursor_message_id: message.id,
          updated_at: new Date().toISOString()
        })
      }
    );
    if (!cursorUpdate.ok) throw new Error("sync_cursor_update_failed_" + cursorUpdate.status);

    return res.status(200).json({
      ok: true,
      processed: 1,
      message_id: message.id,
      sender: authorName,
      sender_is_bot: Boolean(author.bot),
      total: recipients.length,
      sent: sentCount,
      skipped: skippedCount,
      remaining_in_backlog: Math.max(0, orderedMessages.length - 1),
      message: "Announcement forwarded only to opted-in members with the current S.W.A.T. Discord role.",
      role_required: roleCheck.roleId,
      excluded_without_role: roleExcludedCount
    });
  } catch (error) {
    const code = String(error?.code || error?.message || "unknown").slice(0, 80);
    console.error("Announcement forwarder failed:", code);
    return res.status(500).json({ error: "Announcement forwarding failed. The current message will be retried.", code, channel_id: config.channelId, configured_guild_id: config.guildId || null });
  }
}
