import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = async path => (await readFile(new URL(path, import.meta.url), "utf8")).replace(/\r\n/g, "\n");

test("SWAT, Sheriff and FBI assignments have independent server-side scopes", async () => {
  const api = await read("../api/admin/members.js");
  const listStart = api.indexOf("async function listDepartmentAssignments(");
  const saveStart = api.indexOf("async function handleSaveDepartmentAssignment(");
  const cityStart = api.indexOf("async function handleDepartmentCityRank(");
  assert.ok(listStart >= 0 && saveStart > listStart && cityStart > saveStart);
  const list = api.slice(listStart, saveStart);
  const save = api.slice(saveStart, cityStart);

  for (const department of ["swat", "sheriff", "fbi"]) {
    assert.ok(api.includes(department), "missing " + department + " department");
    assert.ok(list.includes("staff_department_assignments"));
    assert.ok(list.includes("callsignsByDepartment"));
    assert.ok(list.includes("cityRanksByDepartment"));
  }
  assert.match(save, /department=eq/);
  assert.match(save, /previousRoleIds/);
  assert.match(save, /originalRoles/);
  assert.match(save, /nextRoles.add/);
  assert.match(save, /roles:desiredRoles/);
  assert.match(save, /roles:originalRoles/);
  assert.match(save, /on_conflict=discord_user_id,department/);
  assert.match(save, /CALLSIGN_ALREADY_ASSIGNED/);
  assert.match(save, /staff_department_callsigns/);
});

test("call-sign catalog and city-rank settings are scoped to their department", async () => {
  const api = await read("../api/admin/members.js");
  const callsignStart = api.indexOf("async function handleDepartmentCallsign(");
  const adminStart = api.indexOf("async function handleSaveAdminRoles(", callsignStart);
  assert.ok(callsignStart >= 0 && adminStart > callsignStart);
  const callsignHandler = api.slice(callsignStart, adminStart);
  const cityStart = api.indexOf("async function handleDepartmentCityRank(");
  const callsignSection = api.slice(cityStart, callsignStart);

  assert.match(callsignHandler, /staff_department_call_settings/);
  assert.match(callsignHandler, /staff_department_callsigns/);
  assert.match(callsignHandler, /prefix\+String\(nextNumber\)/);
  assert.match(callsignHandler, /department=eq\."/);
  assert.match(callsignSection, /add_department_city_rank/);
  assert.match(callsignSection, /delete_department_city_rank/);
  assert.match(callsignSection, /staff_department_city_ranks/);
  assert.match(callsignSection, /staff_department_assignments/);
});

test("Discord administrative roles remain separate from department role assignments", async () => {
  const api = await read("../api/admin/members.js");
  const start = api.indexOf("async function handleSaveAdminRoles(");
  const end = api.indexOf("async function handlePublishDepartmentCard(", start);
  assert.ok(start >= 0 && end > start);
  const handler = api.slice(start, end);
  assert.match(handler, /staff_admin_role_assignments/);
  assert.match(handler, /previousIds/);
  assert.match(handler, /roles:desired/);
  assert.match(handler, /roles:original/);
  assert.match(handler, /staff_department_assignments/);
  assert.match(handler, /retainedDepartmentRoleIds/);
  assert.match(handler, /staff_admin_role_assignments/);
  assert.doesNotMatch(handler, /staff_department_callsigns/);
  assert.doesNotMatch(handler, /staff_department_assignments[^\n]*method:/);
});

test("triple member cards require a sector appointment and use seven independently positioned fields", async () => {
  const api = await read("../api/admin/members.js");
  const html = await read("../index.html");
  const start = api.indexOf("async function handlePublishDepartmentCard(");
  const end = api.indexOf("async function handleSaveDepartmentCardTemplate(", start);
  assert.ok(start >= 0 && end > start);
  const publisher = api.slice(start, end);
  assert.match(publisher, /staff_department_assignments/);
  assert.match(publisher, /if\(!assignments\.length\)/);
  assert.match(publisher, /staff_member_identities/);
  assert.match(publisher, /method:"PATCH"/);
  assert.match(publisher, /method:"POST"/);

  for (const field of ["name", "swat_callsign", "swat_rank", "sheriff_callsign", "sheriff_rank", "fbi_callsign", "fbi_rank"]) {
    assert.ok(html.includes(field), "missing card field " + field);
  }
  assert.match(html, /لا شيء/);
  assert.match(html, /redlinePublishOneCard/);
  assert.match(html, /redlinePublishAllCards/);
  assert.match(html, /redlineChangeCardField/);
});

test("appointment panel exposes the four requested independent sections in the requested order", async () => {
  const html = await read("../index.html");
  const pageStart = html.indexOf('id="page-assignments"');
  const pageEnd = html.indexOf('id="page-warnings"', pageStart);
  const page = html.slice(pageStart, pageEnd);
  const selectors = ['data-dept="swat"','data-dept="sheriff"','data-dept="fbi"','data-dept="discord"'];
  const positions = selectors.map(selector => page.indexOf(selector));
  assert.ok(positions.every(position => position >= 0));
  assert.deepEqual([...positions].sort((a,b)=>a-b), positions);
  assert.match(page, /redlineChooseDepartment\('swat'\)/);
  assert.match(page, /redlineChooseDepartment\('sheriff'\)/);
  assert.match(page, /redlineChooseDepartment\('fbi'\)/);
  assert.match(page, /redlineChooseDepartment\('discord'\)/);
});

test("S.W.A.T sector maps the live Deputy Commander role name and renders all directory members", async () => {
  const api = await read("../api/admin/members.js");
  const overlay = await read("../cloudflare/worker-overlay.js");
  assert.ok(api.includes('key: "deputyswatcommander", aliases: ["swatdeputycommander"]'));
  assert.ok(overlay.includes("window.redlineDepartmentState=state"));
  assert.ok(overlay.includes("const SWAT_DEPARTMENT_RUNTIME_PATCH = String.raw"));
  assert.ok(overlay.includes("إعدادات S.W.A.T"));
  assert.ok(overlay.includes("جميع أفراد دليل الأفراد"));
  assert.ok(overlay.includes("data-swat-edit"));
  assert.ok(overlay.includes("observer.observe(workspace,{childList:true})"));
});


test("SHERIFF offers a manual Badge / Call Sign catalogue with blank defaults and safe deletion", async () => {
  const api = await read("../api/admin/members.js");
  const overlay = await read("../cloudflare/worker-overlay.js");
  assert.ok(api.includes('sheriff:{prefix:"",next_number:1}'));
  assert.ok(api.includes('body.action==="add_department_custom_callsign"'));
  assert.ok(api.includes('body.action==="delete_department_callsign"'));
  assert.ok(api.includes('body.action==="add_department_custom_callsign"||body.action==="delete_department_callsign"'));
  assert.ok(overlay.includes("const SHERIFF_DEPARTMENT_RUNTIME_PATCH = String.raw"));
  assert.ok(overlay.includes('id="redlineSheriffDepartmentRuntime"'));
  assert.ok(overlay.includes("إعدادات قطاع SHERIFF"));
  assert.ok(overlay.includes("Badge / Call Sign"));
  assert.ok(overlay.includes("جميع أفراد دليل الأفراد"));
  assert.ok(overlay.includes("data-sheriff-edit"));
  assert.ok(overlay.includes("sheriff4ManualBadgeInput"));
  assert.ok(overlay.includes("sheriff4NewCityRank"));
  assert.ok(overlay.includes("Badge / Call Sign Catalog"));
});


test("SHERIFF settings use the live page state and render editable manual Badge and City Rank catalogs", async () => {
  const overlay = await read("../cloudflare/worker-overlay.js");
  assert.ok(overlay.includes('typeof state!=="undefined"&&state&&typeof state==="object"'));
  assert.ok(overlay.includes("sheriff4ManualBadgeInput"));
  assert.ok(overlay.includes("sheriff4NewCityRank"));
  assert.ok(overlay.includes('action:"add_department_custom_callsign",department:"sheriff"'));
  assert.ok(overlay.includes('action:"add_department_city_rank",department:"sheriff"'));
  assert.ok(overlay.includes('action:"delete_department_city_rank",department:"sheriff"'));
  assert.ok(overlay.includes('member.departments&&member.departments.sheriff'));
  assert.ok(overlay.includes('page.querySelector("#legacyAssignmentMarkup")'));
  assert.ok(overlay.includes('page.querySelector("#swatDepartmentSettingsButton")'));
  assert.ok(overlay.includes('page.querySelector("#openRedlineCardManagerButton")'));
  assert.ok(overlay.includes('if(removeAutomaticSheriffCalls()&&typeof renderWorkspace==="function")renderWorkspace()'));
  assert.ok(overlay.includes(".swat3-settings-trigger[hidden]"));
});

test("SHERIFF API ignores saved automatic prefixes and rejects automatic callsign generation", async () => {
  const api = await read("../api/admin/members.js");
  assert.ok(api.includes('for(const row of callSettings) if(row.department!=="sheriff")'));
  assert.ok(api.includes('department==="sheriff"&&(body.action==="set_department_call_prefix"||body.action==="add_department_callsign")'));
  assert.ok(api.includes("قطاع SHERIFF يستخدم Badge / Call Sign يدويًا فقط"));
});

test("SHERIFF member directory reads Sheriff assignment values only and suppresses Alpha codes", async () => {
  const overlay = await read("../cloudflare/worker-overlay.js");
  const runtime = overlay.match(/const SHERIFF_DEPARTMENT_RUNTIME_PATCH = String\.raw`([\s\S]*?)`;/)?.[1] || "";
  assert.ok(runtime.includes('member.departments&&member.departments.sheriff'));
  assert.ok(runtime.includes('/^alpha(?:\\s|$)/i'));
  assert.ok(runtime.includes('data-sheriff-edit'));
  assert.ok(runtime.includes('page.querySelector("#legacyAssignmentMarkup")'));
});

 
test("SHERIFF can be saved without a department Discord role while SWAT and FBI still require one", async () => {
  const api = await read("../api/admin/members.js");
  const html = await read("../index.html");
  const saveStart = api.indexOf("async function handleSaveDepartmentAssignment(");
  const cityStart = api.indexOf("async function handleDepartmentCityRank(", saveStart);
  assert.ok(saveStart >= 0 && cityStart > saveStart);
  const handler = api.slice(saveStart, cityStart);
  assert.match(handler, /department!=="sheriff"/);
  assert.match(handler, /if\(roleChanged&&!guild\.canManageRoles\)/);
  assert.match(handler, /rank_role_ids:action==="assign"\?requestedIds:\[\]/);

  const uiStart = html.indexOf("async function sendDeptSave(action){");
  const uiEnd = html.indexOf("function redlineSaveDepartment()", uiStart);
  assert.ok(uiStart >= 0 && uiEnd > uiStart);
  const ui = html.slice(uiStart, uiEnd);
  assert.ok(ui.includes('dept!=="sheriff"&&!rankRoleIds.length'));
  assert.ok(ui.includes('dept==="sheriff"&&!rankRoleIds.length'));
  assert.ok(ui.includes("تم حفظ تعيين الشريف دون تغيير رتب Discord."));
});


test("production Worker overlay patches the embedded portal HTML for optional Sheriff Discord roles", async () => {
  const overlay = await read("../cloudflare/worker-overlay.js");
  assert.ok(overlay.includes("const sheriffRoleValidationOld="));
  assert.ok(overlay.includes("const sheriffRoleValidationNew="));
  assert.ok(overlay.includes("if(html.includes(sheriffRoleValidationOld))html=html.replace(sheriffRoleValidationOld,sheriffRoleValidationNew)"));
  assert.ok(overlay.includes("const sheriffSavingStatusNew="));
  assert.ok(overlay.includes("const sheriffSuccessStatusNew="));
});

 
test("FBI department supports manually added Discord roles, independent City Rank and Call Sign settings", async () => {
  const api = await read("../api/admin/members.js");
  const overlay = await read("../cloudflare/worker-overlay.js");
  assert.ok(api.includes('fbi: { label: "FBI", color: 0x3267C8, test: role => /\\bfbi\\b/i.test(String(role.name||"")) }'));
  assert.ok(api.includes('fbi:{prefix:"FBI",next_number:1}'));
  assert.ok(api.includes('department!=="sheriff"&&department!=="fbi"&&!requestedIds.length'));
  assert.ok(api.includes('staff_department_city_ranks'));
  assert.ok(api.includes('staff_department_callsigns'));
  assert.ok(overlay.includes("const FBI_DEPARTMENT_RUNTIME_PATCH = String.raw"));
  assert.ok(overlay.includes('id="redlineFbiDepartmentRuntime"'));
  assert.ok(overlay.includes("دليل أفراد FBI"));
  assert.ok(overlay.includes('action:"add_department_city_rank",department:"fbi"'));
  assert.ok(overlay.includes('action:"set_department_call_prefix",department:"fbi"'));
  assert.ok(overlay.includes('action:"add_department_callsign",department:"fbi"'));
  assert.ok(overlay.includes('action:"delete_department_callsign",department:"fbi"'));
  assert.ok(overlay.includes("رتب Discord تُضاف يدويًا."));
  assert.ok(overlay.includes('dept!=="sheriff"&&dept!=="fbi"&&!rankRoleIds.length'));
});

 
test("S.W.A.T assignment view uses top statistics, a clean directory and a dedicated assignment modal", async () => {
  const overlay = await read("../cloudflare/worker-overlay.js");
  const html = await read("../index.html");
  const runtime = overlay.match(/const SWAT_ASSIGNMENT_EXPERIENCE_RUNTIME_PATCH = String\.raw`([\s\S]*?)`;/)?.[1] || "";
  assert.ok(runtime.includes('id="redlineSwatAssignmentExperienceRuntime"'));
  assert.ok(runtime.includes('workspace.insertBefore(stats,layout)'));
  assert.ok(runtime.includes("سجل أفراد S.W.A.T"));
  assert.ok(runtime.includes('<th>رتب Discord</th>') === false);
  assert.ok(runtime.includes('search.closest(".redline-field").remove()'));
  assert.ok(runtime.includes('id="swatAssignmentExperienceModal"'));
  assert.ok(runtime.includes("حفظ التعيين ومزامنة Discord"));
  assert.ok(runtime.includes("إنهاء تعيين هذا الشخص من قطاع S.W.A.T"));
  assert.ok(runtime.includes("window.closeSwatAssignmentExperienceModal=closeModal"));
  assert.ok(overlay.includes("swatAssignmentSuccessNew"));
  assert.ok(html.includes('state.selectedId=id;renderWorkspace();renderCardMemberList();redrawCard();\n  if(typeof loadAuditLog==="function")loadAuditLog();'));
  assert.ok(runtime.includes('#legacyAssignmentMarkup'));
  assert.ok(runtime.includes('#unitCardOrderPanel') === false);
  assert.ok(overlay.includes('REDLINE_TRIPLE_CARD_EDITOR_RUNTIME_PATCH+"\\n"+REDLINE_UNIT_CARD_WORKFLOW_RUNTIME_PATCH'));
});

 
test("S.W.A.T settings provide a styled City Rank and editable Call Sign catalogue without FBI settings in the SWAT toolbar", async () => {
  const overlay = await read("../cloudflare/worker-overlay.js");
  const api = await read("../api/admin/members.js");
  assert.ok(overlay.includes('id="swatSettingsPrefix"'));
  assert.ok(overlay.includes('id="swatSettingsNewCityRank"'));
  assert.ok(overlay.includes('data-swat-setting-action="add-callsign"'));
  assert.ok(overlay.includes('data-swat-delete-callsign='));
  assert.ok(overlay.includes('data-swat-delete-city-rank='));
  assert.ok(overlay.includes('#page-assignments.redline-swat-step3 #fbiDepartmentSettingsButton{display:none!important}'));
  assert.ok(api.includes('else if(department==="swat"&&!prefix.endsWith("-"))prefix+=" ";'));
  assert.ok(api.includes('const nextNumber=department==="swat"?Number(previous?.next_number||1):(changed?1:Number(previous?.next_number||1));'));
  assert.ok(api.includes('let nextNumber=department==="swat"?Number(existingSettings?.next_number||1):(String(existingSettings?.prefix||"")===prefix?Number(existingSettings?.next_number||1):1);'));
  assert.match(api,/department==="swat"&&!prefix\.endsWith\("-"\)/);
  assert.ok(overlay.includes("الكود التالي عند الإضافة"));
  assert.ok(overlay.includes("تم حذف كود النداء"));
});

 
test("SHERIFF uses the SWAT directory and assignment modal layout with gold styling and no unit-card tools", async () => {
  const overlay = await read("../cloudflare/worker-overlay.js");
  const runtime = overlay.match(/const SHERIFF_ASSIGNMENT_EXPERIENCE_RUNTIME_PATCH = String\.raw\`([\s\S]*?)\`;/)?.[1] || "";
  assert.ok(runtime.includes('id="redlineSheriffAssignmentExperienceRuntime"'));
  assert.ok(runtime.includes('id="sheriffAssignmentExperienceModal"'));
  assert.ok(runtime.includes('workspace.insertBefore(stats,workspace.firstChild)'));
  assert.ok(runtime.includes("سجل أفراد SHERIFF"));
  assert.ok(runtime.includes("<th>Badge / Call Sign</th>"));
  assert.ok(!runtime.includes("<th>رتب Discord"));
  assert.ok(runtime.includes('search.closest(".redline-field").remove()'));
  assert.ok(runtime.includes("إنهاء تعيين هذا الشخص من قطاع SHERIFF"));
  assert.ok(runtime.includes("حفظ التعيين ومزامنة Discord"));
  assert.ok(runtime.includes("#d7a52c"));
  assert.ok(runtime.includes("Badge / Call Sign"));
  assert.ok(overlay.includes("window.closeSheriffAssignmentExperienceModal"));
  assert.ok(overlay.includes('page.querySelector("#openRedlineCardManagerButton")'));
  assert.ok(overlay.includes('page.querySelector("#unitCardOrderPanel")'));
});

 


test("FBI uses the unified blue directory, a separate settings button/modal, and hides the embedded catalogue", async () => {
  const overlay = await read("../cloudflare/worker-overlay.js");
  const api = await read("../api/admin/members.js");
  assert.ok(overlay.includes('id="redlineFbiAssignmentExperienceRuntime"'));
  assert.ok(overlay.includes('id="fbiAssignmentExperienceModal"'));
  assert.ok(overlay.includes('workspace.insertBefore(stats,workspace.firstChild)'));
  assert.ok(overlay.includes("سجل أفراد FBI"));
  assert.ok(overlay.includes("<th>Call Sign</th>"));
  const fbiRuntimeStart = overlay.indexOf("const FBI_ASSIGNMENT_EXPERIENCE_RUNTIME_PATCH = String.raw`");
  const fbiRuntimeEnd = overlay.indexOf("`;", fbiRuntimeStart);
  const fbiRuntime = overlay.slice(fbiRuntimeStart, fbiRuntimeEnd);
  assert.ok(fbiRuntimeStart >= 0 && fbiRuntimeEnd > fbiRuntimeStart);
  assert.ok(!fbiRuntime.includes("<th>رتب Discord"));
  assert.ok(overlay.includes('search.closest(".redline-field").remove()'));
  assert.ok(overlay.includes("إنهاء تعيين هذا الشخص من قطاع FBI"));
  assert.ok(overlay.includes("حفظ التعيين ومزامنة Discord"));
  assert.ok(overlay.includes("#438cf0"));
  assert.ok(overlay.includes("لا توجد City Rank مضافة لقطاع FBI حتى الآن."));
  assert.ok(overlay.includes("لا توجد أكواد Call Sign متاحة في FBI حتى الآن."));
  assert.ok(overlay.includes("لا توجد رتب FBI في Discord حاليًا."));
  assert.ok(overlay.includes('page.querySelector("#fbiDepartmentSettingsButton")'));
  assert.ok(overlay.includes("settingsButton.hidden=!fbi"));
  assert.ok(overlay.includes("redlineFbiSettingsLayoutStyle"));
  assert.ok(overlay.includes(".redline-dept-layout>.panel{display:none!important}"));
  assert.ok(!overlay.includes("obsoleteFbiSettingsButton.remove()"));
  assert.ok(!overlay.includes("obsoleteFbiSettingsModal.remove()"));
  assert.ok(overlay.includes('id="fbiDepartmentSettingsModal"'));
  assert.ok(overlay.includes('settingsButton.addEventListener("click"'));
  assert.ok(overlay.includes("City Rank Catalog"));
  assert.ok(overlay.includes("FBI • DEPARTMENT SETTINGS"));
  assert.ok(api.includes('(department!=="sheriff"&&department!=="fbi"&&!requestedIds.length)'));
  assert.ok(overlay.includes("window.closeFbiAssignmentExperienceModal"));
  assert.ok(overlay.includes('REDLINE_TRIPLE_CARD_EDITOR_RUNTIME_PATCH+"\\n"+REDLINE_UNIT_CARD_WORKFLOW_RUNTIME_PATCH'));
});

 
test("portal preloads are deferred, concurrency-limited, and use a short-lived API response cache", async () => {
  const overlay = await read("../cloudflare/worker-overlay.js");
  const marker = "const REDLINE_STARTUP_AND_DISCORD_ROLES_RUNTIME_PATCH = String.raw";
  const start = overlay.indexOf(marker);
  const end = overlay.indexOf(String.fromCharCode(96) + ";", start);
  assert.ok(start >= 0 && end > start);
  const runtime = overlay.slice(start, end);
  assert.ok(runtime.includes("apiCache"));
  assert.ok(runtime.includes("apiInflight"));
  assert.ok(runtime.includes("window.preloadPortalStartupData=async function()"));
  assert.ok(runtime.includes("tasks.push({name:name,fn:fn});"));
  assert.ok(runtime.includes("Math.min(4,tasks.length)"), "startup preloads must stay below five concurrent tasks");
  for (const loader of [
    'add("public-site-images-and-gallery"',
    'add("personnel-and-login-activity"',
    'add("department-assignments"',
    'add("warnings"',
    'add("attention-alerts"',
    'add("attendance-and-administrative-leave-requests"',
    'add("saved-discord-messages-and-recipients"',
    'add("discord-message-channels"',
    'add("discord-message-mentions"'
  ]) assert.ok(runtime.includes(loader), "missing startup preload task: " + loader);
  assert.ok(runtime.includes("function imageWorker()"));
  assert.ok(runtime.includes("portalSplashHoldElapsed=true;dismissPortalSplash()"));
  assert.ok(overlay.includes("scheduleRedlineStartupPreload()"));
  assert.ok(!overlay.includes("await window.preloadPortalStartupData()"));
  assert.ok(!overlay.includes("await waitForRedlineBoot(loadSiteSettings())"));
  assert.ok(overlay.includes("portalBootReady=true;"));
  assert.ok(overlay.includes("dismissPortalSplash();"));
});

test("Discord Roles opens its own embedded administration workspace, separate from department tabs", async () => {
  const overlay = await read("../cloudflare/worker-overlay.js");
  const index = await read("../index.html");
  const hubMarker = "const ASSIGNMENT_HUB_RUNTIME_PATCH = String.raw";
  const hubStart = overlay.indexOf(hubMarker), hubEnd = overlay.indexOf(String.fromCharCode(96) + ";", hubStart);
  const startupMarker = "const REDLINE_STARTUP_AND_DISCORD_ROLES_RUNTIME_PATCH = String.raw";
  const startupStart = overlay.indexOf(startupMarker), startupEnd = overlay.indexOf(String.fromCharCode(96) + ";", startupStart);
  assert.ok(hubStart >= 0 && hubEnd > hubStart && startupStart >= 0 && startupEnd > startupStart);
  const hubRuntime = overlay.slice(hubStart, hubEnd);
  const startupRuntime = overlay.slice(startupStart, startupEnd);
  assert.ok(startupRuntime.includes('dedicatedPage.id="redlineDiscordRolesEmbedded"'));
  assert.ok(startupRuntime.includes("function ensureDiscordRolesPage()"));
  assert.ok(hubRuntime.includes("function openDiscordRoles()"));
  assert.ok(hubRuntime.includes("data-rah-sector"));
  assert.ok(overlay.includes("window.renderDedicatedDiscordRolesPage"));
  assert.ok(overlay.includes("save_admin_role_assignment"));
  assert.ok(overlay.includes("remove_admin_roles"));
  assert.ok(overlay.includes("admin_assignment"));
  assert.ok(overlay.includes("data-admin-role"));
  assert.ok(overlay.includes('#page-assignments #redlineDepartmentTabs [data-dept="discord"]{display:none!important}'));
  assert.ok(index.includes('data-dept="discord"'));
});;

test("Discord administrative role updates cannot grant sector roles or remove protected/unmanageable roles", async () => {
  const api = await read("../api/admin/members.js");
  const start = api.indexOf("async function handleSaveAdminRoles(");
  const end = api.indexOf("async function handlePublishDepartmentCard(", start);
  assert.ok(start >= 0 && end > start);
  const handler = api.slice(start, end);
  assert.match(handler, /adminRoleNamePattern/);
  assert.match(handler, /allowedAdminRoles/);
  assert.match(handler, /protectedAdminRoleIds/);
  assert.match(handler, /retainedDepartmentRoleIds/);
  assert.match(handler, /allowedAdminRoleById\.get\(id\)\?\.assignable===true/);
  assert.match(handler, /retainedPreviousAdminRoleIds/);
  assert.match(handler, /persistedAdminRoleIds/);
  assert.match(handler, /roles:original/);
});

test("Discord Roles page exposes the triple-card editor with persistent per-field and avatar controls", async () => {
  const api = await read("../api/admin/members.js");
  const overlay = await read("../cloudflare/worker-overlay.js");
  const designStart = api.indexOf("async function handleSaveDepartmentCardDesign(");
  const designEnd = api.indexOf("async function handleSaveCityRank(", designStart);
  assert.ok(designStart >= 0 && designEnd > designStart);
  const handler = api.slice(designStart, designEnd);
  assert.match(handler, /width/);
  assert.match(handler, /align/);
  assert.match(handler, /avatarX/);
  assert.match(handler, /avatarSize/);
  assert.match(overlay, /redlineTripleCardEditorRuntime/);
  assert.match(overlay, /drolesTripleCardLaunch/);
  assert.match(overlay, /publish_department_member_card/);
  assert.match(overlay, /save_department_card_design/);
  assert.match(overlay, /save_department_card_template/);
  assert.match(overlay, /cityRanksByDepartment/);
  assert.match(api, /unit_sort_order/);
  assert.match(overlay, /window\.renderRedlineTripleCardImageForMember/);
});

test("triple personnel cards publish as native Discord attachments without an embed wrapper", async () => {
  const api = await read("../api/admin/members.js");
  const start = api.indexOf("async function handlePublishDepartmentCard(");
  const end = api.indexOf("async function handleSaveSwatUnitBannerTemplate(", start);
  assert.ok(start >= 0 && end > start);
  const handler = api.slice(start, end);
  assert.ok(handler.includes('content:"<@"+targetId+">"'));
  assert.match(handler, /embeds:\[\]/);
  assert.match(handler, /files\[0\]/);
  assert.match(handler, /attachments:\[\{id:0,filename:"redline-personnel-card\.png"/);
  assert.doesNotMatch(handler, /const embed\s*=/);
  assert.doesNotMatch(handler, /image:\{url:"attachment:\/\/redline-personnel-card\.png"\}/);
  assert.ok(handler.includes('allowed_mentions:{parse:[],users:[targetId]}'));
  assert.ok(handler.includes("if(!forceNew&&identity?.message_id"));
  assert.ok(handler.includes('if(!/^\\d{15,22}$/.test(targetId))'));
  const overlay = await read("../cloudflare/worker-overlay.js");
  assert.ok(overlay.includes('if(!/^\\d{15,22}$/.test(id)||seen.has(id))'));
  assert.ok(api.includes('body,res,true)'));
  const dmStart=api.indexOf("async function assignmentSendCardDm(");
  const dmEnd=api.indexOf("function assignmentCardDmFailure(",dmStart);
  assert.ok(dmStart>=0&&dmEnd>dmStart);
  const cardDm=api.slice(dmStart,dmEnd);
  assert.match(cardDm,/\/users\/@me\/channels/);
  assert.match(cardDm,/files\[0\]/);
  assert.match(cardDm,/redline-personnel-card\.png/);
  assert.match(cardDm,/method:"POST"/);
  assert.match(handler,/assignmentSendCardDm\(token,targetId,bytes\)/);
  assert.match(handler,/dm_sent:Boolean\(dm\)/);
  assert.match(handler,/dmError=assignmentCardDmFailure/);
  assert.match(overlay,/تم إرسال البطاقة في روم SWAT UNITS وفي الخاص للعضو/);
});

test("SWAT assignment toolbar no longer renders the legacy add-member card-manager button", async () => {
  const overlay = await read("../cloudflare/worker-overlay.js");
  const assignmentMarkupStart = overlay.indexOf("const ASSIGNMENT_PAGE = ");
  assert.ok(assignmentMarkupStart >= 0);
  const assignmentMarkupEnd = overlay.indexOf("\n", assignmentMarkupStart);
  const assignmentMarkup = overlay.slice(assignmentMarkupStart, assignmentMarkupEnd < 0 ? undefined : assignmentMarkupEnd);
  assert.doesNotMatch(assignmentMarkup, /id=\\\\?"openRedlineCardManagerButton/);
  assert.match(assignmentMarkup, /renderAssignments/);
  assert.match(overlay, /id=\\"unitCardOrderPanel\\"/);
  assert.match(overlay, /id=\\"redlineCardManagerModal\\"/);
});

test("SWAT UNITS manual ordering and unified bulk publishing remain inside Discord Roles", async () => {
  const overlay = await read("../cloudflare/worker-overlay.js");
  const index = await read("../index.html");
  const start = overlay.indexOf("const REDLINE_TRIPLE_CARD_EDITOR_RUNTIME_PATCH = String.raw");
  const end = overlay.indexOf(String.fromCharCode(96) + ";", start);
  assert.ok(start >= 0 && end > start);
  const runtime = overlay.slice(start, end);
  assert.match(runtime, /unitCardOrderPanelRef=\$\("unitCardOrderPanel"\)/);
  assert.match(runtime, /launcher\.insertAdjacentElement\("afterend",unitCardOrderPanelRef\)/);
  assert.match(runtime, /redlineMovedToDiscordRoles/);
  assert.match(runtime, /إدارة وترتيب بطاقات SWAT UNITS/);
  assert.match(overlay, /window\.publishUnitCardsInOrder=async function/);
  assert.match(overlay, /window\.renderRedlineTripleCardImages/);
  assert.match(index, /function clearUnitChannelMessages/);
  assert.match(index, /function saveUnitCardOrder/);
  assert.match(index, /function moveUnitCard/);
  assert.doesNotMatch(index, /onclick="resetUnitCardOrderToAlpha/);
  assert.doesNotMatch(runtime, /ترتيب حسب Alpha/);
});
