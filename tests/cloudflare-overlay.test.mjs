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


test("restored assignments page exposes the original member table, role picker and appointment dialog", async () => {
  const overlay = await read("../cloudflare/worker-overlay.js");
  const marker = "const ASSIGNMENT_PAGE = ";
  const start = overlay.indexOf(marker) + marker.length;
  const end = overlay.indexOf(";\\n\\nfunction toNodeHeaders", start);
  assert.ok(start > marker.length && end > start);
  const page = JSON.parse(overlay.slice(start, end));
  for (const id of [
    "assignmentTotal","assignmentAssigned","assignmentUnassigned","assignmentInGuild",
    "unitCardOrderPanel","unitCardOrderRows","assignmentRows","assignmentRankOptions",
    "assignmentCityRank","assignmentCallsignSelect","assignmentModal","assignmentRoleCards"
  ]) {
    assert.ok(page.includes('id="'+id+'"'), "missing "+id);
  }
  const html = await read("../index.html");
  for (const action of [
    "function renderAssignmentRows()","async function renderAssignments()",
    "function openAssignmentModal(","function closeAssignmentModal()",
    "async function submitStaffAssignment(","async function addNextCallsign()"
  ]) {
    assert.ok(html.includes(action), "missing legacy action "+action);
  }
  const ids=[...page.matchAll(/\\bid="([^"]+)"/g)].map(match=>match[1]);
  assert.equal(ids.length,new Set(ids).size,"duplicate IDs in restored assignments page");
  assert.doesNotMatch(page,/redlineDepartmentTabs|redlineDepartmentWorkspace/);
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
