import test from "node:test";
import assert from "node:assert/strict";
import { PermissionFlagsBits } from "discord.js";
import { parseDiscordModerationRequest, prepareDiscordModeration, executeDiscordModeration } from "./ops-ai-moderation.mjs";

const actorId = "111111111111111111";
const targetId = "222222222222222222";

test("moderation recognizes direct commands but not capability questions", () => {
  assert.deepEqual(parseDiscordModerationRequest(`احظر <@${targetId}>`), { action: "ban", targetId });
  assert.deepEqual(parseDiscordModerationRequest(`ادي <@${targetId}> ميوت`), { action: "timeout", targetId });
  assert.equal(parseDiscordModerationRequest("هل تقدر تحظر عضو؟"), null);
  assert.equal(parseDiscordModerationRequest("ما تحظرش أي حد"), null);
});

test("moderation refuses an uncertain target and owner", async () => {
  const interaction = { user: { id: actorId }, guild: { ownerId: targetId } };
  await assert.rejects(prepareDiscordModeration(interaction, { action: "ban", targetId: null }), /منشن العضو/);
  await assert.rejects(prepareDiscordModeration(interaction, { action: "ban", targetId }), /مالك السيرفر/);
});

test("confirmed timeout applies five minutes only after permissions and target are rechecked", async () => {
  const calls = [];
  const member = {
    id: targetId, displayName: "Target", user: { username: "target" },
    moderatable: true, bannable: true,
    timeout: async (duration, reason) => { calls.push({ duration, reason }); }
  };
  const interaction = {
    user: { id: actorId },
    guild: {
      ownerId: "333333333333333333",
      members: {
        me: { permissions: { has: flag => flag === PermissionFlagsBits.ModerateMembers } },
        fetch: async id => id === targetId ? member : null
      }
    }
  };
  const draft = await prepareDiscordModeration(interaction, { action: "timeout", targetId });
  assert.equal(calls.length, 0);
  await executeDiscordModeration(interaction, draft);
  assert.equal(calls[0].duration, 300000);
  assert.match(calls[0].reason, new RegExp(actorId));
});
