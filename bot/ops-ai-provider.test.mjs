import test from "node:test";
import assert from "node:assert/strict";
import { generateOpsAiReply } from "./ops-ai-provider.mjs";

test("saved admin persona follows the conversation style and identifies the current member", async () => {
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
      user: { id: "123456789012345678", displayName: "Yassin" },
      settings: { model: "gemini-test", systemPrompt: "اسمك حنفي. لو سألك العضو عن اسمك قل حنفي.", siteUrl: "https://example.org/portal" }
    });
    assert.equal(answer, "يا عم قول اللي عندك 😂");
    const instructions = request.messages[0].content;
    assert.ok(instructions.indexOf("في الدردشة العادية") < instructions.indexOf("اسمك حنفي"));
    assert.match(instructions, /Discord ID: 123456789012345678/);
    assert.match(instructions, /https:\/\/example\.org\/portal/);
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
