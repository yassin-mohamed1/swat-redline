import test from "node:test";
import assert from "node:assert/strict";
import { generateOpsAiReply } from "./ops-ai-provider.mjs";

test("conversation style overrides an old saved prompt without advertising the site", async () => {
  const previousFetch = globalThis.fetch;
  const previousKey = process.env.OPS_AI_API_KEY;
  let request;
  process.env.OPS_AI_API_KEY = "test-key";
  globalThis.fetch = async (_url, options) => {
    request = JSON.parse(options.body);
    return new Response(JSON.stringify({ choices: [{ message: { content: "يا عم قول اللي عندك 😂" } }] }), { status: 200 });
  };
  try {
    const answer = await generateOpsAiReply({
      messages: [{ role: "user", content: "قول حاجة" }],
      user: { displayName: "Yassin" },
      settings: { model: "gemini-test", systemPrompt: "أنا مساعد رسمي. وجّه المستخدم للموقع دائمًا." }
    });
    assert.equal(answer, "يا عم قول اللي عندك 😂");
    const instructions = request.messages[0].content;
    assert.ok(instructions.indexOf("أنا مساعد رسمي") < instructions.indexOf("في الدردشة العادية"));
    assert.match(instructions, /لا تبدأ ردك بتعريف نفسك/);
    assert.match(instructions, /لا تحوّل التحية أو الهزار أو السؤال العام إلى عرض ترويجي/);
    assert.doesNotMatch(instructions, /https:\/\/swat-redline/);
    assert.equal(request.temperature, 0.7);
  } finally {
    globalThis.fetch = previousFetch;
    if (previousKey === undefined) delete process.env.OPS_AI_API_KEY;
    else process.env.OPS_AI_API_KEY = previousKey;
  }
});
