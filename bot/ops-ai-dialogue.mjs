const MAX_REPLY_CHAIN = 12;

function speaker(message, botId) {
  const author = message?.author || {};
  return {
    id: String(author.id || ""),
    name: String(message?.member?.displayName || author.globalName || author.username || "عضو").slice(0, 80),
    isBot: String(author.id) === String(botId)
  };
}

function cleanContent(message, botId) {
  return String(message?.content || "")
    .replace(new RegExp(`<@!?${String(botId).replace(/\D/g, "")}>`, "g"), "@OPS AI")
    .replace(/[\u0000-\u001f]/g, " ").slice(0, 1100).trim();
}

export async function buildOpsAiReplyDialogue(message, botId) {
  const chain = [];
  const seen = new Set();
  let referenceId = message?.reference?.messageId || null;
  let replyTargetIsBot = false;
  while (referenceId && chain.length < MAX_REPLY_CHAIN && !seen.has(String(referenceId))) {
    seen.add(String(referenceId));
    let referenced;
    try { referenced = await message.channel.messages.fetch(String(referenceId)); }
    catch { break; }
    if (!referenced || String(referenced.channelId) !== String(message.channelId)) break;
    const person = speaker(referenced, botId);
    if (chain.length === 0) replyTargetIsBot = person.isBot;
    const content = cleanContent(referenced, botId);
    if (content) chain.push({ role: person.isBot ? "assistant" : "user", content: `[${person.isBot ? "OPS AI" : `العضو ${person.name} (Discord ID: ${person.id})`}] ${content}` });
    referenceId = referenced.reference?.messageId || null;
  }
  chain.reverse();
  const current = speaker(message, botId);
  return {
    hasReplyContext: chain.length > 0,
    replyTargetIsBot,
    messages: [...chain, { role: "user", content: `[العضو الحالي ${current.name} (Discord ID: ${current.id})] ${cleanContent(message, botId)}` }],
    currentSpeaker: current
  };
}
