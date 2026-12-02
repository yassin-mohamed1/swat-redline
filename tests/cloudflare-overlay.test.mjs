import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { readFile } from "node:fs/promises";

const read = path => readFile(new URL(path, import.meta.url), "utf8");

test("Cloudflare overlay replaces only the assignments API and root assignment interface", async () => {
  const overlay = await read("../cloudflare/worker-overlay.js");
  assert.match(overlay, /import legacy from "\.\/legacy\.js"/);
  assert.match(overlay, /import adminMembers from "\.\.\/api\/admin\/members\.js"/);
  assert.match(overlay, /url\.pathname==="\/api\/admin\/members"/);
  assert.match(overlay, /legacy\.fetch\(request,env,ctx\)/);
  assert.match(overlay, /ASSIGNMENT_PAGE/);
  assert.match(overlay, /Keep the original portal assignment controller from the ASSETS page/);
  assert.doesNotMatch(overlay, /ASSIGNMENT_SCRIPT|window\\.renderAssignments=/);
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


test("appointments overlay keeps department tabs, legacy member controls and the triple-card editor together", async () => {
  const overlay = await read("../cloudflare/worker-overlay.js");
  const html = await read("../index.html");
  for (const element of [
    "redlineDepartmentTabs","redlineDepartmentWorkspace",
    "unitCardOrderPanel","unitCardOrderRows",
    "redlineCardEditorPanel","redlineUnitCardCanvas","redlineCardMember",
    "redlineCardTemplateFile","redlineCardField","redlineCardControls",
    "assignmentRows","assignmentRoleOptions","assignmentCityRank",
    "assignmentCallsignSelect","assignmentModal","assignmentRoleCards"
  ]) {
    assert.ok(overlay.includes(element), "missing merged assignments element "+element);
  }
  for (const department of ["swat","sheriff","fbi","discord"]) {
    assert.ok(overlay.includes('data-dept="'+department+'"'), "missing "+department+" tab");
  }
  assert.ok(overlay.includes("redlinePublishOneCard()"));
  assert.ok(overlay.includes("إرسال/تحديث بطاقة العضو في SWAT UNITS"));
  assert.ok(overlay.includes("العضو الذي تريد إرسال بطاقته إلى SWAT UNITS"));
  assert.ok(html.includes("async function redlinePublishOneCard()"));
  assert.ok(html.includes("async function loadDepartmentData()"));
  assert.match(html,/async function renderAssignments\(\)\s*\{\s*if\(!currentCanAdmin&&!currentCanManageAssignments\)return;\s*await loadDepartmentData\(\);/);
  assert.ok(html.includes("function renderAssignmentRows()"));
  assert.ok(html.includes("function openAssignmentModal("));
  assert.ok(html.includes("async function submitStaffAssignment("));
  assert.ok(html.includes("async function addNextCallsign()"));
});
test("City Rank dropdown is restored after the original portal scripts initialise", async () => {
  const overlay = await read("../cloudflare/worker-overlay.js");
  const marker = "const CITY_RANK_RUNTIME_PATCH = \`";
  const start = overlay.indexOf(marker) + marker.length;
  const end = overlay.indexOf("\`;", start);
  assert.ok(start > marker.length && end > start);
  const patch = overlay.slice(start, end);
  for (const value of ["swat_commander","deputy_swat_commander","swat_team_leader","swat_supervisor","swat_operator"]) {
    assert.ok(patch.includes(value), "missing City Rank option " + value);
  }
  assert.ok(patch.includes("window.openAssignmentModal=wrapped"));
  assert.match(patch, /new MutationObserver/);
  assert.match(overlay, /html=html\.slice\(0,bodyEnd\)\+CITY_RANK_RUNTIME_PATCH/);
  const script = patch.slice(patch.indexOf("<script>") + 8, patch.lastIndexOf("</script>"));
  new vm.Script(script, {filename:"city-rank-runtime-patch.js"});
  assert.doesNotMatch(overlay, /assignmentCityRankChoices/);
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
