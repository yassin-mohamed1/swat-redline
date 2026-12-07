import { ChannelType, PermissionFlagsBits } from "discord.js";

export function parseDiscordVoiceRoundTripRequest(text) {
  const value = String(text || "").trim();
  if (/(?:ما\s*(?:تنقلوش|تحركوش|تودّيه|ترجعوش)|لا\s*(?:تنقل|تحرك|تودي)|مش\s+عايز|هل|تقدر|ممكن|ازاي|كيف)/i.test(value)) return null;
  if (!/(?:انقل|نقّل|نقله|حرّك|حرك|ودّيه|وديه|توديه|move)/i.test(value)) return null;
  // In this feature, a request to move a member between rooms means voice rooms;
  // users commonly shorten "روم صوتية" to just "روم" in Discord chat.
  if (!/(?:روم(?:ة)?(?:\s*صوت(?:ية)?)?|قناة(?:\s*صوت(?:ية)?)?|صوتية|voice|room|channel)/i.test(value)) return null;
  if (!/(?:رجّعه|رجعه|ترجعه|ارجعه|وارجعه|رجّع(?:ه)?\s+تاني|تاني\s+مكانه|مكانه|return|back)/i.test(value)) return null;
  const targetId = value.match(/<@!?(\d{15,22})>/)?.[1] || value.match(/(?:^|\s)(\d{15,22})(?:\s|$)/)?.[1] || null;
  const destinationChannelId = value.match(/<#(\d{15,22})>/)?.[1] || null;
  const delayMatch = value.match(/(\d{1,2})\s*(?:ثانية|ثواني|ثانيه|ثوانٍ|seconds?|secs?)/i);
  const returnDelayMs = delayMatch ? Math.max(1000, Math.min(15000, Number(delayMatch[1]) * 1000)) : 3000;
  return { action: "voice-round-trip", targetId, destinationChannelId, returnDelayMs };
}

export async function prepareDiscordVoiceRoundTrip(interaction, request) {
  if (!request.targetId) throw new Error("منشن العضو أو اكتب Discord ID بتاعه عشان أحدده.");
  const member = await interaction.guild.members.fetch(request.targetId).catch(() => null);
  if (!member) throw new Error("العضو ده مش موجود في السيرفر الحالي.");
  const source = member.voice?.channel;
  if (!source) throw new Error("العضو مش موجود حاليًا في روم صوتية، فما أقدرش أنقله وأرجعه.");
  const bot = interaction.guild.members.me || await interaction.guild.members.fetchMe();
  if (!bot.permissions.has(PermissionFlagsBits.MoveMembers)) throw new Error("البوت محتاج صلاحية **Move Members** عشان ينقل العضو.");

  const channels = await interaction.guild.channels.fetch().catch(() => interaction.guild.channels.cache);
  let destination;
  if (request.destinationChannelId) {
    destination = channels.get(request.destinationChannelId) || await interaction.guild.channels.fetch(request.destinationChannelId).catch(() => null);
    if (!destination || destination.type !== ChannelType.GuildVoice || String(destination.guildId) !== String(interaction.guildId)) throw new Error("الروم المحددة مش روم صوتية عادية في السيرفر الحالي.");
    if (String(destination.id) === String(source.id)) throw new Error("حدد روم صوتية مختلفة عن الروم الحالية.");
    if (!member.permissionsIn(destination).has(PermissionFlagsBits.Connect)) throw new Error("العضو ما عندوش صلاحية دخول الروم الصوتية المحددة.");
  } else {
    const candidates = [...channels.values()].filter(channel =>
      Boolean(channel) &&
      channel.type === ChannelType.GuildVoice &&
      String(channel.guildId) === String(interaction.guildId) &&
      String(channel.id) !== String(source.id) &&
      String(channel.id) !== String(interaction.guild.afkChannelId || "") &&
      member.permissionsIn(channel).has(PermissionFlagsBits.Connect)
    );
    candidates.sort((a, b) => a.members.size - b.members.size || a.position - b.position);
    destination = candidates[0];
    if (!destination) throw new Error("ما لقيتش روم صوتية تانية العضو يقدر يدخلها. حدّد روم بـ #منشن أو راجع صلاحيات Connect.");
  }
  const targetName = String(member.displayName || member.user?.globalName || member.user?.username || member.id);
  return {
    action: "voice-round-trip",
    targetId: String(member.id),
    targetName,
    sourceChannelId: String(source.id),
    sourceChannelName: String(source.name || source.id),
    destinationChannelId: String(destination.id),
    destinationChannelName: String(destination.name || destination.id),
    returnDelayMs: Math.max(1000, Math.min(15000, Number(request.returnDelayMs) || 3000))
  };
}

export async function executeDiscordVoiceRoundTrip(interaction, draft) {
  const member = await interaction.guild.members.fetch(draft.targetId).catch(() => null);
  if (!member || String(member.voice?.channelId || "") !== String(draft.sourceChannelId)) throw new Error("العضو لم يعد في الروم الصوتية الأصلية؛ ما نقلتوش.");
  const bot = interaction.guild.members.me || await interaction.guild.members.fetchMe();
  if (!bot.permissions.has(PermissionFlagsBits.MoveMembers)) throw new Error("صلاحية Move Members اتشالت من البوت؛ ما نقلتوش.");
  const destination = await interaction.guild.channels.fetch(draft.destinationChannelId).catch(() => null);
  const source = await interaction.guild.channels.fetch(draft.sourceChannelId).catch(() => null);
  if (!destination || destination.type !== ChannelType.GuildVoice || !source || source.type !== ChannelType.GuildVoice || !member.permissionsIn(destination).has(PermissionFlagsBits.Connect)) throw new Error("الروم أو صلاحيات الدخول اتغيرت؛ ما نقلتوش.");

  await member.voice.setChannel(destination.id, `OPS AI voice round trip requested by ${interaction.user.id}`);
  await new Promise(resolve => setTimeout(resolve, draft.returnDelayMs));
  const refreshed = await interaction.guild.members.fetch(draft.targetId).catch(() => null);
  if (!refreshed || String(refreshed.voice?.channelId || "") !== String(destination.id)) {
    return { moved: true, returned: false, reason: "member_moved" };
  }
  try {
    await refreshed.voice.setChannel(source.id, `OPS AI voice round trip return requested by ${interaction.user.id}`);
    return { moved: true, returned: true };
  } catch {
    return { moved: true, returned: false, reason: "return_failed" };
  }
}

export function parseDiscordModerationRequest(text) {
  const value = String(text || "").trim();
  if (/(?:ما\s*(?:تعملش|تحظرش|تديش)|لا\s*(?:تحظر|تنفذ)|مش\s+عايز|هل|تقدر|ممكن|ازاي|كيف|لو\s+قلت)/i.test(value)) return null;
  const ban = /(?:\bban\b|احظر|حظر|بان\s+لـ|باند)/i.test(value);
  const timeout = /(?:\btimeout\b|تايم\s*اوت|ميوت|اسكت|امنع.{0,20}(?:الكلام|الكتابة))/i.test(value);
  if (!ban && !timeout) return null;
  if (ban && timeout) return { ambiguous: true };
  if (!/(?:اعمل|اعملي|ادي|إدي|ادّي|نفذ|نفّذ|طبق|طبّق|حط|احظر|امنع|اسكت|ban|timeout|mute)/i.test(value)) return null;
  const targetId = value.match(/<@!?(\d{15,22})>/)?.[1] || value.match(/(?:^|\s)(\d{15,22})(?:\s|$)/)?.[1] || null;
  return { action: ban ? "ban" : "timeout", targetId };
}

export function parseDiscordChannelDeleteRequest(text) {
  const value = String(text || "").trim();
  if (/(?:ما\s*(?:تمسحش|تحذفش)|لا\s*(?:تمسح|تحذف)|مش\s+عايز|هل|تقدر|ممكن|ازاي|كيف)/i.test(value)) return null;
  if (!/(?:امسح|إمسح|احذف|إحذف|حذف|مسح|delete|remove)/i.test(value) || !/(?:روم|رومه|رومة|شات|قناة|channel)/i.test(value)) return null;
  const targetId = value.match(/<#(\d{15,22})>/)?.[1] || value.match(/(?:^|\s)(\d{15,22})(?:\s|$)/)?.[1] || null;
  return { action: "delete-channel", targetId };
}

export function parseDiscordChannelHistoryClearRequest(text) {
  const value = String(text || "").trim();
  if (/(?:ما\s*(?:تمسحش|تحذفش)|لا\s*(?:تمسح|تحذف)|مش\s+عايز|هل|تقدر|ممكن|ازاي|كيف)/i.test(value)) return null;
  if (!/(?:امسح|إمسح|احذف|إحذف|فضّي|فضي|clear|delete|remove)/i.test(value)) return null;
  if (!/(?:الشات|الرسايل|الرسائل|الكلام|المحادثات|سجل|history|messages)/i.test(value)) return null;
  if (!/(?:الروم|القناة|الشات|channel|هنا|دي|ده)/i.test(value)) return null;
  const targetId = value.match(/<#(\d{15,22})>/)?.[1] || value.match(/(?:^|\s)(\d{15,22})(?:\s|$)/)?.[1] || null;
  return { action: "clear-channel-history", targetId, useCurrentChannel: !targetId };
}

export function parseDiscordDirectMessageRequest(text) {
  const value = String(text || "").trim();
  if (/(?:ما\s*(?:تبعتش|ترسلش)|لا\s*(?:تبعت|ترسل)|مش\s+عايز|هل|تقدر|ممكن|ازاي|كيف)/i.test(value)) return null;
  if (!/(?:ابعت|ابعث|أرسل|ارسل|إبعت|send|dm)/i.test(value) || !/(?:\bDM\b|دايركت|خاص(?:ة)?|direct\s+message)/i.test(value)) return null;
  const targetId = value.match(/<@!?(\d{15,22})>/)?.[1] || value.match(/(?:^|\s)(\d{15,22})(?:\s|$)/)?.[1] || null;
  const marker = /(?:في\s*)?(?:ال\s*)?(?:\bDM\b|دايركت|الخاص|خاص(?:ة)?|direct\s+message)\s*[:：،,؛;-]?\s*/i.exec(value);
  let content = marker ? value.slice(marker.index + marker[0].length) : "";
  content = content
    .replace(/^(?:قوله|قول\s+له|قوليله|قول\s+لها|بلغه|ابلغه|ابعثله|ابعتله|اكتبله|اكتب\s+له|نص\s+الرسالة|الرسالة)\s*[:：،,؛;-]?\s*/i, "")
    .trim();
  return { action: "send-dm", targetId, content };
}

export async function prepareDiscordDirectMessage(interaction, request) {
  if (!request.targetId) throw new Error("منشن الشخص المقصود أو اكتب Discord ID بتاعه عشان أحدد مستلم الرسالة.");
  const content = String(request.content || "").trim();
  if (!content) throw new Error("اكتب نص الرسالة بعد عبارة **في DM**، مثل: ابعت لـ @العضو في DM: السلام عليكم.");
  if (content.length > 1750) throw new Error("نص الرسالة طويل؛ الحد الأقصى 1750 حرف.");
  const member = await interaction.guild.members.fetch(request.targetId).catch(() => null);
  if (!member) throw new Error("ما لقيتش العضو ده في السيرفر؛ استخدم منشن صحيح أو Discord ID صحيح.");
  return { action: "send-dm", targetId: String(member.id), targetName: String(member.displayName || member.user?.globalName || member.user?.username || member.id), content };
}

export async function executeDiscordDirectMessage(interaction, draft) {
  const member = await interaction.guild.members.fetch(draft.targetId).catch(() => null);
  if (!member) throw new Error("العضو لم يعد موجودًا في السيرفر؛ ما اتبعتش الرسالة.");
  const senderName = String(interaction.member?.displayName || interaction.user?.globalName || interaction.user?.username || "إدارة السيرفر").slice(0, 80);
  try {
    return await member.send({
      content: "رسالة من **" + senderName + "** عبر OPS AI:\n" + String(draft.content || ""),
      allowedMentions: { parse: [] }
    });
  } catch (error) {
    if (String(error?.code || error?.status) === "50007") throw new Error("Discord رفض إرسال الـDM لهذا العضو؛ غالبًا رسائله الخاصة مقفولة أو البوت محظور عنده.");
    throw new Error("تعذر إرسال الـDM لهذا العضو (Discord " + String(error?.code || error?.status || "رفض الطلب") + ").");
  }
}

export async function prepareDiscordChannelHistoryClear(interaction, request) {
  const targetId = request.targetId || (request.useCurrentChannel ? interaction.channelId : null);
  if (!targetId) throw new Error("منشن الروم أو اكتب أمر مسح سجل الروم الحالية.");
  const channel = await interaction.guild.channels.fetch(targetId).catch(() => null);
  if (!channel || String(channel.guildId) !== String(interaction.guildId) || !channel.isTextBased?.() || !channel.messages?.fetch) throw new Error("الروم النصية دي مش موجودة في السيرفر الحالي.");
  const bot = interaction.guild.members.me || await interaction.guild.members.fetchMe();
  const permissions = channel.permissionsFor(bot);
  if (!permissions?.has([PermissionFlagsBits.ViewChannel, PermissionFlagsBits.ReadMessageHistory, PermissionFlagsBits.ManageMessages])) throw new Error("البوت محتاج صلاحيات مشاهدة الروم وقراءة سجلها وإدارة الرسائل عشان يمسح الشات.");
  return { action: "clear-channel-history", targetId: String(channel.id), targetName: String(channel.name || channel.id) };
}

export async function executeDiscordChannelHistoryClear(interaction, draft) {
  const channel = await interaction.guild.channels.fetch(draft.targetId).catch(() => null);
  if (!channel || String(channel.guildId) !== String(interaction.guildId) || !channel.isTextBased?.() || !channel.messages?.fetch) throw new Error("الروم لم تعد متاحة؛ ما اتمسحش أي سجل.");
  const bot = interaction.guild.members.me || await interaction.guild.members.fetchMe();
  const permissions = channel.permissionsFor(bot);
  if (!permissions?.has([PermissionFlagsBits.ViewChannel, PermissionFlagsBits.ReadMessageHistory, PermissionFlagsBits.ManageMessages])) throw new Error("صلاحيات البوت اتغيرت؛ ما اتمسحش أي سجل.");
  return clearDiscordChannelHistory(channel);
}

export async function clearDiscordChannelHistory(channel) {
  if (!channel?.isTextBased?.() || !channel.messages?.fetch || !channel.bulkDelete) throw new Error("القناة النصية غير متاحة لمسح سجلها.");
  const fourteenDays = 14 * 24 * 60 * 60 * 1000;
  const messages = new Map();
  const seenCursors = new Set();
  let before;
  while (true) {
    const page = await channel.messages.fetch({ limit: 100, ...(before ? { before } : {}) });
    if (!page.size) break;
    for (const message of page.values()) messages.set(String(message.id), message);
    const next = page.last()?.id;
    if (!next || String(next) === String(before || "") || seenCursors.has(String(next))) break;
    seenCursors.add(String(next));
    before = String(next);
    if (page.size < 100) break;
  }
  let deleted = 0;
  let failed = 0;
  const all = [...messages.values()];
  const recent = all.filter(message => Date.now() - message.createdTimestamp < fourteenDays);
  const old = all.filter(message => Date.now() - message.createdTimestamp >= fourteenDays);
  for (let offset = 0; offset < recent.length; offset += 100) {
    const batch = recent.slice(offset, offset + 100);
    try { deleted += (await channel.bulkDelete(batch, true)).size; }
    catch { for (const message of batch) { try { await message.delete(); deleted++; } catch { failed++; } } }
  }
  for (const message of old) { try { await message.delete(); deleted++; } catch { failed++; } }
  return { deleted, failed, scanned: messages.size };
}

export async function prepareDiscordChannelDeletion(interaction, request) {
  if (!request.targetId) throw new Error("منشن الروم أو اكتب Discord ID بتاعها عشان أحدد الروم المقصودة.");
  const channel = await interaction.guild.channels.fetch(request.targetId).catch(() => null);
  if (!channel || String(channel.guildId) !== String(interaction.guildId)) throw new Error("الروم دي مش موجودة في السيرفر الحالي.");
  if (channel.isThread?.()) throw new Error("حذف المواضيع مش متاح من OPS AI حاليًا.");
  if (!channel.deletable) throw new Error("البوت معندوش صلاحية حذف الروم دي أو Discord مانع الحذف.");
  return { action: "delete-channel", targetId: String(channel.id), targetName: String(channel.name || channel.id), channelType: channel.type };
}

export async function executeDiscordChannelDeletion(interaction, draft) {
  const channel = await interaction.guild.channels.fetch(draft.targetId).catch(() => null);
  if (!channel || String(channel.guildId) !== String(interaction.guildId) || !channel.deletable) throw new Error("الروم لم تعد متاحة للحذف؛ ما اتنفذش أي تغيير.");
  await channel.delete(`OPS AI: requested by ${interaction.user.id}`);
}

export async function prepareDiscordModeration(interaction, request) {
  if (!request.targetId) throw new Error("منشن العضو المطلوب أو اكتب Discord ID بتاعه؛ مش هختار شخص من اسم محتمل.");
  if (request.targetId === interaction.user.id) throw new Error("ما ينفعش تطبق الإجراء على نفسك.");
  if (request.targetId === interaction.guild.ownerId) throw new Error("ما ينفعش تطبق الإجراء على مالك السيرفر.");
  const member = await interaction.guild.members.fetch(request.targetId).catch(() => null);
  if (!member) throw new Error("العضو ده مش موجود في السيرفر حاليًا.");
  const bot = interaction.guild.members.me || await interaction.guild.members.fetchMe();
  const needed = request.action === "ban" ? PermissionFlagsBits.BanMembers : PermissionFlagsBits.ModerateMembers;
  if (!bot.permissions.has(needed)) throw new Error("البوت معندوش صلاحية تنفيذ الإجراء ده في Discord.");
  if (request.action === "ban" && !member.bannable) throw new Error("رتبة العضو أعلى من البوت أو Discord يمنع حظره.");
  if (request.action === "timeout" && !member.moderatable) throw new Error("رتبة العضو أعلى من البوت أو Discord يمنع إعطاءه timeout.");
  return { action: request.action, targetId: member.id, targetName: member.displayName || member.user.username, durationMs: request.action === "timeout" ? 5 * 60 * 1000 : null };
}

export async function executeDiscordModeration(interaction, draft) {
  const member = await interaction.guild.members.fetch(draft.targetId).catch(() => null);
  if (!member || member.id === interaction.guild.ownerId || member.id === interaction.user.id) throw new Error("العضو المستهدف لم يعد صالحًا للإجراء.");
  const bot = interaction.guild.members.me || await interaction.guild.members.fetchMe();
  const needed = draft.action === "ban" ? PermissionFlagsBits.BanMembers : PermissionFlagsBits.ModerateMembers;
  if (!bot.permissions.has(needed)) throw new Error("صلاحية البوت اتغيرت؛ الإجراء ما اتنفذش.");
  const reason = `OPS AI: requested by ${interaction.user.id}`;
  if (draft.action === "ban") {
    if (!member.bannable) throw new Error("رتبة العضو لا تسمح بالحظر الآن.");
    await member.ban({ deleteMessageSeconds: 0, reason });
  } else {
    if (!member.moderatable) throw new Error("رتبة العضو لا تسمح بالـ timeout الآن.");
    await member.timeout(draft.durationMs, reason);
  }
}
