// Build Discord embeds from the same ledger used by the Sheriff dashboard.
const monthKey = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "Asia/Riyadh", year: "numeric", month: "2-digit"
});

function clean(value, length = 45) {
  return String(value || "—").replace(/[\r\n\t]/g, " ").slice(0, length)
    .replace(/[\\`*_~|<>]/g, "\\$&");
}

function buildPointsBoard(members, events, previous = {}, now = new Date()) {
  const month = monthKey.format(now);
  const totals = new Map();
  for (const event of events) {
    if (!event.voided && monthKey.format(new Date(event.createdAt)) === month) {
      totals.set(event.memberId, (totals.get(event.memberId) || 0) + event.points);
    }
  }
  const rows = members.map(member => ({
    id: String(member.discord_user_id),
    name: clean(member.display_name || member.username),
    call: clean(member.callsign, 20),
    points: totals.get(String(member.discord_user_id)) || 0
  })).sort((a, b) => b.points - a.points || a.id.localeCompare(b.id));
  const ranks = Object.create(null);
  const lines = rows.map((row, index) => {
    const rank = index + 1;
    ranks[row.id] = rank;
    const before = previous.month === month ? previous.ranks?.[row.id] : undefined;
    const delta = Number.isInteger(before) ? before - rank : 0;
    return `**${rank}.** ${row.name} · ${row.call} · **${row.points}**${delta ? " · " + (delta > 0 ? "↑" : "↓") + Math.abs(delta) : ""}`;
  });
  const first = {
    title: "🏆 ترتيب نقاط الشريف",
    color: 0xef334e,
    description: `🔴 تحديث مباشر • ${month} • ${rows.length} عسكري`,
    fields: rows.slice(0, 3).map((r, i) => ({
      name: ["🥇", "🥈", "🥉"][i] + " " + r.name,
      value: `${r.call} · **${r.points} نقطة**`, inline: true
    })),
    footer: {text: "آخر مزامنة ناجحة • تُعرض الأوقات حسب إعدادات Discord"},
    timestamp: now.toISOString()
  };
  const podium = rows.slice(0, 3).map((r,i) =>
    ["🥇","🥈","🥉"][i] + " **" + r.name + "**  ·  " + r.call + "  ·  **" + r.points + " نقطة**"
  ).join("\n\n");
  first.description += "\n\n━━━━━━━━━━━━━━━━━━━━━━━━\n" + podium +
    "\n━━━━━━━━━━━━━━━━━━━━━━━━\n**📋 باقي الترتيب**\n\n" + (lines.slice(3).join("\n") || "لا يوجد أفراد آخرون.");
  delete first.fields;
  const pages = [first];
  if (first.description.length > 4000) {
    first.description = first.description.slice(0, 4000);
    for (let offset = 3; offset < lines.length; offset += 20) {
      pages.push({title:"باقي الترتيب",color:first.color,description:lines.slice(offset, offset + 20).join("\n")});
    }
  }
  return {month, ranks, pages};
}

const target = Object.freeze({
  guildId: "1561480198325543052",
  channelId: "1578994009047695440"
});

async function syncPointsBoard({discord, members, events, previous, saveProgress, now}) {
  const channel = await discord("/channels/" + target.channelId);
  if (channel.guild_id !== target.guildId || channel.type !== 0) {
    throw new Error("Unexpected live points channel");
  }
  const state = previous?.channelId === target.channelId ? previous : {};
  const board = buildPointsBoard(members, events, state, now);
  const messages = [...(state.messages || [])];
  const route = "/channels/" + target.channelId + "/messages";
  for (const [index, embed] of board.pages.entries()) {
    let id = messages[index];
    const payload = {embeds: [embed], allowed_mentions: {parse: []}};
    if (id) {
      try {
        await discord(route + "/" + id, {method: "PATCH", body: JSON.stringify(payload)});
        continue;
      } catch (error) {
        if (error.status !== 404 || String(error.code) !== "10008") throw error;
        id = null;
      }
    }
    const message = await discord(route, {method: "POST", body: JSON.stringify(payload)});
    messages[index] = message.id;
    await saveProgress({...state, channelId: target.channelId, messages: [...messages]});
  }
  for (let index = board.pages.length; index < messages.length; index++) {
    await discord(route + "/" + messages[index], {method: "PATCH", body: JSON.stringify({
      content: "اكتمل عرض الترتيب في الرسائل أعلاه.", embeds: [], allowed_mentions: {parse: []}
    })});
  }
  await saveProgress({channelId: target.channelId, month: board.month, ranks: board.ranks, messages});
}

export {buildPointsBoard, syncPointsBoard, target};
