import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = path => readFile(new URL(path, import.meta.url), "utf8");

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
  assert.ok(overlay.includes("syncPrefixControls"));
});
