import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = path => readFile(new URL(path, import.meta.url), "utf8");

test("Cloudflare overlay replaces only the assignments API and root assignment interface", async () => {
  const overlay = await read("../cloudflare/worker-overlay.js");
  assert.match(overlay, /import legacy from "\.\/legacy\.js"/);
  assert.match(overlay, /import adminMembers from "\.\.\/api\/admin\/members\.js"/);
  assert.match(overlay, /url\.pathname==="\/api\/admin\/members"/);
  assert.match(overlay, /legacy\.fetch\(request,env,ctx\)/);
  assert.match(overlay, /ASSIGNMENT_PAGE/);
  assert.match(overlay, /ASSIGNMENT_SCRIPT/);
  assert.match(overlay, /page-assignments/);
  assert.match(overlay, /page-warnings/);
  assert.doesNotMatch(overlay, /vercel\.app|VERCEL_PROJECT_PRODUCTION_URL/i);
});

test("appointment notification button opens the Cloudflare production portal", async () => {
  const api = await read("../api/admin/members.js");
  const start = api.indexOf("function assignmentPortalComponents()");
  const end = api.indexOf("\nfunction assignmentEmbed(", start);
  assert.ok(start >= 0 && end > start);
  const helper = api.slice(start, end);
  assert.match(helper, /https:\/\/swat-redline\.swat-redline\.workers\.dev/);
  assert.doesNotMatch(helper, /VERCEL|vercel\.app/i);
});

test("card editor binds slider movement to the selected field and blocks a reserved callsign", async () => {
  const html = await read("../index.html");
  assert.match(html, /data-field=/);
  assert.ok(html.includes(String.raw`redlineChangeCardField(\''+item+'\',this.value)`));

  assert.ok(html.includes(String.raw`redlineChangeCardField(\''+item+'\',this.value)`));
  assert.match(html, /disabled:\s*Boolean\(c\.used_by&&c\.used_by!==state\.selectedId\)/);
  assert.match(html, /if\(!state\.templateImage\)/);
});

test("Cloudflare card-template upload matches the existing public site-media bucket limits", async () => {
  const api = await read("../api/admin/members.js");
  const templateStart = api.indexOf("async function handleSaveDepartmentCardTemplate(");
  const templateEnd = api.indexOf("\nasync function handleSaveDepartmentCardDesign(", templateStart);
  assert.ok(templateStart >= 0 && templateEnd > templateStart);
  const handler = api.slice(templateStart, templateEnd);
  assert.match(handler, /site-media/);
  assert.match(handler, /1\.9\*1024\*1024/);
  assert.match(handler, /unitCardDepartmentTemplateUrl/);
  assert.match(handler, /png\|webp/);
});
