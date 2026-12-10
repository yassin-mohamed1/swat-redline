// Usage (Playwright must already be installed):
//   node scripts/build-cloudflare.mjs
//   node scripts/portal-smoke/server.mjs "$PWD" 8787 &
//   node scripts/portal-smoke/run.mjs /tmp/portal-shots
// Drives the locally served portal (real worker + overlay, fake DB) in Chromium.
import { createRequire } from "node:module";
const { chromium, devices } = createRequire(import.meta.url)("playwright");
import crypto from "node:crypto";

const BASE = "http://localhost:8787";
const OWNER = "100000000000000001", STAFF = "100000000000000002";
const out = process.argv[2] || "/tmp/ui/shots";
const results = [];
const check = (name, ok, detail = "") => { results.push({ name, ok: Boolean(ok), detail }); console.log((ok ? "PASS " : "FAIL ") + name + (detail ? " — " + detail : "")); };

function cookieFor(id) {
  const payload = Buffer.from(JSON.stringify({ id, username: "u" + id.slice(-2), displayName: id === OWNER ? "Owner Test" : "Staff Test", roleId: "900000000000000002", issuedAt: Date.now() })).toString("base64url");
  const sig = crypto.createHmac("sha256", "ui-test-secret").update(payload).digest("base64url");
  return { name: "swat_session", value: payload + "." + sig, url: BASE };
}
async function openPortal(browser, id, contextOptions = {}) {
  const context = await browser.newContext({ locale: "ar", ...contextOptions });
  await context.addCookies([cookieFor(id)]);
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  page.on("dialog", d => d.accept());
  await page.goto(BASE + "/", { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => window.sharedSyncReady === true || (typeof sharedSyncReady !== "undefined" && sharedSyncReady), null, { timeout: 30000 }).catch(() => {});
  await page.waitForTimeout(1500);
  return { context, page, errors };
}
const toastText = page => page.locator("#toast").innerText().catch(() => "");
async function goto(page, name) { await page.evaluate(n => document.querySelector('[data-page="' + n + '"]')?.click(), name); await page.waitForTimeout(500); }
async function dbState() { return (await fetch(BASE + "/__test/state")).json(); }

const browser = await chromium.launch();
try {
  // ---- Owner: create a law, reload, still there --------------------------------------
  const owner = await openPortal(browser, OWNER, { viewport: { width: 1366, height: 900 } });
  check("owner portal boots without page errors", owner.errors.length === 0, owner.errors.slice(0, 3).join(" | "));
  await goto(owner.page, "rules");
  await owner.page.screenshot({ path: out + "/rules-owner-ar.png" });
  await owner.page.evaluate(() => newRule("law"));
  await owner.page.fill("#ruleTitle", "قانون منع مطاردة الزملاء - اختبار");
  await owner.page.fill("#ruleBody", "يُمنع صدم دوريات الزملاء أو مطاردتهم للحصول على القبض أو النقاط.");
  await owner.page.evaluate(() => document.getElementById("ruleEditorForm").requestSubmit());
  await owner.page.waitForTimeout(2500);
  let state = await dbState();
  check("new law is written to the shared database", state.data.rules.some(r => r.title === "قانون منع مطاردة الزملاء - اختبار"));
  await owner.page.reload({ waitUntil: "domcontentloaded" }); await owner.page.waitForTimeout(3000);
  await goto(owner.page, "rules");
  check("new law is visible in the library after reload", (await owner.page.locator("#lawsList").innerText()).includes("قانون منع مطاردة الزملاء - اختبار"));

  // ---- Owner: case form, reload ------------------------------------------------------
  await goto(owner.page, "records");
  await owner.page.evaluate(() => newCase());
  await owner.page.waitForTimeout(400);
  await owner.page.fill("#caseTitle", "واقعة طعن - مشتبه مجهول (اختبار)");
  await owner.page.fill("#caseCharge", "اشتباه في طعن");
  await owner.page.fill("#caseSummary", "بلاغ عن طعن شخص قرب البنك المركزي نحو العاشرة مساءً من مشتبه به مجهول الهوية.");
  await owner.page.evaluate(() => document.getElementById("caseForm").requestSubmit());
  await owner.page.waitForTimeout(2500);
  state = await dbState();
  const savedCase = state.data.cases.find(c => c.title === "واقعة طعن - مشتبه مجهول (اختبار)");
  check("portal case is stored in the shared database", savedCase, savedCase?.id);
  check("portal case success toast appears only after confirmation", /تم حفظ القضية/.test(await toastText(owner.page)), await toastText(owner.page));
  await owner.page.reload({ waitUntil: "domcontentloaded" }); await owner.page.waitForTimeout(3000);
  await goto(owner.page, "records");
  check("case survives a reload", (await owner.page.content()).includes("واقعة طعن - مشتبه مجهول (اختبار)"));

  // ---- DB outage: no false success ---------------------------------------------------
  await fetch(BASE + "/__test/fail-writes/on");
  await owner.page.evaluate(() => newCase());
  await owner.page.waitForTimeout(300);
  await owner.page.fill("#caseTitle", "قضية أثناء انقطاع");
  await owner.page.fill("#caseCharge", "اختبار");
  await owner.page.fill("#caseSummary", "اختبار فشل قاعدة البيانات.");
  await owner.page.evaluate(() => document.getElementById("caseForm").requestSubmit());
  await owner.page.waitForTimeout(2500);
  const outageToast = await toastText(owner.page);
  state = await dbState();
  check("DB outage: case not stored", !state.data.cases.some(c => c.title === "قضية أثناء انقطاع"));
  check("DB outage: no success toast", !/تم حفظ القضية/.test(outageToast), outageToast);
  await owner.page.evaluate(() => { const i = cases.findIndex(c => c.title === "قضية أثناء انقطاع"); return i; }).then(i => check("DB outage: local list rolled back", i === -1));
  // daily command add during outage must not say success
  await owner.page.evaluate(() => { window.prompt = () => "أمر أثناء الانقطاع"; return newDailyCommand(); });
  await owner.page.waitForTimeout(2500);
  const dailyToast = await toastText(owner.page);
  check("DB outage: daily command shows failure, not 'تمت إضافة الأمر'", /لم يؤكد السيرفر/.test(dailyToast) && !/✅/.test(dailyToast), dailyToast);
  await fetch(BASE + "/__test/fail-writes/off");
  await owner.context.close();

  // ---- Ordinary staff: no library controls, direct API call refused ---------------------
  const staff = await openPortal(browser, STAFF, { viewport: { width: 1366, height: 900 } });
  await goto(staff.page, "rules");
  const editButtons = await staff.page.locator('#lawsList button:has-text("تعديل"), #dailyCommandsList button:has-text("تعديل")').count();
  check("staff sees no edit buttons in the rules library", editButtons === 0, "count=" + editButtons);
  check("staff 'add law' button hidden", await staff.page.locator('button[onclick="newRule(\'law\')"]').isHidden());
  const direct = await staff.page.evaluate(async () => {
    const current = await (await fetch("/api/state", { credentials: "same-origin" })).json();
    const data = { ...current.data, rules: [{ id: "LAW-HACK", title: "قانون مزروع", body: "x", type: "law" }, ...current.data.rules] };
    const response = await fetch("/api/state", { method: "PUT", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ expected_updated_at: current.updated_at, data }) });
    return { status: response.status, body: await response.json() };
  });
  check("staff direct PUT of a law is refused by the server", direct.status === 403, JSON.stringify(direct.body).slice(0, 120));
  state = await dbState();
  check("refused law never reached the database", !state.data.rules.some(r => r.id === "LAW-HACK"));
  await staff.page.screenshot({ path: out + "/rules-staff-ar.png" });
  await staff.context.close();

  // ---- Resignation: member submits, it shows in "my requests" and the admin list; admin rejects ----
  const member = await openPortal(browser, STAFF, { viewport: { width: 1366, height: 900 } });
  await goto(member.page, "leaves");
  await member.page.waitForTimeout(1500);
  const leaveFieldsInResignationForm = await member.page.evaluate(() => {
    const form = document.getElementById("resignationReason")?.closest("form,section,div.panel,div");
    return form ? [...form.querySelectorAll("input,select,textarea")].map(el => el.id).filter(id => /duration|days|return|مدة/i.test(id)) : null;
  });
  check("resignation form asks for no leave duration or return date", Array.isArray(leaveFieldsInResignationForm) && leaveFieldsInResignationForm.length === 0, JSON.stringify(leaveFieldsInResignationForm));
  await member.page.evaluate(() => window.openLeaveHubSubpage?.("resignation"));
  await member.page.waitForTimeout(800);
  await member.page.evaluate(() => document.getElementById("resignationNewRequestButton")?.click());
  await member.page.waitForTimeout(600);
  await member.page.fill("#resignationMemberName", "Falcon Test");
  await member.page.fill("#resignationReason", "ظروف دراسة - طلب اختباري");
  await member.page.evaluate(() => document.getElementById("resignationSubmitButton")?.click());
  await member.page.waitForTimeout(2500);
  let tables = await (await fetch(BASE + "/__test/tables")).json();
  const resignation = (tables.resignation_requests || []).find(row => row.reason === "ظروف دراسة - طلب اختباري");
  check("portal resignation is stored with the member's own Discord id", resignation?.discord_user_id === STAFF, JSON.stringify(resignation || {}).slice(0, 120));
  check("no leave request was created by the resignation", !(tables.attendance_leave_requests || []).length);
  await member.page.reload({ waitUntil: "domcontentloaded" }); await member.page.waitForTimeout(3000);
  await goto(member.page, "leaves"); await member.page.evaluate(() => window.openLeaveHubSubpage?.("resignation")); await member.page.waitForTimeout(2000);
  check("resignation appears in the member's own requests after reload", (await member.page.locator("#myResignationRows").innerText().catch(() => "")).includes("ظروف دراسة"));
  const ownerView = await openPortal(browser, OWNER, { viewport: { width: 1366, height: 900 } });
  await goto(ownerView.page, "leaves"); await ownerView.page.evaluate(() => window.openLeaveHubSubpage?.("resignation")); await ownerView.page.waitForTimeout(2500);
  const adminText = await ownerView.page.locator("#resignationAdminRows").innerText().catch(() => "");
  check("resignation appears in the admin review list", adminText.includes("ظروف دراسة"), adminText.slice(0, 120));
  await ownerView.page.evaluate(() => { window.prompt = () => "طلب اختباري مرفوض"; });
  const rejectButton = ownerView.page.locator("#resignationAdminRows button", { hasText: "رفض" }).first();
  if (await rejectButton.count()) await rejectButton.click();
  await ownerView.page.waitForTimeout(2500);
  tables = await (await fetch(BASE + "/__test/tables")).json();
  const reviewed = (tables.resignation_requests || []).find(row => row.id === resignation?.id);
  check("admin rejection updates only that request", reviewed?.status === "rejected" && reviewed?.review_note === "طلب اختباري مرفوض" && tables.resignation_requests.length === 1, JSON.stringify(reviewed || {}).slice(0, 160));
  await member.page.reload({ waitUntil: "domcontentloaded" }); await member.page.waitForTimeout(3000);
  await goto(member.page, "leaves"); await member.page.evaluate(() => window.openLeaveHubSubpage?.("resignation")); await member.page.waitForTimeout(2000);
  const memberRows = await member.page.locator("#myResignationRows").innerText().catch(() => "");
  check("member sees the decision and reason", /مرفوض|رفض/.test(memberRows) && memberRows.includes("طلب اختباري مرفوض"), memberRows.slice(0, 160));
  await member.page.screenshot({ path: out + "/resignations-member-ar.png" });
  await ownerView.context.close(); await member.context.close();

  // ---- Language / direction / phone --------------------------------------------------
  const phone = await openPortal(browser, OWNER, { ...devices["iPhone 13"] });
  check("Arabic layout is RTL", (await phone.page.evaluate(() => document.documentElement.dir || getComputedStyle(document.body).direction)) === "rtl");
  const overflowAr = await phone.page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  check("phone (Arabic): no horizontal overflow on dashboard", overflowAr <= 2, "overflow=" + overflowAr + "px");
  await phone.page.screenshot({ path: out + "/dashboard-phone-ar.png" });
  await phone.page.evaluate(() => document.getElementById("languageToggle")?.click());
  await phone.page.waitForTimeout(1200);
  const dirEn = await phone.page.evaluate(() => document.documentElement.dir || getComputedStyle(document.body).direction);
  check("English layout is LTR", dirEn === "ltr", dirEn);
  const overflowEn = await phone.page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  check("phone (English): no horizontal overflow on dashboard", overflowEn <= 2, "overflow=" + overflowEn + "px");
  await phone.page.screenshot({ path: out + "/dashboard-phone-en.png" });
  await goto(phone.page, "rules");
  const rulesOverflow = await phone.page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  check("phone (English): rules page fits the screen", rulesOverflow <= 2, "overflow=" + rulesOverflow + "px");
  await phone.page.screenshot({ path: out + "/rules-phone-en.png", fullPage: false });
  check("phone session had no page errors", phone.errors.length === 0, phone.errors.slice(0, 3).join(" | "));
  await phone.context.close();
} finally {
  await browser.close();
  const failed = results.filter(r => !r.ok).length;
  console.log(`\n${results.length - failed}/${results.length} checks passed`);
}
