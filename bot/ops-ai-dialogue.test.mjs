import test from "node:test";
import assert from "node:assert/strict";
import { buildOpsAiReplyDialogue } from "./ops-ai-dialogue.mjs";

const channelId = "1579041553656057928";
const botId = "111111111111111111";
const dxId = "222222222222222222";
const yassinId = "333333333333333333";

test("a second person replying to the bot inherits the dialogue with distinct speakers", async () => {
  const prior = new Map([
    ["101", { id: "101", channelId, author: { id: dxId, username: "Dx" }, content: `<@${botId}> أنا القائد`, reference: null }],
    ["102", { id: "102", channelId, author: { id: botId, username: "OPS AI" }, content: "تمام يا قائد", reference: { messageId: "101" } }]
  ]);
  const message = {
    channelId, author: { id: yassinId, username: "Yassin" },
    content: "لا، اللي كنت بتكلمه هو القائد", reference: { messageId: "102" },
    channel: { messages: { fetch: async id => prior.get(id) } }
  };
  const dialogue = await buildOpsAiReplyDialogue(message, botId);
  assert.equal(dialogue.replyTargetIsBot, true);
  assert.equal(dialogue.messages.length, 3);
  assert.match(dialogue.messages[0].content, new RegExp(`Dx.*${dxId}`));
  assert.match(dialogue.messages[2].content, new RegExp(`Yassin.*${yassinId}`));
  assert.equal(dialogue.messages[1].role, "assistant");
  assert.match(dialogue.messages[2].content, /اللي كنت بتكلمه هو القائد/);
});

test("a reply to another member does not masquerade as a bot reply", async () => {
  const message = {
    channelId, author: { id: yassinId, username: "Yassin" }, content: "تكملة القصة",
    reference: { messageId: "101" }, channel: { messages: { fetch: async () => ({ channelId, author: { id: dxId, username: "Dx" }, content: "القصة بدأت هنا" }) } }
  };
  const dialogue = await buildOpsAiReplyDialogue(message, botId);
  assert.equal(dialogue.replyTargetIsBot, false);
  assert.match(dialogue.messages[0].content, /Dx/);
});
