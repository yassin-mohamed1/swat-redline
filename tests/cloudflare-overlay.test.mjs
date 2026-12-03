import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { readFile } from "node:fs/promises";

const read = async path => (await readFile(new URL(path, import.meta.url), "utf8")).replace(/\r\n/g, "\n");

test("Cloudflare overlay routes tracked admin and notification APIs while preserving portal routes", async () => {
  const overlay = await read("../cloudflare/worker-overlay.js");
  assert.match(overlay, /import legacy from "\.\/legacy\.js"/);
  assert.match(overlay, /import adminMembers from "\.\.\/api\/admin\/members\.js"/);
  assert.match(overlay, /import auditLog from "\.\.\/api\/audit\/log\.js"/);
  assert.match(overlay, /import notificationsSend from "\.\.\/api\/notifications\/send\.js"/);
  assert.match(overlay, /url\.pathname==="\/api\/admin\/members"/);
  assert.match(overlay, /url\.pathname==="\/api\/audit\/log"/);
  assert.match(overlay, /url\.pathname==="\/api\/notifications\/send"/);
  assert.match(overlay, /await auditLog\(req,nodeResponse\.response\)/);
  assert.match(overlay, /await notificationsSend\(req,nodeResponse\.response\)/);
  assert.match(overlay, /body:\["GET","HEAD"\]\.includes\(request\.method\.toUpperCase\(\)\)\?undefined:await request\.text\(\)/);
  assert.match(overlay, /legacy\.fetch\(request,env,ctx\)/);
  assert.match(overlay, /ASSIGNMENT_PAGE/);
  assert.match(overlay, /Keep the original portal assignment controller from the ASSETS page/);
  assert.doesNotMatch(overlay, /ASSIGNMENT_SCRIPT|window\\.renderAssignments=/);
  assert.match(overlay, /page-assignments/);
  assert.match(overlay, /page-warnings/);
  assert.doesNotMatch(overlay, /vercel\.app|VERCEL_PROJECT_PRODUCTION_URL/i);
});

test("saved-message picker overlay defers hidden channel and mention options", async () => {
  const overlay = await read("../cloudflare/worker-overlay.js");
  const start = overlay.indexOf("function patchSavedMessagePickerHtml(html) {");
  const end = overlay.indexOf("\nfunction patchPortalRuntimePerformanceHtml", start);
  assert.ok(start >= 0 && end > start, "missing saved-message picker source transform");
  const patchHtml = vm.runInNewContext("(" + overlay.slice(start, end) + ")", { console: { warn() {} } });
  const source = [
    "function renderDiscordMentionPicker(messageId,restoreFocus=false){",
    " if(toggle)toggle.textContent=selected.length?'المنشنات المختارة ('+selected.length+')':'اختيار المنشنات';",
    " const query=String(discordMentionSearchQuery[messageId]||'').trim().toLowerCase();",
    "for(const item of discordSavedMessages)renderDiscordMentionPicker(item.id);",
    "renderDiscordMentionPicker(item.id);",
    "function renderDiscordChannelPicker(messageId,restoreFocus=false){",
    " if(toggle)toggle.textContent=selected.length?'القنوات المحددة ('+selected.length+')':'اختيار قنوات الإرسال';",
    " const query=String(discordChannelSearchQuery[messageId]||'').trim().toLowerCase();",
    "renderDiscordChannelPicker(item.id);"
  ].join("\n");

  const patched = patchHtml(source);
  assert.ok(patched.includes("function renderDiscordMentionPicker(messageId,restoreFocus=false,renderOptions=true){"));
  assert.ok(patched.includes("function renderDiscordChannelPicker(messageId,restoreFocus=false,renderOptions=true){"));
  assert.ok(patched.includes("if(!renderOptions){dropdown.innerHTML='';dropdown.hidden=true;return;}"));
  assert.equal(patched.split("renderDiscordMentionPicker(item.id,false,false);").length - 1, 2);
  assert.equal(patched.split("renderDiscordChannelPicker(item.id,false,false);").length - 1, 1);
  assert.equal(patchHtml(patched), patched, "transform must be idempotent");
});

test("live portal overlay syncs bindings and avoids hidden audit and message-list work", async () => {
  const overlay = await read("../cloudflare/worker-overlay.js");
  const start = overlay.indexOf("function patchPortalRuntimePerformanceHtml(html) {");
  const end = overlay.indexOf("\nfunction patchAuditRefreshHtml", start);
  assert.ok(start >= 0 && end > start, "missing live portal refresh transform");
  assert.match(overlay, /function syncProcessEnvironment\(bindings\)/);
  assert.match(overlay, /syncProcessEnvironment\(env\);/);

  const patchHtml = vm.runInNewContext("(" + overlay.slice(start, end) + ")", { console: { warn() {} } });
  const source = [
    "function jsArg(value){return esc(JSON.stringify(String(value??'')))}",
    "function log(type,detail,ref='—'){",
    "  renderAudit();renderActivity();",
    "async function loadAuditLog(){",
    "  renderAudit();renderActivity();",
    "if(page==='audit'&&currentCanAdmin)renderAudit();",
    "setInterval(()=>{pullSharedState(false);if(currentCanAdmin)loadAuditLog();},15000);",
    "async function loadDiscordSavedMessages(){",
    " if(!currentCanManageWarnings||discordSavedMessagesBusy)return;",
    " discordSavedMessagesBusy=true;",
    " setDiscordMessagesStatus('جارٍ تحميل الرسائل المحفوظة...');",
    " try{",
    "  const response=await fetch(discordMessagesApiUrl('list'),{credentials:'same-origin',cache:'no-store'});",
    "  const data=await response.json().catch(()=>({}));",
    "  if(!response.ok)throw new Error(data.error||'تعذّر تحميل الرسائل.');",
    "  discordSavedMessages=Array.isArray(data.messages)?data.messages:[];",
    "  renderDiscordSavedMessages();",
    "  if(!discordDmRecipientsState.loaded)await loadDiscordDmRecipients();",
    "  setDiscordMessagesStatus('');",
    " }catch(error){",
    "  setDiscordMessagesStatus(error.message||'تعذّر تحميل الرسائل.',true);",
    "  const list=document.getElementById('discordSavedMessageList');",
    "  if(list)list.innerHTML='<div class=\"empty\">تعذّر تحميل الرسائل المحفوظة.</div>';",
    " }finally{discordSavedMessagesBusy=false;}",
    "}"
  ].join("\n");

  const patched = patchHtml(source);
  assert.match(patched, /if\(isPortalPageActive\('audit'\)\)renderAudit\(\);/);
  assert.match(patched, /if\(isPortalPageActive\('dashboard'\)\)renderActivity\(\);/);
  assert.match(patched, /discordSavedMessagesReloadQueued=true/);
  assert.match(patched, /\}while\(discordSavedMessagesReloadQueued\)/);
  assert.equal(patchHtml(patched), patched, "the live portal patch must be idempotent");
});

test("live portal overlay serializes audit refreshes and retries one queued refresh", async () => {
  const overlay = await read("../cloudflare/worker-overlay.js");
  const start = overlay.indexOf("function patchAuditRefreshHtml(html) {");
  const end = overlay.indexOf("\nfunction patchPortalStartupHtml", start);
  assert.ok(start >= 0 && end > start, "missing audit refresh transform");
  const patchHtml = vm.runInNewContext("(" + overlay.slice(start, end) + ")", { console: { warn() {} } });
  const source = [
    "let discordSavedMessagesLoadPromise=null;",
    "let discordSavedMessagesReloadQueued=false;",
    "async function loadAuditLog(){",
    "  try{await fetch('/api/audit/log');}catch(error){console.warn(error)}",
    "}function fmtTime(t){return t;}"
  ].join("\n");

  const patched = patchHtml(source);
  assert.match(patched, /let auditLoadPromise=null;/);
  assert.match(patched, /if\(auditLoadPromise\)\{auditReloadQueued=true;return auditLoadPromise;\}/);
  assert.match(patched, /auditLoadPromise=\(async\(\)=>\{/);
  assert.match(patched, /void loadAuditLog\(\);/);
  assert.equal(patchHtml(patched), patched, "audit refresh transform must be idempotent");
});

test("live portal renders before settings and defers startup preloads", async () => {
  const overlay = await read("../cloudflare/worker-overlay.js");
  const start = overlay.indexOf("function patchPortalStartupHtml(html) {");
  const end = overlay.indexOf("\nasync function fetchUpdatedIndex", start);
  assert.ok(start >= 0 && end > start, "missing startup HTML transform");
  const patchHtml = vm.runInNewContext("(" + overlay.slice(start, end) + ")", { console: { warn() {} } });
  const source = [
    "    if(currentCanAdmin)await loadAuditLog();",
    "    loadSiteSettings();",
    "    renderAll();"
  ].join("\n");

  const patched = patchHtml(source);
  assert.match(patched, /if\(currentCanAdmin\)void loadAuditLog\(\);/);
  assert.match(patched, /void loadSiteSettings\(\);[\s\S]*?try\{renderAll\(\);/);
  assert.match(patched, /requestIdleCallback\(run,\{timeout:2000\}\)/);
  assert.match(patched, /redline-startup-runtime-ready/);
  assert.doesNotMatch(patched, /await (?:loadAuditLog|loadSiteSettings|window\.preloadPortalStartupData)/);
  assert.equal(patchHtml(patched), patched, "startup transform must be idempotent");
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


test("live assignment overlay serves the unified SWAT UNITS banner editor inside the member modal", async () => {
  const overlay = await read("../cloudflare/worker-overlay.js");
  const html = await read("../index.html");
  const marker = "const ASSIGNMENT_PAGE = ";
  const pageStart = overlay.indexOf(marker) + marker.length;
  const helperStart = overlay.indexOf("function toNodeHeaders", pageStart);
  const pageEnd = overlay.lastIndexOf('"', helperStart);
  assert.ok(pageStart > marker.length && helperStart > pageStart && pageEnd > pageStart);
  const page = JSON.parse(overlay.slice(pageStart, pageEnd + 1));
  const sectionStart = html.indexOf('<section class="page" id="page-assignments">');
  const sectionEnd = html.indexOf('<section class="page" id="page-warnings">', sectionStart);
  assert.ok(sectionStart >= 0 && sectionEnd > sectionStart);
  const expectedPage = html.slice(sectionStart, sectionEnd)
    .replace(/\n  <button class="btn primary" id="openRedlineCardManagerButton"[\s\S]*?<\/button>/, "");
  assert.equal(page, expectedPage, "Worker overlay must match the live assignment section while omitting the retired add-member shortcut");
  for (const element of [
    "redlineDepartmentTabs","redlineDepartmentWorkspace",
    "unitCardOrderPanel","unitCardOrderRows",
    "swatUnitBannerEditorPanel","swatUnitBannerEditorContent",
    "assignmentRows","assignmentRankOptions",
    "assignmentCityRank","assignmentCallsignSelect","assignmentModal","assignmentRoleCards"
  ]) {
    assert.ok(page.includes(element), "missing SWAT UNITS portal element " + element);
  }
  assert.doesNotMatch(page, /redlineCardEditorPanel|redlineUnitCardCanvas|redlineCardTemplateFile|redlineCardControls/);
  for (const department of ["swat","sheriff","fbi","discord"]) {
    assert.ok(page.includes('data-dept="' + department + '"'), "missing " + department + " tab");
  }
  assert.ok(overlay.includes('const nodeIds=["redlineDepartmentTabs","redlineDepartmentNotice","redlineDepartmentWorkspace"];'));
  assert.ok(overlay.includes('window.loadSwatUnitBannerEditor==="function")window.loadSwatUnitBannerEditor();'));
  assert.ok(html.includes("async function loadSwatUnitBannerEditor()"));
  assert.ok(html.includes('id="swatUnitBannerCanvas"'));
  assert.ok(html.includes('id="swatUnitBannerMember"'));
  assert.ok(html.includes('id="swatUnitBannerTemplateFile"'));
  assert.ok(html.includes('id="swatUnitBannerPublishButton"'));
  assert.ok(html.includes("async function publishSwatUnitBannerMember()"));
  assert.ok(html.includes("function openRedlineCardManager()"));
  assert.ok(html.includes("loadSwatUnitBannerEditor();"));
  assert.ok(html.includes("async function loadDepartmentData()"));
  assert.ok(html.includes("await window.loadDepartmentData();"));
  assert.ok(html.includes("window.loadDepartmentData=loadDepartmentData;"));
  assert.ok(html.includes("function renderAssignmentRows()"));
  assert.ok(html.includes("function openAssignmentModal("));
  assert.ok(html.includes("async function submitStaffAssignment("));
  assert.ok(html.includes("async function addNextCallsign()"));
});
test("single triple-card publishing targets the same Discord channel as SWAT UNITS bulk cards", async () => {
  const api = await read("../api/admin/members.js");
  const unitChannel = api.match(/const UNIT_CARDS_CHANNEL_ID = "([0-9]+)"/);
  const identityChannel = api.match(/const MEMBER_IDENTITIES_CHANNEL_ID = "([0-9]+)"/);
  assert.ok(unitChannel && identityChannel);
  assert.equal(identityChannel[1], unitChannel[1]);
  const singleStart=api.indexOf("async function handlePublishDepartmentCard(");
  const singleEnd=api.indexOf("async function handleSaveDepartmentCardTemplate(",singleStart);
  assert.ok(singleStart>=0&&singleEnd>singleStart);
  const single=api.slice(singleStart,singleEnd);
  assert.match(single,/\/channels\/\"\+MEMBER_IDENTITIES_CHANNEL_ID\+\"\/messages/);
  assert.match(single,/staff_department_assignments/);
  assert.match(single,/method:"PATCH"/);
  assert.match(single,/method:"POST"/);
});

test("the appended assignments controller is valid JavaScript", async () => {
  const html=await read("../index.html");
  const scripts=[...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)]
    .map(match=>match[1].trim()).filter(Boolean);
  assert.ok(scripts.length>0);
  for(let i=0;i<scripts.length;i++) {
    try { new vm.Script(scripts[i],{filename:"index-inline-"+i+".js"}); }
    catch(error) { throw new Error("Inline script "+i+" is invalid: "+error.message); }
  }
});

test("department sync preserves any role still used by another sector or Discord administration", async () => {
  const api=await read("../api/admin/members.js");
  const start=api.indexOf("async function handleSaveDepartmentAssignment(");
  const end=api.indexOf("async function handleDepartmentCityRank(",start);
  const sector=api.slice(start,end);
  assert.match(sector,/otherDepartmentsResponse/);
  assert.match(sector,/adminAssignmentResponse/);
  assert.match(sector,/retainedRoleIds/);
  assert.match(sector,/removablePreviousRoleIds/);
  const adminStart=api.indexOf("async function handleSaveAdminRoles(");
  const cardStart=api.indexOf("async function handlePublishDepartmentCard(",adminStart);
  const admin=api.slice(adminStart,cardStart);
  assert.match(admin,/retainedDepartmentRoleIds/);
  assert.match(admin,/removablePreviousAdminRoleIds/);
});

test("database migration grants only the service role access to department tables", async () => {
  const sql=await read("../supabase/migrations/20261202043000_grant_service_role_access_for_department_tables.sql");
  for(const table of ["staff_department_assignments","staff_department_callsigns","staff_department_call_settings","staff_department_city_ranks","staff_admin_role_assignments"]) assert.ok(sql.includes(table));
  assert.match(sql,/to service_role/);
  assert.match(sql,/grant select,insert,update,delete/i);
  assert.doesNotMatch(sql,/to anon|to authenticated/i);
});

test("Worker overlay provides the unified SWAT banner controller and bulk publishing without deleting the room", async () => {
  const overlay = await read("../cloudflare/worker-overlay.js");
  assert.match(overlay, /const SWAT_UNIT_BANNER_RUNTIME_PATCH =/);
  assert.ok(overlay.includes("SWAT_UNIT_BANNER_RUNTIME_PATCH"), "the banner runtime must be defined and injected");
  const runtimeMarker = "const SWAT_UNIT_BANNER_RUNTIME_PATCH = ";
  const runtimeStart = overlay.indexOf(runtimeMarker);
  const runtimeEnd = overlay.indexOf(";\n\nconst CITY_RANK_RUNTIME_PATCH =", runtimeStart);
  assert.ok(runtimeStart >= 0 && runtimeEnd > runtimeStart, "the banner runtime must be embedded as a valid string");
  const runtimeLiteral = overlay.slice(runtimeStart + runtimeMarker.length, runtimeEnd);
  const runtimeHtml = JSON.parse(runtimeLiteral);
  const scripts = [...runtimeHtml.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)].map(match=>match[1].trim()).filter(Boolean);
  assert.ok(scripts.length > 0);
  for (let index=0; index<scripts.length; index++) {
    try { new vm.Script(scripts[index], {filename:"swat-banner-runtime-"+index+".js"}); }
    catch(error) { throw new Error("SWAT banner runtime script is invalid: "+error.message); }
  }
  assert.match(runtimeHtml, /publishSwatUnitBannerAll/);
  assert.match(runtimeHtml, /publish_department_member_card/);
  assert.match(runtimeHtml, /swatUnitBannerPublishAllButton/);
  assert.match(runtimeHtml, /لن يتم مسح رسائل الروم/);
  assert.match(overlay, /serving the original portal page/);
});

test("Discord Roles list shows every server role without changing department role pickers", async () => {
  const api = await read("../api/admin/members.js");
  const html = await read("../index.html");
  const overlay = await read("../cloudflare/worker-overlay.js");

  assert.match(api, /discordRoles:\s*allRoles/);
  assert.match(html, /<h3>رولات الديسكورد<\/h3>/);
  assert.match(html, /discordRoles:\s*result\.discordRoles\|\|\[\]/);
  assert.match(html, /const roles=Array\.isArray\(assignmentData\.discordRoles\)/);
  assert.match(html, /roles\.map\(role=>/);
  assert.match(html, /البوت يستطيع تعيينها/);
  assert.match(html, /البوت لا يستطيع تعيينها/);
  assert.match(html, /function renderAssignmentRolePicker\(selectedIds=\[\]\)[\s\S]*?assignmentData\.roles\.map\(role=>/);
  assert.match(overlay, /رولات الديسكورد/);
  assert.match(overlay, /discordRoles:result\.discordRoles\|\|\[\]/);
  assert.match(overlay, /const discordRolesRenderer=String\.raw/);
});

test("leave and resignation navigation shows two choices and opens separate subpages", async () => {
  const html = await read("../index.html");
  const overlay = await read("../cloudflare/worker-overlay.js");

  for (const item of [
    'id="leaveHubHome"',
    'id="leaveHubLeaves"',
    'id="leaveHubResignations"',
    'id="leaveNewRequestButton"',
    'id="resignationNewRequestButton"',
    'id="resignationAdminPanel"',
    'id="resignationCardPreviewModal"',
    'id="attendanceLeaveModalBack"',
    'id="attendanceLeaveReviewModalBack"',
    'id="attendanceLeaveCutModalBack"',
    'submit_resignation_request',
    'review_resignation_request',
    'publish_resignation_card'
  ]) {
    assert.ok(html.includes(item), "missing leave/resignation hub item: " + item);
  }

  const hubStart = html.indexOf('id="leaveHubHome"');
  const hubEnd = html.indexOf("</div>", html.indexOf("</div>", hubStart) + 6);
  const hubHtml = html.slice(hubStart, html.indexOf('id="leaveHubLeaves"', hubStart));
  assert.equal((hubHtml.match(/<button\b/g) || []).length, 2, "hub must show exactly two choices");

  assert.ok(html.includes('onclick="returnLeaveHubHome()"'), "subpages need a back action");
  assert.ok(html.includes('onclick="toggleLeaveRequestForm()"'), "leave page needs its own new-request action");
  assert.ok(html.includes('onclick="toggleResignationRequestForm()"'), "resignation page needs its own new-request action");

  assert.match(overlay, /const RESIGNATION_PAGE_HTML =/);
  assert.match(overlay, /const RESIGNATION_RUNTIME_PATCH =/);
  assert.match(overlay, /leaveHubHome/);
  assert.match(overlay, /leaveHubResignations/);

  const runtimeOpen = '<script id="resignationRestoreRuntime">';
  const runtimeStart = html.indexOf(runtimeOpen);
  const runtimeEnd = html.indexOf("</script>", runtimeStart);
  assert.ok(runtimeStart >= 0 && runtimeEnd > runtimeStart, "missing resignation runtime script");
  new vm.Script(html.slice(runtimeStart + runtimeOpen.length, runtimeEnd), { filename: "resignation-restore-runtime.js" });
  assert.ok(html.includes('id="resignationCardDesignerButton"'), "manager needs the resignation card edit button");
  assert.ok(html.includes('id="resignationCardDesignerModal"'), "the resignation design editor must be present");
  assert.ok(overlay.includes("function openResignationCardDesigner"), "the resignation designer controller must be injected");
  assert.ok(overlay.includes("function drawResignationCardLayers"), "preview and designer must share the card layer renderer");
  assert.ok(overlay.includes("const left=Number(photo.x??379),top=Number(photo.y??439);"), "photo X/Y must represent the top-left placement, not its centre");
  assert.ok(overlay.includes("if(template)ctx.drawImage(template,0,0,width,height);"), "the template frame must render over the member photo");
  assert.ok(overlay.includes("publishApprovedResignationCardPortal"), "approved cards need a direct publishing handler");
  assert.ok(overlay.includes("root.addEventListener(\"click\",event=>") || overlay.includes("root.addEventListener(\\\"click\\\",event=>"), "resignation publish buttons must use delegated click handling");
  assert.ok(overlay.includes("data-publish-resignation-id"), "approved resignation action must expose its request ID as data");
  assert.ok(!overlay.includes("onclick=\\\"publishApprovedResignationCardPortal"), "resignation card sending must not rely on fragile inline onclick quoting");
  assert.ok(overlay.includes("function encodeResignationCardForDiscord"), "the published card must be compressed adaptively before sending");
  assert.ok(overlay.includes("const scales=[1,.85,.72,.62,.52]"), "oversized cards must be downscaled without changing composition");
  assert.ok(overlay.includes("maxBytes=620000"), "image data must stay safely under the server upload limit");
  assert.ok(overlay.includes('جارٍ ضغط صورة البطاقة لتناسب حدود Discord'), "the UI should show the compression stage before posting");
  assert.ok(overlay.includes("function publishApprovedResignationCardPortal(id,button)"));
  const runtimeMarker = "const RESIGNATION_RUNTIME_PATCH = ";
  const runtimeMarkerStart = overlay.indexOf(runtimeMarker);
  assert.ok(runtimeMarkerStart >= 0, "missing live resignation runtime patch");
  const runtimeLiteralStart = runtimeMarkerStart + runtimeMarker.length;
  assert.equal(overlay[runtimeLiteralStart], '"', "resignation runtime must be a quoted source string");
  let runtimeLiteralEnd = runtimeLiteralStart + 1;
  for (; runtimeLiteralEnd < overlay.length; runtimeLiteralEnd++) {
    if (overlay[runtimeLiteralEnd] !== '"') continue;
    let slashCount = 0;
    for (let cursor = runtimeLiteralEnd - 1; cursor >= runtimeLiteralStart && overlay[cursor] === "\\"; cursor--) slashCount++;
    if (slashCount % 2 === 0) break;
  }
  assert.ok(runtimeLiteralEnd < overlay.length, "unterminated resignation runtime source string");
  const runtimeCode = JSON.parse(overlay.slice(runtimeLiteralStart, runtimeLiteralEnd + 1));
  const publisherStart = runtimeCode.indexOf("async function publishApprovedResignationCardPortal");
  const previewStart = runtimeCode.indexOf("async function previewResignationCardPortal", publisherStart);
  assert.ok(publisherStart >= 0 && previewStart > publisherStart, "missing direct resignation card publisher");
  const publisherCode = runtimeCode.slice(publisherStart, previewStart);
  const previewCode = runtimeCode.slice(previewStart);
  assert.ok(publisherCode.includes('requestJson("/api/notifications/send"'), "resignation card action must be sent to the notifications endpoint");
  assert.ok(publisherCode.includes('action:"publish_resignation_card"'), "resignation card request must carry the direct-publish action");
  assert.ok(!publisherCode.includes('postAction("publish_resignation_card"'), "resignation card action must not be sent to the warnings endpoint");
  assert.ok(previewCode.includes('requestJson("/api/notifications/send"'), "legacy preview must also use the notifications endpoint");
  assert.ok(!previewCode.includes('postAction("publish_resignation_card"'), "legacy preview must not route the card action through warnings");
  assert.ok(overlay.includes("إرسال بطاقة الاستقالة إلى Discord"));
  assert.ok(!overlay.includes('onclick=\\"previewResignationCardPortal'), "approved card action must not open the preview dialog");
  assert.ok(overlay.includes("resignationCardDesign:designerState.design"), "the editor must save only the resignation-specific design key");
});
