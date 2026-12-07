import { PermissionFlagsBits } from "discord.js";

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
