import adminMembers from "../api/admin/members.js";
import auditLog from "../api/audit/log.js";
import notificationsSend from "../api/notifications/send.js";
import { serveStaticAsset } from "./static-assets.js";

function syncProcessEnvironment(bindings) {
  if (typeof process === "undefined" || !process.env || !bindings || typeof bindings !== "object") return;
  for (const [name, value] of Object.entries(bindings)) {
    if (typeof value === "string") process.env[name] = value;
  }
}

const ASSIGNMENT_PAGE = "<section class=\"page\" id=\"page-assignments\">\n<style>\n#page-assignments .assignment-summary{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px;margin-bottom:15px}\n#page-assignments .assignment-summary .panel{padding:15px}\n#page-assignments .assignment-summary strong{font-size:27px;display:block}\n#page-assignments .assignment-toolbar{display:flex;gap:9px;flex-wrap:wrap;align-items:center}\n#page-assignments .assignment-input{display:block;box-sizing:border-box;background:#101216;color:#e8e9ec;border:1px solid #353a43;border-radius:8px;padding:11px 12px;font:inherit;min-height:42px}\n#page-assignments .assignment-input:focus{outline:2px solid rgba(217,39,53,.35);border-color:#d92735}\n#page-assignments .assignment-modal{position:fixed;inset:0;z-index:10030;background:rgba(0,0,0,.76);display:flex;align-items:center;justify-content:center;padding:18px;overflow:auto}\n#page-assignments .assignment-modal[hidden]{display:none!important}\n#page-assignments .assignment-modal-card{width:min(700px,100%);max-height:min(92vh,940px);overflow:auto;background:#111318;border:1px solid #3b414b;border-radius:15px;box-shadow:0 24px 80px rgba(0,0,0,.6)}\n#page-assignments .assignment-modal-head{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:17px 19px;border-bottom:1px solid #2b3038}\n#page-assignments .assignment-modal-body{padding:19px;display:grid;gap:15px}\n#page-assignments .assignment-field{display:grid;gap:7px}\n#page-assignments .assignment-actions{display:flex;gap:9px;flex-wrap:wrap}\n#page-assignments .assignment-role-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:9px}\n#page-assignments .assignment-role-card{padding:11px;border:1px solid #343a44;background:#15181d;border-radius:9px}\n#page-assignments .assignment-role-card.unavailable{opacity:.55}\n#page-assignments .assignment-role-choice{display:flex;align-items:flex-start;gap:9px;padding:10px;border:1px solid #343a44;background:#15181d;border-radius:9px;cursor:pointer;min-width:0}\n#page-assignments .assignment-role-choice input{margin-top:3px;accent-color:#d92735;flex:0 0 auto}\n#page-assignments .assignment-role-choice span{display:grid;gap:4px;min-width:0}\n#page-assignments .assignment-role-choice small{color:#9ba0aa;font-size:10px;line-height:1.5;overflow-wrap:anywhere}\n#page-assignments .assignment-role-choice.unavailable{opacity:.55;cursor:not-allowed}\n#page-assignments .unit-order-list{display:grid;gap:8px}\n#page-assignments .unit-order-row{display:grid;grid-template-columns:42px minmax(0,1fr) auto;align-items:center;gap:12px;padding:10px 12px;border:1px solid #303744;background:#11151c;border-radius:10px}\n#page-assignments .unit-order-number{width:32px;height:32px;display:grid;place-items:center;border-radius:9px;background:rgba(217,39,53,.13);color:#fff;font-weight:800}\n#page-assignments .unit-order-meta{min-width:0;display:grid;gap:3px}\n#page-assignments .unit-order-meta small{color:#9ba4b2;overflow-wrap:anywhere}\n#page-assignments .unit-order-controls{display:flex;gap:6px;flex-wrap:wrap;justify-content:flex-end}\n#page-assignments .unit-order-controls .btn{min-width:72px;padding:7px 10px}\n#page-assignments .unit-order-controls .btn:disabled{opacity:.3;cursor:not-allowed}\n#page-assignments .unit-order-status{font-size:12px;color:#aab4c2}\n\n#page-assignments .unit-order-status.dirty{color:#ffc46b}\nbody.redline-card-manager-open{overflow:hidden}\n.redline-card-manager-backdrop{position:fixed;inset:0;z-index:12000;display:flex;align-items:center;justify-content:center;padding:clamp(8px,2vw,24px);background:rgba(3,5,8,.9);backdrop-filter:blur(9px)}\n.redline-card-manager-backdrop[hidden]{display:none!important}\n.redline-card-manager{width:min(1500px,100%);height:min(96vh,1200px);display:flex;flex-direction:column;overflow:hidden;border:1px solid #454b56;border-radius:16px;background:linear-gradient(145deg,#141923,#090d13);box-shadow:0 28px 110px #000d}\n.redline-card-manager-head{flex:0 0 auto;display:flex;align-items:center;justify-content:space-between;gap:16px;padding:16px 20px;border-bottom:1px solid #303744;background:linear-gradient(100deg,#1c202b,#11151d)}\n.redline-card-manager-heading{min-width:0;display:grid;gap:4px}\n.redline-card-manager-heading h2{margin:0;color:#fff;font-size:19px;font-weight:800}\n.redline-card-manager-heading p{margin:0;color:#aab2c0;font-size:12px;line-height:1.7}\n.redline-card-manager-close{flex:0 0 auto;min-width:88px}\n.redline-card-manager-body{flex:1;min-height:0;overflow:auto;padding:18px;overscroll-behavior:contain}\n#swatUnitBannerEditorPanel{margin-top:18px}\n#swatUnitBannerCanvas{display:block;width:100%;height:auto;aspect-ratio:2/1;border:1px solid #39485a;border-radius:12px;background:#10141b;box-shadow:0 18px 38px #0006;touch-action:none}\n.swat-unit-banner-layout{display:grid;grid-template-columns:minmax(0,1.1fr) minmax(280px,.9fr);gap:16px;align-items:start}\n.swat-unit-banner-preview-column{min-width:0}\n.swat-unit-banner-controls{display:grid;gap:12px;align-content:start}\n.swat-unit-banner-controls .redline-field{min-width:0}\n.swat-unit-banner-controls input[type=color]{width:44px;height:32px;padding:0;border:0;background:transparent}\n.swat-unit-banner-two-col{display:grid;grid-template-columns:1fr 1fr;gap:10px}\n.swat-unit-banner-inline{display:flex;align-items:center;gap:9px;flex-wrap:wrap;margin-top:8px}\n.swat-unit-banner-opacity{display:flex;align-items:center;gap:10px}\n.swat-unit-banner-opacity input{flex:1;accent-color:#ed3545}\n.swat-unit-banner-opacity output{min-width:38px;color:#f0939b;font-size:11px}\n.swat-unit-banner-range label{display:flex;align-items:center;justify-content:space-between;gap:10px}\n.swat-unit-banner-range output{font:10px monospace;color:#f0939b}\n.swat-unit-banner-range input[type=range]{accent-color:#ed3545;padding:0}\n@media(max-width:900px){.swat-unit-banner-layout{grid-template-columns:1fr}.swat-unit-banner-preview-column{max-width:900px;width:100%;margin:auto}}\n@media(max-width:520px){.swat-unit-banner-two-col{grid-template-columns:1fr}.redline-card-manager-body{padding:10px}#swatUnitBannerCanvas{border-radius:8px}}\n\n.redline-card-manager-body #redlineDepartmentTabs{margin-top:0}\n@media(max-width:760px){.redline-card-manager-backdrop{padding:0}.redline-card-manager{width:100%;height:100dvh;max-height:100dvh;border-radius:0;border:0}.redline-card-manager-head{padding:13px}.redline-card-manager-heading h2{font-size:16px}.redline-card-manager-heading p{font-size:11px}.redline-card-manager-body{padding:12px}.redline-card-manager-close{min-width:72px;padding:8px 10px}}\n\n@media(max-width:640px){#page-assignments .unit-order-row{grid-template-columns:34px minmax(0,1fr)}#page-assignments .unit-order-controls{grid-column:1/-1;justify-content:flex-start}}\n\n\n@media(max-width:760px){#page-assignments .assignment-summary{grid-template-columns:repeat(2,minmax(0,1fr))}#page-assignments .assignment-role-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}\n</style>\n<div class=\"sectionhead\">\n <div><h2>التعيينات والنداءات</h2><div class=\"sub\">إدارة مستقلة لقطاعات S.W.A.T وSheriff وFBI، مع أدوات بطاقات SWAT UNITS</div></div>\n <div style=\"display:flex;gap:8px;flex-wrap:wrap\">\n  <button class=\"btn\" type=\"button\" onclick=\"renderAssignments()\">↻ تحديث البيانات</button>\n </div>\n</div>\n<div class=\"redline-dept-tabs\" id=\"redlineDepartmentTabs\">\n <button class=\"redline-dept-tab active\" data-dept=\"swat\" onclick=\"redlineChooseDepartment('swat')\"><span class=\"symbol\">🛡️</span> S.W.A.T <small>رتب السوات وأكواد Alpha</small></button>\n <button class=\"redline-dept-tab\" data-dept=\"sheriff\" onclick=\"redlineChooseDepartment('sheriff')\"><span class=\"symbol\">⭐</span> SHERIFF <small>رتب وأكواد الشريف</small></button>\n <button class=\"redline-dept-tab\" data-dept=\"fbi\" onclick=\"redlineChooseDepartment('fbi')\"><span class=\"symbol\">🕵️</span> FBI <small>رتب وأكواد المكتب الفيدرالي</small></button>\n <button class=\"redline-dept-tab\" data-dept=\"discord\" onclick=\"redlineChooseDepartment('discord')\"><span class=\"symbol\">⚙️</span> Discord Roles <small>تعيينات الإدارة والصلاحيات فقط</small></button>\n</div>\n<div id=\"redlineDepartmentNotice\" class=\"redline-warning redline-hidden\" style=\"margin-bottom:12px\"></div>\n<div id=\"redlineDepartmentWorkspace\" class=\"redline-dept-workspace\"></div>\n\n<div class=\"assignment-summary\">\n <div class=\"panel\"><div class=\"muted\">إجمالي أفراد الدليل</div><strong id=\"assignmentTotal\">0</strong></div>\n <div class=\"panel\"><div class=\"muted\">تعيينات S.W.A.T</div><strong id=\"assignmentAssigned\">0</strong></div>\n <div class=\"panel\"><div class=\"muted\">تعيينات SHERIFF</div><strong id=\"assignmentUnassigned\">0</strong></div>\n <div class=\"panel\"><div class=\"muted\">تعيينات FBI</div><strong id=\"assignmentInGuild\">0</strong></div>\n</div>\n<div id=\"assignmentBotNotice\" class=\"notice\" style=\"display:none;margin:0 0 14px\"></div>\n<div id=\"assignmentSyncNotice\" class=\"notice\" style=\"display:none;margin:0 0 14px\"></div>\n<div class=\"panel\" id=\"unitCardOrderPanel\" style=\"margin-bottom:14px\">\n <div class=\"panelhead\">\n  <div><h3>ترتيب بطاقات الوحدات</h3><span class=\"sub\">رتّب الأعضاء يدويًا واحفظ الترتيب. كل عضو يظهر مرة واحدة، وتُرسل له صورة بطاقة ثلاثية واحدة تجمع بيانات القطاعات التي ينتمي إليها.</span></div>\n  <span class=\"tag gray\" id=\"unitCardOrderCount\">0 بطاقة</span>\n </div>\n <div class=\"panelbody\">\n  <div class=\"unit-order-status\" id=\"unitCardOrderStatus\" aria-live=\"polite\">جارٍ تحميل ترتيب البطاقات...</div>\n  <div class=\"unit-order-list\" id=\"unitCardOrderRows\" style=\"margin-top:11px\"></div>\n  <div class=\"assignment-actions\" style=\"justify-content:space-between;margin-top:14px\">\n   \n   <button class=\"btn primary\" id=\"saveUnitCardOrderButton\" type=\"button\" onclick=\"saveUnitCardOrder()\" disabled>حفظ الترتيب</button>\n  </div>\n  <div class=\"assignment-actions\" style=\"justify-content:space-between;margin-top:12px;padding-top:12px;border-top:1px solid #303744\">\n   <button class=\"btn danger\" id=\"clearUnitChannelButton\" type=\"button\" onclick=\"clearUnitChannelMessages()\">مسح كل رسائل الروم</button>\n   <button class=\"btn primary\" id=\"publishUnitCardsButton\" type=\"button\" disabled title=\"ينشر صورة البطاقة الثلاثية لكل عضو حسب الترتيب المحفوظ\">نشر جميع البطاقات الموحّدة</button>\n  </div>\n  <div class=\"muted\" style=\"margin-top:10px;line-height:1.8\">ملاحظة: مسح رسائل الروم يحذف الرسائل فقط ويحافظ على الأعضاء والتعيينات والترتيب. النشر الجماعي يرسل بطاقة صورة واحدة لكل عضو لديه تعيين فعال.</div>\n </div>\n</div>\n<div id=\"redlineCardManagerModal\" class=\"redline-card-manager-backdrop\" hidden aria-hidden=\"true\">\n <section class=\"redline-card-manager\" role=\"dialog\" aria-modal=\"true\" aria-labelledby=\"redlineCardManagerTitle\">\n  <header class=\"redline-card-manager-head\">\n   <div class=\"redline-card-manager-heading\">\n    <h2 id=\"redlineCardManagerTitle\">إضافة عضو إلى SWAT UNITS</h2>\n    <p>اختَر العضو والقطاع، واضبط City Rank وكود النداء ورتب Discord، ثم جهّز البطاقة وانشرها.</p>\n   </div>\n   <button class=\"btn danger redline-card-manager-close\" type=\"button\" onclick=\"closeRedlineCardManager()\">إغلاق ✕</button>\n  </header>\n  <div class=\"redline-card-manager-body\" id=\"redlineCardManagerBody\">\n   <section class=\"panel\" id=\"swatUnitBannerEditorPanel\" style=\"margin-top:16px\">\n    <div class=\"panelhead\"><div><h3>تصميم بطاقة SWAT UNITS الموحدة</h3><span class=\"sub\">قالب واحد محفوظ لكل الأعضاء؛ الاسم وCity Rank وCall Sign وصورة العضو تتغير تلقائيًا حسب العضو المختار.</span></div><span class=\"tag gray\" id=\"swatUnitBannerStateTag\">تحميل البيانات...</span></div>\n    <div class=\"panelbody\" id=\"swatUnitBannerEditorContent\"><div class=\"notice\">جاري تحميل أعضاء SWAT UNITS...</div></div>\n   </section>\n  </div>\n </section>\n</div>\n<div id=\"legacyAssignmentMarkup\" class=\"redline-hidden\" aria-hidden=\"true\"><div class=\"panel\">\n <div class=\"panelhead\"><div><h3>دليل الأفراد والتعيينات</h3><span class=\"sub\">كل عضو يظهر هنا مع رتب Discord والتعيين وكود النداء ورتبته الرسمية في المدينة، مع إمكانية نشر هويته في روم الهويات.</span></div><span class=\"tag gray\" id=\"assignmentMemberCount\">0 عضو</span></div>\n <div class=\"panelbody\">\n  <div class=\"assignment-toolbar\" style=\"margin-bottom:12px\">\n   <input id=\"assignmentSearch\" class=\"assignment-input\" style=\"flex:1;min-width:220px\" placeholder=\"ابحث باسم العضو أو Discord ID أو كود النداء...\" oninput=\"renderAssignmentRows()\">\n   <select id=\"assignmentFilter\" class=\"assignment-input\" style=\"min-width:170px\" onchange=\"renderAssignmentRows()\">\n    <option value=\"all\">كل الأعضاء</option><option value=\"assigned\">لديهم تعيين</option><option value=\"unassigned\">بدون تعيين</option><option value=\"outside\">ليسوا في السيرفر</option><option value=\"inactive\">حسابات موقوفة</option>\n   </select>\n  </div>\n  <div class=\"tablewrap\"><table><thead><tr><th>الفرد</th><th>Discord ID</th><th>رتبته الحالية في Discord</th><th>التعيين المسجل بالموقع</th><th>كود النداء</th><th>City Rank</th><th>حالة الحساب</th><th>هوية Discord</th><th>إدارة</th></tr></thead><tbody id=\"assignmentRows\"><tr><td colspan=\"9\">جارٍ تحميل الأعضاء...</td></tr></tbody></table></div>\n  <div class=\"muted\" style=\"margin-top:10px;line-height:1.8\">يمكن إضافة عضو يدويًا باستخدام Discord ID دون تسجيل دخوله للموقع. يجب أن يكون العضو موجودًا بالفعل في سيرفر Discord حتى يستطيع البوت جلب اسمه وصورته وإدارة رتبته. لا يتم تعيين رتبة أو كود نداء دون اختيارك وحفظك.</div>\n </div>\n</div>\n<div class=\"panel\" style=\"margin-bottom:15px\">\n <div class=\"panelhead\"><div><h3>رولات الديسكورد</h3><span class=\"sub\">كل رولات السيرفر مرتبة حسب موقعها، مع توضيح الرولات التي يستطيع البوت تعيينها والتي لا يستطيع</span></div><span class=\"tag gray\" id=\"assignmentRoleCount\">0 رتبة</span></div>\n <div class=\"panelbody\"><div id=\"assignmentBotRoleInfo\" class=\"muted\" style=\"margin-bottom:10px\"></div><div class=\"assignment-role-grid\" id=\"assignmentRoleCards\"><div class=\"muted\">جارٍ تحميل رتب Discord...</div></div></div>\n</div>\n<div id=\"assignmentModal\" class=\"assignment-modal\" hidden>\n <div class=\"assignment-modal-card\">\n  <div class=\"assignment-modal-head\">\n   <div><h3 style=\"margin:0\">إدارة تعيين الفرد</h3><div class=\"muted\" id=\"assignmentModalMember\"></div></div>\n   <button class=\"btn\" type=\"button\" onclick=\"closeAssignmentModal()\">إغلاق</button>\n  </div>\n  <div class=\"assignment-modal-body\">\n   <div id=\"assignmentLiveSummary\" class=\"notice\" style=\"margin:0\"></div>\n   <div class=\"assignment-field\">\n    <label>الرتب التي تريد تعيينها</label>\n    <div id=\"assignmentRankOptions\" class=\"assignment-role-grid\" style=\"grid-template-columns:repeat(2,minmax(0,1fr))\"></div>\n    <div class=\"muted\">يمكن اختيار أكثر من رتبة للشخص نفسه. الرتب غير المتاحة للبوت ستظهر مع سبب تعطيلها.</div>\n   </div>\n   <div class=\"assignment-field\">\n    <label for=\"assignmentCityRank\">الرتبة الرسمية في المدينة (City Rank)</label>\n    <select id=\"assignmentCityRank\" class=\"assignment-input\" style=\"width:100%\">\n     <option value=\"\">اختر رتبة المدينة</option>\n     <option value=\"swat_commander\">S.W.A.T COMMANDER</option>\n     <option value=\"deputy_swat_commander\">DEPUTY S.W.A.T COMMANDER</option>\n     <option value=\"swat_team_leader\">S.W.A.T TEAM LEADER</option>\n     <option value=\"swat_supervisor\">S.W.A.T SUPERVISOR</option>\n     <option value=\"swat_operator\">S.W.A.T OPERATOR</option>\n    </select>\n    <div class=\"muted\">هذه رتبة العضو الرسمية في المدينة، مستقلة عن Discord Roles والصلاحيات الإدارية.</div>\n    <button class=\"btn\" type=\"button\" id=\"saveCityRankButton\" onclick=\"saveAssignmentCityRank()\">حفظ City Rank فقط</button>\n   </div>\n   <div class=\"assignment-field\">\n    <div class=\"assignment-toolbar\" style=\"justify-content:space-between\">\n     <label for=\"assignmentCallsignSelect\">كود النداء</label>\n     <button class=\"btn\" type=\"button\" id=\"addCallsignButton\" onclick=\"addNextCallsign()\">＋ إضافة كود نداء جديد</button>\n    </div>\n    <select id=\"assignmentCallsignSelect\" class=\"assignment-input\" style=\"width:100%\"></select>\n    <div id=\"assignmentCallsignAvailability\" class=\"muted\" aria-live=\"polite\">الأكواد المحجوزة لأعضاء آخرين تظهر معطّلة.</div>\n   </div>\n   <div id=\"assignmentActionStatus\" class=\"muted\" aria-live=\"polite\"></div>\n   <div class=\"assignment-actions\">\n    <button class=\"btn primary\" id=\"assignmentSaveButton\" type=\"button\" onclick=\"submitStaffAssignment('assign')\">حفظ التعيين وإشعار العضو</button>\n    <button class=\"btn danger\" id=\"assignmentRemoveButton\" type=\"button\" onclick=\"submitStaffAssignment('remove')\">إنهاء التعيين وإزالة الرتبة</button>\n    <button class=\"btn\" type=\"button\" onclick=\"closeAssignmentModal()\">إلغاء</button>\n   </div>\n   <div class=\"muted\" style=\"line-height:1.8\">عند الحفظ، سيضيف البوت رتب Discord التي اخترتها ويحفظ التعيين وكود النداء في سجل الموقع. سيحاول إرسال رسالة خاصة رسمية؛ وإذا منع Discord الرسائل الخاصة، سيظل التعيين محفوظًا ولن تُزال الرتب.</div>\n  </div>\n </div>\n</div></div></section>\n"

function toNodeHeaders(headers, url) {
  const output = {};
  for (const [name, value] of headers.entries()) output[name.toLowerCase()] = value;
  output.host ||= url.host;
  output["x-forwarded-host"] ||= url.host;
  output["x-forwarded-proto"] ||= url.protocol.slice(0, -1);
  return output;
}
function toNodeQuery(searchParams) {
  const query = {};
  for (const [key, value] of searchParams.entries()) {
    if (Object.prototype.hasOwnProperty.call(query, key)) {
      query[key] = Array.isArray(query[key]) ? [...query[key], value] : [query[key], value];
    } else query[key] = value;
  }
  return query;
}
async function readBody(request) {
  if (["GET","HEAD"].includes(request.method.toUpperCase())) return undefined;
  const raw = await request.text();
  if (!raw) return undefined;
  const type = request.headers.get("content-type") || "";
  if (type.includes("application/json") || type.includes("+json")) {
    try { return JSON.parse(raw); } catch { return raw; }
  }
  return raw;
}
function createNodeResponse() {
  let statusCode = 200, body, completed = false;
  const headers = new Headers();
  const response = {
    setHeader(name,value) {
      const key=String(name);
      if(Array.isArray(value)){headers.delete(key);for(const item of value)headers.append(key,String(item));}
      else headers.set(key,String(value));
      return this;
    },
    status(code){statusCode=Number(code)||200;return this;},
    json(value){if(!headers.has("content-type"))headers.set("content-type","application/json; charset=utf-8");body=JSON.stringify(value);completed=true;return this;},
    send(value){if(value===undefined||value===null)body=null;else if(typeof value==="string"||value instanceof ArrayBuffer||ArrayBuffer.isView(value))body=value;else{if(!headers.has("content-type"))headers.set("content-type","application/json; charset=utf-8");body=JSON.stringify(value);}completed=true;return this;},
    redirect(statusOrUrl,maybeUrl){const destination=maybeUrl===undefined?statusOrUrl:maybeUrl;statusCode=maybeUrl===undefined?302:Number(statusOrUrl)||302;headers.set("location",String(destination));body=null;completed=true;return this;},
    end(value){body=value===undefined?null:value;completed=true;return this;}
  };
  return {response,toResponse(){
    if(!completed)return new Response("The API route did not produce a response.",{status:502,headers:{"content-type":"text/plain; charset=utf-8"}});
    if(statusCode===204||statusCode===304)body=null;
    return new Response(body,{status:statusCode,headers});
  }};
}
async function fetchDepartmentApi(request,url) {
  const req={
    method:request.method.toUpperCase(),
    url:url.pathname+url.search,
    headers:toNodeHeaders(request.headers,url),
    query:toNodeQuery(url.searchParams),
    body:await readBody(request),
    readableEnded:true,
    destroyed:true,
    socket:{encrypted:url.protocol==="https:"}
  };
  const nodeResponse=createNodeResponse();
  await adminMembers(req,nodeResponse.response);
  const response=nodeResponse.toResponse();
  if(request.method==="GET"&&url.searchParams.get("departmentAssignments")==="1"){
    try{
      const data=await response.clone().json();
      console.info(JSON.stringify({
        event:"department_assignments_loaded",
        status:response.status,
        members:Array.isArray(data.members)?data.members.length:0,
        discordRoles:Array.isArray(data.discordRoles)?data.discordRoles.length:0,
        roles:{
          swat:Array.isArray(data.rolesByDepartment?.swat)?data.rolesByDepartment.swat.length:0,
          sheriff:Array.isArray(data.rolesByDepartment?.sheriff)?data.rolesByDepartment.sheriff.length:0,
          fbi:Array.isArray(data.rolesByDepartment?.fbi)?data.rolesByDepartment.fbi.length:0
        },
        callsigns:{
          swat:Array.isArray(data.callsignsByDepartment?.swat)?data.callsignsByDepartment.swat.length:0,
          sheriff:Array.isArray(data.callsignsByDepartment?.sheriff)?data.callsignsByDepartment.sheriff.length:0,
          fbi:Array.isArray(data.callsignsByDepartment?.fbi)?data.callsignsByDepartment.fbi.length:0
        },
        hasCityRanks:Boolean(data.cityRanksByDepartment)
      }));
    }catch(error){
      console.warn("Department assignment response summary unavailable:",error?.message||"unknown");
    }
  }
  return response;
}
async function fetchAuditLogApi(request,url) {
  const req={
    method:request.method.toUpperCase(),
    url:url.pathname+url.search,
    headers:toNodeHeaders(request.headers,url),
    query:toNodeQuery(url.searchParams),
    body:await readBody(request),
    readableEnded:true,
    destroyed:true,
    socket:{encrypted:url.protocol==="https:"}
  };
  const nodeResponse=createNodeResponse();
  await auditLog(req,nodeResponse.response);
  return nodeResponse.toResponse();
}
async function fetchNotificationsSendApi(request,url) {
  const req={
    method:request.method.toUpperCase(),
    url:url.pathname+url.search,
    headers:toNodeHeaders(request.headers,url),
    query:toNodeQuery(url.searchParams),
    body:["GET","HEAD"].includes(request.method.toUpperCase())?undefined:await request.text(),
    readableEnded:true,
    destroyed:true,
    socket:{encrypted:url.protocol==="https:"}
  };
  const nodeResponse=createNodeResponse();
  await notificationsSend(req,nodeResponse.response);
  return nodeResponse.toResponse();
}
const SWAT_UNIT_BANNER_RUNTIME_PATCH = "<script id=\"swatUnitBannerRuntimePatch\">\n(function(){\n const $=id=>document.getElementById(id);\n const esc=value=>String(value==null?\"\":value).replace(/[&<>\"']/g,char=>({\"&\":\"&amp;\",\"<\":\"&lt;\",\">\":\"&gt;\",'\"':\"&quot;\",\"'\":\"&#39;\"}[char]));\nconst SWAT_UNIT_BANNER_DEFAULTS={\n font:\"condensed\",overlayColor:\"#000000\",overlayOpacity:0,\n name:{x:335,y:185,size:46,width:520,rotation:0,color:\"#f4f5f7\"},\n rank:{x:330,y:390,size:27,width:420,rotation:0,color:\"#f4f5f7\"},\n callsign:{x:735,y:390,size:29,width:280,rotation:0,color:\"#f4f5f7\"},\n avatar:{x:940,y:280,size:220,zoom:1,cropX:0,cropY:0}\n};\nconst swatUnitBannerState={\n data:null,members:[],selectedId:\"\",design:JSON.parse(JSON.stringify(SWAT_UNIT_BANNER_DEFAULTS)),\n templateUrl:\"\",templateImage:null,memberImage:null,dragging:false,dragField:\"\"\n};\nconst swatUnitBannerFonts={\n condensed:'\"Noto Sans Condensed\",\"Arial Narrow\",\"Noto Kufi Arabic\",Arial,sans-serif',\n discord:'Inter,\"Noto Kufi Arabic\",Arial,sans-serif',\n inter:'Inter,\"Noto Kufi Arabic\",Arial,sans-serif',\n arabic:'\"Noto Sans Arabic\",\"Noto Kufi Arabic\",Arial,sans-serif',\n serif:'Georgia,\"Noto Naskh Arabic\",serif'\n};\nfunction swatUnitBannerDesignFrom(value){\n const result=JSON.parse(JSON.stringify(SWAT_UNIT_BANNER_DEFAULTS));\n if(!value||typeof value!==\"object\")return result;\n for(const key of [\"name\",\"rank\",\"callsign\",\"avatar\"])if(value[key]&&typeof value[key]===\"object\")result[key]={...result[key],...value[key]};\n for(const key of [\"font\",\"overlayColor\",\"overlayOpacity\"])if(value[key]!==undefined)result[key]=value[key];\n return result;\n}\nfunction swatUnitBannerMember(){return swatUnitBannerState.members.find(member=>String(member.discord_user_id)===String(swatUnitBannerState.selectedId))||null;}\nfunction swatUnitBannerAssignment(member){const item=member?.departments?.swat;return item?.status===\"assigned\"?item:null;}\nfunction swatUnitBannerRankLabel(member){\n const assignment=swatUnitBannerAssignment(member);\n if(!assignment)return \"غير محدد\";\n const rank=swatUnitBannerState.data?.cityRanksByDepartment?.swat?.find(item=>String(item.key)===String(assignment.city_rank_key));\n return rank?.label||assignment.city_rank_label||assignment.city_rank_key||\"غير محدد\";\n}\nfunction swatUnitBannerCallSign(member){\n const value=swatUnitBannerAssignment(member)?.callsign||\"\";\n return value?value.replace(/^Alpha\\s+(\\d+)$/i,\"Alpha-$1\"):\"غير محدد\";\n}\nfunction swatUnitBannerText(member,key){\n if(!member)return \"\";\n if(key===\"name\")return member.display_name||member.username||\"SWAT MEMBER\";\n if(key===\"rank\")return swatUnitBannerRankLabel(member);\n if(key===\"callsign\")return swatUnitBannerCallSign(member);\n return \"\";\n}\nfunction swatUnitBannerImage(src){\n return new Promise((resolve,reject)=>{\n  if(!src){reject(new Error(\"No image source\"));return;}\n  const img=new Image();\n  if(!String(src).startsWith(\"data:\"))img.crossOrigin=\"anonymous\";\n  img.onload=()=>resolve(img);\n  img.onerror=()=>reject(new Error(\"تعذّر تحميل الصورة.\"));\n  img.src=src;\n });\n}\nfunction swatUnitBannerStatus(message,type=\"\"){\n const tag=$(\"swatUnitBannerStateTag\"),note=$(\"swatUnitBannerActionStatus\");\n if(tag){tag.textContent=message||\"\";tag.className=\"tag \"+(type===\"success\"?\"success\":type===\"error\"?\"warn\":\"\");}\n if(note){note.textContent=message||\"\";note.className=\"redline-status \"+(type===\"error\"?\"error\":type===\"success\"?\"success\":\"\");}\n}\nasync function swatUnitBannerApi(body){\n const response=await fetch(\"/api/admin/members?departmentAssignments=1\",{\n  method:body?\"POST\":\"GET\",credentials:\"same-origin\",cache:\"no-store\",\n  headers:body?{\"Content-Type\":\"application/json\"}:{},\n  body:body?JSON.stringify(body):undefined\n });\n const result=await response.json().catch(()=>({}));\n if(!response.ok||result.ok===false)throw new Error(result.error||\"تعذّر تنفيذ العملية.\");\n return result;\n}\nfunction renderSwatUnitBannerLoading(message){\n const root=$(\"swatUnitBannerEditorContent\");\n if(root)root.innerHTML='<div class=\"notice\">'+esc(message)+'</div>';\n}\nasync function loadSwatUnitBannerEditor(){\n const root=$(\"swatUnitBannerEditorContent\");if(!root)return;\n renderSwatUnitBannerLoading(\"جاري تحميل أعضاء SWAT UNITS والقالب المحفوظ...\");\n try{\n  const result=await swatUnitBannerApi(null);\n  swatUnitBannerState.data=result;\n  swatUnitBannerState.members=(result.members||[]).filter(member=>\n   member.is_active!==false&&!member.is_banned&&swatUnitBannerAssignment(member)\n  );\n  swatUnitBannerState.design=swatUnitBannerDesignFrom(result.swatUnitBanner?.design);\n  swatUnitBannerState.templateUrl=String(result.swatUnitBanner?.templateUrl||\"\");\n  swatUnitBannerState.templateImage=null;\n  swatUnitBannerState.memberImage=null;\n  if(swatUnitBannerState.templateUrl){\n   try{swatUnitBannerState.templateImage=await swatUnitBannerImage(swatUnitBannerState.templateUrl);}\n   catch(error){console.warn(\"SWAT UNITS saved banner could not load:\",error.message);}\n  }\n  if(!swatUnitBannerState.members.length){\n   renderSwatUnitBannerLoading(\"لا يوجد أعضاء نشطون لديهم تعيين S.W.A.T. أضف تعيينًا من تبويب S.W.A.T أولًا.\");\n   swatUnitBannerStatus(\"لا توجد بيانات أعضاء\",\"error\");return;\n  }\n  if(!swatUnitBannerState.members.some(member=>String(member.discord_user_id)===String(swatUnitBannerState.selectedId))){\n   swatUnitBannerState.selectedId=String(swatUnitBannerState.members[0].discord_user_id);\n  }\n  root.innerHTML=\n   '<div class=\"swat-unit-banner-layout\">'+\n    '<div class=\"swat-unit-banner-preview-column\">'+\n     '<canvas id=\"swatUnitBannerCanvas\" width=\"1100\" height=\"550\" aria-label=\"معاينة بطاقة SWAT UNITS\"></canvas>'+\n     '<div class=\"redline-muted\" style=\"margin-top:8px\">اسحب العنصر المحدد داخل البطاقة لتغيير مكانه. المعاينة تعرض بيانات العضو الحقيقية.</div>'+\n    '</div>'+\n    '<div class=\"swat-unit-banner-controls\">'+\n     '<div class=\"redline-field\"><label for=\"swatUnitBannerMember\">اختر عضو SWAT UNITS</label><select id=\"swatUnitBannerMember\" class=\"redline-control\">'+swatUnitBannerState.members.map(member=>'<option value=\"'+esc(member.discord_user_id)+'\" '+(String(member.discord_user_id)===swatUnitBannerState.selectedId?\"selected\":\"\")+'>'+esc(member.display_name||member.username||member.discord_user_id)+' • '+esc(swatUnitBannerCallSign(member))+'</option>').join(\"\")+'</select></div>'+\n     '<div class=\"redline-field\"><label for=\"swatUnitBannerTemplateFile\">القالب الموحد لكل الأعضاء</label><input id=\"swatUnitBannerTemplateFile\" class=\"redline-control\" type=\"file\" accept=\"image/png,image/webp\"><div class=\"redline-muted\">ارفع الخلفية مرة واحدة بدون اسم أو رتبة أو Call Sign. نفس الخلفية ستُستخدم لكل أعضاء SWAT UNITS.</div><div class=\"swat-unit-banner-inline\"><button class=\"btn\" type=\"button\" id=\"swatUnitBannerUploadButton\">رفع / استبدال القالب</button><span class=\"redline-muted\" id=\"swatUnitBannerTemplateStatus\">'+(swatUnitBannerState.templateUrl?\"القالب المحفوظ جاهز\":\"لم يتم حفظ قالب بعد\")+'</span></div></div>'+\n     '<div class=\"redline-field\"><label for=\"swatUnitBannerElement\">اختر العنصر الذي تريد تعديله</label><select id=\"swatUnitBannerElement\" class=\"redline-control\"><option value=\"avatar\">صورة العضو</option><option value=\"name\">اسم العضو</option><option value=\"rank\">City Rank</option><option value=\"callsign\">Call Sign</option></select></div>'+\n     '<div id=\"swatUnitBannerRanges\"></div>'+\n     '<div class=\"swat-unit-banner-two-col\">'+\n      '<div class=\"redline-field\"><label for=\"swatUnitBannerFont\">خط النصوص</label><select id=\"swatUnitBannerFont\" class=\"redline-control\"><option value=\"condensed\">مكثّف / عسكري</option><option value=\"discord\">Discord</option><option value=\"inter\">Inter</option><option value=\"arabic\">Noto Arabic</option><option value=\"serif\">Serif</option></select></div>'+\n      '<div class=\"redline-field\"><label for=\"swatUnitBannerTextColor\">لون العنصر النصي</label><input id=\"swatUnitBannerTextColor\" type=\"color\" value=\"'+esc(swatUnitBannerState.design.name.color)+'\"></div>'+\n      '<div class=\"redline-field\"><label for=\"swatUnitBannerOverlayColor\">لون التعتيم</label><input id=\"swatUnitBannerOverlayColor\" type=\"color\" value=\"'+esc(swatUnitBannerState.design.overlayColor)+'\"></div>'+\n      '<div class=\"redline-field\"><label for=\"swatUnitBannerOpacity\">شفافية التعتيم</label><div class=\"swat-unit-banner-opacity\"><input id=\"swatUnitBannerOpacity\" type=\"range\" min=\"0\" max=\"70\" step=\"1\" value=\"'+esc(swatUnitBannerState.design.overlayOpacity)+'\"><output id=\"swatUnitBannerOpacityValue\">'+esc(swatUnitBannerState.design.overlayOpacity)+'%</output></div></div>'+\n     '</div>'+\n     '<div class=\"redline-actions\"><button class=\"btn\" type=\"button\" id=\"swatUnitBannerSaveButton\">حفظ تصميم البطاقة</button><button class=\"btn primary\" type=\"button\" id=\"swatUnitBannerPublishButton\">نشر / تحديث بطاقة العضو المختار</button><button class=\"btn danger\" type=\"button\" id=\"swatUnitBannerPublishAllButton\">نشر / تحديث بطاقات جميع أعضاء SWAT</button></div>'+\n     '<div id=\"swatUnitBannerActionStatus\" class=\"redline-status\" aria-live=\"polite\">القالب والتنسيق محفوظان بشكل مستقل عن بانر الترحيب.</div>'+\n    '</div>'+\n   '</div>';\n  $(\"swatUnitBannerMember\").addEventListener(\"change\",async event=>{\n   swatUnitBannerState.selectedId=event.target.value;\n   swatUnitBannerState.memberImage=null;\n   await swatUnitBannerLoadSelectedAvatar();\n   await redrawSwatUnitBanner();\n  });\n  $(\"swatUnitBannerElement\").addEventListener(\"change\",updateSwatUnitBannerControls);\n  $(\"swatUnitBannerFont\").value=swatUnitBannerState.design.font;\n  $(\"swatUnitBannerFont\").addEventListener(\"change\",event=>{swatUnitBannerState.design.font=event.target.value;redrawSwatUnitBanner();});\n  $(\"swatUnitBannerTextColor\").addEventListener(\"input\",event=>{\n   const key=$(\"swatUnitBannerElement\").value;\n   if(key!==\"avatar\")swatUnitBannerState.design[key].color=event.target.value;\n   redrawSwatUnitBanner();\n  });\n  $(\"swatUnitBannerOverlayColor\").addEventListener(\"input\",event=>{swatUnitBannerState.design.overlayColor=event.target.value;redrawSwatUnitBanner();});\n  $(\"swatUnitBannerOpacity\").addEventListener(\"input\",event=>{\n   swatUnitBannerState.design.overlayOpacity=Number(event.target.value);\n   $(\"swatUnitBannerOpacityValue\").textContent=event.target.value+\"%\";\n   redrawSwatUnitBanner();\n  });\n  $(\"swatUnitBannerUploadButton\").addEventListener(\"click\",uploadSwatUnitBannerTemplate);\n  $(\"swatUnitBannerSaveButton\").addEventListener(\"click\",saveSwatUnitBannerDesign);\n  $(\"swatUnitBannerPublishButton\").addEventListener(\"click\",publishSwatUnitBannerMember);\n  $(\"swatUnitBannerPublishAllButton\").addEventListener(\"click\",publishSwatUnitBannerAll);\n  bindSwatUnitBannerDrag();\n  await swatUnitBannerLoadSelectedAvatar();\n  updateSwatUnitBannerControls();\n  await redrawSwatUnitBanner();\n  swatUnitBannerStatus(swatUnitBannerState.templateImage?\"القالب الموحد جاهز للمعاينة\":\"ارفع قالب البطاقة أو تحقق من القالب المحفوظ\");\n }catch(error){\n  renderSwatUnitBannerLoading(\"تعذّر تحميل محرر SWAT UNITS: \"+error.message);\n  swatUnitBannerStatus(\"تعذّر التحميل\",\"error\");\n }\n}\nasync function swatUnitBannerLoadSelectedAvatar(){\n const member=swatUnitBannerMember();swatUnitBannerState.memberImage=null;\n if(!member?.avatar_url)return;\n try{swatUnitBannerState.memberImage=await swatUnitBannerImage(member.avatar_url);}\n catch(error){console.warn(\"SWAT member avatar unavailable:\",error.message);}\n}\nfunction drawSwatUnitBannerFallback(ctx){\n const gradient=ctx.createLinearGradient(0,0,1100,550);\n gradient.addColorStop(0,\"#090b10\");gradient.addColorStop(.5,\"#171016\");gradient.addColorStop(1,\"#080a0e\");\n ctx.fillStyle=gradient;ctx.fillRect(0,0,1100,550);\n ctx.strokeStyle=\"#d92735\";ctx.lineWidth=5;ctx.strokeRect(10,10,1080,530);\n ctx.strokeStyle=\"rgba(237,53,69,.55)\";ctx.lineWidth=2;ctx.strokeRect(24,24,1052,502);\n ctx.fillStyle=\"#ed3545\";ctx.font=\"900 26px Arial\";ctx.textAlign=\"left\";ctx.fillText(\"REDLINE S.W.A.T\",52,62);\n ctx.fillStyle=\"#9ea4ad\";ctx.font=\"bold 14px Arial\";ctx.fillText(\"SPECIAL WEAPONS AND TACTICS\",54,86);\n ctx.fillStyle=\"#d4d8df\";ctx.font=\"900 17px Arial\";ctx.textAlign=\"center\";ctx.fillText(\"CITY RANK\",330,350);ctx.fillText(\"CALL SIGN\",735,350);\n ctx.strokeStyle=\"rgba(237,53,69,.9)\";ctx.lineWidth=2;ctx.strokeRect(820,150,230,260);ctx.beginPath();ctx.moveTo(44,270);ctx.lineTo(790,270);ctx.stroke();\n ctx.fillStyle=\"#fff\";ctx.font=\"bold 18px Arial\";ctx.fillText(\"SWAT UNITS MEMBER CARD\",550,500);\n}\nasync function redrawSwatUnitBanner(){\n const canvas=$(\"swatUnitBannerCanvas\");if(!canvas)return;\n const ctx=canvas.getContext(\"2d\"),design=swatUnitBannerState.design,member=swatUnitBannerMember();\n ctx.clearRect(0,0,1100,550);\n if(swatUnitBannerState.templateImage)ctx.drawImage(swatUnitBannerState.templateImage,0,0,1100,550);else drawSwatUnitBannerFallback(ctx);\n if(design.overlayOpacity>0){ctx.save();ctx.globalAlpha=Number(design.overlayOpacity)/100;ctx.fillStyle=design.overlayColor;ctx.fillRect(0,0,1100,550);ctx.restore();}\n const avatar=design.avatar,photo=swatUnitBannerState.memberImage,area={x:avatar.x-avatar.size/2,y:avatar.y-avatar.size/2,w:avatar.size,h:avatar.size};\n if(photo){\n  const scale=Math.max(area.w/photo.width,area.h/photo.height)*Number(avatar.zoom||1),w=photo.width*scale,h=photo.height*scale;\n  const x=area.x+(area.w-w)/2+Number(avatar.cropX||0)*2.1,y=area.y+(area.h-h)/2+Number(avatar.cropY||0)*2.1;\n  ctx.save();ctx.beginPath();ctx.rect(area.x,area.y,area.w,area.h);ctx.clip();ctx.drawImage(photo,x,y,w,h);ctx.restore();\n }else{\n  ctx.fillStyle=\"#202632\";ctx.fillRect(area.x,area.y,area.w,area.h);ctx.fillStyle=\"#f4f5f7\";ctx.font=\"bold 18px Arial\";ctx.textAlign=\"center\";ctx.fillText(\"MEMBER PHOTO\",avatar.x,avatar.y);\n }\n ctx.save();ctx.strokeStyle=\"#ed3545\";ctx.lineWidth=5;ctx.strokeRect(area.x,area.y,area.w,area.h);ctx.restore();\n const font=swatUnitBannerFonts[design.font]||swatUnitBannerFonts.condensed;\n for(const key of [\"name\",\"rank\",\"callsign\"]){\n  const p=design[key],value=swatUnitBannerText(member,key);if(!p||!value)continue;\n  ctx.save();ctx.translate(Number(p.x),Number(p.y));ctx.rotate(Number(p.rotation||0)*Math.PI/180);ctx.textAlign=\"center\";ctx.textBaseline=\"middle\";\n  ctx.font=\"900 \"+Number(p.size)+\"px \"+font;ctx.shadowColor=\"rgba(0,0,0,.96)\";ctx.shadowBlur=4;ctx.shadowOffsetX=1;ctx.shadowOffsetY=2;\n  ctx.lineWidth=Math.max(1,Number(p.size)*.045);ctx.strokeStyle=\"rgba(0,0,0,.55)\";ctx.strokeText(value,0,0,Number(p.width));ctx.fillStyle=p.color||\"#f4f5f7\";ctx.fillText(value,0,0,Number(p.width));ctx.restore();\n }\n updateSwatUnitBannerControlValues();\n}\nfunction swatUnitBannerRange(property,label,min,max,step,value){\n return '<div class=\"redline-field swat-unit-banner-range\"><label for=\"swatUnitBannerRange_'+property+'\"><span>'+label+'</span><output id=\"swatUnitBannerRangeValue_'+property+'\">'+esc(value)+'</output></label><input id=\"swatUnitBannerRange_'+property+'\" data-swat-unit-banner-range=\"'+property+'\" class=\"redline-control\" type=\"range\" min=\"'+min+'\" max=\"'+max+'\" step=\"'+step+'\" value=\"'+esc(value)+'\"></div>';\n}\nfunction updateSwatUnitBannerControls(){\n const field=$(\"swatUnitBannerElement\")?.value||\"avatar\",p=swatUnitBannerState.design[field],root=$(\"swatUnitBannerRanges\");if(!p||!root)return;\n const specs=field===\"avatar\"\n  ?[[\"x\",\"الموضع الأفقي للصورة\",0,1100,1],[\"y\",\"الموضع الرأسي للصورة\",0,550,1],[\"size\",\"حجم الصورة\",80,500,1],[\"zoom\",\"تقريب الصورة\",1,3,.05]]\n  :[[\"x\",\"الموضع الأفقي\",0,1100,1],[\"y\",\"الموضع الرأسي\",0,550,1],[\"size\",\"حجم الخط\",10,90,1],[\"width\",\"عرض النص\",50,1000,5],[\"rotation\",\"زاوية الدوران\",-45,45,1]];\n root.innerHTML=specs.map(([key,label,min,max,step])=>swatUnitBannerRange(key,label,min,max,step,p[key])).join(\"\");\n root.querySelectorAll(\"[data-swat-unit-banner-range]\").forEach(input=>input.addEventListener(\"input\",()=>{\n  const property=input.dataset.swatUnitBannerRange;p[property]=Number(input.value);\n  const output=$(\"swatUnitBannerRangeValue_\"+property);if(output)output.textContent=input.value;\n  redrawSwatUnitBanner();\n }));\n const color=$(\"swatUnitBannerTextColor\");if(color){color.disabled=field===\"avatar\";if(field!==\"avatar\")color.value=p.color||\"#f4f5f7\";}\n updateSwatUnitBannerControlValues();\n}\nfunction updateSwatUnitBannerControlValues(){\n const field=$(\"swatUnitBannerElement\")?.value||\"avatar\",p=swatUnitBannerState.design[field];if(!p)return;\n for(const property of [\"x\",\"y\",\"size\",\"width\",\"rotation\",\"zoom\"]){\n  const input=$(\"swatUnitBannerRange_\"+property),output=$(\"swatUnitBannerRangeValue_\"+property);\n  if(input&&input.value!==String(p[property]))input.value=p[property];\n  if(output)output.textContent=String(p[property]);\n }\n}\nfunction bindSwatUnitBannerDrag(){\n const canvas=$(\"swatUnitBannerCanvas\");if(!canvas||canvas.dataset.bound)return;canvas.dataset.bound=\"1\";\n canvas.addEventListener(\"pointerdown\",event=>{\n  swatUnitBannerState.dragging=true;\n  swatUnitBannerState.dragField=$(\"swatUnitBannerElement\")?.value||\"avatar\";\n  canvas.setPointerCapture(event.pointerId);\n });\n canvas.addEventListener(\"pointermove\",event=>{\n  if(!swatUnitBannerState.dragging)return;\n  const rect=canvas.getBoundingClientRect();if(!rect.width||!rect.height)return;\n  const item=swatUnitBannerState.design[swatUnitBannerState.dragField];\n  item.x=Math.max(0,Math.min(1100,(event.clientX-rect.left)*1100/rect.width));\n  item.y=Math.max(0,Math.min(550,(event.clientY-rect.top)*550/rect.height));\n  updateSwatUnitBannerControlValues();redrawSwatUnitBanner();\n });\n [\"pointerup\",\"pointercancel\",\"lostpointercapture\"].forEach(type=>canvas.addEventListener(type,()=>{swatUnitBannerState.dragging=false;}));\n}\nasync function uploadSwatUnitBannerTemplate(){\n const file=$(\"swatUnitBannerTemplateFile\")?.files?.[0];\n if(!file){swatUnitBannerStatus(\"اختر صورة القالب أولًا\",\"error\");return;}\n if(![\"image/png\",\"image/webp\"].includes(file.type)||file.size>1900000){swatUnitBannerStatus(\"القالب يجب أن يكون PNG أو WEBP وأقل من 1.9MB\",\"error\");return;}\n const button=$(\"swatUnitBannerUploadButton\");if(button)button.disabled=true;\n try{\n  const data=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=reject;reader.readAsDataURL(file);});\n  const result=await swatUnitBannerApi({action:\"save_swat_unit_banner_template\",image_data:data});\n  swatUnitBannerState.templateUrl=result.url;swatUnitBannerState.templateImage=await swatUnitBannerImage(result.url);\n  $(\"swatUnitBannerTemplateStatus\").textContent=\"تم رفع القالب الموحد وحفظه\";\n  await redrawSwatUnitBanner();swatUnitBannerStatus(\"تم حفظ قالب SWAT UNITS بنجاح\",\"success\");\n }catch(error){swatUnitBannerStatus(\"فشل رفع القالب: \"+error.message,\"error\");}\n finally{if(button)button.disabled=false;}\n}\nasync function saveSwatUnitBannerDesign(){\n const button=$(\"swatUnitBannerSaveButton\");if(button)button.disabled=true;\n try{\n  const result=await swatUnitBannerApi({action:\"save_swat_unit_banner_design\",design:swatUnitBannerState.design});\n  swatUnitBannerState.design=swatUnitBannerDesignFrom(result.design);\n  swatUnitBannerStatus(\"تم حفظ مواقع العناصر والألوان والخط\",\"success\");\n  updateSwatUnitBannerControls();await redrawSwatUnitBanner();\n }catch(error){swatUnitBannerStatus(\"فشل حفظ التصميم: \"+error.message,\"error\");}\n finally{if(button)button.disabled=false;}\n}\nasync function publishSwatUnitBannerMember(){\n const member=swatUnitBannerMember(),id=String(member?.discord_user_id||\"\");\n if(!id||!swatUnitBannerAssignment(member)){swatUnitBannerStatus(\"اختر عضوًا لديه تعيين S.W.A.T\",\"error\");return;}\n if(!swatUnitBannerState.templateImage){swatUnitBannerStatus(\"احفظ قالب البطاقة الموحد أولًا\",\"error\");return;}\n const button=$(\"swatUnitBannerPublishButton\");if(button)button.disabled=true;\n try{\n  await redrawSwatUnitBanner();\n  const imageData=$(\"swatUnitBannerCanvas\").toDataURL(\"image/png\");\n  const result=await swatUnitBannerApi({action:\"publish_department_member_card\",discord_user_id:id,image_data:imageData});\n  swatUnitBannerStatus(result.updated?\"تم تحديث بطاقة العضو الموجودة في Discord\":\"تم نشر بطاقة العضو في Discord\",\"success\");\n }catch(error){swatUnitBannerStatus(\"تعذّر نشر البطاقة: \"+error.message,\"error\");}\n finally{if(button)button.disabled=false;}\n}\n\n\nasync function publishSwatUnitBannerAll(){\n if(swatUnitBannerState.busy)return;\n if(!swatUnitBannerState.templateImage){swatUnitBannerStatus(\"احفظ قالب البطاقة الموحد أولًا\",\"error\");return;}\n const members=swatUnitBannerState.members||[];\n if(!members.length){swatUnitBannerStatus(\"لا توجد أعضاء SWAT نشطون للنشر\",\"error\");return;}\n if(members.length>100){swatUnitBannerStatus(\"عدد الأعضاء أكبر من الحد الآمن للنشر في عملية واحدة (100)\",\"error\");return;}\n if(!window.confirm(\"سيتم نشر أو تحديث \"+members.length+\" بطاقة في روم SWAT UNITS بالقالب الموحد. البطاقات الموجودة سيتم تحديثها بدل تكرارها، ولن يتم مسح رسائل الروم. متابعة؟\"))return;\n const button=$(\"swatUnitBannerPublishAllButton\");\n const single=$(\"swatUnitBannerPublishButton\");\n const previousId=swatUnitBannerState.selectedId;\n swatUnitBannerState.busy=true;\n if(button)button.disabled=true;\n if(single)single.disabled=true;\n let published=0;\n const failures=[];\n try{\n  for(let index=0;index<members.length;index++){\n   const item=members[index],id=String(item.discord_user_id||\"\");\n   try{\n    swatUnitBannerState.selectedId=id;\n    await swatUnitBannerLoadSelectedAvatar();\n    await redrawSwatUnitBanner();\n    const canvas=$(\"swatUnitBannerCanvas\");\n    if(!canvas)throw new Error(\"معاينة البطاقة غير جاهزة\");\n    const imageData=canvas.toDataURL(\"image/png\");\n    await swatUnitBannerApi({action:\"publish_department_member_card\",discord_user_id:id,image_data:imageData});\n    published++;\n   }catch(error){\n    failures.push((item.display_name||item.username||id)+\": \"+(error.message||\"تعذّر النشر\"));\n   }\n   swatUnitBannerStatus(\"جارٍ نشر وتحديث البطاقات: \"+(index+1)+\" / \"+members.length+\" • نجاح \"+published+(failures.length?\" • تعذّر \"+failures.length:\"\"));\n  }\n  swatUnitBannerState.selectedId=previousId;\n  const select=$(\"swatUnitBannerMember\");\n  if(select)select.value=previousId;\n  await swatUnitBannerLoadSelectedAvatar();\n  await redrawSwatUnitBanner();\n  if(failures.length)swatUnitBannerStatus(\"اكتمل النشر جزئيًا: نجح \"+published+\" من \"+members.length+\". أول خطأ: \"+failures[0],\"error\");\n  else swatUnitBannerStatus(\"اكتمل تحديث جميع بطاقات SWAT UNITS بنجاح (\"+published+\" بطاقة).\",\"success\");\n }finally{\n  swatUnitBannerState.busy=false;\n  if(button)button.disabled=false;\n  if(single)single.disabled=false;\n }\n}\n\n window.loadSwatUnitBannerEditor=loadSwatUnitBannerEditor;\n window.publishSwatUnitBannerAll=publishSwatUnitBannerAll;\n})();\n</script>";

const CITY_RANK_RUNTIME_PATCH = `<script id="redlineCityRankRuntimePatch">
(function(){
 const ranks=[
  ["swat_commander","S.W.A.T COMMANDER"],
  ["deputy_swat_commander","DEPUTY S.W.A.T COMMANDER"],
  ["swat_team_leader","S.W.A.T TEAM LEADER"],
  ["swat_supervisor","S.W.A.T SUPERVISOR"],
  ["swat_operator","S.W.A.T OPERATOR"]
 ];
 function ensureCityRankOptions(){
  const select=document.getElementById("assignmentCityRank");
  if(!select)return;
  const previous=String(select.value||"");
  const existing=Array.from(select.options||[]).map(option=>String(option.value));
  const complete=ranks.every(([value])=>existing.includes(value));
  if(!complete){
   select.innerHTML='<option value="">اختر City Role</option>'+
    ranks.map(([value,label])=>'<option value="'+value+'">'+label+'</option>').join("");
  }
  select.style.display="";
  select.removeAttribute("aria-hidden");
  select.removeAttribute("tabindex");
  select.style.width="100%";
  select.style.colorScheme="dark";
  if(ranks.some(([value])=>value===previous))select.value=previous;
 }
 function patchOpenHandler(){
  const current=window.openAssignmentModal;
  if(typeof current!=="function"||current.__redlineCityRankPatched)return;
  const wrapped=function(){
   ensureCityRankOptions();
   const result=current.apply(this,arguments);
   ensureCityRankOptions();
   return result;
  };
  wrapped.__redlineCityRankPatched=true;
  window.openAssignmentModal=wrapped;
 }
 function initialise(){
  ensureCityRankOptions();
  patchOpenHandler();
 }
 if(document.readyState==="loading"){
  document.addEventListener("DOMContentLoaded",initialise,{once:true});
 }else initialise();
 document.addEventListener("click",function(event){
  if(event.target&&event.target.closest&&event.target.closest('[onclick*="openAssignmentModal"]')){
   ensureCityRankOptions();
   patchOpenHandler();
   window.setTimeout(ensureCityRankOptions,0);
  }
 },true);
})();
</script>`;
// Design layer V4 (redline-design-v4.css/js): injected after every other patch so it is last in the cascade.
const REDLINE_DESIGN_LAYER_TAGS = '<link rel="stylesheet" id="redlineDesignV4" href="/redline-design-v4.css?v=4.0.0"><script src="/redline-design-v4.js?v=4.0.0" defer></script>';
const REDLINE_CARD_MANAGER_RUNTIME_PATCH = `<script id="redlineCardManagerRuntimePatch">
(function(){
  const nodeIds=["redlineDepartmentTabs","redlineDepartmentNotice","redlineDepartmentWorkspace"];
  const markers=new Map();
  function openManager(){
    const modal=document.getElementById("redlineCardManagerModal");
    const body=document.getElementById("redlineCardManagerBody");
    if(!modal||!body)return;
    for(const id of nodeIds){
      const node=document.getElementById(id);
      if(!node)continue;
      if(!markers.has(id)&&node.parentNode){
        const marker=document.createComment("redline-card-manager:"+id);
        node.parentNode.insertBefore(marker,node);
        markers.set(id,marker);
      }
      body.appendChild(node);
    }
    modal.hidden=false;
    modal.setAttribute("aria-hidden","false");
    document.body.classList.add("redline-card-manager-open");
    const focusTarget=document.getElementById("redlineDeptMember")||document.getElementById("redlineCardMember")||modal.querySelector(".redline-card-manager-close");
    if(focusTarget&&typeof focusTarget.focus==="function")focusTarget.focus({preventScroll:true});
    if(typeof window.loadSwatUnitBannerEditor==="function")window.loadSwatUnitBannerEditor();
  }
  function closeManager(){
    const modal=document.getElementById("redlineCardManagerModal");
    if(!modal||modal.hidden)return;
    modal.hidden=true;
    modal.setAttribute("aria-hidden","true");
    for(const id of nodeIds){
      const node=document.getElementById(id);
      const marker=markers.get(id);
      if(node&&marker&&marker.parentNode)marker.parentNode.insertBefore(node,marker);
      if(marker)marker.remove();
      markers.delete(id);
    }
    document.body.classList.remove("redline-card-manager-open");
    const button=document.getElementById("openRedlineCardManagerButton");
    if(button)button.focus({preventScroll:true});
  }
  function syncMemberSelect(fromId,toId){
    const from=document.getElementById(fromId);
    const to=document.getElementById(toId);
    if(!from||!to||from.value===to.value)return;
    to.value=from.value;
    to.dispatchEvent(new Event("change",{bubbles:true}));
  }
  window.openRedlineCardManager=openManager;
  window.closeRedlineCardManager=closeManager;
  document.addEventListener("change",function(event){
    const id=event.target&&event.target.id;
    if(id==="redlineCardMember")syncMemberSelect("redlineCardMember","redlineDeptMember");
    else if(id==="redlineDeptMember")syncMemberSelect("redlineDeptMember","redlineCardMember");
  });
  const modal=document.getElementById("redlineCardManagerModal");
  if(modal){
    modal.addEventListener("click",function(event){if(event.target===modal)closeManager();});
  }
  document.addEventListener("keydown",function(event){
    const current=document.getElementById("redlineCardManagerModal");
    if(event.key==="Escape"&&current&&!current.hidden)closeManager();
  });
})();
</script>`;

const RESIGNATION_PAGE_HTML = "<section class=\"page\" id=\"page-leaves\">\n\n<div id=\"leaveHubHome\" class=\"leave-hub-screen\">\n <header class=\"leave-hub-hero\">\n  <div class=\"leave-hub-hero-copy\"><span class=\"leave-hub-eyebrow\"><i></i> PERSONNEL SERVICES • S.W.A.T. REDLINE</span><h2>الإجازات والاستقالات</h2><p>اختر الخدمة التي تريد الدخول إليها. تابع طلباتك وقرارات الإدارة من مكان واحد.</p></div>\n  <div class=\"leave-hub-hero-mark\" aria-hidden=\"true\"><span>RL</span><i></i></div>\n </header>\n <div class=\"leave-hub-choice-heading\"><div><span class=\"leave-hub-section-kicker\">اختر الخدمة</span><h3>بوابة شؤون الأفراد</h3></div><span class=\"leave-hub-choice-hint\">اختر إحدى البطاقتين للمتابعة <b>←</b></span></div>\n <div class=\"leave-hub-choice-list\">\n  <button class=\"btn leave-hub-choice-button leave-hub-choice-leaves\" type=\"button\" onclick=\"openLeaveHubSubpage('leave')\">\n   <span class=\"leave-hub-choice-top\"><span class=\"leave-hub-choice-icon\" aria-hidden=\"true\"><svg viewBox=\"0 0 24 24\"><path d=\"M7 3v3m10-3v3M4 9h16M6 5h12a2 2 0 0 1 2 2v12H4V7a2 2 0 0 1 2-2Z\"/><path d=\"m9 15 2 2 4-4\"/></svg></span><span class=\"leave-hub-choice-code\">SERVICE 01 <i>•</i> LEAVE</span><span class=\"leave-hub-choice-arrow\" aria-hidden=\"true\">↗</span></span>\n   <span class=\"leave-hub-choice-copy\"><strong>الإجازات</strong><span>قدّم طلب إجازة، وتابع الفترة والقرار والملاحظات.</span></span>\n   <span class=\"leave-hub-choice-footer\"><span>LEAVE MANAGEMENT</span><b>الدخول إلى الإجازات <i>←</i></b></span>\n  </button>\n  <button class=\"btn leave-hub-choice-button leave-hub-choice-resignations\" type=\"button\" onclick=\"openLeaveHubSubpage('resignation')\">\n   <span class=\"leave-hub-choice-top\"><span class=\"leave-hub-choice-icon\" aria-hidden=\"true\"><svg viewBox=\"0 0 24 24\"><path d=\"M8 4h8l4 4v12H4V4h4Zm8 0v5h4M8 13h8M8 17h5\"/><path d=\"m14 3 7 7\"/></svg></span><span class=\"leave-hub-choice-code\">SERVICE 02 <i>•</i> RESIGNATION</span><span class=\"leave-hub-choice-arrow\" aria-hidden=\"true\">↗</span></span>\n   <span class=\"leave-hub-choice-copy\"><strong>الاستقالات</strong><span>أرسل طلب الاستقالة، وتابع مراجعته والبطاقة المعتمدة.</span></span>\n   <span class=\"leave-hub-choice-footer\"><span>RESIGNATION DESK</span><b>الدخول إلى الاستقالات <i>←</i></b></span>\n  </button>\n </div>\n <div class=\"leave-hub-home-foot\"><span class=\"leave-hub-live-dot\"></span> خدمة داخلية معتمدة <span>•</span> تظهر لك طلباتك وقراراتك فقط</div>\n</div>\n<div id=\"leaveHubLeaves\" class=\"leave-hub-screen\" hidden>\n <div class=\"leave-hub-subpage-head\">\n  <div class=\"leave-hub-subpage-title\"><button class=\"btn leave-hub-back\" type=\"button\" onclick=\"returnLeaveHubHome()\">← رجوع</button><span class=\"leave-hub-subpage-icon leave\" aria-hidden=\"true\"><svg viewBox=\"0 0 24 24\"><path d=\"M7 3v3m10-3v3M4 9h16M6 5h12a2 2 0 0 1 2 2v12H4V7a2 2 0 0 1 2-2Z\"/><path d=\"m9 15 2 2 4-4\"/></svg></span><div><span class=\"leave-hub-section-kicker\">PERSONNEL SERVICES / 01</span><h2>الإجازات</h2><div class=\"sub\">طلبات الإجازة الخاصة بك وقرارات الإدارة.</div></div></div>\n  <div class=\"leave-hub-subpage-actions\"><button class=\"btn primary\" id=\"leaveNewRequestButton\" type=\"button\" onclick=\"toggleLeaveRequestForm()\">＋ طلب إجازة جديدة</button><button class=\"btn primary\" id=\"attendanceLeaveAdminButton\" type=\"button\" style=\"display:none\" onclick=\"openAttendanceLeaveModal()\">▣ إدارة الإجازات <span id=\"attendancePendingLeaveCount\" class=\"attendance-count\">0</span></button></div>\n </div>\n <div id=\"attendanceLeaveRequestPanel\" class=\"panel leave-hub-request-panel\" hidden>\n  <div class=\"panelhead\"><div><h3>طلب إجازة جديد</h3><span class=\"sub\">أرسل طلبك من الموقع، وسيصلك إشعار بالقرار على Discord.</span></div><button class=\"btn\" type=\"button\" onclick=\"toggleLeaveRequestForm()\">إغلاق</button></div>\n  <div class=\"panelbody\"><div class=\"formgrid\">\n   <div class=\"field\"><label for=\"myAttendanceLeaveStart\">من تاريخ *</label><input id=\"myAttendanceLeaveStart\" type=\"date\" required onchange=\"updateMyAttendanceLeaveDateBounds()\"></div>\n   <div class=\"field\"><label for=\"myAttendanceLeaveEnd\">إلى تاريخ *</label><input id=\"myAttendanceLeaveEnd\" type=\"date\" required></div>\n   <div class=\"field full\"><label for=\"myAttendanceLeaveReason\">سبب الإجازة *</label><textarea id=\"myAttendanceLeaveReason\" rows=\"3\" maxlength=\"1000\" placeholder=\"اكتب سبب طلب الإجازة...\" required></textarea></div>\n  </div><div class=\"modalactions\"><button class=\"btn primary\" id=\"myAttendanceLeaveSubmitButton\" type=\"button\" onclick=\"submitMyAttendanceLeaveRequest()\">إرسال طلب الإجازة</button></div><div id=\"myAttendanceLeaveStatus\" class=\"muted\" aria-live=\"polite\" style=\"min-height:20px;margin-top:10px\"></div></div>\n </div>\n <div class=\"panel\">\n  <div class=\"panelhead\"><div><h3>طلباتي</h3><span class=\"sub\">تظهر لك طلباتك وقراراتها فقط.</span></div><button class=\"btn\" type=\"button\" onclick=\"loadMyAttendanceLeaveRequests()\">↻ تحديث</button></div>\n  <div class=\"tablewrap\"><table class=\"attendance-table attendance-leave-table\"><thead><tr><th>الفترة</th><th>السبب</th><th>الحالة</th><th>ملاحظات</th></tr></thead><tbody id=\"myAttendanceLeaveRows\"><tr><td colspan=\"4\">جارٍ تحميل طلباتك...</td></tr></tbody></table></div>\n </div>\n</div>\n<div id=\"leaveHubResignations\" class=\"leave-hub-screen\" hidden>\n <div class=\"leave-hub-subpage-head\">\n  <div class=\"leave-hub-subpage-title\"><button class=\"btn leave-hub-back\" type=\"button\" onclick=\"returnLeaveHubHome()\">← رجوع</button><span class=\"leave-hub-subpage-icon resignation\" aria-hidden=\"true\"><svg viewBox=\"0 0 24 24\"><path d=\"M8 4h8l4 4v12H4V4h4Zm8 0v5h4M8 13h8M8 17h5\"/><path d=\"m14 3 7 7\"/></svg></span><div><span class=\"leave-hub-section-kicker\">PERSONNEL SERVICES / 02</span><h2>الاستقالات</h2><div class=\"sub\">طلبات الاستقالة من الموقع وDiscord، ومراجعتها وبطاقات الأعضاء المعتمدة.</div></div></div>\n  <div class=\"leave-hub-subpage-actions\"><button class=\"btn\" id=\"resignationCardDesignerButton\" type=\"button\" style=\"display:none\" onclick=\"openResignationCardDesigner()\">✎ تعديل بطاقة الاستقالة</button><button class=\"btn primary\" id=\"resignationNewRequestButton\" type=\"button\" onclick=\"toggleResignationRequestForm()\">＋ طلب استقالة جديدة</button></div>\n </div>\n <div id=\"resignationRequestPanel\" class=\"panel leave-hub-request-panel\" hidden>\n  <div class=\"panelhead\"><div><h3>طلب استقالة جديد</h3><span class=\"sub\">يمكنك التقديم من هنا أو من زر «طلب الاستقالة» الموجود في روم الاستقالات على Discord.</span></div><button class=\"btn\" type=\"button\" onclick=\"toggleResignationRequestForm()\">إغلاق</button></div>\n  <div class=\"panelbody\">\n   <div class=\"resignation-grid\">\n    <div class=\"resignation-field\"><label for=\"resignationMemberName\">الاسم العسكري *</label><input id=\"resignationMemberName\" type=\"text\" minlength=\"2\" maxlength=\"100\" autocomplete=\"name\" placeholder=\"اكتب الاسم الذي يظهر في بطاقة الهوية\"></div>\n    <div class=\"resignation-field\"><label>روم الاستقالات</label><div class=\"notice\" style=\"margin:0;line-height:1.8\">تستطيع التقديم من الموقع أو عبر روم الاستقالات الرسمي في Discord.</div><a href=\"https://discord.com/channels/1561480198325543052/1575682539564171324\" target=\"_blank\" rel=\"noopener noreferrer\">فتح روم الاستقالات في Discord</a></div>\n    <div class=\"resignation-field full\"><label for=\"resignationReason\">سبب الاستقالة *</label><textarea id=\"resignationReason\" maxlength=\"2000\" placeholder=\"اكتب سبب الاستقالة بوضوح...\"></textarea></div>\n   </div>\n   <div class=\"modalactions\" style=\"margin-top:12px\"><button class=\"btn primary\" type=\"button\" id=\"resignationSubmitButton\" onclick=\"submitPortalResignation()\">إرسال طلب الاستقالة</button></div>\n   <div id=\"resignationSubmitStatus\" class=\"resignation-status\" aria-live=\"polite\"></div>\n  </div>\n </div>\n <div class=\"panel\" id=\"myResignationRequestsPanel\">\n  <div class=\"panelhead\"><div><h3>طلباتي من الاستقالات</h3><span class=\"sub\">تظهر طلباتك سواء قُدّمت من الموقع أو من Discord.</span></div><button class=\"btn\" type=\"button\" onclick=\"loadPortalResignations()\">↻ تحديث</button></div>\n  <div class=\"tablewrap\"><table class=\"resignation-table\"><thead><tr><th>تاريخ الطلب</th><th>الاسم العسكري</th><th>السبب</th><th>الحالة</th><th>قرار الإدارة</th></tr></thead><tbody id=\"myResignationRows\"><tr><td colspan=\"5\">جارٍ تحميل طلبات الاستقالة...</td></tr></tbody></table></div>\n  <div id=\"myResignationStatus\" class=\"resignation-status\" aria-live=\"polite\"></div>\n </div>\n <div class=\"panel\" id=\"resignationAdminPanel\" style=\"margin-top:14px\" hidden>\n  <div class=\"panelhead\"><div><h3>إدارة طلبات الاستقالة</h3><span class=\"sub\">طلبات الموقع وDiscord في قائمة واحدة. الموافقة تشغّل إجراء الاستقالة القديم وتزيل رتب العضو مع الحفاظ على الرتب المستثناة.</span></div><button class=\"btn\" type=\"button\" onclick=\"loadResignationAdminRequests()\">↻ تحديث طلبات الإدارة</button></div>\n  <div class=\"panelbody\"><div id=\"resignationAdminRows\"><div class=\"resignation-empty\">جارٍ تحميل طلبات الاستقالة...</div></div><div id=\"resignationAdminStatus\" class=\"resignation-status\" aria-live=\"polite\"></div></div>\n </div>\n <div class=\"resignation-modal\" id=\"resignationCardPreviewModal\" role=\"dialog\" aria-modal=\"true\" aria-labelledby=\"resignationCardPreviewTitle\">\n  <div class=\"resignation-modal-card\">\n   <div class=\"panelhead\" style=\"padding:0 0 12px\"><div><h3 id=\"resignationCardPreviewTitle\">معاينة بطاقة الاستقالة</h3><span class=\"sub\">تُنشأ البطاقة من القالب المحفوظ وصورة العضو واسمه. لن تُرسل قبل تأكيدك.</span></div><button class=\"btn\" type=\"button\" onclick=\"closeResignationCardPreview()\">إغلاق</button></div>\n   <canvas id=\"resignationCardPreviewCanvas\" width=\"1200\" height=\"675\"></canvas><div id=\"resignationCardPreviewStatus\" class=\"resignation-status\"></div>\n   <div class=\"resignation-actions\"><button class=\"btn primary\" id=\"resignationCardPublishButton\" type=\"button\" onclick=\"confirmPublishResignationCard()\" disabled>إرسال بطاقة الاستقالة إلى Discord</button><button class=\"btn\" type=\"button\" onclick=\"closeResignationCardPreview()\">إلغاء</button></div>\n  </div>\n </div>\n</div>\n\n<div class=\"resignation-modal\" id=\"resignationCardDesignerModal\" role=\"dialog\" aria-modal=\"true\" aria-labelledby=\"resignationCardDesignerTitle\">\n <div class=\"resignation-designer-card\">\n  <div class=\"panelhead resignation-designer-head\"><div><h3 id=\"resignationCardDesignerTitle\">تعديل تصميم بطاقة الاستقالة</h3><span class=\"sub\">حرّك الصورة والاسم مباشرة على المعاينة. صورة العضو تظهر خلف إطار القالب.</span></div><button class=\"btn\" type=\"button\" onclick=\"closeResignationCardDesigner()\">إغلاق ✕</button></div>\n  <div class=\"resignation-designer-layout\">\n   <div class=\"resignation-designer-preview\"><canvas id=\"resignationDesignerCanvas\" width=\"1672\" height=\"941\"></canvas><div id=\"resignationDesignerStatus\" class=\"resignation-status\" aria-live=\"polite\">جارٍ تحميل إعدادات البطاقة...</div></div>\n   <div class=\"resignation-designer-controls\">\n    <div class=\"resignation-field\"><label for=\"resignationDesignerMember\">معاينة عضو</label><select id=\"resignationDesignerMember\"><option value=\"\">اختر طلب استقالة معتمدًا...</option></select></div>\n    <div class=\"resignation-field\"><label for=\"resignationDesignerElement\">العنصر الذي تريد تعديله</label><select id=\"resignationDesignerElement\"><option value=\"photo\">الصورة الشخصية</option><option value=\"name\">اسم الشخص</option></select></div>\n    <div class=\"resignation-field\"><label for=\"resignationTemplateFile\">قالب بطاقة الاستقالة (PNG / JPG / WEBP)</label><input id=\"resignationTemplateFile\" type=\"file\" accept=\"image/png,image/jpeg,image/webp\"><div id=\"resignationDesignerTemplateStatus\" class=\"muted\">جارٍ التحقق من القالب المحفوظ...</div></div>\n    <div id=\"resignationPhotoControls\" class=\"resignation-designer-group\">\n     <h4>إعدادات الصورة الشخصية</h4>\n     <div class=\"resignation-range-field\"><label for=\"resignationPhotoX\">الموضع الأفقي X <output id=\"resignationPhotoXValue\"></output></label><input id=\"resignationPhotoX\" data-design-path=\"photo.x\" type=\"range\" min=\"0\" max=\"1612\" step=\"1\"></div>\n     <div class=\"resignation-range-field\"><label for=\"resignationPhotoY\">الموضع الرأسي Y <output id=\"resignationPhotoYValue\"></output></label><input id=\"resignationPhotoY\" data-design-path=\"photo.y\" type=\"range\" min=\"0\" max=\"881\" step=\"1\"></div>\n     <div class=\"resignation-range-field\"><label for=\"resignationPhotoWidth\">عرض الصورة <output id=\"resignationPhotoWidthValue\"></output></label><input id=\"resignationPhotoWidth\" data-design-path=\"photo.width\" type=\"range\" min=\"60\" max=\"1000\" step=\"1\"></div>\n     <div class=\"resignation-range-field\"><label for=\"resignationPhotoHeight\">ارتفاع الصورة <output id=\"resignationPhotoHeightValue\"></output></label><input id=\"resignationPhotoHeight\" data-design-path=\"photo.height\" type=\"range\" min=\"60\" max=\"800\" step=\"1\"></div>\n     <div class=\"resignation-range-field\"><label for=\"resignationPhotoZoom\">تكبير الصورة <output id=\"resignationPhotoZoomValue\"></output></label><input id=\"resignationPhotoZoom\" data-design-path=\"photo.zoom\" type=\"range\" min=\"0.5\" max=\"3\" step=\"0.01\"></div>\n     <div class=\"resignation-range-field\"><label for=\"resignationPhotoCropX\">قص أفقي <output id=\"resignationPhotoCropXValue\"></output></label><input id=\"resignationPhotoCropX\" data-design-path=\"photo.cropX\" type=\"range\" min=\"-100\" max=\"100\" step=\"1\"></div>\n     <div class=\"resignation-range-field\"><label for=\"resignationPhotoCropY\">قص رأسي <output id=\"resignationPhotoCropYValue\"></output></label><input id=\"resignationPhotoCropY\" data-design-path=\"photo.cropY\" type=\"range\" min=\"-100\" max=\"100\" step=\"1\"></div>\n    </div>\n    <div id=\"resignationNameControls\" class=\"resignation-designer-group\" hidden>\n     <h4>إعدادات الاسم</h4>\n     <div class=\"resignation-range-field\"><label for=\"resignationNameX\">الموضع الأفقي X <output id=\"resignationNameXValue\"></output></label><input id=\"resignationNameX\" data-design-path=\"name.x\" type=\"range\" min=\"0\" max=\"1672\" step=\"1\"></div>\n     <div class=\"resignation-range-field\"><label for=\"resignationNameY\">الموضع الرأسي Y <output id=\"resignationNameYValue\"></output></label><input id=\"resignationNameY\" data-design-path=\"name.y\" type=\"range\" min=\"0\" max=\"941\" step=\"1\"></div>\n     <div class=\"resignation-range-field\"><label for=\"resignationNameSize\">حجم الاسم <output id=\"resignationNameSizeValue\"></output></label><input id=\"resignationNameSize\" data-design-path=\"name.size\" type=\"range\" min=\"12\" max=\"120\" step=\"1\"></div>\n     <div class=\"resignation-field\"><label for=\"resignationNameColor\">لون الاسم</label><input id=\"resignationNameColor\" data-design-path=\"name.color\" type=\"color\" value=\"#f1e6d2\"></div>\n     <div class=\"resignation-field\"><label for=\"resignationNameFont\">خط الاسم</label><select id=\"resignationNameFont\" data-design-path=\"name.fontFamily\"><option>Arial</option><option>Tahoma</option><option>Impact</option><option>Georgia</option><option>Trebuchet MS</option></select></div>\n     <div class=\"resignation-field\"><label for=\"resignationNameAlign\">محاذاة الاسم</label><select id=\"resignationNameAlign\" data-design-path=\"name.align\"><option value=\"right\">يمين</option><option value=\"center\">وسط</option><option value=\"left\">يسار</option></select></div>\n    </div>\n    <div class=\"resignation-designer-actions\"><button class=\"btn\" type=\"button\" onclick=\"resetResignationCardDesign()\">إعادة ضبط المواضع</button><button class=\"btn primary\" id=\"resignationDesignerSaveButton\" type=\"button\" onclick=\"saveResignationCardDesign()\">حفظ التصميم</button></div>\n   </div>\n  </div>\n </div>\n</div>\n\n<style id=\"leaveHubRestoreStyles\">\n#page-leaves{--hub-line:rgba(153,174,203,.15);--hub-muted:#9aa9bb;--hub-ink:#f5f7fa;--hub-red:#f04452;--hub-gold:#e8b65b;position:relative}\n#page-leaves .leave-hub-screen[hidden]{display:none!important}\n#page-leaves .leave-hub-hero{position:relative;isolation:isolate;display:flex;align-items:center;justify-content:space-between;gap:24px;min-height:174px;overflow:hidden;padding:clamp(22px,4vw,42px);margin:0 0 30px;border:1px solid rgba(220,53,68,.45);border-radius:20px;background:radial-gradient(ellipse at 86% 22%,rgba(227,43,57,.22),transparent 38%),linear-gradient(118deg,rgba(9,13,20,.98),rgba(16,25,39,.95) 56%,rgba(10,15,23,.98));box-shadow:0 18px 50px rgba(0,0,0,.25),inset 0 1px rgba(255,255,255,.04)}\n#page-leaves .leave-hub-hero:before{content:\"\";position:absolute;z-index:-1;inset:0;background:linear-gradient(110deg,transparent 44%,rgba(255,255,255,.025) 44.2%,transparent 44.6%),repeating-linear-gradient(135deg,transparent 0 18px,rgba(255,255,255,.016) 18px 19px);mask-image:linear-gradient(90deg,transparent,black)}\n#page-leaves .leave-hub-hero-copy{max-width:720px}.leave-hub-eyebrow{display:flex;align-items:center;gap:9px;color:#ff7d86;font-size:10px;font-weight:800;letter-spacing:2px}.leave-hub-eyebrow i{width:7px;height:7px;border-radius:50%;background:#f04452;box-shadow:0 0 14px #f04452}\n#page-leaves .leave-hub-hero h2{margin:14px 0 7px;color:#fff;font-size:clamp(27px,4vw,42px);font-weight:900;letter-spacing:-.7px}.leave-hub-hero p{margin:0;color:#aeb9c8;font-size:14px;line-height:1.9}\n#page-leaves .leave-hub-hero-mark{position:relative;display:grid;place-items:center;flex:0 0 112px;width:112px;height:112px;border:1px solid rgba(237,61,75,.48);border-radius:50%;background:radial-gradient(circle,rgba(223,39,54,.2),rgba(10,14,22,.55) 68%);box-shadow:0 0 40px rgba(215,40,54,.16),inset 0 0 24px rgba(215,40,54,.08)}\n#page-leaves .leave-hub-hero-mark:before,#page-leaves .leave-hub-hero-mark:after{content:\"\";position:absolute;border:1px solid rgba(220,53,68,.22);border-radius:50%}#page-leaves .leave-hub-hero-mark:before{inset:9px}#page-leaves .leave-hub-hero-mark:after{inset:-9px;border-style:dashed;opacity:.55}#page-leaves .leave-hub-hero-mark span{font-size:28px;font-style:italic;font-weight:950;letter-spacing:2px;color:#fff;text-shadow:0 0 22px rgba(255,87,100,.7)}#page-leaves .leave-hub-hero-mark i{position:absolute;right:12px;top:14px;width:8px;height:8px;border-radius:50%;background:#f04452;box-shadow:0 0 12px #f04452}\n#page-leaves .leave-hub-choice-heading{display:flex;align-items:end;justify-content:space-between;gap:14px;margin:0 0 15px}#page-leaves .leave-hub-section-kicker{display:block;color:#ff8089;font-size:9px;font-weight:800;letter-spacing:1.6px;line-height:1.5}#page-leaves .leave-hub-choice-heading h3{margin:4px 0 0;color:#f4f6f9;font-size:20px;font-weight:850}.leave-hub-choice-hint{color:#97a5b6;font-size:11px}.leave-hub-choice-hint b{color:#f07982;font-size:15px;margin-right:5px}\n#page-leaves .leave-hub-choice-list{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px;width:100%;margin:0}\n#page-leaves .leave-hub-choice-button{--card-accent:#e9b658;position:relative;display:flex;flex-direction:column;align-items:stretch;justify-content:space-between;gap:22px;min-height:224px;width:100%;padding:22px 23px;border:1px solid rgba(232,182,88,.3);border-radius:16px;background:linear-gradient(145deg,rgba(24,31,43,.98),rgba(12,17,26,.98));color:#f4f6fa;text-align:right;white-space:normal;box-shadow:0 12px 30px rgba(0,0,0,.2),inset 0 1px rgba(255,255,255,.035);cursor:pointer;transition:transform .22s,border-color .22s,box-shadow .22s,background .22s}\n#page-leaves .leave-hub-choice-button:before{content:\"\";position:absolute;inset:0 auto 0 0;width:3px;border-radius:16px 0 0 16px;background:linear-gradient(180deg,transparent,var(--card-accent),transparent);opacity:.8}#page-leaves .leave-hub-choice-button:hover{transform:translateY(-4px);border-color:var(--card-accent);background:linear-gradient(145deg,rgba(30,39,53,.99),rgba(13,18,27,.99));box-shadow:0 20px 42px rgba(0,0,0,.3),0 0 28px color-mix(in srgb,var(--card-accent) 13%,transparent)}\n#page-leaves .leave-hub-choice-resignations{--card-accent:#ed4654;border-color:rgba(237,70,84,.31)}#page-leaves .leave-hub-choice-top{display:flex;align-items:center;gap:12px}.leave-hub-choice-icon{display:grid;place-items:center;width:48px;height:48px;border:1px solid color-mix(in srgb,var(--card-accent) 44%,transparent);border-radius:13px;background:color-mix(in srgb,var(--card-accent) 11%,#111722);color:var(--card-accent)}.leave-hub-choice-icon svg,.leave-hub-subpage-icon svg{width:23px;height:23px;fill:none;stroke:currentColor;stroke-width:1.7;stroke-linecap:round;stroke-linejoin:round}.leave-hub-choice-code{color:#a9b6c7;font-size:9px;font-weight:800;letter-spacing:1.35px}.leave-hub-choice-code i{color:var(--card-accent);font-style:normal}.leave-hub-choice-arrow{margin-inline-start:auto;color:#94a3b6;font-size:20px;transition:transform .22s,color .22s}.leave-hub-choice-button:hover .leave-hub-choice-arrow{color:var(--card-accent);transform:translate(2px,-2px)}\n#page-leaves .leave-hub-choice-copy{display:grid;gap:7px}.leave-hub-choice-copy strong{color:#fff;font-size:25px;font-weight:900}.leave-hub-choice-copy>span{max-width:460px;color:#aab5c4;font-size:12px;line-height:1.8}.leave-hub-choice-footer{display:flex;align-items:center;justify-content:space-between;gap:12px;padding-top:13px;border-top:1px solid var(--hub-line)}.leave-hub-choice-footer>span{color:#77869a;font-size:8px;font-weight:800;letter-spacing:1.2px}.leave-hub-choice-footer b{color:#e3e8ee;font-size:10px;font-weight:750}.leave-hub-choice-footer i{margin-right:6px;color:var(--card-accent);font-style:normal;font-size:14px}.leave-hub-home-foot{display:flex;align-items:center;gap:9px;margin-top:17px;color:#8795a8;font-size:10px}.leave-hub-home-foot>span:last-of-type{color:#4b5868}.leave-hub-live-dot{width:6px;height:6px;border-radius:50%;background:#5cdaa5;box-shadow:0 0 9px rgba(92,218,165,.7)}\n#page-leaves .leave-hub-subpage-head{--sub-accent:#e9b658;position:relative;display:flex;align-items:center;justify-content:space-between;gap:18px;flex-wrap:wrap;margin:0 0 19px;padding:18px 20px;border:1px solid rgba(150,169,196,.2);border-radius:15px;background:linear-gradient(110deg,rgba(21,30,44,.97),rgba(13,19,29,.97));box-shadow:0 10px 28px rgba(0,0,0,.17)}#page-leaves .leave-hub-subpage-head:after{content:\"\";position:absolute;right:20px;bottom:-1px;width:92px;height:2px;background:linear-gradient(90deg,transparent,var(--sub-accent))}#page-leaves #leaveHubResignations .leave-hub-subpage-head{--sub-accent:#ed4654}\n#page-leaves .leave-hub-subpage-title{display:flex;align-items:center;gap:13px;min-width:0}.leave-hub-subpage-title h2{margin:2px 0 4px;color:#f6f7fa;font-size:25px;font-weight:900}.leave-hub-subpage-title .sub{color:#9eacbd;font-size:11px;line-height:1.7}.leave-hub-subpage-icon{display:grid;place-items:center;flex:0 0 48px;width:48px;height:48px;border:1px solid rgba(233,182,88,.35);border-radius:14px;background:rgba(233,182,88,.1);color:#e9b658}.leave-hub-subpage-icon.resignation{border-color:rgba(237,70,84,.38);background:rgba(237,70,84,.1);color:#ed4654}\n#page-leaves .leave-hub-subpage-actions{display:flex;align-items:center;gap:8px;flex-wrap:wrap}.leave-hub-back{min-height:40px;border-color:rgba(255,255,255,.1);background:rgba(255,255,255,.035)}.leave-hub-request-panel{margin-bottom:16px;border-color:rgba(230,180,88,.24)!important;box-shadow:0 12px 30px rgba(0,0,0,.2)}#page-leaves #resignationRequestPanel{border-color:rgba(237,70,84,.26)!important}\n#page-leaves .panel{overflow:hidden;border:1px solid rgba(143,164,194,.17);border-radius:15px;background:linear-gradient(155deg,rgba(22,30,43,.97),rgba(12,17,25,.98));box-shadow:0 11px 28px rgba(0,0,0,.18)}#page-leaves .panelhead{min-height:62px;padding:15px 18px;border-bottom:1px solid rgba(143,164,194,.12);background:linear-gradient(90deg,rgba(255,255,255,.025),transparent)}#page-leaves .panelhead h3{margin:0 0 4px;color:#f1f4f8;font-size:15px;font-weight:850}#page-leaves .panelhead .sub{color:#909fb2;font-size:10px;line-height:1.65}#page-leaves .panelbody{padding:17px 18px}\n#page-leaves .tablewrap{border:1px solid rgba(143,164,194,.13);border-radius:0 0 14px 14px;background:rgba(6,10,16,.28)}#page-leaves .attendance-leave-table,#page-leaves .resignation-table{width:100%;border-collapse:separate;border-spacing:0;min-width:680px}#page-leaves .attendance-leave-table th,#page-leaves .resignation-table th{position:sticky;top:0;padding:13px 14px;border-bottom:1px solid rgba(153,174,203,.18);background:linear-gradient(180deg,#1e2a3b,#172130);color:#c9d4e2;font-size:10px;font-weight:850;letter-spacing:.2px;text-align:right;white-space:nowrap}#page-leaves .attendance-leave-table td,#page-leaves .resignation-table td{padding:13px 14px;border-bottom:1px solid rgba(153,174,203,.1);color:#d5dce6;font-size:11px;line-height:1.8;vertical-align:top}#page-leaves .attendance-leave-table tbody tr:last-child td,#page-leaves .resignation-table tbody tr:last-child td{border-bottom:0}#page-leaves .attendance-leave-table tbody tr:hover td,#page-leaves .resignation-table tbody tr:hover td{background:rgba(255,255,255,.025)}\n#page-leaves .attendance-leave-status{padding:5px 10px;border:1px solid transparent;border-radius:999px;font-size:9px;font-weight:800;white-space:nowrap}#page-leaves .attendance-leave-status.pending{border-color:rgba(232,182,88,.26);background:rgba(232,182,88,.11);color:#f0c978}#page-leaves .attendance-leave-status.approved{border-color:rgba(77,211,155,.22);background:rgba(77,211,155,.1);color:#71e2b3}#page-leaves .attendance-leave-status.rejected,#page-leaves .attendance-leave-status.cancelled{border-color:rgba(240,68,82,.23);background:rgba(240,68,82,.1);color:#ff9299}#page-leaves .attendance-leave-status.cut{border-color:rgba(232,182,88,.26);background:rgba(232,182,88,.1);color:#f0c978}\n#page-leaves .resignation-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px}.resignation-grid .full{grid-column:1/-1}.resignation-field{display:grid;gap:8px;min-width:0}.resignation-field label{color:#dce3ec;font-size:11px;font-weight:800}.resignation-field input,.resignation-field textarea{width:100%;box-sizing:border-box;background:rgba(6,10,16,.7);color:#f3f5f8;border:1px solid rgba(143,164,194,.22);border-radius:10px;padding:12px 13px;font:inherit;min-height:44px;transition:border-color .2s,box-shadow .2s}.resignation-field textarea{min-height:112px;resize:vertical}.resignation-field input:focus,.resignation-field textarea:focus,#page-leaves input[type=date]:focus,#page-leaves textarea:focus{outline:none;border-color:#e04b58;box-shadow:0 0 0 3px rgba(224,75,88,.12)}#page-leaves .notice{border-radius:9px;border-color:rgba(143,164,194,.15);background:rgba(255,255,255,.025);color:#9eacbd;font-size:10px}\n#page-leaves .resignation-card{position:relative;padding:17px 18px;margin:12px 0;border:1px solid rgba(143,164,194,.18);border-radius:13px;background:linear-gradient(130deg,rgba(22,30,43,.95),rgba(13,18,27,.97));box-shadow:0 8px 20px rgba(0,0,0,.13);transition:border-color .2s,transform .2s}#page-leaves .resignation-card:hover{transform:translateY(-1px);border-color:rgba(237,70,84,.35)}.resignation-card-head{display:flex;align-items:flex-start;justify-content:space-between;gap:12px;flex-wrap:wrap}.resignation-card-head b{color:#f4f6f9;font-size:14px}.resignation-card-meta{color:#8e9daf;font-size:9px;line-height:1.8;margin-top:6px}.resignation-actions{display:flex;gap:8px;flex-wrap:wrap;margin-top:13px}.resignation-empty{padding:22px 15px;color:#a0adbd;text-align:center;font-size:11px;border:1px dashed rgba(143,164,194,.2);border-radius:11px;background:rgba(255,255,255,.018)}\n#page-leaves .resignation-status{min-height:22px;margin-top:10px;color:#aeb9c8;font-size:11px;line-height:1.8}#page-leaves .resignation-status.error{color:#ff9a9f}#page-leaves .resignation-status.success{color:#75dfad}\n#page-leaves .leave-hub-back:focus-visible,#page-leaves .leave-hub-choice-button:focus-visible,#page-leaves .leave-hub-subpage-actions .btn:focus-visible{outline:2px solid #f16b76;outline-offset:3px}\n.resignation-modal{position:fixed;inset:0;z-index:10080;display:none;align-items:center;justify-content:center;padding:16px;background:rgba(0,0,0,.8);overflow:auto}.resignation-modal.open{display:flex}.resignation-modal-card{width:min(900px,100%);max-height:95vh;overflow:auto;background:#10151e;border:1px solid #3a4555;border-radius:14px;padding:16px;box-shadow:0 24px 80px rgba(0,0,0,.6)}#resignationCardPreviewCanvas{display:block;width:100%;height:auto;max-height:68vh;object-fit:contain;background:#080b10;border-radius:8px;border:1px solid #37404c}.resignation-designer-card{width:min(1420px,98vw);max-height:96vh;overflow:auto;background:#10151e;border:1px solid #3a4555;border-radius:14px;padding:16px;box-shadow:0 24px 80px rgba(0,0,0,.6)}.resignation-designer-head{padding:0 0 12px;margin-bottom:14px}.resignation-designer-layout{display:grid;grid-template-columns:minmax(0,1.2fr) minmax(310px,.8fr);gap:16px;align-items:start}.resignation-designer-preview{min-width:0}#resignationDesignerCanvas{display:block;width:100%;height:auto;aspect-ratio:1672/941;object-fit:contain;background:#080b10;border:1px solid #37404c;border-radius:9px;touch-action:none;cursor:crosshair}.resignation-designer-controls{display:grid;gap:12px;max-height:74vh;overflow:auto;padding:2px 4px 8px}.resignation-designer-controls input,.resignation-designer-controls select{box-sizing:border-box;max-width:100%}.resignation-designer-controls input[type=file]{width:100%;font-size:11px}.resignation-designer-group{display:grid;gap:10px;padding:12px;border:1px solid #303744;border-radius:10px;background:#0d131d}.resignation-designer-group[hidden]{display:none!important}.resignation-designer-group h4{margin:0;font-size:13px;color:#f0f2f6}.resignation-range-field{display:grid;gap:4px}.resignation-range-field label{display:flex;align-items:center;justify-content:space-between;gap:10px;font-size:11px;color:#cbd3df}.resignation-range-field output{font-variant-numeric:tabular-nums;color:#f18a94}.resignation-range-field input[type=range]{width:100%;accent-color:#e83d4c}.resignation-designer-actions{display:flex;gap:8px;flex-wrap:wrap}.resignation-designer-actions .btn{flex:1}\n@media(max-width:900px){#page-leaves .leave-hub-choice-list{gap:12px}#page-leaves .leave-hub-choice-button{padding:19px;min-height:210px}.leave-hub-designer-layout{grid-template-columns:1fr}.resignation-designer-layout{grid-template-columns:1fr}.resignation-designer-controls{max-height:none}}\n@media(max-width:680px){#page-leaves .leave-hub-hero{min-height:0;padding:22px 19px;margin-bottom:23px;border-radius:15px}.leave-hub-hero-mark{flex-basis:68px!important;width:68px!important;height:68px!important}.leave-hub-hero-mark span{font-size:19px!important}.leave-hub-hero h2{font-size:27px!important}.leave-hub-hero p{font-size:11px}.leave-hub-eyebrow{font-size:8px;letter-spacing:1px}.leave-hub-choice-heading{align-items:flex-start!important;flex-direction:column}.leave-hub-choice-hint{font-size:10px}.leave-hub-choice-list{grid-template-columns:1fr!important}.leave-hub-choice-button{min-height:192px!important}.leave-hub-choice-copy strong{font-size:22px}.leave-hub-choice-footer>span{font-size:7px}.leave-hub-choice-footer b{font-size:9px}.leave-hub-home-foot{flex-wrap:wrap;font-size:9px}#page-leaves .leave-hub-subpage-head{align-items:flex-start;padding:14px;border-radius:13px}.leave-hub-subpage-title{align-items:flex-start!important;gap:9px}.leave-hub-subpage-title h2{font-size:21px}.leave-hub-subpage-title .sub{max-width:260px;font-size:10px}.leave-hub-subpage-icon{flex-basis:40px!important;width:40px!important;height:40px!important;border-radius:11px}.leave-hub-back{min-height:36px!important;padding:7px 10px!important;font-size:10px!important}.leave-hub-subpage-actions{width:100%;gap:7px}.leave-hub-subpage-actions .btn{flex:1;min-width:0;padding:9px 8px!important;font-size:10px!important}#page-leaves .panelhead{padding:13px 14px}#page-leaves .panelbody{padding:13px 14px}.resignation-grid{grid-template-columns:1fr!important}.resignation-grid .full{grid-column:auto!important}#page-leaves .resignation-card{padding:14px}.resignation-modal-card,.resignation-designer-card{padding:10px}}\n@media(prefers-reduced-motion:reduce){#page-leaves .leave-hub-choice-button,#page-leaves .resignation-card{transition:none}}\n</style>\n\n</section>";
const RESIGNATION_RUNTIME_PATCH = "<script id=\"resignationRestoreRuntime\">\n(function(){\n \"use strict\";\n const roomUrl=\"https://discord.com/channels/1561480198325543052/1575682539564171324\";\n const $=id=>document.getElementById(id);\n const esc=value=>String(value==null?\"\":value).replace(/[&<>\"']/g,ch=>({\"&\":\"&amp;\",\"<\":\"&lt;\",\">\":\"&gt;\",'\"':\"&quot;\",\"'\":\"&#39;\"}[ch]));\n const dateText=value=>{\n  if(!value)return \"—\";\n  const d=new Date(value);return Number.isNaN(d.getTime())?\"—\":d.toLocaleString(\"ar-SA\",{dateStyle:\"medium\",timeStyle:\"short\"});\n };\n const statusText=value=>({pending:\"قيد المراجعة\",approved:\"مقبول\",rejected:\"مرفوض\"})[String(value||\"\")]||String(value||\"غير محدد\");\n const statusColor=value=>({pending:\"orange\",approved:\"green\",rejected:\"red\"})[String(value||\"\")]||\"gray\";\n let myRequests=[],adminRequests=[],activePreview=null,settingsCache=null,myLoadSequence=0,adminLoadSequence=0;\n const isManager=()=>{\n  try{return Boolean((typeof currentCanManageWarnings!==\"undefined\"&&currentCanManageWarnings)||(typeof currentIsOwner!==\"undefined\"&&currentIsOwner));}\n  catch{return false;}\n };\n function setStatus(id,message,type){\n  const node=$(id);if(!node)return;\n  node.textContent=message||\"\";node.className=\"resignation-status\"+(type?\" \"+type:\"\");\n }\n async function requestJson(url,options){\n  const response=await fetch(url,{credentials:\"same-origin\",cache:\"no-store\",...(options||{})});\n  const data=await response.json().catch(()=>({}));\n  if(!response.ok||data.ok===false)throw new Error(data.error||(\"فشل الطلب (HTTP \"+response.status+\")\"));\n  return data;\n }\n async function postAction(action,fields){\n  return requestJson(\"/api/warnings\",{method:\"POST\",headers:{\"Content-Type\":\"application/json\"},body:JSON.stringify({action,...(fields||{})})});\n }\n function renderMyRequests(){\n  const root=$(\"myResignationRows\");if(!root)return;\n  if(!myRequests.length){root.innerHTML='<tr><td colspan=\"5\" class=\"resignation-empty\">لا توجد طلبات استقالة مسجلة على حسابك.</td></tr>';return;}\n  root.innerHTML=myRequests.map(row=>{\n   const published=row.publish_status===\"published\"&&row.publication_channel_id&&row.publication_message_id\n    ?'<a href=\"https://discord.com/channels/1561480198325543052/'+esc(row.publication_channel_id)+'/'+esc(row.publication_message_id)+'\" target=\"_blank\" rel=\"noopener noreferrer\">فتح بطاقة الاستقالة</a>'\n    :row.publish_status===\"failed\"?'تعذّر نشر البطاقة':'—';\n   return '<tr><td>'+esc(dateText(row.submitted_at||row.created_at))+'</td><td>'+esc(row.member_name||row.display_name||\"—\")+'</td><td style=\"white-space:pre-wrap\">'+esc(row.reason||\"—\")+'</td><td><span class=\"tag '+statusColor(row.status)+'\">'+esc(statusText(row.status))+'</span></td><td>'+esc(row.review_note||\"—\")+'<div class=\"resignation-card-meta\">بواسطة: '+esc(row.reviewed_by_name||\"لم تتم المراجعة\")+' • رسالة خاصة: '+esc(row.dm_status||\"—\")+' • البطاقة: '+published+'</div></td></tr>';\n  }).join(\"\");\n }\n async function loadMyResignationRequests(){\n  const sequence=++myLoadSequence;\n  const root=$(\"myResignationRows\");if(root)root.innerHTML='<tr><td colspan=\"5\" class=\"resignation-empty\">جارٍ تحميل طلبات الاستقالة...</td></tr>';\n  try{\n   const data=await requestJson(\"/api/warnings?my_resignation_requests=1\");\n   if(sequence!==myLoadSequence)return;\n   if(!Array.isArray(data?.requests))throw new Error(\"تعذّر قراءة قائمة طلبات الاستقالة. حاول التحديث.\");\n   myRequests=data.requests;\n   renderMyRequests();setStatus(\"myResignationStatus\",\"تم تحميل \"+myRequests.length+\" طلب استقالة.\",\"success\");\n  }catch(error){\n   if(sequence!==myLoadSequence)return;\n   if(root)root.innerHTML='<tr><td colspan=\"5\" class=\"resignation-empty\">'+esc(error.message)+'</td></tr>';\n   setStatus(\"myResignationStatus\",error.message,\"error\");\n  }\n }\n function publishedMessageUrl(row){\n  if(!row.publication_channel_id||!row.publication_message_id)return \"\";\n  return \"https://discord.com/channels/1561480198325543052/\"+row.publication_channel_id+\"/\"+row.publication_message_id;\n }\n function renderAdminRequests(){\n  const root=$(\"resignationAdminRows\");if(!root)return;\n  if(root.dataset.publishBinding!==\"1\"){\n   root.addEventListener(\"click\",event=>{\n    const button=event.target?.closest?.(\"[data-publish-resignation-id]\");\n    if(!button||!root.contains(button))return;\n    publishApprovedResignationCardPortal(button.getAttribute(\"data-publish-resignation-id\"),button);\n   });\n   root.dataset.publishBinding=\"1\";\n  }\n  if(!adminRequests.length){root.innerHTML='<div class=\"resignation-empty\">لا توجد طلبات استقالة في السجل.</div>';return;}\n  root.innerHTML=adminRequests.map(row=>{\n   const pending=row.status===\"pending\";\n   const source=row.source===\"discord\"?\"Discord\":\"الموقع\";\n   const sourceLink=row.discord_message_url?'<a href=\"'+esc(row.discord_message_url)+'\" target=\"_blank\" rel=\"noopener noreferrer\">فتح الطلب في Discord</a>':'<a href=\"'+roomUrl+'\" target=\"_blank\" rel=\"noopener noreferrer\">فتح روم الاستقالات</a>';\n   const cardLink=publishedMessageUrl(row);\n   const cardAction=row.status===\"approved\"&&row.publish_status!==\"published\"\n    ?'<button class=\"btn primary\" type=\"button\" data-publish-resignation-id=\"'+esc(row.id)+'\">إرسال بطاقة الاستقالة إلى Discord</button>'\n    :cardLink?'<a class=\"btn\" href=\"'+esc(cardLink)+'\" target=\"_blank\" rel=\"noopener noreferrer\">فتح البطاقة المنشورة</a>':'';\n   const reviewActions=pending\n    ?'<button class=\"btn primary\" type=\"button\" onclick=\"reviewPortalResignation(\\''+esc(row.id)+'\\',\\'approved\\')\">اعتماد الاستقالة</button><button class=\"btn danger\" type=\"button\" onclick=\"reviewPortalResignation(\\''+esc(row.id)+'\\',\\'rejected\\')\">رفض الاستقالة</button>'\n    :'';\n   return '<article class=\"resignation-card\"><div class=\"resignation-card-head\"><div><b>'+esc(row.member_name||row.display_name||\"عضو غير معروف\")+'</b><div class=\"resignation-card-meta\">Discord ID: '+esc(row.discord_user_id||\"—\")+' • '+esc(source)+' • '+esc(dateText(row.submitted_at||row.created_at))+'</div></div><span class=\"tag '+statusColor(row.status)+'\">'+esc(statusText(row.status))+'</span></div><div style=\"margin-top:10px;white-space:pre-wrap;line-height:1.8\">'+esc(row.reason||\"—\")+'</div><div class=\"resignation-card-meta\">مراجعة: '+esc(row.reviewed_by_name||\"لم تتم المراجعة\")+' • ملاحظة: '+esc(row.review_note||\"—\")+' • DM: '+esc(row.dm_status||\"—\")+' • البطاقة: '+esc(row.publish_status||\"لم تنشر\")+'</div><div class=\"resignation-actions\">'+sourceLink+reviewActions+cardAction+'</div></article>';\n  }).join(\"\");\n }\n async function loadResignationAdminRequests(){\n  if(!isManager()){const admin=$(\"resignationAdminPanel\");if(admin)admin.hidden=true;return;}\n  const sequence=++adminLoadSequence;\n  const admin=$(\"resignationAdminPanel\"),root=$(\"resignationAdminRows\");\n  if(admin)admin.hidden=false;if(root)root.innerHTML='<div class=\"resignation-empty\">جارٍ تحميل طلبات الاستقالة للإدارة...</div>';\n  try{\n   const data=await requestJson(\"/api/warnings?resignation_requests=1\");\n   if(sequence!==adminLoadSequence)return;\n   if(!Array.isArray(data?.requests))throw new Error(\"تعذّر قراءة قائمة طلبات الاستقالة. حاول التحديث.\");\n   adminRequests=data.requests;\n   renderAdminRequests();setStatus(\"resignationAdminStatus\",\"تم تحميل \"+adminRequests.length+\" طلب استقالة من الموقع وDiscord.\",\"success\");\n  }catch(error){\n   if(sequence!==adminLoadSequence)return;\n   if(root)root.innerHTML='<div class=\"resignation-empty\">'+esc(error.message)+'</div>';\n   setStatus(\"resignationAdminStatus\",error.message,\"error\");\n  }\n }\n async function loadPortalResignations(){\n  await Promise.all([loadMyResignationRequests(),loadResignationAdminRequests()]);\n }\n async function submitPortalResignation(){\n  const name=$(\"resignationMemberName\"),reason=$(\"resignationReason\"),button=$(\"resignationSubmitButton\");\n  const memberName=String(name?.value||\"\").trim(),bodyReason=String(reason?.value||\"\").trim();\n  if(memberName.length<2){setStatus(\"resignationSubmitStatus\",\"اكتب الاسم العسكري (حرفين على الأقل).\",\"error\");name?.focus();return;}\n  if(bodyReason.length<3){setStatus(\"resignationSubmitStatus\",\"اكتب سبب الاستقالة بوضوح (3 أحرف على الأقل).\",\"error\");reason?.focus();return;}\n  if(button)button.disabled=true;\n  setStatus(\"resignationSubmitStatus\",\"جارٍ إرسال طلب الاستقالة إلى الإدارة...\");\n  try{\n   const result=await postAction(\"submit_resignation_request\",{member_name:memberName,reason:bodyReason});\n   if(result?.ok!==true||!result.request?.id)throw new Error(\"تعذّر تأكيد حفظ طلبك. راجع طلباتك قبل إعادة الإرسال.\");\n   if(reason)reason.value=\"\";\n   setStatus(\"resignationSubmitStatus\",\"تم تسجيل طلبك وهو قيد المراجعة.\",\"success\");\n   await loadPortalResignations();\n  }catch(error){setStatus(\"resignationSubmitStatus\",error.message,\"error\");}\n  finally{if(button)button.disabled=false;}\n }\n async function reviewPortalResignation(id,status){\n  const item=adminRequests.find(row=>String(row.id)===String(id));\n  if(!item)return;\n  let note=\"\";\n  if(status===\"rejected\"){\n   note=window.prompt(\"اكتب سبب رفض الاستقالة (3 أحرف على الأقل):\",\"\");\n   if(note===null)return;\n   note=String(note).trim();\n   if(note.length<3){setStatus(\"resignationAdminStatus\",\"سبب الرفض يجب ألا يقل عن 3 أحرف.\",\"error\");return;}\n  }else{\n   const accepted=window.confirm(\"اعتماد الطلب سيزيل رتب العضو من Discord مع الحفاظ على رتب Activated وFamily، ويسجل الاستقالة، ثم يحاول إرسال إشعار للعضو وبطاقة الاستقالة إلى الروم. هل تريد المتابعة؟\");\n   if(!accepted)return;\n  }\n  setStatus(\"resignationAdminStatus\",\"جارٍ حفظ قرار الاستقالة وتنفيذ مزامنة Discord...\");\n  try{\n   await postAction(\"review_resignation_request\",{id:String(id),status,review_note:note});\n   await loadPortalResignations();\n   if(status===\"approved\"){\n    setStatus(\"resignationAdminStatus\",\"تم اعتماد الطلب وتنفيذ إجراء Discord. جارٍ إرسال بطاقة الاستقالة...\",\"success\");\n    await publishApprovedResignationCardPortal(String(id));\n   }else setStatus(\"resignationAdminStatus\",\"تم رفض الاستقالة.\",\"success\");\n  }catch(error){setStatus(\"resignationAdminStatus\",error.message,\"error\");}\n }\n function loadImage(url){\n  return new Promise((resolve,reject)=>{\n   const img=new Image();if(!String(url).startsWith(\"data:\"))img.crossOrigin=\"anonymous\";\n   img.onload=()=>resolve(img);img.onerror=()=>reject(new Error(\"تعذّر تحميل صورة بطاقة الاستقالة أو صورة العضو.\"));\n   img.src=url;\n  });\n }\n\n const publishingResignationIds=new Set();\n \n function encodeResignationCardForDiscord(sourceCanvas){\n  const maxBytes=620000,maxDataUrlLength=900000;\n  const scales=[1,.85,.72,.62,.52];\n  const qualities=[.74,.64,.54,.46];\n  for(const scale of scales){\n   const output=document.createElement(\"canvas\");\n   const width=Math.min(sourceCanvas.width,Math.max(900,Math.round(sourceCanvas.width*scale)));\n   const height=Math.max(1,Math.round(sourceCanvas.height*width/sourceCanvas.width));\n   output.width=width;output.height=height;\n   const context=output.getContext(\"2d\",{alpha:false});\n   context.fillStyle=\"#080b10\";context.fillRect(0,0,width,height);\n   context.drawImage(sourceCanvas,0,0,width,height);\n   for(const quality of qualities){\n    const imageData=output.toDataURL(\"image/jpeg\",quality);\n    const encoded=imageData.split(\",\")[1]||\"\";\n    const padding=encoded.endsWith(\"==\")?2:encoded.endsWith(\"=\")?1:0;\n    const bytes=Math.floor(encoded.length*3/4)-padding;\n    if(imageData.startsWith(\"data:image/jpeg;base64,\")&&bytes<=maxBytes&&imageData.length<=maxDataUrlLength){\n     return {imageData,bytes,width,height,quality};\n    }\n   }\n  }\n  throw new Error(\"تعذّر ضغط البطاقة إلى الحجم المسموح. قلّل أبعاد قالب الاستقالة من محرّر البطاقة ثم جرّب مرة أخرى.\");\n }\n\n async function publishApprovedResignationCardPortal(id,button){\n  const row=adminRequests.find(item=>String(item.id)===String(id));\n  if(!isManager()){setStatus(\"resignationAdminStatus\",\"لا تملك صلاحية إرسال بطاقة الاستقالة.\",\"error\");return;}\n  if(!row||row.status!==\"approved\"){setStatus(\"resignationAdminStatus\",\"لا يمكن إرسال بطاقة قبل اعتماد طلب الاستقالة.\",\"error\");return;}\n  if(row.publish_status===\"published\"&&row.publication_message_id){setStatus(\"resignationAdminStatus\",\"بطاقة الاستقالة منشورة بالفعل؛ لن يتم إرسال نسخة مكررة.\",\"success\");await loadResignationAdminRequests();return;}\n  if(publishingResignationIds.has(String(id)))return;\n  publishingResignationIds.add(String(id));\n  if(button){button.disabled=true;button.textContent=\"جارٍ الإرسال إلى Discord...\";}\n  setStatus(\"resignationAdminStatus\",\"جارٍ تجهيز البطاقة من التصميم المحفوظ وإرسالها مباشرة إلى Discord...\");\n  try{\n   const settings=await requestJson(\"/api/admin/settings\");\n   const values=settings.settings||{};\n   const templateUrl=String(values.resignationTemplateUrl||\"\");\n   if(!templateUrl)throw new Error(\"قالب الاستقالة غير محفوظ. افتح تعديل بطاقة الاستقالة واحفظ القالب أولًا.\");\n   if(!row.avatar_url)throw new Error(\"لا توجد صورة شخصية محفوظة لهذا العضو؛ لم يتم إرسال بطاقة ناقصة.\");\n   const loaded=await Promise.all([loadImage(templateUrl),loadImage(row.avatar_url)]);\n   const template=loaded[0],avatar=loaded[1];\n   const design=normalizeResignationDesign(values.resignationCardDesign||null);\n   const canvas=document.createElement(\"canvas\");\n   drawResignationCardLayers(canvas,row,template,avatar,design);\n   setStatus(\"resignationAdminStatus\",\"جارٍ ضغط صورة البطاقة لتناسب حدود Discord...\");\n   const encodedCard=encodeResignationCardForDiscord(canvas);\n   const imageData=encodedCard.imageData;\n   const result=await requestJson(\"/api/notifications/send\",{method:\"POST\",headers:{\"Content-Type\":\"application/json\"},body:JSON.stringify({action:\"publish_resignation_card\",resignation_request_id:String(id),image_data:imageData})});\n   const messageUrl=String(result.messageUrl||\"\");\n   setStatus(\"resignationAdminStatus\",result.reused?\"البطاقة منشورة بالفعل؛ تم منع التكرار.\":\"تم إرسال بطاقة الاستقالة مباشرة إلى Discord بنجاح.\"+(messageUrl?\" رابط الرسالة: \"+messageUrl:\"\"),\"success\");\n   await loadResignationAdminRequests();\n  }catch(error){\n   setStatus(\"resignationAdminStatus\",error.message||\"تعذّر إرسال بطاقة الاستقالة إلى Discord.\",\"error\");\n   if(button){button.disabled=false;button.textContent=\"إعادة محاولة إرسال البطاقة\";}\n  }finally{publishingResignationIds.delete(String(id));}\n }\n window.publishApprovedResignationCardPortal=publishApprovedResignationCardPortal;\n\n async function previewResignationCardPortal(id){\n  const row=adminRequests.find(item=>String(item.id)===String(id));\n  if(!row||row.status!==\"approved\"){setStatus(\"resignationAdminStatus\",\"لا يمكن معاينة البطاقة قبل اعتماد الطلب.\",\"error\");return;}\n  if(row.publish_status===\"published\"){setStatus(\"resignationAdminStatus\",\"بطاقة الاستقالة منشورة بالفعل؛ لن ننشر نسخة مكررة.\",\"success\");return;}\n  const modal=$(\"resignationCardPreviewModal\"),canvas=$(\"resignationCardPreviewCanvas\"),button=$(\"resignationCardPublishButton\");\n  activePreview=null;if(button)button.disabled=true;\n  if(modal)modal.classList.add(\"open\");\n  setStatus(\"resignationCardPreviewStatus\",\"جارٍ تحميل القالب وصورة العضو...\");\n  try{\n   const settings=await requestJson(\"/api/admin/settings\");\n   const values=settings.settings||{};\n   const templateUrl=String(values.resignationTemplateUrl||\"\");\n   if(!templateUrl)throw new Error(\"قالب الاستقالة غير محفوظ في إعدادات الموقع.\");\n   const design=values.resignationCardDesign||{};\n   const photo=design.photo||{x:380,y:439,width:266,height:254,zoom:1,cropX:0,cropY:0};\n   const name=design.name||{x:980,y:599,size:44,align:\"center\",color:\"#f1e6d2\",fontFamily:\"Arial\"};\n   const template=await loadImage(templateUrl);\n   const avatarUrl=row.avatar_url||\"\";\n   if(!avatarUrl)throw new Error(\"لا توجد صورة شخصية محفوظة لهذا العضو؛ لم يتم إنشاء بطاقة ناقصة.\");\n   const avatar=await loadImage(avatarUrl);\n   canvas.width=template.naturalWidth||1672;canvas.height=template.naturalHeight||941;\n   const ctx=canvas.getContext(\"2d\");\n   ctx.clearRect(0,0,canvas.width,canvas.height);\n   const width=Math.max(40,Number(photo.width)||266),height=Math.max(40,Number(photo.height)||254);\n   const left=Number(photo.x??379),top=Number(photo.y??439);\n   const inset=Math.min(8,Math.max(0,Math.min(width,height)*.025));\n   const x=left+inset,y=top+inset,w=width-inset*2,h=height-inset*2;\n   const zoom=Math.max(.5,Math.min(3,Number(photo.zoom)||1));\n   const scale=Math.max(w/avatar.naturalWidth,h/avatar.naturalHeight)*zoom;\n   const drawW=avatar.naturalWidth*scale,drawH=avatar.naturalHeight*scale;\n   const cropX=Number(photo.cropX)||0,cropY=Number(photo.cropY)||0;\n   const drawX=x+(w-drawW)/2+cropX,drawY=y+(h-drawH)/2+cropY;\n   ctx.save();ctx.beginPath();ctx.rect(x,y,w,h);ctx.clip();ctx.drawImage(avatar,drawX,drawY,drawW,drawH);ctx.restore();\n   ctx.drawImage(template,0,0,canvas.width,canvas.height);\n   ctx.save();\n   ctx.font=\"700 \"+Math.max(12,Number(name.size)||44)+\"px \"+String(name.fontFamily||\"Arial\");\n   ctx.textAlign=[\"left\",\"right\",\"center\"].includes(name.align)?name.align:\"center\";\n   ctx.textBaseline=\"alphabetic\";ctx.lineWidth=Math.max(2,Number(name.size||44)*.06);\n   ctx.strokeStyle=\"rgba(0,0,0,.78)\";ctx.fillStyle=String(name.color||\"#f1e6d2\");\n   ctx.strokeText(String(row.member_name||row.display_name||\"SWAT MEMBER\"),Number(name.x)||980,Number(name.y)||599,canvas.width*.55);\n   ctx.fillText(String(row.member_name||row.display_name||\"SWAT MEMBER\"),Number(name.x)||980,Number(name.y)||599,canvas.width*.55);\n   ctx.restore();\n   activePreview={id:String(id),row,canvas};\n   if(button)button.disabled=false;\n   setStatus(\"resignationCardPreviewStatus\",\"هذه معاينة من القالب والتنسيق المحفوظين. لن تُرسل قبل تأكيدك.\",\"success\");\n  }catch(error){setStatus(\"resignationCardPreviewStatus\",error.message,\"error\");}\n }\n async function confirmPublishResignationCard(){\n  const button=$(\"resignationCardPublishButton\");\n  if(!activePreview||!button)return;\n  if(!window.confirm(\"سيتم إرسال بطاقة الاستقالة هذه إلى روم نشر البطاقات في Discord. متابعة؟\"))return;\n  button.disabled=true;\n  setStatus(\"resignationCardPreviewStatus\",\"جارٍ تجهيز وإرسال بطاقة الاستقالة إلى Discord...\");\n  try{\n   let imageData=activePreview.canvas.toDataURL(\"image/jpeg\",.78);\n   if(imageData.length>930000)imageData=activePreview.canvas.toDataURL(\"image/jpeg\",.62);\n   if(imageData.length>950000)throw new Error(\"حجم البطاقة أكبر من الحد المسموح؛ قلّل جودة الصورة أو حجم القالب.\");\n   await requestJson(\"/api/notifications/send\",{method:\"POST\",headers:{\"Content-Type\":\"application/json\"},body:JSON.stringify({action:\"publish_resignation_card\",resignation_request_id:String(activePreview.id),image_data:imageData})});\n   setStatus(\"resignationCardPreviewStatus\",\"تم إرسال بطاقة الاستقالة وتسجيل رابطها في الطلب.\",\"success\");\n   await loadResignationAdminRequests();\n   setTimeout(()=>closeResignationCardPreview(),900);\n  }catch(error){setStatus(\"resignationCardPreviewStatus\",error.message,\"error\");button.disabled=false;}\n }\n \n let designerState={templateUrl:\"\",templateImage:null,design:null,avatarImage:null,selectedRow:null,avatarLoadToken:0};\n const defaultResignationDesign=()=>({photo:{x:379,y:439,width:268,height:254,zoom:1,cropX:0,cropY:0},name:{x:980,y:586,size:44,color:\"#f1e6d2\",fontFamily:\"Arial\",align:\"center\"}});\n function normalizeResignationDesign(value){\n  const d=defaultResignationDesign(),p=value&&value.photo||{},n=value&&value.name||{};\n  d.photo={x:Number.isFinite(Number(p.x))?Number(p.x):d.photo.x,y:Number.isFinite(Number(p.y))?Number(p.y):d.photo.y,width:Number.isFinite(Number(p.width))?Number(p.width):d.photo.width,height:Number.isFinite(Number(p.height))?Number(p.height):d.photo.height,zoom:Number.isFinite(Number(p.zoom))?Number(p.zoom):1,cropX:Number.isFinite(Number(p.cropX))?Number(p.cropX):0,cropY:Number.isFinite(Number(p.cropY))?Number(p.cropY):0};\n  d.name={x:Number.isFinite(Number(n.x))?Number(n.x):d.name.x,y:Number.isFinite(Number(n.y))?Number(n.y):d.name.y,size:Number.isFinite(Number(n.size))?Number(n.size):d.name.size,color:/^#[0-9a-f]{6}$/i.test(String(n.color||\"\"))?String(n.color):d.name.color,fontFamily:[\"Arial\",\"Tahoma\",\"Impact\",\"Georgia\",\"Trebuchet MS\"].includes(n.fontFamily)?n.fontFamily:d.name.fontFamily,align:[\"left\",\"center\",\"right\"].includes(n.align)?n.align:d.name.align};\n  return d;\n }\n function designerSetStatus(message,type){\n  const node=$(\"resignationDesignerStatus\");if(!node)return;\n  node.textContent=message||\"\";node.className=\"resignation-status\"+(type?\" \"+type:\"\");\n }\n function designerSetPath(path,value,inputId){\n  const [group,key]=path.split(\".\");\n  if(!designerState.design||!designerState.design[group])return;\n  designerState.design[group][key]=[\"x\",\"y\",\"width\",\"height\",\"size\",\"cropX\",\"cropY\",\"zoom\"].includes(key)?Number(value):value;\n  const output=$(inputId+\"Value\");if(output)output.textContent=String(value);\n  renderResignationDesignerCanvas();\n }\n function syncResignationDesignerControls(){\n  if(!designerState.design)return;\n  document.querySelectorAll(\"#resignationCardDesignerModal [data-design-path]\").forEach(input=>{\n   const [group,key]=input.dataset.designPath.split(\".\");\n   const value=designerState.design[group]?.[key];\n   if(value!==undefined)input.value=String(value);\n   const output=$(input.id+\"Value\");if(output)output.textContent=String(value??\"\");\n  });\n  const which=$(\"resignationDesignerElement\")?.value||\"photo\";\n  if($(\"resignationPhotoControls\"))$(\"resignationPhotoControls\").hidden=which!==\"photo\";\n  if($(\"resignationNameControls\"))$(\"resignationNameControls\").hidden=which!==\"name\";\n }\n function drawResignationCardLayers(canvas,row,template,avatar,design){\n  if(!canvas)return;\n  const width=template?.naturalWidth||1672,height=template?.naturalHeight||941;\n  if(canvas.width!==width)canvas.width=width;if(canvas.height!==height)canvas.height=height;\n  const ctx=canvas.getContext(\"2d\");ctx.clearRect(0,0,width,height);\n  const photo=design?.photo||defaultResignationDesign().photo;\n  if(avatar){\n   const x=Math.max(0,Number(photo.x??379)),y=Math.max(0,Number(photo.y??439));\n   const w=Math.max(60,Number(photo.width??268)),h=Math.max(60,Number(photo.height??254));\n   const inset=Math.min(8,Math.max(0,Math.min(w,h)*.025));\n   const left=x+inset,top=y+inset,innerW=w-inset*2,innerH=h-inset*2;\n   const zoom=Math.max(.5,Math.min(3,Number(photo.zoom??1)));\n   const scale=Math.max(innerW/avatar.naturalWidth,innerH/avatar.naturalHeight)*zoom;\n   const drawW=avatar.naturalWidth*scale,drawH=avatar.naturalHeight*scale;\n   const drawX=left+(innerW-drawW)/2+(Number(photo.cropX)||0),drawY=top+(innerH-drawH)/2+(Number(photo.cropY)||0);\n   ctx.save();ctx.beginPath();ctx.rect(left,top,innerW,innerH);ctx.clip();ctx.drawImage(avatar,drawX,drawY,drawW,drawH);ctx.restore();\n  }\n  // Draw the transparent template/frame above the member photo.\n  if(template)ctx.drawImage(template,0,0,width,height);\n  const name=design?.name||defaultResignationDesign().name;\n  ctx.save();ctx.font=\"700 \"+Math.max(12,Number(name.size)||44)+\"px \"+String(name.fontFamily||\"Arial\");\n  ctx.textAlign=[\"left\",\"right\",\"center\"].includes(name.align)?name.align:\"center\";\n  ctx.textBaseline=\"alphabetic\";ctx.lineWidth=Math.max(2,Number(name.size||44)*.06);\n  ctx.strokeStyle=\"rgba(0,0,0,.78)\";ctx.fillStyle=String(name.color||\"#f1e6d2\");\n  const displayName=String(row?.member_name||row?.display_name||\"SWAT MEMBER\");\n  ctx.strokeText(displayName,Number(name.x??980),Number(name.y??586),width*.55);\n  ctx.fillText(displayName,Number(name.x??980),Number(name.y??586),width*.55);ctx.restore();\n }\n async function loadDesignerAvatar(row){\n  const token=++designerState.avatarLoadToken;designerState.selectedRow=row||null;designerState.avatarImage=null;\n  if(row?.avatar_url){try{const avatar=await loadImage(row.avatar_url);if(token!==designerState.avatarLoadToken)return;designerState.avatarImage=avatar;}catch(error){designerSetStatus(\"تعذّر تحميل صورة العضو المختار: \"+error.message,\"error\");}}\n  renderResignationDesignerCanvas();\n }\n function renderResignationDesignerCanvas(){\n  const canvas=$(\"resignationDesignerCanvas\");if(!canvas)return;\n  drawResignationCardLayers(canvas,designerState.selectedRow,designerState.templateImage,designerState.avatarImage,designerState.design||defaultResignationDesign());\n }\n function fillResignationDesignerMembers(){\n  const select=$(\"resignationDesignerMember\");if(!select)return;\n  const rows=Array.isArray(adminRequests)?adminRequests.filter(row=>row.status===\"approved\"&&row.avatar_url):[];\n  select.innerHTML='<option value=\"\">اختر طلب استقالة معتمدًا...</option>'+rows.map(row=>'<option value=\"'+esc(row.id)+'\">'+esc(row.member_name||row.display_name||\"عضو\")+'</option>').join(\"\");\n  if(rows.length){select.value=String(rows[0].id);loadDesignerAvatar(rows[0]);}\n  else{designerState.selectedRow=null;designerState.avatarImage=null;designerSetStatus(\"لا توجد استقالات معتمدة لها صورة شخصية للمعاينة. يمكنك حفظ القالب والتصميم، وستظهر الصورة عند اعتماد طلب جديد.\",\"\");renderResignationDesignerCanvas();}\n }\n async function openResignationCardDesigner(){\n  if(!isManager())return;\n  const modal=$(\"resignationCardDesignerModal\");if(!modal)return;modal.classList.add(\"open\");\n  designerSetStatus(\"جارٍ تحميل القالب وإعدادات التصميم...\");\n  try{\n   if(!adminRequests.length)await loadResignationAdminRequests();\n   const data=await requestJson(\"/api/admin/settings\"),values=data.settings||{};\n   designerState.templateUrl=String(values.resignationTemplateUrl||\"\");\n   designerState.design=normalizeResignationDesign(values.resignationCardDesign||null);\n   designerState.templateImage=designerState.templateUrl?await loadImage(designerState.templateUrl):null;\n   const templateStatus=$(\"resignationDesignerTemplateStatus\");\n   if(templateStatus)templateStatus.textContent=designerState.templateUrl?\"القالب المحفوظ جاهز. لن يُستبدل حتى تحفظ التصميم.\":\"لا يوجد قالب محفوظ. اختر ملف PNG أو JPG أو WEBP.\";\n   syncResignationDesignerControls();fillResignationDesignerMembers();bindResignationDesignerEvents();\n   if(!designerState.templateImage)designerSetStatus(\"ارفع قالب بطاقة الاستقالة أولًا. إعدادات الفصل والتحذيرات لن تتغير.\",\"\");\n   else designerSetStatus(\"تم تحميل القالب والتنسيق المحفوظين. اسحب الصورة أو الاسم على المعاينة لتحريكهما.\",\"success\");\n  }catch(error){designerSetStatus(error.message,\"error\");}\n }\n function closeResignationCardDesigner(){const modal=$(\"resignationCardDesignerModal\");if(modal)modal.classList.remove(\"open\");designerState.avatarLoadToken++;}\n function resetResignationCardDesign(){designerState.design=defaultResignationDesign();syncResignationDesignerControls();renderResignationDesignerCanvas();designerSetStatus(\"تمت إعادة المواضع الافتراضية في المعاينة فقط. اضغط حفظ التصميم لتطبيقها.\",\"\");}\n async function uploadResignationTemplate(file){\n  if(!file)return;\n  if(![\"image/png\",\"image/jpeg\",\"image/webp\"].includes(file.type)){designerSetStatus(\"اختر صورة PNG أو JPG أو WEBP.\",\"error\");return;}\n  if(file.size>2*1024*1024){designerSetStatus(\"حجم القالب يجب ألا يتجاوز 2MB.\",\"error\");return;}\n  designerSetStatus(\"جارٍ رفع قالب الاستقالة...\");\n  try{\n   const base64=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result||\"\").split(\",\")[1]||\"\");reader.onerror=()=>reject(new Error(\"تعذرت قراءة ملف القالب.\"));reader.readAsDataURL(file);});\n   const result=await requestJson(\"/api/admin/media\",{method:\"POST\",headers:{\"Content-Type\":\"application/json\"},body:JSON.stringify({contentType:file.type,base64})});\n   designerState.templateUrl=String(result.url||\"\");if(!designerState.templateUrl)throw new Error(\"لم يرجع خادم الصور رابط القالب.\");\n   designerState.templateImage=await loadImage(designerState.templateUrl);\n   const note=$(\"resignationDesignerTemplateStatus\");if(note)note.textContent=\"تم رفع القالب. اضغط حفظ التصميم لحفظه في إعدادات الاستقالات.\";\n   renderResignationDesignerCanvas();designerSetStatus(\"تم رفع القالب؛ لم يُستبدل القالب المحفوظ إلا عند حفظ التصميم.\",\"success\");\n  }catch(error){designerSetStatus(error.message,\"error\");}\n }\n async function saveResignationCardDesign(){\n  const button=$(\"resignationDesignerSaveButton\");if(button)button.disabled=true;\n  try{\n   if(!designerState.templateUrl)throw new Error(\"ارفع قالب بطاقة الاستقالة قبل الحفظ.\");\n   const payload={resignationTemplateUrl:designerState.templateUrl,resignationCardDesign:designerState.design||defaultResignationDesign()};\n   await requestJson(\"/api/admin/settings\",{method:\"PUT\",headers:{\"Content-Type\":\"application/json\"},body:JSON.stringify({settings:payload})});\n   designerSetStatus(\"تم حفظ قالب الاستقالة ومواضع الصورة والاسم بنجاح. إعدادات الفصل والتحذيرات لم تتغير.\",\"success\");\n  }catch(error){designerSetStatus(error.message,\"error\");}\n  finally{if(button)button.disabled=false;}\n }\n function bindResignationDesignerEvents(){\n  const modal=$(\"resignationCardDesignerModal\");if(!modal||modal.dataset.bound===\"1\")return;modal.dataset.bound=\"1\";\n  modal.querySelectorAll(\"[data-design-path]\").forEach(input=>{const update=()=>designerSetPath(input.dataset.designPath,input.value,input.id);input.addEventListener(\"input\",update);input.addEventListener(\"change\",update);});\n  $(\"resignationDesignerElement\")?.addEventListener(\"change\",syncResignationDesignerControls);\n  $(\"resignationDesignerMember\")?.addEventListener(\"change\",()=>{const row=adminRequests.find(item=>String(item.id)===String($(\"resignationDesignerMember\").value));loadDesignerAvatar(row||null);});\n  $(\"resignationTemplateFile\")?.addEventListener(\"change\",event=>uploadResignationTemplate(event.target.files?.[0]));\n  const canvas=$(\"resignationDesignerCanvas\");if(canvas){\n   let drag=null;\n   canvas.addEventListener(\"pointerdown\",event=>{\n    if(!designerState.design)return;\n    const rect=canvas.getBoundingClientRect(),sx=canvas.width/rect.width,sy=canvas.height/rect.height;\n    drag={x:(event.clientX-rect.left)*sx,y:(event.clientY-rect.top)*sy,group:$(\"resignationDesignerElement\")?.value||\"photo\"};\n    drag.startX=designerState.design[drag.group].x;drag.startY=designerState.design[drag.group].y;\n    canvas.setPointerCapture?.(event.pointerId);\n   });\n   canvas.addEventListener(\"pointermove\",event=>{\n    if(!drag)return;\n    const rect=canvas.getBoundingClientRect(),sx=canvas.width/rect.width,sy=canvas.height/rect.height;\n    const x=(event.clientX-rect.left)*sx,y=(event.clientY-rect.top)*sy;\n    designerState.design[drag.group].x=Math.round(drag.startX+x-drag.x);\n    designerState.design[drag.group].y=Math.round(drag.startY+y-drag.y);\n    syncResignationDesignerControls();renderResignationDesignerCanvas();\n   });\n   const finish=()=>{drag=null;};canvas.addEventListener(\"pointerup\",finish);canvas.addEventListener(\"pointercancel\",finish);\n  }\n }\n window.openResignationCardDesigner=openResignationCardDesigner;\n window.closeResignationCardDesigner=closeResignationCardDesigner;\n window.resetResignationCardDesign=resetResignationCardDesign;\n window.saveResignationCardDesign=saveResignationCardDesign;\n\nfunction closeResignationCardPreview(){const modal=$(\"resignationCardPreviewModal\");if(modal)modal.classList.remove(\"open\");activePreview=null;const button=$(\"resignationCardPublishButton\");if(button)button.disabled=true;}\n window.submitPortalResignation=submitPortalResignation;\n window.loadPortalResignations=loadPortalResignations;\n window.loadResignationAdminRequests=loadResignationAdminRequests;\n window.reviewPortalResignation=reviewPortalResignation;\n window.previewResignationCardPortal=previewResignationCardPortal;\n window.confirmPublishResignationCard=confirmPublishResignationCard;\n window.closeResignationCardPreview=closeResignationCardPreview;\n function returnLeaveHubHome(){\n const home=$(\"leaveHubHome\"),leave=$(\"leaveHubLeaves\"),resignation=$(\"leaveHubResignations\");\n if(home)home.hidden=false;if(leave)leave.hidden=true;if(resignation)resignation.hidden=true;\n if($(\"attendanceLeaveRequestPanel\"))$(\"attendanceLeaveRequestPanel\").hidden=true;\n if($(\"resignationRequestPanel\"))$(\"resignationRequestPanel\").hidden=true;\n const leaveButton=$(\"leaveNewRequestButton\");if(leaveButton)leaveButton.textContent=\"＋ طلب إجازة جديدة\";\n const resignationButton=$(\"resignationNewRequestButton\");if(resignationButton)resignationButton.textContent=\"＋ طلب استقالة جديدة\";\n closeResignationCardPreview();\n}\nasync function openLeaveHubSubpage(which){\n const home=$(\"leaveHubHome\"),leave=$(\"leaveHubLeaves\"),resignation=$(\"leaveHubResignations\");\n if(home)home.hidden=true;if(leave)leave.hidden=which!==\"leave\";if(resignation)resignation.hidden=which!==\"resignation\";\n if($(\"attendanceLeaveRequestPanel\"))$(\"attendanceLeaveRequestPanel\").hidden=true;\n if($(\"resignationRequestPanel\"))$(\"resignationRequestPanel\").hidden=true;\n const leaveButton=$(\"leaveNewRequestButton\");if(leaveButton)leaveButton.textContent=\"＋ طلب إجازة جديدة\";\n const resignationButton=$(\"resignationNewRequestButton\");if(resignationButton)resignationButton.textContent=\"＋ طلب استقالة جديدة\";\n if(which===\"leave\"){\n  if(typeof updateMyAttendanceLeaveDateBounds===\"function\")updateMyAttendanceLeaveDateBounds();\n  if(typeof loadMyAttendanceLeaveRequests===\"function\")await loadMyAttendanceLeaveRequests();\n }else if(which===\"resignation\"){\n  const designerButton=$(\"resignationCardDesignerButton\");if(designerButton)designerButton.style.display=isManager()?\"inline-flex\":\"none\";\n  if($(\"resignationAdminPanel\"))$(\"resignationAdminPanel\").hidden=!isManager();\n  await loadPortalResignations();\n }\n window.scrollTo({top:0,behavior:\"smooth\"});\n}\nfunction toggleLeaveRequestForm(){\n const panel=$(\"attendanceLeaveRequestPanel\"),button=$(\"leaveNewRequestButton\");if(!panel)return;\n panel.hidden=!panel.hidden;if(button)button.textContent=panel.hidden?\"＋ طلب إجازة جديدة\":\"إغلاق نموذج طلب الإجازة\";\n if(!panel.hidden){if(typeof updateMyAttendanceLeaveDateBounds===\"function\")updateMyAttendanceLeaveDateBounds();panel.scrollIntoView({behavior:\"smooth\",block:\"start\"});}\n}\nfunction toggleResignationRequestForm(){\n const panel=$(\"resignationRequestPanel\"),button=$(\"resignationNewRequestButton\");if(!panel)return;\n panel.hidden=!panel.hidden;if(button)button.textContent=panel.hidden?\"＋ طلب استقالة جديدة\":\"إغلاق نموذج طلب الاستقالة\";\n if(!panel.hidden)panel.scrollIntoView({behavior:\"smooth\",block:\"start\"});\n}\nwindow.returnLeaveHubHome=returnLeaveHubHome;\nwindow.openLeaveHubSubpage=openLeaveHubSubpage;\nwindow.toggleLeaveRequestForm=toggleLeaveRequestForm;\nwindow.toggleResignationRequestForm=toggleResignationRequestForm;\ndocument.addEventListener(\"click\",function(event){\n const nav=event.target&&event.target.closest&&event.target.closest('#nav button[data-page=\"leaves\"]');\n if(nav)setTimeout(returnLeaveHubHome,0);\n});\nconst page=$(\"page-leaves\");\nif(page&&page.classList.contains(\"active\"))returnLeaveHubHome();\nif($(\"resignationAdminPanel\"))$(\"resignationAdminPanel\").hidden=!isManager();\n})();\n</script>";

const ASSIGNMENT_HUB_RUNTIME_PATCH = String.raw`<script id="redlineAssignmentsHubRuntime">
(function(){
"use strict";
var page=document.getElementById("page-assignments");
if(!page||page.dataset.redlineHubReady==="1")return;
page.dataset.redlineHubReady="1";
var heroImage="data:image/webp;base64,UklGRtghAABXRUJQVlA4IMwhAACQ+gCdASqwBLUAPslgqFEnpTUyItB6cqAZCWdLfnZ/MVqt+mUBBDR4v1iOpoG+IPdgj4biDzK+b7pvu9P4IZ5l7dLArcR9wPAQgH51vw1fnYs4Aswz9ijDjboCodOht0WzobdOW/YoxZ5W0PcD09l8qOGBlZe7+VXEBEIps6BJlwAmxUze59j//6kYX1iXsgbO38fZD3TFefFcZcqjd8AIqOX6IufCVR8vPiuVZsJnBimzOMrqqJKscFmgnUQQUxGnHHpnCXYP/e4rZ+a9564313slFfG5hMO/Ix2l13Lgshd1cpBs9KMjurRQhHIECUwekFNJWgUacISDGF18mnXPguxJtg6nj3MppD47gUQckxdTqMdruAN+AAG+DmJMU1bb2nEEfAGL++0QwUFvidOSK5J+dyANSP/GIqst4IZzW3VxqlFRZQOBrOQ+58H2ah6fqPQT2en4/6wa1D85jpAaNjoo+eYEIupKpwudkFWSdj/LfQqQSizPSLxBbQfxcrv5dmks9+B9NgUImx7H+EEuHRoXUxlx/Px5L3Ilxl5xaFZ2tMQV1/HMyGp9xUbPoS8jxzUvofjXUOqFUDNeI2NLDpHFWc6nTGbL3wrV/o3B85WoCWdhBgn6je83pIOVR67N39yctPUS03b8whMXWfJobzODMTI8VSq140Pujs3kilA6QRBOgN8QQH7TOEVtGdhmyPmlDY/Nvm0zzPLYqZQCliwJRnSZ1qsGdsV6U8/BglvIXn0KRP1k+50kkkydWRU48Rt7grQW4h0o2/r3DWd0xKFBLHaDJA+9SGhChTnPkf/POHuR4TN4XaajJG+XcroMzz2gE4o19aVJwKUPapeQPDad6uwDIu4xbVjNQ+hpm7BJAgZfBv4+zbWrELBHeWUeI0B0gwfRPvEyMbDhhFzTniDJC2T4WQAa/ogdB/fu+HNhahvkKkQ4UXiEBFS+CHV7KEvTlC2flMIX7CMq6DBQ1KxdPTm/PdR53TnvUKuBBlggULp2CY2iYqIPlv/x9KJfB1PBORk7wciIHj92U7MiDbetQ1/k0i04kVAbw7ZCelkCOwqCDoV0QVKW13KmTpPjPagiB+rhyFRN8k30QWMsfzht3LtgLgRRtAYZKXfo5/B6RjJM3deBoKw+P+yw4wMlMc0WL7YKSP4sAXjK7/Y1ZVj0TvQws4WW7RvPtlKMEmrp9YdJI6gm4XQfHUeDcggQ3diRhYpVMJCqn/CVxF8CunL1wzB/g4sHfdtIl23IBc/tF3OchQem3Tpmry0XSde4ErwyHKkB/FQrOfqdN7TN3DdKYKTO9rQw0i4iTQSE9Ue+slaSGoxEX/HL+m5Fe6rLHnSQNv4Dy9cqVSbg05jQTT7JuHRE2cguIoHh7c1OHhh2WOOELrAez5VbN8oxHEmdJ2ypk3krvXWkT+BjjMirhS6cmE3Dg9t6iaX1eG+GXNABgUNY57pMzBHZt8Dv5/eLkdbpCkIZnYVT0SgpH84bv/aKK0D03IWgSQVZOgpPVL+SmXb3E7s5GVum1X3F5Qx/sP8a6d/XZAocs7eVk/pmbupWCTmJSNzt9i8FRAUaHOiY7314Jr2e+YJg6NwlyH+aFfxSJdU0UIC5vzR0CJojgHUIAV+ar9hi5tBvwpLoj3N3D8G8y2RnZTYLwFK0+wokwP4OdkQMr7VkG32gbLSdVkz5ie5fZUU0P49MF5Eot0869wdrBDlmOenNoLpPmSgz4JM/lQRQZbfIDjXx8X9BnDo5KpExm11j0xG1Rbh4Ruw0lRmPiAKracyRoYmLZBTqu7z7WDhhykZRcHYmchIPjPhbOlRABw2EY8SSQb6UUQ+pe6ozCa5fc27y6DfFy/x9FjD3AOPLDBm12q/whu5yZuR0Pz3tJmp2gLrgHJaklEHxa3HaGlkjOxQKjkNkBIoPVVkKlA2x202EUQRyJfBSoq7pWQoepSyDYf1TXB1J6t4IIdOMP1Jnj6DD6guHvuH1w1AD23+tQaYRCDzxkkcg9DuFRpnXM/+zVH7Wn+q8+uEO4bstujNexef8rZPkz1WKdIhNkZx2S/slRhD7p6fvAojNxSjxV+VmHw7UvKm0+9I3qPIJARlPcKcVREfQ7Y8T0OTLRqqdT5EPwTR5gwHRkJQzM6K0E5SYMPOCMnF5tbhvZtVplCaIa5AOplavbx21FNcJFU/fDNHAj+QBDYZIzIyRtMxhjqi8wWuxi3sjAusgoQb6xNX6EFUrmpHQmYA/PNakLI+vdsH53cYWOeYU0H6zcj3Q5b3bhM4p0oYWZV9uwmF+bPNd5x2pMqYVTpsJD7n/CiJhh5s/a3r7qCZTLeNiu06dbkD5Me9nOkffiJsYua6z8GxjEtc1QOJbfHm/1XSDu7fClyzCAt9uuqpInIikbPHPI0bjrz0kharQyP6mDR3RFIWLKI5HDaDe7culWvleICCNacpc2AxUx5AInJGSuedEuKXoTHz59Y+OaF/Hkix/dcKGI+gePpL9ROCZpyN/sQg1QTa1jOorY55n//jaimbBunDOInBkkbacDeg559JXhgfZkKYoH3dQJpu6lRf2vVVKY/UuBJ7xClsHfuP3oshNvNJgXjxR2lGDY5HgR88RZIp49m2qx0740P7SatgSi3ivqRe52cv4E0uWZbSx/B4GP84OIOGYwUuhThYQZWtGU+UoHj9q+oAA/vfLAFe5Gis2kmsVe0TXDhGJhxB1KBMPHLnbRXTJ4GwQzIrJW7hy9ufByAo8ArzDVqRGmZznKMWQKnB+TvTUgwKgHUIQHjrM3fgarX5JNCwxgOse2xbVKLd/0YX8PEZRz5/4MiYn6eycdevOkbsID5wHmUMwhtGYgGCz3ZLofcze81kZuMaQXaViEzW1uVmHYCG2wuPX4MOwc0cgBrlPpvjSphAltUw/wFUhvSwP/8tnlI90JmIjU9nOq72ceJXZgaK3M/2hPnr2s6ixiMTWt2N/J2QfwyBlUztUMwKOcDw7HTqeHR1QvURzIQWX+Av/Ky9pWNw04uGOJVkLS2rHdRMjrT7OFWQkxy2jhHwiFYyl2LEl9CJ+hOAuHEhoV0LyS7qiZ3wUM113BUVA45qOE6ZiOwLa4Q3HIvTzo7OsZufvixoAWSUogL7qK9f/yVJwcPZPsFi3eBQlDKmMV2/WGYdVZH+tlPzv6UWXEUP0b8A0GCsqep1Ah4VuGKeKqQ1YEr8nTe965AX+pKXzTRuGCMBzLCJV4Q/EDAFpgJhlOItusyaPWiFVAT7ASQJa6QKoD+WxT09UAhnUqQCrAUKEyA8I91jFWHuhVaG7MniBxrltmsDcepkx4gBIwlXNeEuBWloeoUzQ+35xB51A1z2ZmCyXThPCfszPtvmmsXQ3KlDf24J/uRf8DkVLiTUFklM4IVAjLb2KEPNR2Q3k+oycHMaOj2pPz7dPYFkKI3rS37TTppj1gGzv9bX5GfdHJqkEeoI15mVeCAyf8sZonTQ/khkZlenxmMUc2QMUk3f96LUchNZceVyCUAyepaYo1LJfCYSVy1h9HBfWu+3T736GYfh4hdAhHM4LX7YMuff+sfcKdjUyJo+gk8hL41t9/PopS64wkivHZEycqzEg0hEW0sWyzk/tTytgFQIdg80CvnUPM00yfwAuBf0lVkl4+yBqPXbudkfqOjb9msXbWj9Zz254SyHW3zmzYXCcvGW/uhlNhDn9C7d9gOyRhTZz1YVG89jVhmTvAy2bsqAhELNiA06HiAAkoZr7n8Fjepwh5ouT10ZW6Q1JjG89iiydBjoVrl2g0cbZuWVe0Ts4D5kWd3/0bXFpyCGhT+AuDYxpP4Gf4InbZTlwV7C3NAee/TTVeNMxnm7lRNZTp0wU5FBRiWgiFp9k0xGTpv7fRsbEdWoeC5L9gzVg+Kci1ICLAd3XoWUq6sYx47A/o41trW13uvoQkwafpd7cZknlKdEAQFLloxGkAedvfok1kIIQNH8u6yOC5tZhfEw+s0ex359H1U3eHfl/zLX/GM0tsiSS6Tyhf4FF7Os8BI7rzXWGGN3qWgnC7zqIF9vxNYBS7grYC13xPrCF5aIXr5EXI3PaSrcXivqGPTUJq1nEpMkIWlkIa+tDYDHQcd4jG9z7PUSwYmbAbOyqV2/O3kaNEV/RmN3PNF3vb2EQERALQxYu79pk5/JZyRQt1Eb7MCQKHt52QrfIis8v/vgPYufdK7ixlQR44zhspdc3hy3cpycJK3nNuBSgk5O6OjO+WxUI3EqEulDXkhQJEgoIAg5SjiAGOrxTYo4QYAA31/j37JRw6DfVRKXG++ULldlFZ8493Fk3YySRGhquhh6i33ZB6bPnUGba0MOnRsY0iimeqFOO56mbUUnq0yrMXnyll1+Mh/8yLqZnS2/yJsUYxM2RAUYFvufn1j0nCFAScKLPS1T7gesLO/ni19jSQczdKDK1AL0yebtZQJa4/eOglDbb3O9l7NIXEOyL5oULnt/6wJzk1YAce4FWfXIwAz3FKB9Uyf4cA1rVbTnmki46lQkDAiJr5LBWxBcZR2zk9Ya2nG+orGc2kH02PA9JAAHDTbDITbR8sxFzYsmnSEdSeCvJz28W72SPlI8j8Z+uPINPixo7ayo9uQAvEkVqcfGKN5lvuphD0vks5q0UGOZriJBkMWqY79KvV89WfplpRIP96RBcukBweEHD+mw+6UjcIJnuJ0LVtFi1LvHWVMW9on0b7jL0n0bY2LDCcT61Fc3BZyyVJlMgkwxfrtrBwwWxmjIZr3tgqbsAvSnuQ859cS0xqG+FwBdw6rxgb1rNU6Jh7UkfxvLz5bmF4Fx4HL7JPe/aWc38hE9M1G59PAAxsbTRgdevEO/4TzGV1KacfotM6+Q31XjEPX8BVco7rQ5L3cd5NiM6uegerhP84fCwHmrrky2gEWr1eH9LGH+eq13GRv0GpZJJfI+h/pVu1okJTBNMnG4oMktmnG1DA2VeLKPqbH8fZCS1LY7MfIbPL06Ax6pIiDm324k4p3orlYauFYun74qhlK8uFxCmsduR4V1yIYi+ieALL3/dVT5JUaEMRUhsu8FQsoi6yZcFVx3IuOdyQmnz1+Q3zmvjflJvlmj+D4FFKsRtxSke9d1pmP/2jJWMidaAbQmaXs5MNiPsvxRbFyjqMVwyej5hKwhwtyQbodd0pdnJmvCDFR2z7VIBKNSjZbRc6cCk03T5/MZ58nftWVYW13com35ALfVkR2ZQIdENgQ5w1r54tPibAI1x8qNtir9xVnxAQAdWwlnILXZtRqAbX5ICw1mPGB1SO69RMIu8L6NbyRwtINlEkWZnu0pJ+U05icmHoZIc6pCQ4J2gIsAKAWKfZoS5WY9JPK0iYfXvuLIWxkWX1dze4SjUzIA6MVLIPVQB4J3F/BdQjSihsjk2p0XRZrYGGqvTh+8VKTFP+e8RsGNiZbkdXLNZtVYdkKHsDAMmU16ZkMdQDhvYm8dj4T2l7DEAQehoJUOabJN+hujvci1EUPJssAShcyVDhzkvu6YahxBLoQOxTtF5sV8oSo3g2HKWs+twWZGLj1CGxiIxrmRgY75tlM130Z/cgN+zqHMgxt0+mjoBMdgqlwGE65J8fASLjhD7RzuGme25ViCCboFWUGVd6IbiwksusSglr+1y19et05pOZGp+2Oqp5t3Zhb1ZV+1lo1D3FLBiZk+BbxwPjGt2DKcpiPlKRdci8ILZ7VlOh39O7ssYssYyot/9ICkZJTtrRPs8/vyqEvXJuOZqglN28aVYOysbKk8jSA2YSHsqnMgNaROo1bbbY/ZXMs6M+dp23uyS1rzWbfFAGfLWcwvSBQamIk4VP4uHiT73G3ZCHMvTYJOv+uuYYkwukyQMdXmnfUQYAxI0g1uW7ybkSWXK/yS+vAGnp0UTdR4rRqEZsh/jtBPA9pQF6fPRrWJTug90p3b1+xY2TWRwIwZssR1Gefjl3tb4Wj05jHzQ/dlNxRMJKDk1MWsNFOAixscp0PCXnymeXbVAVyBNzDlGzNMHVA1WcBuCsKDW6JP1q922ZEp8x0bEz007EsIHJSI6T/k6J5cPxvATxSaLY6w8WZL42iMaaBlMu8z+VcatmMuFq4gTDCtjPWHJIybBkq6onSL9SJOApi7Be30hKMpYJ0ElVONZ758IUxEmOuHKpI6dSqdPHJmVN6G/cxpPw3inu6P3nws+9mVGwaDbCdkQudmczjg/1d39N+O9LmFcCKVB3cZeTpvlm6ypw1a2oRKZGwkEiyWGu1sx58fw7/q188UFBVD33t9ePAPgxF6/s9bVj40QxFNSx0SA7OOXUzdeR5PId1XWrarvqYgh3GcA2PzMyqz/V51kjMiBH++JQ5hTf2MVwEmV9XnumCudsYjJwKSqVCn6PwFNdpMzryjyhGvDq+VAhTie4Lw37jQVBQAD2CjONQvFO3F99BcPCDPUM3puXRwLG+Tbr8ZEMdGGHUgF5luW80eU3MTzQR2zoLPl17gLfzFtqUR1zdE7JSgkdBIFjSmuqUMuUHFnk9uqVrbaLXYRHZryygalks48RDbJocHo+zR5B75pVc/x/yk0LCer5f7YL05vYRdS0CjBIL3iJPFUzTsbE611YniPldzg9+gIhwX3QptHrEGk5im/onKYv2cA8FopplOK3zFlU0VJvmXvDKBsso+qrIhyganpO3Z3haouHYblcPpI3nKdgaP3ErhZNzxmFujAyArd61wFvR3eVBMNMObyAWZQyDwXcN7mTpgYElx0acYUtYLyrT4dxkEGs31qxXydVi8Yhq0DBb5bOhxnqKNLrQUQtltgHM+GHDaSVGkKo6EXszOE4j9a4cjcExXjJns5ND1EH110k/QTFciCDLmmpz7CpyqyImZIIkjvH3t8gabDQtpPiiiPSZUeRAdJzlfClBXim0t+yq7XplkMXLF/By7r5z78LdXh/j0QbEkOAAolFBKN60UORG4fb63+wmDU04u+srSDE/0y24psruULquNVbbed3kh8FqeBiUgAv5KOQni4C2J7yo6SZh5vQaq8rPgK6QYdGIBk83s5lIdUu4J+kfITAvwaReI3NqMleQhEjBVxYzLRGBQZrEK5DGUvQESXtLMRmnKQu1XgXYxgebYRjpYn7EutW67cnpJ+nx+HXg/1UHmRZelVGCCxqTMx0bdC7GWf+tB12FkdA7O22YRZSS3kWO09mxMQxk6peenqnwQwcHFrsCDFksNiTnmqCQq3g4zbAFLxQOrIcb/9XZ7RICmOCBAAxeFWNK0zBYXIW8CnQFGbJRsy5FV8B1dMp1zlavvd8AsXl2BDvOhlav6I6BLRgbbtHsgDPp6x3ZffooAH97/xA9lAgmSiA/aXz0NVFrWEmNcpNXGpQVI58MgWuKQnijgoNJwcwhlR2ImCxa5aTGnbcRidQcfnj1Pex2wsQ40oLUo0S06/L0Vic66W/ymmzWwlnY4mPZwZw2Y9u6ErgH5bN1dks8JdOYJT+p8PTb+TYE5VjSYk+ygWHpFV42eYyy3NfEI+SMwwIVib8lES8YakQ2FHeTZehBvA6/CrC3ehUTo5zFB3FaJ8XqOMhCyIxL2xKzchl1tFPOG06Igf9R71oD+FJbHF9uhepjV4MvHKiksfUPZxBl+fdqI/C61F8R/UDQqZLn6HXbydivLu4yVyX2n5yG6yOZ6dMBRWwwDTjObxtXQAEvh0uuD3IH9xNJ0/ymdOt5KcYHynL554dGIYraji3xjoke7x34NnEblaZ+ixlKnMvCb+R2oIHufAkbGKL4PYWn9Qj9X4zA7g3gJqILFY0FuOcuNXKn5e2TgHMWoEPdLchudJ5QQ9WZzFWY1w+18twaLar3KPCHL0zNz4fJKnb/5F+hg1lI/3lqSkzDirDsPpjIlDuhwxgXQyWzVIxQhRcEjmvINwo8FDflM11aFyKbQ9pPzAulpmwgilARPFu0zg97BOTYsk8mlsOMDKXM/9gPnFgKGpg5xPbp6O+0oc1hXHA2n6L/FBx3+FFm5rzrRzdBTWxd4dA+XYq7Qft0BFIqWMQ1z9K7ReJtswwxOHl7gA03ecUoaAr04XJwdeoYYVCvCQ/Q3CWtUU5yaLz81MYQz11l1dGdq0Th/KaQj1u7ufFOzEfMQT6o4C/z0ZmsIR7uycPqSMOeqqfKuU7caxswHhEoJRTSPa+QzsQ0KOVO9ua8TCZfhZcEMlBrywNTyKTmfnmDC4seYFitrlO1TFRWmARSOHznx33NniXtt5Uio8YZGdE4t8Bu5j0yCwa7LDNOTHlm+FJ7Nztjk+XcfZSkG6ud4mlO6+IppjQyJ60Dl2BFRXIgs/rSi4Ps7OegdWQZ8RH3WOrXiaJfT/pxTaFa9gt3AQAt48bKQ4OPO0njiMEVbIjJ+GQvEhtYFAZB+LeBcxVYAw+wuWmeyDQop3xnAJnkuEAGBebQR29KHZeiCS2GBnWg8e5pSgE5/pjFyjG4llwwMrAiWx4motMLv8u/mjANbPluYJoSahXFih/w3qgSRAV7+PFjnL3jrEGWvSpuCt3wHnhiu7YptaWFsYlV1XkSf8oXX3AsGxBox962IRv+ei9w6mGBbYAY6FIHI0AIlEFwmk4ptNPKMuxt+r565kj39+HMGD1A0kl4s/F/lXS1xHMu2+BRYtwefhgVJ4Mow9KTGhhFtyXz/yLFvuhTxxmeQsSrFy5yPyUio3vcz+d8hj/WeUp6nSjM82tlGT/r3m2AJkDArdwv1iE2zg2qJp+121fcZ6YfBlYW7X0hK2MWyCAO+PqO7Gn15IeoOlKYkWl0WDPIBsEvZlDyTh+PuoDIeEwWQVmUTq8M0DzVqlrNv9U78SE05WTGpDXIAbs1CdD+wDGXAe9byZgEa45OApmDyYGGJE1Sb/e0WzbTv5yvaB5dpZdqn6NBHEoXDG0vEmr6LvOV+bLRV/jnJ8Jaht4+yluhic89nUlKsvPGVWnakNKvCKcWj8EzNT+HRuLkF//Vctsx+ICCD5Gd8Lzq1gpIAby//vokHC7fXFEjxp5MKwpH/Lj0b/bcyP1NpWq89bZjRHFXjsk2P1QbK37mCV1yDUJzB7mvbWaqikGk70CYX+epofBzhDrsAclyDNy84DoOrujP0BySVDhJk9H7lf+ic+HFfCkf65hc6k/ORSTYXRXEdXGgoDvSuNwWU3eCsOAUkGlIeZXcZfMDJgqoBBScBkbjpI88oBb9rHpKN4CsQmDqLXAbhLQG/QS6C6cLhlM2AJg1OHz/JCL8IpAc9ht8P/JGGbV6khUPrM5dKBKi1FixTaECB3YxKHeei+LAlaR4pfh4ft9O8EYn3gN012fBxlE8vSr/5FeOmNc/SSeLmLtvjcDp8NMfb9awCy4V3neaeggrBd1AoRAF2rBrpN66rrravpIL6Wy4TMnd/1qrWW+sDh0a4MgfEdOSD0vviT37UcCOy4LM/9FnxrHJ139osIO7qjxp1ovmmhVFngvw/cHP/UHPmvSViFs1bjb1qPTwrRAuQdlRT0VxGl5SkaQevZPF3OwLFuLJ9OvqvsieLjMUaQf63lfne/4m6b6ERRq2lnzCw1Xp8ign6piT5rwovx3RfC3TIMFlYIlNdZNyzEfqlW0BtSqR/yLpJRpAU/cWZajjo2VqsZ5C4pJQvmS1gRK0LQEMHXGV7kfF+/bGmFpVyrQwosxfpSUEB2jFmiy4xJ3bebIUVYLWcdV45QxCiK3Faaknn7jB/B2XQF4T5zerk01Jvj3iUP+riOBdLYZbhq2HjZhr/icgJiRC91aVJmVWykVuQFH5nIzy4oFEJlD95rn8A2uWlpNbzNjGkqEljyDYB0uXXl85D7k/R3hGikizBZL49/8G7OI8wp9mz4/tM/xIX68vtAIELpMSdswaaCJa0nTKBu+9TaDWnvQD/q5GijyqBfBezfZn/520mY6FrxuzOAi58cSRk1H0Evrs5lyqWprhAuJhK7GVVYhnRXHB9jfb/oCfpE+G9u5A/fuRNgEUoRnJ0feDBd851P3dlPEW+wVIc7v1rk1Rvadl9GVdKripch6BCHCvF1B0YhW3CqUByLYQSjBAKgmByMKPI5AKsnlB+BlNvyxXMAKYP7w2IUaHBbxiSL9lkMeK1zp1rKaNEDm9Zofe7L52hLquaEGx9IXHIJAKWvgBznZ+1y7C6Nt/BJcYs58IZ1vfbHo5TMaS13KNMAIJtgN99fcE3cvs/wTAKOx44SPwstMB52Cm+4rqL6XEH/bD2SFuwWcnTo5seBKUaIyrSEoQPeO+vDaWFzmKrD8MYyWCWH8pLUxtx/NYJ4OEXDUiTc7lHAM4ZUI1xSbBXWkH2Uv7m2O0yQf2a/Ozk/FHoANTGrfaefhVhJy9PkeWkVN+oJw1t540mreCeNoX5dG5SmJegHvvLZ232l7ReFw1+2ryJF/BQRSyim4fmLHkgIaTSweLOfRNYM243D6cjQOZ10M54vItN4I/zPT+v/DNPuXXAuarG1v83Kx69SCx2+LX30YfhqwL5V6BaMzrk2M77rdwnT6ke1X1//ke/wqeTEGHri34DRPji2mI1T5pa+1SP81OPdVs6K/gFmIsXQ1BlW2ni0s4h4ALSs4SOIcLqTx2sN57EU216Rh31Pffxi2czOOwTzda3gTyAgLNRktqnErNKdlp/9u6I6dXOWIjt/1kSwtpEO1OsTvt2snbF9afKx5RODSK061FdrPMQihS79MnfrW6slmPRirvArf8XcRUL7V8W6nPHcabi12zZo8A25GFpQD+FLbJBdiNBjHNQxYWzOmWeJ0NUnvMFDqbxv5P2hhivj09mITbFZoyaYCCnhm8gFQO3i1jyAOT3Ax4QveID6208RR5jjR/pz6TP7FyRVzk+wzvArotfPWmTCLn4ajzM/6C2oEbrUJZANeeA7UjLt9yHKq3/TP38rNDITV9NuWY4KFVTzYrgJsUYeiBVZwrXaJ6hZLFoGbMe7kuG1zLpbyainSXS8DFiJnkDE0q7xuWV66RhZ931EEqMg0t+OLctuiJ6ksx3gBJ9pCReYIuA+UMP7eK+tVmFxs+3nmM3TyNn0GFIURPlb7TRsl9X8aHcVdpO2e+HFgdePWWMWRbkrwiFWI1byt7NyF834CUx/mLRNRnCCViSQ4HdoJGx8WbWi3bJ+pTiqUKcFaLrSGBHBwFyBqpiZReTvbm9zSoWlKXvF9QkUf+E7LUBV7lc0UG5whZrbbft1cTeZF7LSNmSLUja3vpqo/1eSXG1YgqOabCvCXS6sywyWPtOg6/NJ0YuadVER0auXQ/zUSaOct6xQWyQ2DzP6/Kzfv/vK1hr9L7uiBhBdOSquE6Crx7bY57hd0k6B1wCUIAbb7oUhS8Q2nZFgkeAAAAAAMaHEJABkArWmoppFxuunnyhVILy4qke3gNPXyQQrnNalC0FSA1rXv2ldAE+gsAAreH3C89LoGtiM+zUaKNUasP1dwdvM1YZ9JUvAADEGcy5WyS9NEFZZC52NnT9V7G3gOYVWGhKCu/BIaRBmFTT5bWW4PdM57jv77LH89KGFDJENpBa0HO4B7U8yH5FMyLKKvdjBeAA=";
page.style.setProperty("--rah-hero-image",'url("'+heroImage+'")');
var css=document.createElement("style");
css.id="redlineAssignmentsHubStyles";
css.textContent=[
"#page-assignments #redlineAssignmentsHub[hidden],#page-assignments #redlineAssignmentsLegacyView[hidden]{display:none!important}",
"#page-assignments #redlineAssignmentsLegacyView>[hidden],#page-assignments #redlineDiscordRolesEmbedded[hidden]{display:none!important}",
"#page-assignments #redlineAssignmentsHub{width:100%;max-width:100%;padding:0 0 28px;box-sizing:border-box;color:#f3f5fa}",
"#page-assignments .rah-shell{display:grid;gap:22px}",
"#page-assignments .rah-hero{position:relative;isolation:isolate;min-height:220px;overflow:hidden;border:1px solid rgba(205,39,53,.58);border-radius:18px;background-image:linear-gradient(90deg,rgba(5,8,14,.97) 0%,rgba(5,8,14,.62) 40%,rgba(5,8,14,.30) 70%,rgba(5,8,14,.76) 100%),var(--rah-hero-image);background-size:cover;background-position:center 43%;box-shadow:0 16px 38px rgba(0,0,0,.32),inset 0 0 35px rgba(0,0,0,.38)}",
"#page-assignments .rah-hero:after{content:'';position:absolute;inset:auto 0 0;height:3px;background:linear-gradient(90deg,transparent,#e12635 18%,#e12635 82%,transparent);z-index:-1}",
"#page-assignments .rah-hero-copy{position:relative;z-index:1;max-width:660px;padding:30px 34px 27px}",
"#page-assignments .rah-eyebrow{display:inline-flex;align-items:center;gap:9px;padding:7px 12px;border:1px solid rgba(232,55,68,.55);border-radius:999px;background:rgba(6,9,15,.73);color:#f16b74;font-size:11px;font-weight:800;letter-spacing:2px}",
"#page-assignments .rah-eyebrow:before{content:'';width:7px;height:7px;border-radius:50%;background:#ef3948;box-shadow:0 0 12px #ef3948}",
"#page-assignments .rah-title{margin:16px 0 8px;font-size:clamp(25px,3vw,39px);font-weight:950;letter-spacing:-.5px;line-height:1.2;color:#fff;text-shadow:0 4px 20px #000}",
"#page-assignments .rah-subtitle{margin:0;max-width:590px;color:#c4cbd6;font-size:14px;line-height:1.9}",
"#page-assignments .rah-hero-meta{display:flex;flex-wrap:wrap;gap:8px;margin-top:17px}",
"#page-assignments .rah-meta-chip{padding:6px 10px;border:1px solid rgba(255,255,255,.13);border-radius:7px;background:rgba(5,8,14,.68);font-size:10px;color:#d9dee8;letter-spacing:.8px}",
"#page-assignments .rah-section-head{display:flex;align-items:end;justify-content:space-between;gap:16px;padding:0 3px}",
"#page-assignments .rah-section-title{margin:0;font-size:18px;font-weight:900;color:#f1f3f7}",
"#page-assignments .rah-section-note{color:#8490a1;font-size:11px}",
"#page-assignments .rah-sector-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:16px}",
"#page-assignments .rah-sector-card{--rah-accent:#e33342;position:relative;isolation:isolate;display:flex;flex-direction:column;justify-content:space-between;min-height:278px;overflow:hidden;padding:20px;border:1px solid color-mix(in srgb,var(--rah-accent) 78%,#fff 0%);border-radius:16px;background:linear-gradient(145deg,#131b29,#080c14 73%);color:#fff;text-align:left;cursor:pointer;box-shadow:0 13px 26px rgba(0,0,0,.27),inset 0 0 22px rgba(0,0,0,.4);transition:transform .2s ease,border-color .2s ease,box-shadow .2s ease}",
"#page-assignments .rah-sector-card:before{content:'';position:absolute;inset:0;z-index:-2;background-image:var(--rah-hero-image);background-repeat:no-repeat;background-size:430% 100%;opacity:.60;filter:saturate(.82);transition:transform .35s ease,opacity .2s ease}",
"#page-assignments .rah-sector-card:after{content:'';position:absolute;inset:0;z-index:-1;background:linear-gradient(180deg,rgba(5,8,14,.06) 0%,rgba(5,8,14,.36) 29%,rgba(5,8,14,.94) 82%),linear-gradient(110deg,color-mix(in srgb,var(--rah-accent) 25%,transparent),transparent 60%)}",
"#page-assignments .rah-sector-card:hover{transform:translateY(-4px);border-color:var(--rah-accent);box-shadow:0 18px 34px rgba(0,0,0,.38),0 0 22px color-mix(in srgb,var(--rah-accent) 22%,transparent)}",
"#page-assignments .rah-sector-card:hover:before{transform:scale(1.035);opacity:.78}",
"#page-assignments .rah-sector-card:focus-visible,#page-assignments .rah-discord-card:focus-visible{outline:3px solid var(--rah-accent);outline-offset:3px}",
"#page-assignments .rah-swat{--rah-accent:#ef3948}",
"#page-assignments .rah-swat:before{background-position:49% center}",
"#page-assignments .rah-sheriff{--rah-accent:#e2b64c}",
"#page-assignments .rah-sheriff:before{background-position:14% center}",
"#page-assignments .rah-fbi{--rah-accent:#438cf0}",
"#page-assignments .rah-fbi:before{background-position:86% center}",
"#page-assignments .rah-card-top{display:flex;align-items:center;justify-content:space-between;gap:12px}",
"#page-assignments .rah-unit-label{display:inline-flex;align-items:center;gap:8px;color:var(--rah-accent);font-size:10px;font-weight:900;letter-spacing:1.7px;text-transform:uppercase;text-shadow:0 2px 8px #000}",
"#page-assignments .rah-unit-index{padding:5px 8px;border:1px solid color-mix(in srgb,var(--rah-accent) 65%,transparent);border-radius:6px;background:rgba(3,6,11,.62);color:#e6eaf1;font-size:10px;font-weight:800;letter-spacing:1px}",
"#page-assignments .rah-card-main{margin-top:auto;padding-top:70px}",
"#page-assignments .rah-card-title{margin:0;font-size:clamp(23px,2.1vw,31px);font-weight:950;letter-spacing:1px;text-shadow:0 3px 13px #000}",
"#page-assignments .rah-card-desc{margin:6px 0 16px;color:#c5ccd7;font-size:13px;text-shadow:0 2px 7px #000}",
"#page-assignments .rah-card-action{display:flex;align-items:center;justify-content:space-between;gap:12px;width:100%;padding:11px 13px;border:1px solid color-mix(in srgb,var(--rah-accent) 80%,transparent);border-radius:9px;background:rgba(5,8,14,.82);color:#fff;font-size:12px;font-weight:800}",
"#page-assignments .rah-card-arrow{color:var(--rah-accent);font-size:20px;line-height:1}",
"#page-assignments .rah-discord-wrap{display:grid;grid-template-columns:1fr auto;align-items:center;gap:18px;padding:17px 20px;border:1px solid rgba(123,137,158,.42);border-left:3px solid #7289da;border-radius:14px;background:linear-gradient(110deg,rgba(16,23,36,.98),rgba(8,12,20,.98));box-shadow:0 10px 25px rgba(0,0,0,.22)}",
"#page-assignments .rah-discord-copy{display:flex;align-items:center;gap:15px;min-width:0}",
"#page-assignments .rah-discord-symbol{display:grid;place-items:center;flex:0 0 48px;width:48px;height:48px;border-radius:13px;background:rgba(114,137,218,.16);color:#8ea5f4;font-size:24px;font-weight:950;border:1px solid rgba(114,137,218,.42)}",
"#page-assignments .rah-discord-title{margin:0;color:#f0f3f9;font-size:17px;font-weight:900}",
"#page-assignments .rah-discord-desc{margin:4px 0 0;color:#98a4b5;font-size:12px;line-height:1.7}",
"#page-assignments .rah-discord-button{display:inline-flex;align-items:center;justify-content:center;gap:12px;min-width:190px;padding:12px 17px;border:1px solid rgba(114,137,218,.72);border-radius:9px;background:linear-gradient(135deg,#28395f,#18243c);color:#fff;font-size:12px;font-weight:850;cursor:pointer;transition:filter .2s ease,transform .2s ease}",
"#page-assignments .rah-discord-button:hover{filter:brightness(1.2);transform:translateY(-2px)}",
"#page-assignments .rah-backbar{display:flex;align-items:center;justify-content:flex-start;margin:0 0 14px}",
"#page-assignments .rah-back-button{display:inline-flex;align-items:center;gap:9px;padding:9px 13px;border:1px solid rgba(221,48,61,.55);border-radius:8px;background:linear-gradient(135deg,#1a2433,#101722);color:#f3f5f8;font-size:12px;font-weight:800;cursor:pointer}",
"#page-assignments .rah-back-button:hover{border-color:#f04755;background:#202a39}",
"#page-assignments .rah-back-arrow{color:#f04755;font-size:17px}",
"@media(max-width:1100px){#page-assignments .rah-sector-grid{gap:12px}#page-assignments .rah-sector-card{min-height:250px;padding:16px}}",
"@media(max-width:780px){#page-assignments .rah-sector-grid{grid-template-columns:1fr}#page-assignments .rah-sector-card{min-height:220px}#page-assignments .rah-hero{min-height:210px;background-position:center}#page-assignments .rah-hero-copy{padding:24px 20px}#page-assignments .rah-discord-wrap{grid-template-columns:1fr}#page-assignments .rah-discord-button{width:100%}#page-assignments .rah-section-head{align-items:start;flex-direction:column;gap:5px}}"
].join("\n");
document.head.appendChild(css);
var legacy=document.createElement("div");
legacy.id="redlineAssignmentsLegacyView";
legacy.hidden=true;
var pageChildren=Array.from(page.children);
var pageStyle=pageChildren.find(function(node){return node.tagName==="STYLE";})||null;
pageChildren.forEach(function(node){if(node!==pageStyle)legacy.appendChild(node);});
var hub=document.createElement("div");
hub.id="redlineAssignmentsHub";
hub.innerHTML=
'<div class="rah-shell">'+
'<section class="rah-hero" aria-label="REDLINE Special Forces">'+
'<div class="rah-hero-copy">'+
'<div class="rah-eyebrow">REDLINE SPECIAL FORCES</div>'+
'<h1 class="rah-title">التعيينات والنداءات</h1>'+
'<p class="rah-subtitle">إدارة أفراد القطاعات الثلاثة وأكواد النداء ورتب المدينة من مكان واحد. اختر القطاع الذي تريد إدارته.</p>'+
'<div class="rah-hero-meta"><span class="rah-meta-chip">3 SECTORS</span><span class="rah-meta-chip">PERSONNEL COMMAND</span><span class="rah-meta-chip">DISCORD INTEGRATION</span></div>'+
'</div></section>'+
'<div class="rah-section-head"><h2 class="rah-section-title">اختر القطاع</h2><span class="rah-section-note">كل قطاع له تعييناته وأكواد النداء الخاصة به</span></div>'+
'<div class="rah-sector-grid">'+
'<button type="button" class="rah-sector-card rah-swat" data-rah-sector="swat" aria-label="دخول تعيينات S.W.A.T">'+
'<span class="rah-card-top"><span class="rah-unit-label">SPECIAL WEAPONS AND TACTICS</span><span class="rah-unit-index">01 / UNIT</span></span>'+
'<span class="rah-card-main"><span class="rah-card-title">S.W.A.T</span><span class="rah-card-desc">تعيينات السوات</span><span class="rah-card-action"><span>دخول إدارة السوات</span><span class="rah-card-arrow">➜</span></span></span></button>'+
'<button type="button" class="rah-sector-card rah-sheriff" data-rah-sector="sheriff" aria-label="دخول تعيينات SHERIFF">'+
'<span class="rah-card-top"><span class="rah-unit-label">COUNTY SHERIFF DEPARTMENT</span><span class="rah-unit-index">02 / UNIT</span></span>'+
'<span class="rah-card-main"><span class="rah-card-title">SHERIFF</span><span class="rah-card-desc">تعيينات الشريف</span><span class="rah-card-action"><span>دخول إدارة الشريف</span><span class="rah-card-arrow">➜</span></span></span></button>'+
'<button type="button" class="rah-sector-card rah-fbi" data-rah-sector="fbi" aria-label="دخول تعيينات FBI">'+
'<span class="rah-card-top"><span class="rah-unit-label">FEDERAL BUREAU OF INVESTIGATION</span><span class="rah-unit-index">03 / UNIT</span></span>'+
'<span class="rah-card-main"><span class="rah-card-title">FBI</span><span class="rah-card-desc">تعيينات المكتب الفيدرالي</span><span class="rah-card-action"><span>دخول إدارة FBI</span><span class="rah-card-arrow">➜</span></span></span></button>'+
'</div>'+
'<section class="rah-discord-wrap">'+
'<div class="rah-discord-copy"><div class="rah-discord-symbol">D</div><div><h2 class="rah-discord-title">إدارة رتب وصلاحيات Discord</h2><p class="rah-discord-desc">تعيينات الرتب الإدارية وصلاحيات إدارة السيرفر. هذا القسم مستقل عن قطاعات S.W.A.T وSHERIFF وFBI.</p></div></div>'+
'<button type="button" class="rah-discord-button" data-rah-sector="discord"><span>فتح إدارة Discord</span><span>➜</span></button>'+
'</section></div>';
var backbar=document.createElement("div");
backbar.className="rah-backbar";
backbar.innerHTML='<button type="button" class="rah-back-button"><span class="rah-back-arrow">←</span><span>العودة لاختيار القسم</span></button>';
backbar.querySelector("button").addEventListener("click",showHub);
legacy.insertBefore(backbar,legacy.firstChild);
var originalLegacyNodes=Array.from(legacy.children).filter(function(node){return node!==backbar;});
var originalLegacyHidden=new Map(originalLegacyNodes.map(function(node){return [node,Boolean(node.hidden)];}));
function restoreLegacyNodes(){
 originalLegacyNodes.forEach(function(node){node.hidden=originalLegacyHidden.get(node)===true;});
}
function hideLegacyNodes(){
 originalLegacyNodes.forEach(function(node){node.hidden=true;});
}
function hideDiscordPanel(){
 var panel=document.getElementById("redlineDiscordRolesEmbedded");
 if(panel){panel.hidden=true;panel.style.display="none";}
}
page.appendChild(hub);
page.appendChild(legacy);
function showHub(){
 legacy.hidden=true;
 hub.hidden=false;
 restoreLegacyNodes();
 hideDiscordPanel();
 window.scrollTo(0,0);
}
async function openSector(sector){
 hideDiscordPanel();
 restoreLegacyNodes();
 hub.hidden=true;
 legacy.hidden=false;
 window.scrollTo(0,0);
 var workspace=page.querySelector("#redlineDepartmentWorkspace");
 if(workspace){workspace.setAttribute("aria-busy","true");workspace.innerHTML='<div class="panel"><div class="panelbody"><div class="redline-muted">جارٍ تحميل بيانات القطاع...</div></div></div>';}
 if(typeof window.redlineChooseDepartment==="function"){
   try{
    var result=await window.redlineChooseDepartment(sector);
    if(!result&&workspace&&!workspace.querySelector(".redline-warning"))workspace.innerHTML='<div class="panel"><div class="panelbody"><div class="redline-warning">تعذّر تحميل بيانات القسم. حدّث البيانات وحاول مرة أخرى.</div></div></div>';
   }catch(error){
    if(workspace)workspace.innerHTML='<div class="panel"><div class="panelbody"><div class="redline-warning">'+String(error&&error.message||"تعذّر تحميل بيانات القسم.").replace(/[&<>"']/g,function(ch){return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[ch];})+'</div></div></div>';
   }finally{if(workspace)workspace.removeAttribute("aria-busy");}
 }else{
   if(workspace){workspace.textContent="محمّل القسم غير جاهز. حدّث الصفحة وحاول مرة أخرى.";workspace.removeAttribute("aria-busy");}
 }
}
async function openDiscordRoles(){
 var panel=document.getElementById("redlineDiscordRolesEmbedded");
 if(!panel&&typeof window.ensureDiscordRolesPage==="function")panel=window.ensureDiscordRolesPage();
 if(!panel){window.alert("تعذّر فتح إدارة رتب Discord. حدّث الصفحة وحاول مرة أخرى.");return;}
 hub.hidden=true;
 legacy.hidden=false;
 hideLegacyNodes();
 panel.hidden=false;
 panel.style.display="block";
 if(typeof window.loadDepartmentData==="function"&&!(window.redlineDepartmentState&&window.redlineDepartmentState.data)){
  if(typeof window.renderDedicatedDiscordRolesPage==="function")window.renderDedicatedDiscordRolesPage();
  var root=panel.querySelector(".droles-root");
  if(root)root.innerHTML='<div class="droles-empty">جارٍ تحميل دليل الأفراد ورتب Discord الإدارية...</div>';
  try{
   var result=await window.loadDepartmentData();
   if(!result||!(window.redlineDepartmentState&&window.redlineDepartmentState.data&&Array.isArray(window.redlineDepartmentState.data.members))){
    if(root)root.innerHTML='<div class="droles-empty">تعذّر تحميل بيانات Discord. اضغط إعادة المحاولة بعد التأكد من اتصال الخادم.<br><button type="button" class="droles-inline-btn" data-droles-action="refresh" style="margin-top:10px">إعادة المحاولة</button></div>';
    window.scrollTo(0,0);
    return;
   }
  }catch(error){
   if(root)root.innerHTML='<div class="droles-empty">تعذّر تحميل بيانات Discord. اضغط إعادة المحاولة.<br><button type="button" class="droles-inline-btn" data-droles-action="refresh" style="margin-top:10px">إعادة المحاولة</button></div>';
   window.scrollTo(0,0);
   return;
  }
 }
 if(typeof window.renderDedicatedDiscordRolesPage==="function")window.renderDedicatedDiscordRolesPage();
 window.scrollTo(0,0);
}
hub.querySelectorAll("[data-rah-sector]").forEach(function(button){
 button.addEventListener("click",function(){
  var sector=String(button.getAttribute("data-rah-sector")||"");
  if(sector==="discord"){openDiscordRoles();return;}
  openSector(sector);
 });
});
document.addEventListener("click",function(event){
 var nav=event.target&&event.target.closest?event.target.closest("#assignmentsNav"):null;
 if(nav)window.setTimeout(showHub,80);
});
showHub();
})();
</script>`;

const SWAT_DEPARTMENT_RUNTIME_PATCH = String.raw`<script id="redlineSwatDepartmentRuntime">
(function(){
"use strict";
var page=document.getElementById("page-assignments");
if(page&&page.dataset.redlineSwatCoreWorkspaceReady==="1")return;
if(!page||page.dataset.redlineSwatStep3Ready==="1")return;
page.dataset.redlineSwatStep3Ready="1";
var workspace=page.querySelector("#redlineDepartmentWorkspace");
if(!workspace)return;
var header=page.querySelector(".sectionhead");
var title=header?header.querySelector("h2"):null;
var subtitle=header?header.querySelector(".sub"):null;
var originalTitle=title?title.textContent:"التعيينات والنداءات";
var originalSubtitle=subtitle?subtitle.textContent:"";
var currentDepartment="swat",frameQueued=false;
var style=document.createElement("style");
style.id="redlineSwatDepartmentStep3Styles";
style.textContent=[
"#page-assignments.redline-swat-step3 .redline-dept-layout{grid-template-columns:minmax(0,1fr)!important;gap:14px}",
"#page-assignments.redline-swat-step3 .redline-dept-layout>.panel{width:100%;min-width:0}",
"#page-assignments.redline-swat-step3 .redline-form-grid{grid-template-columns:repeat(2,minmax(0,1fr))}",
"#page-assignments.redline-swat-step3 .redline-control{min-height:44px;border:1px solid #35445a;border-radius:9px;background:#0d1521;color:#f4f6fa;padding:10px 12px;max-width:100%;box-sizing:border-box}",
"#page-assignments.redline-swat-step3 .redline-control:focus{outline:2px solid rgba(220,47,63,.35);border-color:#d92735}",
"#page-assignments .swat3-settings-trigger[hidden]{display:none!important}",
"#page-assignments .swat3-settings-trigger{display:inline-flex;align-items:center;gap:9px;border:1px solid rgba(223,53,68,.65);background:linear-gradient(135deg,#25202a,#111722);color:#fff;font-weight:850;min-height:40px}",
"#page-assignments .swat3-settings-trigger span:first-child{color:#ef5965;font-size:18px}",
"#page-assignments.redline-swat-step3 #fbiDepartmentSettingsButton{display:none!important}",
"#page-assignments .swat3-stats{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:11px;margin:0 0 14px}",
"#page-assignments .swat3-stat{padding:15px 16px;border:1px solid #2e3a4b;border-radius:12px;background:linear-gradient(145deg,#172235,#0c121d);box-shadow:0 8px 20px #0003;display:grid;gap:8px}",
"#page-assignments .swat3-stat span{color:#9eacbf;font-size:11px;font-weight:700}",
"#page-assignments .swat3-stat strong{color:#f5f7fb;font-size:25px;line-height:1.1;font-weight:950}",
"#page-assignments #redlineDepartmentWorkspace>.panel{margin-top:14px}",
"#page-assignments #redlineDepartmentWorkspace .redline-table-wrap{overflow-x:auto}",
"#page-assignments #redlineDepartmentWorkspace .redline-table{min-width:760px;width:100%;border-collapse:separate;border-spacing:0 6px}",
"#page-assignments #redlineDepartmentWorkspace .redline-table thead th{background:#172234;color:#b9c6d8;font-size:11px;padding:12px 10px;border-bottom:1px solid #34445a}",
"#page-assignments #redlineDepartmentWorkspace .redline-table tbody tr{background:#101a29;transition:background .15s ease}",
"#page-assignments #redlineDepartmentWorkspace .redline-table tbody tr:hover{background:#19263a}",
"#page-assignments #redlineDepartmentWorkspace .redline-table tbody td{padding:11px 10px;border-top:1px solid #28374a;border-bottom:1px solid #28374a;color:#e8edf5;font-size:12px;vertical-align:middle}",
"#page-assignments #redlineDepartmentWorkspace .redline-table tbody td:first-child{border-left:1px solid #28374a;border-radius:9px 0 0 9px}",
"#page-assignments #redlineDepartmentWorkspace .redline-table tbody td:last-child{border-right:1px solid #28374a;border-radius:0 9px 9px 0}",
"#page-assignments .swat3-member-cell{display:flex;align-items:center;gap:10px;min-width:180px}",
"#page-assignments .swat3-member-cell img{width:36px;height:36px;border-radius:50%;object-fit:cover;border:1px solid #44536b;background:#121a28}",
"#page-assignments .swat3-member-cell span{display:grid;gap:3px;min-width:0}",
"#page-assignments .swat3-member-cell strong{color:#f5f7fb;font-size:12px;overflow-wrap:anywhere}",
"#page-assignments .swat3-member-cell small{color:#8291a6;font-size:10px;direction:ltr;text-align:right}",
"#page-assignments .swat3-status{display:inline-flex;align-items:center;padding:5px 9px;border-radius:999px;font-size:10px;font-weight:850;white-space:nowrap}",
"#page-assignments .swat3-status.assigned{color:#86e4b6;background:rgba(42,164,107,.13);border:1px solid rgba(42,164,107,.35)}",
"#page-assignments .swat3-status.unassigned{color:#f3c66f;background:rgba(210,151,45,.12);border:1px solid rgba(210,151,45,.35)}",
"#page-assignments .swat3-status.inactive{color:#ff9a9a;background:rgba(201,55,55,.12);border:1px solid rgba(201,55,55,.35)}",
"#page-assignments .swat3-callsign{display:inline-block;padding:6px 9px;border-radius:7px;background:#0c1522;border:1px solid #2e4058;color:#f2c36d;font-weight:850;direction:ltr}",
"#page-assignments .swat3-member-action{border:1px solid #b52f3c;background:linear-gradient(135deg,#982431,#561821);color:#fff;padding:8px 11px;border-radius:8px;font-size:11px;font-weight:850;cursor:pointer;white-space:nowrap}",
"#page-assignments .swat3-member-action:hover{filter:brightness(1.18)}",
"#page-assignments .swat3-member-action:disabled{opacity:.45;cursor:not-allowed}",
".swat3-settings-backdrop{position:fixed;inset:0;z-index:13000;display:flex;align-items:center;justify-content:center;padding:18px;background:rgba(1,4,9,.82);backdrop-filter:blur(7px)}",
".swat3-settings-backdrop[hidden]{display:none!important}",
".swat3-settings-dialog{width:min(860px,100%);max-height:min(92vh,1000px);overflow:auto;border:1px solid #3a465a;border-radius:16px;background:linear-gradient(145deg,#172235,#0b111b);box-shadow:0 25px 90px #000b;color:#f4f6fa}",
".swat3-settings-head{display:flex;justify-content:space-between;align-items:center;gap:15px;padding:20px 22px;border-bottom:1px solid #2c3b50;background:linear-gradient(100deg,#1a273b,#111925)}",
".swat3-settings-head h2{margin:6px 0;color:#fff;font-size:21px;font-weight:950}",
".swat3-settings-head p{margin:0;color:#9eacc0;font-size:11px;line-height:1.7}",
".swat3-settings-kicker{color:#e65c69;font-size:10px;font-weight:900;letter-spacing:1.5px}",
".swat3-settings-close{width:38px;height:38px;border:1px solid #45536a;border-radius:9px;background:#131d2c;color:#fff;font-size:17px;cursor:pointer}",
".swat3-settings-content{padding:18px;display:grid;gap:14px}",
".swat3-settings-note{display:grid;gap:5px;padding:12px 14px;border:1px solid rgba(215,55,70,.35);border-radius:10px;background:rgba(160,35,48,.09)}",
".swat3-settings-note strong{color:#f1b4bb;font-size:13px}",
".swat3-settings-note span{color:#9eacbf;font-size:11px;line-height:1.7}",
".swat3-settings-content .swat3-catalog-panel{margin:0!important;width:100%;box-sizing:border-box}",
".swat3-settings-content .swat3-prefix-field{padding:13px;border:1px solid #303e52;border-radius:10px;background:#0e1724}",
".swat3-settings-dialog{width:min(1040px,100%);max-height:min(94vh,1100px)}",".swat3-settings-content{padding:20px;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:15px;align-items:start}",".swat3-settings-note{grid-column:1/-1;display:grid;gap:6px;padding:14px 16px;border:1px solid rgba(215,55,70,.35);border-radius:11px;background:linear-gradient(110deg,rgba(160,35,48,.13),rgba(17,25,37,.85))}",".swat3-catalog-section{min-width:0;padding:16px;border:1px solid #34455d;border-radius:13px;background:linear-gradient(145deg,#141f2e,#0d1521);display:grid;gap:13px}",".swat3-catalog-heading{display:flex;align-items:flex-start;justify-content:space-between;gap:12px;padding-bottom:11px;border-bottom:1px solid #2a3a50}",".swat3-catalog-kicker{display:block;margin-bottom:5px;color:#e25a67;font-size:9px;font-weight:950;letter-spacing:1.3px}",".swat3-catalog-heading h3{margin:0;color:#f5f7fb;font-size:16px;font-weight:950}",".swat3-catalog-heading p{margin:5px 0 0;color:#98a8bd;font-size:10px;line-height:1.75}",".swat3-count-chip{flex:0 0 auto;padding:6px 9px;border:1px solid #3c4e66;border-radius:8px;background:#0d1724;color:#c3d0df;font-size:10px;font-weight:850;white-space:nowrap}",".swat3-prefix-editor{display:grid;grid-template-columns:minmax(0,1fr) minmax(150px,.65fr);gap:10px;align-items:end}",".swat3-input-wrap{display:grid;gap:7px;min-width:0}",".swat3-input-wrap label{color:#cbd6e5;font-size:11px;font-weight:850}",".swat3-input-wrap input{width:100%;min-height:44px;box-sizing:border-box;border:1px solid #40546f;border-radius:9px;background:#0a1320;color:#f7f9fc;padding:10px 12px;font:inherit;font-size:12px;direction:ltr;text-align:left}",".swat3-input-wrap input:focus{outline:2px solid rgba(220,47,63,.27);border-color:#d94b57}",".swat3-next-preview{min-height:44px;display:grid;align-content:center;gap:4px;padding:7px 10px;border:1px solid #35475f;border-radius:9px;background:#111d2b}",".swat3-next-preview span{color:#91a3ba;font-size:9px}",".swat3-next-preview strong{color:#f1c46d;font-size:14px;font-weight:950;direction:ltr;text-align:left}",".swat3-catalog-actions{display:flex;gap:9px;flex-wrap:wrap}",".swat3-catalog-actions .btn,.swat3-rank-editor .btn{min-height:41px;padding:9px 13px;border-radius:9px;font-size:11px;font-weight:900}",".swat3-catalog-actions .btn.primary,.swat3-rank-editor .btn.primary{border:1px solid #e14d5a;background:linear-gradient(135deg,#d93445,#882432);color:#fff}",".swat3-catalog-list-head{display:flex;justify-content:space-between;align-items:center;gap:10px;color:#dce5f0;font-size:11px}",".swat3-catalog-list-head span{color:#8798ad;font-size:9px;text-align:left}",".swat3-catalog-list{display:grid;gap:7px;max-height:270px;overflow:auto;padding:2px 3px 2px 0}",".swat3-catalog-row{display:flex;align-items:center;justify-content:space-between;gap:10px;min-width:0;padding:10px 11px;border:1px solid #2c3e54;border-radius:9px;background:#101a28}",".swat3-catalog-row-main{display:flex;align-items:center;gap:10px;min-width:0}",".swat3-catalog-row-main>div{display:grid;gap:4px;min-width:0}",".swat3-catalog-row-main strong{color:#edf2f8;font-size:11px;font-weight:850;overflow-wrap:anywhere}",".swat3-catalog-row-main small{color:#8294aa;font-size:9px}",".swat3-code-icon,.swat3-rank-icon{display:grid;place-items:center;width:31px;height:31px;flex:0 0 31px;border:1px solid #46536b;border-radius:8px;background:#18263a;color:#f0c66e;font-size:14px;font-weight:950}",".swat3-rank-icon{color:#e58a94;border-color:#66414a;background:#2a1b27}",".swat3-catalog-row-tools{display:flex;align-items:center;gap:8px;flex:0 0 auto}",".swat3-usage{padding:5px 8px;border-radius:999px;font-size:9px;font-weight:850;white-space:nowrap}",".swat3-usage.available{color:#9be2bd;background:rgba(42,164,107,.12);border:1px solid rgba(42,164,107,.33)}",".swat3-usage.used{color:#edc779;background:rgba(206,158,73,.1);border:1px solid rgba(206,158,73,.3)}",".swat3-delete-button{min-height:31px;padding:5px 9px;border:1px solid rgba(190,68,79,.55);border-radius:7px;background:rgba(153,39,52,.16);color:#ffb1b8;font-size:10px;font-weight:850;cursor:pointer}",".swat3-delete-button:hover:not(:disabled){background:rgba(180,44,58,.32)}",".swat3-delete-button:disabled{opacity:.35;cursor:not-allowed}",".swat3-empty-state{padding:17px 12px;border:1px dashed #3b506b;border-radius:9px;color:#91a3ba;text-align:center;font-size:10px;line-height:1.7}",".swat3-rank-editor{grid-template-columns:minmax(0,1fr) auto}",".swat3-settings-status{grid-column:1/-1;min-height:18px;padding:9px 11px;border:1px solid #30425a;border-radius:8px;background:#0e1927;color:#b8c9dd;font-size:10px}",".swat3-settings-status.error{border-color:rgba(213,83,83,.4);color:#ffaaaa;background:rgba(136,39,39,.12)}","body.swat3-settings-open{overflow:hidden}",
"@media(max-width:900px){#page-assignments .swat3-stats{grid-template-columns:repeat(2,minmax(0,1fr))}}",
"@media(max-width:800px){.swat3-settings-content{grid-template-columns:1fr}.swat3-settings-note,.swat3-settings-status{grid-column:1}.swat3-catalog-section{padding:13px}}",
"@media(max-width:650px){#page-assignments.redline-swat-step3 .redline-form-grid{grid-template-columns:1fr}#page-assignments .swat3-stats{grid-template-columns:repeat(2,minmax(0,1fr))}.swat3-settings-backdrop{padding:8px}.swat3-settings-dialog{max-height:96vh;border-radius:12px}.swat3-settings-head{padding:14px}.swat3-settings-content{padding:12px}.swat3-prefix-editor,.swat3-rank-editor{grid-template-columns:1fr}.swat3-catalog-list-head{align-items:flex-start;flex-direction:column}.swat3-catalog-row{align-items:flex-start}.swat3-catalog-row-tools{flex-wrap:wrap;justify-content:flex-end}}"
].join("\n");
document.head.appendChild(style);
var originalFilter=window.redlineFilterDepartmentRows;
var modal=document.createElement("div");
modal.id="swatDepartmentSettingsModal";
modal.className="swat3-settings-backdrop";
modal.hidden=true;
modal.setAttribute("aria-hidden","true");
modal.innerHTML=
'<section class="swat3-settings-dialog" role="dialog" aria-modal="true" aria-labelledby="swat3SettingsTitle">'+
'<header class="swat3-settings-head"><div><span class="swat3-settings-kicker">S.W.A.T • DEPARTMENT SETTINGS</span><h2 id="swat3SettingsTitle">إعدادات قطاع S.W.A.T</h2><p>إعدادات كتالوج السوات فقط. أي تغيير هنا لا يؤثر على Sheriff أو FBI.</p></div><button type="button" class="swat3-settings-close" aria-label="إغلاق الإعدادات">✕</button></header>'+
'<div class="swat3-settings-content" id="swat3SettingsDynamic"></div></section>';
document.body.appendChild(modal);
var modalContent=modal.querySelector("#swat3SettingsDynamic");
var settingsButton=document.createElement("button");
settingsButton.type="button";
settingsButton.id="swatDepartmentSettingsButton";
settingsButton.className="btn swat3-settings-trigger";
settingsButton.innerHTML='<span aria-hidden="true">⚙</span><span>إعدادات S.W.A.T</span>';
settingsButton.hidden=true;
var actionBox=header?header.lastElementChild:null;
if(actionBox)actionBox.insertBefore(settingsButton,actionBox.firstChild);
function readState(){return window.redlineDepartmentState||null;}
function isSwat(){var data=readState();return String(data&&data.department||currentDepartment||"")==="swat";}
function escapeHtml(value){return String(value===null||value===undefined?"":value).replace(/[&<>"']/g,function(ch){return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[ch];});}
function openSettings(){
 if(!isSwat())return;
 refreshSettingsPanel();
 modal.hidden=false;
 modal.setAttribute("aria-hidden","false");
 document.body.classList.add("swat3-settings-open");
 var close=modal.querySelector(".swat3-settings-close");if(close)close.focus();
}
function closeSettings(){modal.hidden=true;modal.setAttribute("aria-hidden","true");document.body.classList.remove("swat3-settings-open");}
settingsButton.addEventListener("click",openSettings);
modal.querySelector(".swat3-settings-close").addEventListener("click",closeSettings);
modal.addEventListener("click",function(event){if(event.target===modal)closeSettings();});
document.addEventListener("keydown",function(event){if(event.key==="Escape"&&!modal.hidden)closeSettings();});
function refreshSettingsPanel(statusMessage,statusError){
 if(!isSwat()||!modalContent)return;
 var state=readState(),data=state&&state.data;
 if(!data){
  modalContent.innerHTML='<div class="swat3-settings-note"><strong>إعدادات S.W.A.T</strong><span>جارٍ تحميل بيانات القطاع...</span></div>';
  return;
 }
 var cityRanks=data.cityRanksByDepartment&&Array.isArray(data.cityRanksByDepartment.swat)?data.cityRanksByDepartment.swat:[];
 var callsigns=data.callsignsByDepartment&&Array.isArray(data.callsignsByDepartment.swat)?data.callsignsByDepartment.swat:[];
 var settings=data.prefixes&&data.prefixes.swat?data.prefixes.swat:{prefix:"Alpha ",next_number:1};
 var prefix=String(settings.prefix||"Alpha ").trim();
 var nextNumber=Number(settings.next_number||1);
 function rankUsage(key){
  return (data.members||[]).filter(function(member){
   var assignment=member.departments&&member.departments.swat;
   return assignment&&assignment.status==="assigned"&&String(assignment.city_rank_key||"")===String(key);
  }).length;
 }
 function codePreview(value,number){
  var clean=String(value||"").trim();
  if(!clean)return "—";
  return clean+(clean.endsWith("-")?"":" ")+String(number||1);
 }
 modalContent.innerHTML=
 '<div class="swat3-settings-note"><strong>إعدادات قطاع S.W.A.T</strong><span>غيّر بادئة أكواد النداء كما تريد، وأنشئ الأكواد بالتسلسل، وأدر City Rank الخاصة بالسوات فقط. لن يتم تغيير تعيينات الأعضاء عند تغيير البادئة.</span></div>'+
 '<section class="swat3-catalog-section swat3-callsign-section">'+
  '<div class="swat3-catalog-heading"><div><span class="swat3-catalog-kicker">CALL SIGN MANAGEMENT</span><h3>إدارة أكواد النداء</h3><p>اكتب البادئة التي تريدها، وسيُضاف رقم التسلسل التالي تلقائيًا عند إنشاء كود جديد.</p></div><span class="swat3-count-chip">'+callsigns.length+' كود</span></div>'+
  '<div class="swat3-prefix-editor">'+
   '<div class="swat3-input-wrap"><label for="swatSettingsPrefix">بادئة أكواد النداء</label><input id="swatSettingsPrefix" maxlength="20" autocomplete="off" value="'+escapeHtml(prefix)+'" placeholder="مثال: Alpha أو C أو A أو Ninja"></div>'+
   '<div class="swat3-next-preview"><span>الكود التالي عند الإضافة</span><strong id="swatSettingsNextPreview">'+escapeHtml(codePreview(prefix,nextNumber))+'</strong></div>'+
  '</div>'+
  '<div class="swat3-catalog-actions"><button type="button" class="btn" data-swat-setting-action="save-prefix">حفظ البادئة</button><button type="button" class="btn primary" data-swat-setting-action="add-callsign">＋ إضافة كود نداء جديد</button></div>'+
  '<div class="swat3-catalog-list-head"><strong>الأكواد المسجلة</strong><span>الكود المستخدم لا يمكن حذفه حتى يتم إنهاء تعيينه</span></div>'+
  '<div class="swat3-catalog-list swat3-callsign-list">'+(callsigns.length?callsigns.map(function(item){
   var used=Boolean(item.used_by);
   return '<div class="swat3-catalog-row"><div class="swat3-catalog-row-main"><span class="swat3-code-icon">#</span><div><strong>'+escapeHtml(item.callsign)+'</strong><small>'+(used?'محجوز لعضو في القطاع':'متاح للتعيين')+'</small></div></div><div class="swat3-catalog-row-tools"><span class="swat3-usage '+(used?'used':'available')+'">'+(used?'محجوز':'متاح')+'</span><button type="button" class="swat3-delete-button" data-swat-delete-callsign="'+escapeHtml(item.callsign)+'" '+(used?'disabled title="هذا الكود مستخدم في تعيين حالي"':'')+'>حذف</button></div></div>';
  }).join(""):'<div class="swat3-empty-state">لا توجد أكواد نداء في الكتالوج حتى الآن.</div>')+'</div>'+
 '</section>'+
 '<section class="swat3-catalog-section swat3-city-section">'+
  '<div class="swat3-catalog-heading"><div><span class="swat3-catalog-kicker">CITY RANK MANAGEMENT</span><h3>إدارة City Rank</h3><p>أضف المسميات التي تريدها أو احذف المسميات القديمة من كتالوج S.W.A.T.</p></div><span class="swat3-count-chip">'+cityRanks.length+' رتبة</span></div>'+
  '<div class="swat3-prefix-editor swat3-rank-editor">'+
   '<div class="swat3-input-wrap"><label for="swatSettingsNewCityRank">اسم City Rank الجديدة</label><input id="swatSettingsNewCityRank" maxlength="80" autocomplete="off" placeholder="اكتب اسم City Rank بنفسك"></div>'+
   '<button type="button" class="btn primary" data-swat-setting-action="add-city-rank">＋ إضافة City Rank</button>'+
  '</div>'+
  '<div class="swat3-catalog-list swat3-city-list">'+(cityRanks.length?cityRanks.map(function(rank){
   var uses=rankUsage(rank.key);
   return '<div class="swat3-catalog-row"><div class="swat3-catalog-row-main"><span class="swat3-rank-icon">◆</span><div><strong>'+escapeHtml(rank.label)+'</strong><small>'+(uses?uses+' تعيين يستخدم هذه الرتبة':'غير مستخدمة في أي تعيين')+'</small></div></div><div class="swat3-catalog-row-tools"><button type="button" class="swat3-delete-button" data-swat-delete-city-rank="'+escapeHtml(rank.key)+'">حذف</button></div></div>';
  }).join(""):'<div class="swat3-empty-state">لا توجد City Rank مضافة حاليًا. اكتب أول رتبة وأضفها.</div>')+'</div>'+
 '</section>'+
 '<div class="swat3-settings-status" id="swat3SettingsStatus" aria-live="polite">'+escapeHtml(statusMessage||"")+'</div>';
 if(statusError){
  var statusNode=modalContent.querySelector("#swat3SettingsStatus");
  if(statusNode)statusNode.classList.add("error");
 }
 var prefixInput=modalContent.querySelector("#swatSettingsPrefix");
 var preview=modalContent.querySelector("#swatSettingsNextPreview");
 if(prefixInput&&preview&&!prefixInput.dataset.previewBound){
  prefixInput.addEventListener("input",function(){preview.textContent=codePreview(prefixInput.value,nextNumber);});
  prefixInput.dataset.previewBound="1";
 }
}
async function swatSettingsPost(payload){
 var response=await fetch("/api/admin/members",{method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json"},body:JSON.stringify(payload)});
 var result=await response.json().catch(function(){return {};});
 if(!response.ok||result.ok===false)throw new Error(result.error||"تعذّر تنفيذ العملية.");
 return result;
}
async function reloadSwatSettings(message){
 if(typeof window.loadDepartmentData==="function")await window.loadDepartmentData();
 refreshSettingsPanel(message||"تم تحديث إعدادات S.W.A.T.");
 renderSwatStats();
 renderSwatMembers();
}
function setSwatSettingsStatus(message,isError){
 var node=modalContent&&modalContent.querySelector("#swat3SettingsStatus");
 if(node){node.textContent=String(message||"");node.classList.toggle("error",Boolean(isError));}
}
modalContent.addEventListener("click",async function(event){
 var button=event.target&&event.target.closest?event.target.closest("[data-swat-setting-action],[data-swat-delete-callsign],[data-swat-delete-city-rank]"):null;
 if(!button||button.disabled)return;
 var action=button.getAttribute("data-swat-setting-action");
 var deleteCallsign=button.getAttribute("data-swat-delete-callsign");
 var deleteRank=button.getAttribute("data-swat-delete-city-rank");
 try{
  if(action==="save-prefix"||action==="add-callsign"){
   var prefixInput=modalContent.querySelector("#swatSettingsPrefix");
   var prefix=String(prefixInput&&prefixInput.value||"").trim();
   if(!prefix){setSwatSettingsStatus("اكتب بادئة كود النداء أولًا.",true);return;}
   button.disabled=true;
   if(action==="save-prefix"){
    setSwatSettingsStatus("جارٍ حفظ البادئة...");
    await swatSettingsPost({action:"set_department_call_prefix",department:"swat",prefix:prefix});
    await reloadSwatSettings("تم حفظ البادئة. الرقم التالي محفوظ دون إعادة ضبط التسلسل.");
   }else{
    setSwatSettingsStatus("جارٍ حفظ البادئة وإنشاء كود النداء التالي...");
    await swatSettingsPost({action:"set_department_call_prefix",department:"swat",prefix:prefix});
    var created=await swatSettingsPost({action:"add_department_callsign",department:"swat",prefix:prefix});
    await reloadSwatSettings("تم إنشاء كود النداء "+String(created.callsign||"")+" بنجاح.");
   }
   return;
  }
  if(action==="add-city-rank"){
   var rankInput=modalContent.querySelector("#swatSettingsNewCityRank");
   var label=String(rankInput&&rankInput.value||"").trim();
   if(!label){setSwatSettingsStatus("اكتب اسم City Rank أولًا.",true);return;}
   button.disabled=true;setSwatSettingsStatus("جارٍ إضافة City Rank...");
   await swatSettingsPost({action:"add_department_city_rank",department:"swat",label:label});
   await reloadSwatSettings("تمت إضافة City Rank: "+label);
   return;
  }
  if(deleteCallsign){
   if(!window.confirm("حذف كود النداء "+deleteCallsign+" من كتالوج S.W.A.T؟ لا يمكن حذف كود مستخدم في تعيين حالي."))return;
   button.disabled=true;setSwatSettingsStatus("جارٍ حذف كود النداء...");
   await swatSettingsPost({action:"delete_department_callsign",department:"swat",callsign:deleteCallsign});
   await reloadSwatSettings("تم حذف كود النداء "+deleteCallsign+".");
   return;
  }
  if(deleteRank){
   var d=readState()&&readState().data||{},ranks=d.cityRanksByDepartment&&d.cityRanksByDepartment.swat||[];
   var rank=ranks.find(function(item){return String(item.key)===String(deleteRank);});
   var used=(d.members||[]).filter(function(member){var assignment=member.departments&&member.departments.swat;return assignment&&assignment.status==="assigned"&&String(assignment.city_rank_key||"")===String(deleteRank);}).length;
   var warning=used?" هذه الرتبة مستخدمة في "+used+" تعيين. حذفها سيزيل City Rank من هذه التعيينات مع الاحتفاظ بالأعضاء وتعيينات Discord وCall Sign.":"";
   if(!window.confirm("حذف City Rank «"+String(rank&&rank.label||"")+"» من كتالوج S.W.A.T؟"+warning))return;
   button.disabled=true;setSwatSettingsStatus("جارٍ حذف City Rank...");
   await swatSettingsPost({action:"delete_department_city_rank",department:"swat",rank_key:deleteRank});
   await reloadSwatSettings("تم حذف City Rank من الكتالوج.");
   return;
  }
 }catch(error){
  setSwatSettingsStatus(error&&error.message||"تعذّر تنفيذ العملية.",true);
 }finally{
  if(button&&button.isConnected)button.disabled=false;
 }
}
);
function renderSwatStats(){
 var data=readState(),members=data&&data.data&&Array.isArray(data.data.members)?data.data.members:[];
 var roles=data&&data.data&&data.data.rolesByDepartment&&Array.isArray(data.data.rolesByDepartment.swat)?data.data.rolesByDepartment.swat:[];
 var assigned=members.filter(function(member){return member.departments&&member.departments.swat&&member.departments.swat.status==="assigned";}).length;
 var stats=workspace.querySelector(".swat3-stats");
 if(!stats){
  stats=document.createElement("div");stats.className="swat3-stats";
  stats.innerHTML='<div class="swat3-stat"><span>إجمالي أفراد الدليل</span><strong data-swat-stat="total">0</strong></div><div class="swat3-stat"><span>تعيينات S.W.A.T</span><strong data-swat-stat="assigned">0</strong></div><div class="swat3-stat"><span>بدون تعيين S.W.A.T</span><strong data-swat-stat="unassigned">0</strong></div><div class="swat3-stat"><span>رتب السوات المعروفة</span><strong data-swat-stat="roles">0 / 5</strong></div>';
  var layout=workspace.querySelector(".redline-dept-layout");if(layout)workspace.insertBefore(stats,layout);
 }
 if(!stats)return;
 var set=function(key,value){var node=stats.querySelector('[data-swat-stat="'+key+'"]');if(node)node.textContent=String(value);};
 set("total",members.length);set("assigned",assigned);set("unassigned",Math.max(0,members.length-assigned));set("roles",roles.length+" / 5");
}
function renderSwatMembers(){
 if(!isSwat())return;
 var state=readState(),data=state&&state.data;if(!data||!Array.isArray(data.members))return;
 var tbody=workspace.querySelector("#redlineDeptRows");if(!tbody)return;
 var panel=tbody.closest(".panel");if(!panel)return;
 var heading=panel.querySelector(".panelhead h3"),sub=panel.querySelector(".panelhead .sub"),countTag=panel.querySelector(".panelhead .tag");
 if(heading)heading.textContent="سجل أفراد S.W.A.T";
 if(sub)sub.textContent="كل الأعضاء ظاهرون هنا. يمكنك بدء تعيين S.W.A.T أو تعديل تعيين موجود دون التأثير على القطاعات الأخرى.";
 if(countTag)countTag.textContent=data.members.length+" فرد";
 var search=panel.querySelector("#redlineDeptSearch");
 if(search&&search.closest(".redline-field"))search.closest(".redline-field").remove();
 var table=tbody.closest("table"),thead=table?table.querySelector("thead"):null;
 if(thead)thead.innerHTML="<tr><th>العضو</th><th>حالة تعيين S.W.A.T</th><th>City Rank</th><th>Call Sign</th><th>الإجراء</th></tr>";
 var cityRanks=data.cityRanksByDepartment&&Array.isArray(data.cityRanksByDepartment.swat)?data.cityRanksByDepartment.swat:[];
 var members=data.members;
 tbody.innerHTML=members.map(function(member){
  var assignment=member.departments&&member.departments.swat&&member.departments.swat.status==="assigned"?member.departments.swat:null;
  var city=assignment&&assignment.city_rank_key?((cityRanks.find(function(rank){return rank.key===assignment.city_rank_key;})||{}).label||"لا شيء"):"لا شيء";
  var callsign=assignment&&assignment.callsign?assignment.callsign:"لا شيء";
  var banned=member.is_banned===true,inactive=member.is_active===false;
  var status=banned?"محظور":inactive?"موقوف":assignment?"مُعيّن":"غير معيّن";
  var statusClass=banned||inactive?"inactive":assignment?"assigned":"unassigned";
  var name=member.display_name||member.username||member.discord_user_id;
  var avatar=member.avatar_url?'<img src="'+escapeHtml(member.avatar_url)+'" alt="" loading="lazy">':"";
  var action=banned||inactive?'<button type="button" class="swat3-member-action" disabled>الحساب '+(banned?"محظور":"موقوف")+'</button>':'<button type="button" class="swat3-member-action" data-swat-edit="'+escapeHtml(member.discord_user_id)+'">'+(assignment?"تعديل التعيين":"بدء التعيين")+'</button>';
  return '<tr class="'+statusClass+'"><td><div class="swat3-member-cell">'+avatar+'<span><strong>'+escapeHtml(name)+'</strong><small>'+escapeHtml(member.username?"@"+member.username:member.discord_user_id)+'</small></span></div></td><td><span class="swat3-status '+statusClass+'">'+status+'</span></td><td>'+escapeHtml(city)+'</td><td><span class="swat3-callsign">'+escapeHtml(callsign)+'</span></td><td>'+action+'</td></tr>';
 }).join("")||'<tr><td colspan="5" class="redline-muted">لا يوجد أعضاء في الدليل حاليًا.</td></tr>';
 if(!tbody.dataset.swatStep3Bound){
  tbody.addEventListener("click",function(event){
   var button=event.target&&event.target.closest?event.target.closest("[data-swat-edit]"):null;if(!button||button.disabled)return;
   if(typeof window.redlineEditMember==="function")window.redlineEditMember(button.getAttribute("data-swat-edit"));
  });
  tbody.dataset.swatStep3Bound="1";
 }
 renderSwatStats();
}
function applyMode(){
 var data=readState(),department=data&&data.department?String(data.department):currentDepartment,swat=department==="swat";
 page.classList.toggle("redline-swat-step3",swat);
 var tabs=page.querySelector("#redlineDepartmentTabs");if(tabs)tabs.hidden=swat;
 var summary=page.querySelector(".assignment-summary");if(summary)summary.hidden=swat;
 var roleGrid=page.querySelector("#assignmentRoleCards"),rolePanel=roleGrid&&roleGrid.closest(".panel");if(rolePanel)rolePanel.hidden=swat;
 var orderPanel=page.querySelector("#unitCardOrderPanel");if(orderPanel&&!orderPanel.closest("#redlineDiscordRolesEmbedded"))orderPanel.hidden=!swat;
 var cardButton=page.querySelector("#openRedlineCardManagerButton");if(cardButton){cardButton.hidden=true;cardButton.style.setProperty("display","none","important");}
 settingsButton.hidden=!swat;
 if(title)title.textContent=swat?"تعيينات S.W.A.T":originalTitle;
 if(subtitle)subtitle.textContent=swat?"إدارة أفراد السوات ورتب Discord وCity Rank وأكواد Alpha وبطاقات SWAT UNITS.":originalSubtitle;
 if(!swat){closeSettings();return;}
 refreshSettingsPanel();renderSwatMembers();
}
function schedule(){if(frameQueued)return;frameQueued=true;window.requestAnimationFrame(function(){frameQueued=false;applyMode();});}
var originalChoose=window.redlineChooseDepartment;
if(typeof originalChoose==="function"&&!originalChoose.__swatStep3Wrapped){
 var wrappedChoose=function(department){currentDepartment=String(department||"");var result=originalChoose.apply(this,arguments);schedule();return result;};
 wrappedChoose.__swatStep3Wrapped=true;window.redlineChooseDepartment=wrappedChoose;
}
var originalLoad=window.loadDepartmentData;
if(typeof originalLoad==="function"&&!originalLoad.__swatStep3Wrapped){
 var wrappedLoad=async function(){try{return await originalLoad.apply(this,arguments);}finally{schedule();}};
 wrappedLoad.__swatStep3Wrapped=true;window.loadDepartmentData=wrappedLoad;
}
if(typeof originalFilter==="function"&&!originalFilter.__swatStep3Wrapped){
 var wrappedFilter=function(){if(isSwat())return renderSwatMembers();return originalFilter.apply(this,arguments);};
 wrappedFilter.__swatStep3Wrapped=true;window.redlineFilterDepartmentRows=wrappedFilter;
}
schedule();
})();
</script>`;

const FBI_ASSIGNMENT_EXPERIENCE_RUNTIME_PATCH = String.raw`<script id="redlineFbiAssignmentExperienceRuntime">
(function(){
"use strict";
var page=document.getElementById("page-assignments");
if(!page||page.dataset.redlineFbiExperienceReady==="1")return;
page.dataset.redlineFbiExperienceReady="1";
var workspace=page.querySelector("#redlineDepartmentWorkspace");
if(!workspace)return;
var modal=null,modalBody=null,personName=null,personHandle=null,personAvatar=null,personStatus=null;
var currentPanel=null,queued=false,framePending=false;
function readState(){return window.redlineDepartmentState||null;}
function getData(){var s=readState();return s&&s.data||null;}
function isFbi(){var s=readState();return Boolean(s&&String(s.department||"")==="fbi");}
function esc(value){
 return String(value==null?"":value).replace(/[&<>"']/g,function(ch){
  return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[ch];
 });
}
var style=document.createElement("style");
style.id="redlineFBIAssignmentExperienceStyles";
style.textContent="\n#page-assignments.redline-fbi-step5 .rah-back-button{border:1px solid rgba(67,140,240,.6)!important;background:linear-gradient(135deg,#142b47,#171a20)!important;color:#eaf4ff!important}\n#page-assignments.redline-fbi-step5 .rah-back-button .rah-back-arrow{color:#8dbdff!important}\n#page-assignments.redline-fbi-step5 #openRedlineCardManagerButton{display:none!important}\n#page-assignments.redline-fbi-step5 .fbi6-stats{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:11px;margin:0 0 15px}\n#page-assignments.redline-fbi-step5 .fbi6-stat{padding:15px 16px;border:1px solid #49402c;border-radius:12px;background:linear-gradient(145deg,#172b43,#111722);box-shadow:0 8px 20px #0003;display:grid;gap:8px}\n#page-assignments.redline-fbi-step5 .fbi6-stat span{color:#9bbde4;font-size:11px;font-weight:700}\n#page-assignments.redline-fbi-step5 .fbi6-stat strong{color:#edf6ff;font-size:25px;line-height:1.1;font-weight:950}\n#page-assignments.redline-fbi-step5 #redlineDepartmentWorkspace>.panel{margin-top:0!important}\n#page-assignments.redline-fbi-step5 #redlineDepartmentWorkspace>.panel .panelhead{padding:16px 18px}\n#page-assignments.redline-fbi-step5 #redlineDepartmentWorkspace>.panel .panelhead h3{font-size:16px;font-weight:900}\n#page-assignments.redline-fbi-step5 #redlineDepartmentWorkspace>.panel .panelhead .sub{font-size:11px;line-height:1.7}\n#page-assignments.redline-fbi-step5 #redlineDepartmentWorkspace>.panel .panelbody{padding:14px 16px}\n#page-assignments.redline-fbi-step5 #redlineDepartmentWorkspace .redline-table-wrap{overflow-x:auto;border:1px solid #2d4663;border-radius:12px;background:#0d1521}\n#page-assignments.redline-fbi-step5 #redlineDepartmentWorkspace .redline-table{width:100%;min-width:690px;border-collapse:separate;border-spacing:0}\n#page-assignments.redline-fbi-step5 #redlineDepartmentWorkspace .redline-table thead th{padding:14px 13px;background:linear-gradient(180deg,#1a3655,#13263d);color:#e4d2a0;font-size:11px;font-weight:850;white-space:nowrap;border-bottom:1px solid #5c4c2e}\n#page-assignments.redline-fbi-step5 #redlineDepartmentWorkspace .redline-table tbody tr{background:#101a29;transition:background .15s ease}\n#page-assignments.redline-fbi-step5 #redlineDepartmentWorkspace .redline-table tbody tr:nth-child(even){background:#171d24}\n#page-assignments.redline-fbi-step5 #redlineDepartmentWorkspace .redline-table tbody tr:hover{background:#282316}\n#page-assignments.redline-fbi-step5 #redlineDepartmentWorkspace .redline-table tbody td{padding:12px 13px;border-bottom:1px solid #233b57;color:#e1edf8;font-size:12px;vertical-align:middle}\n#page-assignments.redline-fbi-step5 #redlineDepartmentWorkspace .redline-table tbody tr:last-child td{border-bottom:0}\n#page-assignments .fbi6-member{display:flex;align-items:center;gap:11px;min-width:190px}\n#page-assignments .fbi6-member img{width:39px;height:39px;flex:0 0 39px;border-radius:50%;object-fit:cover;border:1px solid #355c8e;background:#111b2a}\n#page-assignments .fbi6-member-info{display:grid;gap:4px;min-width:0}\n#page-assignments .fbi6-member-info strong{color:#edf6ff;font-size:12px;font-weight:900;overflow-wrap:anywhere}\n#page-assignments .fbi6-member-info small{color:#b2a37d;font-size:10px;direction:ltr;text-align:right}\n#page-assignments .fbi6-state{display:inline-flex;align-items:center;gap:6px;padding:6px 10px;border:1px solid #5e5236;border-radius:999px;background:#211c10;color:#cce4ff;font-size:10px;font-weight:850;white-space:nowrap}\n#page-assignments .fbi6-state:before{content:'';width:6px;height:6px;border-radius:50%;background:#99b4d7}\n#page-assignments .fbi6-state.assigned{border-color:rgba(57,177,122,.42);background:rgba(34,137,89,.13);color:#9be2bd}\n#page-assignments .fbi6-state.assigned:before{background:#50d392;box-shadow:0 0 9px #50d392}\n#page-assignments .fbi6-state.unassigned{border-color:rgba(206,158,73,.4);background:rgba(206,158,73,.11);color:#9ecbff}\n#page-assignments .fbi6-state.unassigned:before{background:#e8b956}\n#page-assignments .fbi6-state.inactive{border-color:rgba(215,80,80,.4);background:rgba(175,48,48,.12);color:#ffaaaa}\n#page-assignments .fbi6-state.inactive:before{background:#f16b6b}\n#page-assignments .fbi6-badge{display:inline-flex;min-width:65px;justify-content:center;padding:7px 10px;border:1px solid #355c8e;border-radius:8px;background:#0d1d30;color:#a4d0ff;font:800 11px/1.2 ui-monospace,Consolas,monospace;direction:ltr}\n#page-assignments .fbi6-muted{color:#9d9275;font-size:11px}\n#page-assignments .fbi6-action{min-width:120px;padding:9px 13px;border:1px solid #97752e;border-radius:9px;background:linear-gradient(135deg,#87651e,#584315);color:#edf6ff;font-size:11px;font-weight:900;cursor:pointer;box-shadow:0 5px 14px rgba(114,85,21,.2);transition:filter .15s ease,transform .15s ease}\n#page-assignments .fbi6-action:hover{filter:brightness(1.16);transform:translateY(-1px)}\n#page-assignments .fbi6-action:disabled{opacity:.45;cursor:not-allowed;transform:none}\n.fbi6-assignment-modal{position:fixed;inset:0;z-index:14005;display:flex;align-items:center;justify-content:center;padding:clamp(10px,2.5vw,28px);background:rgba(2,5,10,.84);backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px)}\n.fbi6-assignment-modal[hidden]{display:none!important}\n.fbi6-assignment-dialog{position:relative;display:flex;flex-direction:column;width:min(900px,100%);max-height:min(94vh,1050px);overflow:hidden;border:1px solid #355c8e;border-radius:18px;background:linear-gradient(145deg,#13243a 0%,#0d131e 58%,#111720 100%);box-shadow:0 30px 110px #000d,0 0 0 1px rgba(67,140,240,.08);color:#f4f6fa}\n.fbi6-assignment-dialog:before{content:'';position:absolute;top:0;left:0;right:0;height:3px;background:linear-gradient(90deg,transparent,#438cf0 18%,#a9d2ff 50%,#438cf0 82%,transparent)}\n.fbi6-assignment-head{display:flex;align-items:flex-start;justify-content:space-between;gap:16px;padding:22px 24px 17px;border-bottom:1px solid #243d5b;background:linear-gradient(110deg,rgba(48,41,25,.86),rgba(17,24,36,.95))}\n.fbi6-assignment-title{display:grid;gap:6px;min-width:0}\n.fbi6-assignment-kicker{color:#8dbdff;font-size:10px;font-weight:950;letter-spacing:1.8px}\n.fbi6-assignment-title h2{margin:0;color:#edf6ff;font-size:22px;font-weight:950;letter-spacing:.1px}\n.fbi6-assignment-title p{margin:0;color:#9bb7d7;font-size:11px;line-height:1.7}\n.fbi6-assignment-close{width:39px;height:39px;flex:0 0 39px;border:1px solid #355c8e;border-radius:10px;background:#171b22;color:#f5e8c4;font-size:19px;cursor:pointer}\n.fbi6-assignment-close:hover{border-color:#438cf0;background:#2c2516}\n.fbi6-person-summary{display:flex;align-items:center;justify-content:space-between;gap:14px;margin:17px 20px 0;padding:13px 15px;border:1px solid #314d70;border-radius:12px;background:linear-gradient(110deg,#142e4d,#111a28)}\n.fbi6-person-identity{display:flex;align-items:center;gap:12px;min-width:0}\n.fbi6-person-avatar{width:48px;height:48px;flex:0 0 48px;border:1px solid #355c8e;border-radius:50%;object-fit:cover;background:#0c1521}\n.fbi6-person-info{display:grid;gap:4px;min-width:0}\n.fbi6-person-info small{color:#8dbdff;font-size:9px;font-weight:900;letter-spacing:1.1px}\n.fbi6-person-info strong{color:#edf6ff;font-size:14px;font-weight:950;overflow-wrap:anywhere}\n.fbi6-person-info span{color:#9bb7d7;font-size:10px;direction:ltr;text-align:right}\n.fbi6-person-status{padding:7px 10px;border:1px solid #5e5236;border-radius:999px;background:#211c10;color:#b6d6ff;font-size:10px;font-weight:850;white-space:nowrap}\n.fbi6-person-status.assigned{border-color:rgba(58,177,123,.4);background:rgba(34,137,89,.12);color:#9be2bd}\n.fbi6-person-status.unassigned{border-color:rgba(206,158,73,.35);color:#9ecbff}\n.fbi6-assignment-body{flex:1;min-height:0;overflow:auto;padding:16px 20px 18px;overscroll-behavior:contain}\n.fbi6-assignment-body>.panel{margin:0!important;border:0!important;background:transparent!important;box-shadow:none!important}\n.fbi6-assignment-body>.panel>.panelhead{display:none!important}\n.fbi6-assignment-body>.panel>.panelbody{padding:0!important;display:grid!important;gap:16px!important}\n.fbi6-assignment-body .redline-form-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:13px}\n.fbi6-assignment-body .redline-field{min-width:0;padding:13px;border:1px solid #314d70;border-radius:11px;background:rgba(24,22,15,.84)}\n.fbi6-assignment-body .redline-field>label,.fbi6-assignment-body .redline-field>div>label{display:block;margin-bottom:8px;color:#c8def7;font-size:11px;font-weight:850}\n.fbi6-assignment-body .redline-field .redline-control{width:100%;min-height:46px;border:1px solid #355c8e;border-radius:9px;background:#0b1421;color:#f4f6fa;padding:10px 12px;font:inherit;box-sizing:border-box}\n.fbi6-assignment-body .redline-field .redline-control:focus{outline:2px solid rgba(67,140,240,.3);border-color:#438cf0}\n.fbi6-assignment-body #redlineDeptRoleOptions{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:9px}\n.fbi6-assignment-body .redline-role-option{display:flex;align-items:center;gap:10px;min-width:0;padding:11px 12px;border:1px solid #314d70;border-radius:9px;background:#12243b;color:#f1ead6;font-size:11px;font-weight:750;cursor:pointer}\n.fbi6-assignment-body .redline-role-option:has(input:checked){border-color:#987526;background:rgba(177,139,41,.16)}\n.fbi6-assignment-body .redline-role-option input{width:16px;height:16px;flex:0 0 16px;accent-color:#438cf0}\n.fbi6-assignment-body .redline-role-option span{min-width:0;overflow-wrap:anywhere}\n.fbi6-assignment-body .redline-role-option small{display:block;margin-top:4px;color:#a7cbef;font-size:9px}\n.fbi6-assignment-body .redline-warning{margin-top:9px;padding:9px 11px;border:1px solid rgba(204,151,57,.35);border-radius:8px;background:rgba(167,112,26,.1);color:#a7caff;font-size:10px}\n.fbi6-assignment-footer{display:grid;gap:9px;padding:13px 20px 19px;border-top:1px solid #243d5b;background:rgba(10,16,25,.72)}\n.fbi6-assignment-footer .redline-status{min-height:18px;margin:0;color:#b6d6ff;font-size:11px}\n.fbi6-assignment-footer .redline-status.success{color:#8ee0b6}\n.fbi6-assignment-footer .redline-status.error{color:#ff9e9e}\n.fbi6-assignment-footer .redline-actions{display:flex;gap:10px;flex-wrap:wrap}\n.fbi6-assignment-footer .redline-actions .btn{min-height:44px;padding:10px 15px;border-radius:9px;font-size:11px;font-weight:900}\n.fbi6-assignment-footer #redlineSaveDept{flex:1 1 240px;border:1px solid #438cf0;background:linear-gradient(135deg,#438cf0,#1c4b88);color:#fff;box-shadow:0 7px 18px rgba(145,110,34,.24)}\n.fbi6-assignment-footer #redlineRemoveDept{flex:1 1 240px;border:1px solid #355c8e;background:linear-gradient(135deg,#142b47,#101d2e);color:#f0e1b3}\n.fbi6-assignment-footer .redline-actions .btn:disabled{opacity:.4;cursor:not-allowed}\nbody.fbi6-assignment-open{overflow:hidden}\n@media(max-width:720px){.fbi6-assignment-dialog{max-height:96vh;border-radius:13px}.fbi6-assignment-head{padding:16px}.fbi6-assignment-title h2{font-size:18px}.fbi6-person-summary{margin:12px 12px 0;padding:10px}.fbi6-assignment-body{padding:12px}.fbi6-assignment-footer{padding:11px 12px 14px}.fbi6-assignment-body .redline-form-grid{grid-template-columns:1fr}.fbi6-assignment-body #redlineDeptRoleOptions{grid-template-columns:1fr}.fbi6-person-avatar{width:42px;height:42px;flex-basis:42px}.fbi6-person-info strong{font-size:12px}}\n@media(max-width:420px){.fbi6-person-summary{align-items:flex-start;flex-direction:column}.fbi6-assignment-footer .redline-actions{display:grid;grid-template-columns:1fr}.fbi6-assignment-footer .redline-actions .btn{width:100%}}\n/* FBI settings use the same catalogue geometry as the approved SWAT settings, in gold. */\n.fbi6-settings-dialog{width:min(1040px,100%);max-height:min(94vh,1100px)}\n.fbi6-settings-content{padding:20px;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:15px;align-items:start}\n.fbi6-settings-note{grid-column:1/-1;display:grid;gap:6px;padding:14px 16px;border:1px solid rgba(67,140,240,.35);border-radius:11px;background:linear-gradient(110deg,rgba(141,109,31,.13),rgba(17,25,37,.85))}\n.fbi6-settings-note strong{color:#cae3ff;font-size:13px}\n.fbi6-settings-note span{color:#9bb7d7;font-size:11px;line-height:1.7}\n.fbi6-settings-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px;grid-column:1/-1}\n.fbi6-settings-section{min-width:0;padding:16px;border:1px solid #594a2c;border-radius:13px;background:linear-gradient(145deg,#13243a,#0d1521);display:grid;gap:13px}\n.fbi6-settings-section h3{margin:0;color:#cae3ff;font-size:16px;font-weight:950}\n.fbi6-settings-section p{margin:5px 0 0;color:#a99e80;font-size:10px;line-height:1.75}\n.fbi6-settings-form{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:8px;align-items:end}\n.fbi6-settings-form label{display:block;margin-bottom:7px;color:#c8def7;font-size:11px;font-weight:850}\n.fbi6-settings-form input{width:100%;min-height:44px;box-sizing:border-box;border:1px solid #355c8e;border-radius:9px;background:#0a1320;color:#fff;padding:10px 12px;font:inherit}\n.fbi6-settings-form input:focus{outline:2px solid rgba(215,165,44,.28);border-color:#438cf0}\n.fbi6-settings-form button{min-height:41px;padding:9px 13px;border:1px solid #94753b;border-radius:9px;background:linear-gradient(135deg,#87651e,#584315);color:#fff4d8;font-size:11px;font-weight:900;cursor:pointer}\n.fbi6-catalog-list{display:grid;gap:7px;max-height:270px;overflow:auto;padding:2px 3px 2px 0}\n.fbi6-catalog-row{display:flex;align-items:center;justify-content:space-between;gap:10px;min-width:0;padding:10px 11px;border:1px solid #314d70;border-radius:9px;background:#101a28;color:#f3ead1;font-size:11px}\n.fbi6-catalog-row strong{color:#edf6ff;font-size:11px;font-weight:850;overflow-wrap:anywhere}\n.fbi6-catalog-row small{display:block;color:#a89d81;font-size:9px;margin-top:4px}\n.fbi6-catalog-row button{border:1px solid rgba(201,74,74,.45);border-radius:7px;background:rgba(173,60,60,.16);color:#ffb0a8;padding:6px 9px;cursor:pointer;flex:0 0 auto}\n.fbi6-catalog-row button:disabled{opacity:.35;cursor:not-allowed}\n.fbi6-catalog-empty{padding:17px 12px;border:1px dashed #355c8e;border-radius:9px;color:#a99e80;text-align:center;font-size:10px;line-height:1.7}\n.fbi6-settings-status{grid-column:1/-1;min-height:18px;padding:9px 11px;border:1px solid #314d70;border-radius:8px;background:#0e1927;color:#b6d6ff;font-size:10px}\n@media(max-width:800px){.fbi6-settings-grid,.fbi6-settings-content{grid-template-columns:1fr}.fbi6-settings-note,.fbi6-settings-status{grid-column:1}.fbi6-settings-section{padding:13px}}\n@media(max-width:720px){#page-assignments.redline-fbi-step5 .fbi6-stats{grid-template-columns:repeat(2,minmax(0,1fr))}.fbi6-assignment-dialog{max-height:96vh}.fbi6-settings-backdrop{padding:8px}.fbi6-settings-dialog{max-height:96vh;border-radius:12px}.fbi6-settings-head{padding:14px}.fbi6-settings-content{padding:12px}.fbi6-settings-grid{grid-template-columns:1fr}.fbi6-settings-form{grid-template-columns:1fr}}\n\n#page-assignments.redline-fbi-step5 .rah-back-button{border:1px solid rgba(67,140,240,.6)!important;background:linear-gradient(135deg,#142b47,#171a20)!important;color:#eaf4ff!important}\n#page-assignments.redline-fbi-step5 .rah-back-button .rah-back-arrow{color:#8dbdff!important}\n#page-assignments.redline-fbi-step5 #openRedlineCardManagerButton{display:none!important}\n#page-assignments.redline-fbi-step5 .fbi6-stats{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:11px;margin:0 0 15px}\n#page-assignments.redline-fbi-step5 .fbi6-stat{padding:15px 16px;border:1px solid #355c8e;border-radius:12px;background:linear-gradient(145deg,#172b43,#101722);box-shadow:0 8px 20px #0003;display:grid;gap:8px}\n#page-assignments.redline-fbi-step5 .fbi6-stat span{color:#a9c5e5;font-size:11px;font-weight:700}\n#page-assignments.redline-fbi-step5 .fbi6-stat strong{color:#eff6ff;font-size:25px;line-height:1.1;font-weight:950}\n#page-assignments.redline-fbi-step5 #redlineDepartmentWorkspace>.panel{margin-top:0!important}\n#page-assignments.redline-fbi-step5 #redlineDepartmentWorkspace>.panel .panelhead{padding:16px 18px}\n#page-assignments.redline-fbi-step5 #redlineDepartmentWorkspace>.panel .panelhead h3{font-size:16px;font-weight:900}\n#page-assignments.redline-fbi-step5 #redlineDepartmentWorkspace>.panel .panelhead .sub{font-size:11px;line-height:1.7}\n#page-assignments.redline-fbi-step5 #redlineDepartmentWorkspace>.panel .panelbody{padding:14px 16px}\n#page-assignments.redline-fbi-step5 #redlineDepartmentWorkspace .redline-table-wrap{overflow-x:auto;border:1px solid #2d4663;border-radius:12px;background:#0d1521}\n#page-assignments.redline-fbi-step5 #redlineDepartmentWorkspace .redline-table{width:100%;min-width:690px;border-collapse:separate;border-spacing:0}\n#page-assignments.redline-fbi-step5 #redlineDepartmentWorkspace .redline-table thead th{padding:14px 13px;background:linear-gradient(180deg,#1b3552,#15263d);color:#c6def7;font-size:11px;font-weight:850;white-space:nowrap;border-bottom:1px solid #355c8e}\n#page-assignments.redline-fbi-step5 #redlineDepartmentWorkspace .redline-table tbody tr{background:#101a29;transition:background .15s ease}\n#page-assignments.redline-fbi-step5 #redlineDepartmentWorkspace .redline-table tbody tr:nth-child(even){background:#141f30}\n#page-assignments.redline-fbi-step5 #redlineDepartmentWorkspace .redline-table tbody tr:hover{background:#1a2d45}\n#page-assignments.redline-fbi-step5 #redlineDepartmentWorkspace .redline-table tbody td{padding:12px 13px;border-bottom:1px solid #273d57;color:#e9f2fc;font-size:12px;vertical-align:middle}\n#page-assignments.redline-fbi-step5 .fbi6-member{display:flex;align-items:center;gap:11px;min-width:190px}\n#page-assignments.redline-fbi-step5 .fbi6-member img{width:39px;height:39px;flex:0 0 39px;border-radius:50%;object-fit:cover;border:1px solid #355c8e;background:#111b2a}\n#page-assignments.redline-fbi-step5 .fbi6-member-info{display:grid;gap:4px;min-width:0}\n#page-assignments.redline-fbi-step5 .fbi6-member-info strong{color:#f5f8ff;font-size:12px;font-weight:900;overflow-wrap:anywhere}\n#page-assignments.redline-fbi-step5 .fbi6-member-info small{color:#91b6e4;font-size:10px;direction:ltr;text-align:right}\n#page-assignments.redline-fbi-step5 .fbi6-state{display:inline-flex;align-items:center;gap:6px;padding:6px 10px;border:1px solid #355c8e;border-radius:999px;background:#172b43;color:#c9e0fb;font-size:10px;font-weight:850;white-space:nowrap}\n#page-assignments.redline-fbi-step5 .fbi6-state:before{content:'';width:6px;height:6px;border-radius:50%;background:#8dbdff}\n#page-assignments.redline-fbi-step5 .fbi6-state.assigned{border-color:rgba(57,177,122,.42);background:rgba(34,137,89,.13);color:#9be2bd}\n#page-assignments.redline-fbi-step5 .fbi6-state.unassigned{border-color:rgba(67,140,240,.4);background:rgba(67,140,240,.11);color:#b7d8ff}\n#page-assignments.redline-fbi-step5 .fbi6-state.inactive{border-color:rgba(215,80,80,.4);background:rgba(175,48,48,.12);color:#ffaaaa}\n#page-assignments.redline-fbi-step5 .fbi6-badge{display:inline-flex;min-width:65px;justify-content:center;padding:7px 10px;border:1px solid #355c8e;border-radius:8px;background:#0e1d30;color:#b8d9ff;font:800 11px/1.2 ui-monospace,Consolas,monospace;direction:ltr}\n#page-assignments.redline-fbi-step5 .fbi6-muted{color:#9bb7d7;font-size:11px}\n#page-assignments.redline-fbi-step5 .fbi6-action{min-width:120px;padding:9px 13px;border:1px solid #438cf0;border-radius:9px;background:linear-gradient(135deg,#3267c8,#1c4b88);color:#edf6ff;font-size:11px;font-weight:900;cursor:pointer;box-shadow:0 5px 14px rgba(40,102,190,.2);transition:filter .15s ease,transform .15s ease}\n#page-assignments.redline-fbi-step5 .fbi6-action:hover{filter:brightness(1.16);transform:translateY(-1px)}\n#page-assignments.redline-fbi-step5 .fbi6-action:disabled{opacity:.45;cursor:not-allowed;transform:none}\n#page-assignments.redline-fbi-step5 .fbi6-empty-hint{display:block;margin-top:8px;padding:9px 10px;border:1px dashed #355c8e;border-radius:8px;background:rgba(38,91,158,.09);color:#a9cfff;font-size:10px;line-height:1.7}\n@media(max-width:760px){#page-assignments.redline-fbi-step5 .fbi6-stats{grid-template-columns:repeat(2,minmax(0,1fr))}}\n";
document.head.appendChild(style);
var fbiUnifiedAppointmentStyle=document.createElement("style");
fbiUnifiedAppointmentStyle.id="redlineFbiUnifiedAppointmentStyle";
fbiUnifiedAppointmentStyle.textContent=[
 ".fbi6-assignment-dialog{width:min(760px,100%);max-height:min(92vh,900px);border:1px solid #355c8e;border-radius:16px;background:linear-gradient(145deg,#13243a,#0b1018);box-shadow:0 25px 90px #000b;color:#f4f6fa}",
 ".fbi6-assignment-dialog:before{height:3px;background:linear-gradient(90deg,transparent,#438cf0 18%,#a9d2ff 50%,#438cf0 82%,transparent)}",
 ".fbi6-assignment-head{align-items:center;padding:17px 19px;border-bottom:1px solid #2d4663;background:linear-gradient(120deg,#162b42,#121722)}",
 ".fbi6-assignment-title{gap:5px}.fbi6-assignment-kicker,.fbi6-person-info small{color:#8dbdff}.fbi6-assignment-title h2{font-size:21px}.fbi6-assignment-title p{color:#a9c5e5;font-size:11px}",
 ".fbi6-assignment-close{width:38px;height:38px;flex-basis:38px;border-color:#355c8e;background:#121b28;color:#e9f2ff}.fbi6-assignment-close:hover{border-color:#438cf0;background:#1c3959}",
 ".fbi6-person-summary{margin:12px 18px 0;padding:12px 14px;border-color:#314d70;border-radius:11px;background:linear-gradient(110deg,#142e4d,#111a28)}.fbi6-person-avatar{width:44px;height:44px;flex-basis:44px;border-color:#438cf0}",
 ".fbi6-person-info strong{font-size:13px}.fbi6-person-info span{font-size:10px}.fbi6-person-status{padding:6px 9px;border-color:#355c8e;border-radius:999px;background:#14243a;color:#b8d9ff;font-size:9px}.fbi6-person-status.unassigned{border-color:rgba(67,140,240,.45);background:rgba(67,140,240,.12);color:#b8d9ff}.fbi6-person-status.assigned{border-color:rgba(57,177,122,.42);background:rgba(34,137,89,.13);color:#9be2bd}",
 ".fbi6-assignment-body{flex:0 1 auto;min-height:0;overflow:auto;padding:12px 18px 0;display:grid;gap:12px}.fbi6-assignment-body>.panel{margin:0!important;border:0!important;background:transparent!important;box-shadow:none!important}.fbi6-assignment-body>.panel>.panelhead{display:none!important}.fbi6-assignment-body>.panel>.panelbody{padding:0!important;display:grid!important;gap:12px!important;border:1px solid #2d4663;border-radius:12px;background:linear-gradient(145deg,#111c2a,#10151e)}",
 ".fbi6-assignment-body .redline-form-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:11px}.fbi6-assignment-body .redline-field{min-width:0;padding:12px;border:1px solid #314d70;border-radius:10px;background:#121b27}.fbi6-assignment-body .redline-field>label,.fbi6-assignment-body .redline-field>div>label{display:block;margin-bottom:8px;color:#c6d9f1;font-size:10px;font-weight:850}.fbi6-assignment-body .redline-field .redline-control{width:100%;min-height:43px;box-sizing:border-box;border:1px solid #355c8e;border-radius:9px;background:#0c1521;color:#f4f6fa;padding:10px 12px;font:inherit}.fbi6-assignment-body .redline-field .redline-control:focus{outline:2px solid rgba(67,140,240,.3);border-color:#438cf0}",
 ".fbi6-assignment-footer{display:grid;gap:9px;padding:12px 18px 18px;border-top:1px solid #243d5b;background:rgba(10,16,25,.72)}.fbi6-assignment-footer .redline-status{min-height:18px;margin:0;color:#b8d9ff;font-size:11px}.fbi6-assignment-footer .redline-status:empty{display:none}.fbi6-assignment-footer .redline-status.success{color:#8ee0b6}.fbi6-assignment-footer .redline-status.error{color:#ff9e9e}",
 ".fbi6-assignment-footer .redline-actions{display:grid;grid-template-columns:1fr 1fr;gap:9px}.fbi6-assignment-footer .redline-actions .btn{min-height:42px;padding:10px 12px;border-radius:9px;font-size:11px;font-weight:900}.fbi6-assignment-footer #redlineSaveDept{border:1px solid #438cf0;background:linear-gradient(135deg,#3267c8,#1c4b88);color:#fff;box-shadow:0 7px 18px rgba(40,102,190,.24)}.fbi6-assignment-footer #redlineRemoveDept{border:1px solid #355c8e;background:linear-gradient(135deg,#172b43,#101722);color:#d9e8fa}.fbi6-assignment-footer .redline-actions .btn:disabled{opacity:.4;cursor:not-allowed}body.fbi6-assignment-open{overflow:hidden}",
 "@media(max-width:720px){.fbi6-assignment-dialog{max-height:96vh;border-radius:13px}.fbi6-assignment-head{padding:16px}.fbi6-assignment-title h2{font-size:18px}.fbi6-person-summary{margin:12px 12px 0;padding:10px}.fbi6-assignment-body{padding:12px 12px 0}.fbi6-assignment-footer{padding:11px 12px 14px}.fbi6-assignment-body .redline-form-grid{grid-template-columns:1fr}.fbi6-person-avatar{width:42px;height:42px;flex-basis:42px}.fbi6-person-info strong{font-size:12px}}@media(max-width:420px){.fbi6-person-summary{align-items:flex-start;flex-direction:column}.fbi6-assignment-footer .redline-actions{grid-template-columns:1fr}.fbi6-assignment-footer .redline-actions .btn{width:100%}}"
].join("\n");
document.head.appendChild(fbiUnifiedAppointmentStyle);
var fbiSettingsLayoutStyle=document.createElement("style");
fbiSettingsLayoutStyle.id="redlineFbiSettingsLayoutStyle";
fbiSettingsLayoutStyle.textContent="\n#page-assignments.redline-fbi-step5 #fbiDepartmentSettingsButton{\n display:inline-flex!important;align-items:center;justify-content:center;gap:8px;\n min-height:42px;padding:10px 15px;border:1px solid #426b97;border-radius:9px;\n background:linear-gradient(135deg,#1d4168,#142b47)!important;color:#edf6ff!important;\n font-size:11px;font-weight:900;box-shadow:0 6px 16px rgba(42,105,181,.2);\n cursor:pointer;white-space:nowrap\n}\n#page-assignments.redline-fbi-step5 #fbiDepartmentSettingsButton:hover{filter:brightness(1.14);transform:translateY(-1px)}\n#page-assignments.redline-fbi-step5 #redlineDepartmentWorkspace .redline-dept-layout>.panel{display:none!important}\n";
document.head.appendChild(fbiSettingsLayoutStyle);



function ensureModal(){
 if(modal&&modal.isConnected)return;
 modal=document.getElementById("fbiAssignmentExperienceModal");
 if(!modal){
  modal=document.createElement("div");
  modal.id="fbiAssignmentExperienceModal";
  modal.className="fbi6-assignment-modal";
  modal.hidden=true;
  modal.setAttribute("aria-hidden","true");
  modal.innerHTML=
   '<section class="fbi6-assignment-dialog" role="dialog" aria-modal="true" aria-labelledby="fbi6AssignmentTitle">'+
    '<header class="fbi6-assignment-head">'+
      '<div class="fbi6-assignment-title"><span class="fbi6-assignment-kicker">FBI • PERSONNEL COMMAND</span><h2 id="fbi6AssignmentTitle">إدارة تعيين عضو FBI</h2><p>اختر City Rank وكود النداء الخاصين بالقطاع، ثم احفظ التعيين لإشعار العضو.</p></div>'+
     '<button type="button" class="fbi6-assignment-close" aria-label="إغلاق نافذة التعيين">✕</button>'+
    '</header>'+
    '<div class="fbi6-person-summary">'+
     '<div class="fbi6-person-identity"><img class="fbi6-person-avatar" id="fbi6PersonAvatar" alt=""><div class="fbi6-person-info"><small>PERSONNEL RECORD</small><strong id="fbi6PersonName">اختر عضوًا من الدليل</strong><span id="fbi6PersonHandle"></span></div></div>'+
     '<span class="fbi6-person-status unassigned" id="fbi6PersonStatus">غير معيّن</span>'+
    '</div>'+
    '<div class="fbi6-assignment-body" id="fbi6AssignmentBody"></div>'+
    '<footer class="fbi6-assignment-footer" id="fbi6AssignmentFooter"></footer>'+
   '</section>';
  document.body.appendChild(modal);
 }
 modalBody=modal.querySelector("#fbi6AssignmentBody");
 personName=modal.querySelector("#fbi6PersonName");
 personHandle=modal.querySelector("#fbi6PersonHandle");
 personAvatar=modal.querySelector("#fbi6PersonAvatar");
 personStatus=modal.querySelector("#fbi6PersonStatus");
 modal.querySelector(".fbi6-assignment-close").addEventListener("click",closeModal);
 modal.addEventListener("click",function(event){if(event.target===modal)closeModal();});
}
function findSelectedMember(){
 var s=readState(),d=s&&s.data,memberId=String(s&&s.selectedId||"");
 return d&&Array.isArray(d.members)?d.members.find(function(m){return String(m.discord_user_id)===memberId;})||null:null;
}
function updatePerson(){
 var member=findSelectedMember(),assignment=member&&member.departments&&member.departments.fbi;
 if(personName)personName.textContent=member?(member.display_name||member.username||member.discord_user_id):"اختر عضوًا من الدليل";
 if(personHandle)personHandle.textContent=member?(member.username?"@"+member.username+" • "+member.discord_user_id:member.discord_user_id):"";
 if(personAvatar){
  if(member&&member.avatar_url){personAvatar.src=member.avatar_url;personAvatar.style.display="block";}
  else{personAvatar.removeAttribute("src");personAvatar.style.display="none";}
 }
 if(personStatus){
  var assigned=Boolean(assignment&&assignment.status==="assigned");
  personStatus.textContent=assigned?"مُعيّن في FBI":"غير معيّن";
  personStatus.classList.toggle("assigned",assigned);
  personStatus.classList.toggle("unassigned",!assigned);
 }
}
function currentEditorPanel(){
 var layout=workspace.querySelector(".redline-dept-layout");
 if(!layout)return null;
 var field=layout.querySelector("#redlineDeptMember");
 return field?field.closest(".panel"):null;
}
function moveEditorIntoModal(){
 if(!isFbi())return;
 ensureModal();
 var layout=workspace.querySelector(".redline-dept-layout");
 var panel=currentEditorPanel();
 if(layout){
  var stats=workspace.querySelector(".fbi6-stats");
  if(stats&&stats.parentNode!==workspace)workspace.insertBefore(stats,workspace.firstChild);
  else if(stats&&layout.parentNode===workspace&&stats.nextElementSibling!==layout)workspace.insertBefore(stats,layout);
  layout.classList.add("fbi6-editor-placeholder");
 }
 if(!panel)return;
 if(currentPanel&&currentPanel!==panel){var oldFooter=modal.querySelector("#fbi6AssignmentFooter");if(oldFooter)oldFooter.innerHTML="";if(currentPanel.parentNode)currentPanel.remove();}
 if(panel.parentNode!==modalBody){
  modalBody.appendChild(panel);
  currentPanel=panel;
 }
 panel.classList.add("fbi6-editor-panel");
 var head=panel.querySelector(".panelhead");
 if(head)head.style.display="none";
 var memberField=panel.querySelector("#redlineDeptMember");
 if(memberField&&memberField.closest(".redline-field"))memberField.closest(".redline-field").style.display="none";
 var prefix=panel.querySelector("#redlineDeptPrefix");
 if(prefix&&prefix.closest(".redline-field"))prefix.closest(".redline-field").style.display="none";
 var roleField=panel.querySelector("#redlineDeptRoleOptions");
 if(roleField){
  var roleFieldWrap=roleField.closest(".redline-field");
  if(roleFieldWrap){
   roleFieldWrap.classList.add("fbi6-rank-field");
   var label=roleFieldWrap.querySelector("label");
   if(label)label.textContent="رتب FBI المرتبطة بالتعيين";
  }
 }
 var notes=panel.querySelectorAll(".redline-muted");
 notes.forEach(function(note){if((note.textContent||"").indexOf("التعيين قد يجمع")>=0)note.style.display="none";});
 var status=panel.querySelector("#redlineDeptStatus");
 var actions=panel.querySelector(".redline-actions");
 var footer=modal.querySelector("#fbi6AssignmentFooter");
 if(status&&status.parentNode!==footer)footer.appendChild(status);
 if(actions){
  var remove=actions.querySelector("#redlineRemoveDept");
  if(remove)remove.textContent="إنهاء تعيين هذا الشخص من قطاع FBI";
  var save=actions.querySelector("#redlineSaveDept");
   if(save)save.textContent="حفظ التعيين وإشعار العضو";
  if(actions.parentNode!==footer)footer.appendChild(actions);
 }
 updatePerson();
}
function applyEmptyCatalogHints(){
 var panel=currentEditorPanel();if(!panel)return;
 function hintFor(selector,key,message){
  var field=panel.querySelector(selector);if(!field)return;
  var wrap=field.closest(".redline-field");if(!wrap)return;
  var hint=wrap.querySelector('[data-fbi-empty-hint="'+key+'"]');
  var empty=field.options&&field.options.length<=1;
  if(empty){
   if(!hint){hint=document.createElement("small");hint.className="fbi6-empty-hint";hint.setAttribute("data-fbi-empty-hint",key);wrap.appendChild(hint);}
   hint.textContent=message;
  }else if(hint)hint.remove();
 }
 hintFor("#redlineDeptCityRank","city","لا توجد City Rank مضافة لقطاع FBI حتى الآن.");
 hintFor("#redlineDeptCallsign","callsign","لا توجد أكواد Call Sign متاحة في FBI حتى الآن.");
 var roleWrap=panel.querySelector("#redlineDeptRoleOptions")?.closest(".redline-field");
 if(roleWrap&&!roleWrap.querySelector("#redlineDeptRoleOptions input")){
  var roleHint=roleWrap.querySelector('[data-fbi-empty-hint="roles"]');
  if(!roleHint){roleHint=document.createElement("small");roleHint.className="fbi6-empty-hint";roleHint.setAttribute("data-fbi-empty-hint","roles");roleWrap.appendChild(roleHint);}
  roleHint.textContent="لا توجد رتب FBI في Discord حاليًا. ستظهر هنا تلقائيًا بعد إضافتها يدويًا.";
 }
}

function openModal(){
 if(!isFbi())return;
 ensureModal();
 moveEditorIntoModal();
 updatePerson();
 applyEmptyCatalogHints();
 modal.hidden=false;
 modal.setAttribute("aria-hidden","false");
 document.body.classList.add("fbi6-assignment-open");
 var close=modal.querySelector(".fbi6-assignment-close");if(close)close.focus();
}
function closeModal(){
 if(!modal)return;
 modal.hidden=true;
 modal.setAttribute("aria-hidden","true");
 document.body.classList.remove("fbi6-assignment-open");
}
window.closeFbiAssignmentExperienceModal=closeModal;
function clearOldEditor(){
 closeModal();
 if(currentPanel&&currentPanel.parentNode)currentPanel.remove();
 currentPanel=null;
 if(modalBody)modalBody.innerHTML="";
 var footer=modal&&modal.querySelector("#fbi6AssignmentFooter");if(footer)footer.innerHTML="";
}
function renderDirectory(){
 if(page.dataset.redlineUnifiedDepartmentWorkspace==="1")return;
 if(!isFbi())return;
 var data=getData();if(!data||!Array.isArray(data.members))return;
 var tbody=workspace.querySelector("#redlineDeptRows");if(!tbody)return;
 var panel=tbody.closest(".panel");if(!panel)return;
 var heading=panel.querySelector(".panelhead h3"),sub=panel.querySelector(".panelhead .sub"),count=panel.querySelector(".panelhead .tag");
 if(heading)heading.textContent="سجل أفراد FBI";
 if(sub)sub.textContent="جميع أعضاء الدليل، مع حالة انتساب كل عضو لقطاع FBI وإمكانية بدء التعيين أو تعديله.";
 if(count)count.textContent=data.members.length+" فرد";
 var search=panel.querySelector("#redlineDeptSearch");
 if(search&&search.closest(".redline-field"))search.closest(".redline-field").remove();
 var table=tbody.closest("table"),thead=table&&table.querySelector("thead");
 if(thead)thead.innerHTML="<tr><th>العضو</th><th>حالة التعيين</th><th>City Rank</th><th>Call Sign</th><th>الإجراء</th></tr>";
 var ranks=data.cityRanksByDepartment&&Array.isArray(data.cityRanksByDepartment.fbi)?data.cityRanksByDepartment.fbi:[];
 tbody.innerHTML=data.members.map(function(member){
  var assignment=member.departments&&member.departments.fbi&&member.departments.fbi.status==="assigned"?member.departments.fbi:null;
  var city=assignment&&assignment.city_rank_key?((ranks.find(function(rank){return rank.key===assignment.city_rank_key;})||{}).label||"—"):"—";
  var callsign=assignment&&assignment.callsign?assignment.callsign:"—";
  var banned=member.is_banned===true,inactive=member.is_active===false;
  var status=banned?"محظور":inactive?"موقوف":assignment?"مُعيّن":"غير معيّن";
  var kind=banned||inactive?"inactive":assignment?"assigned":"unassigned";
  var name=member.display_name||member.username||member.discord_user_id;
  var avatar=member.avatar_url?'<img src="'+esc(member.avatar_url)+'" alt="" loading="lazy">':"";
  var action=banned||inactive?'<button type="button" class="fbi6-action" disabled>الحساب '+(banned?"محظور":"موقوف")+'</button>':'<button type="button" class="fbi6-action" data-fbi-edit="'+esc(member.discord_user_id)+'">'+(assignment?"تعديل التعيين":"بدء التعيين")+'</button>';
  return '<tr><td><div class="fbi6-member">'+avatar+'<div class="fbi6-member-info"><strong>'+esc(name)+'</strong><small>'+esc(member.username?"@"+member.username:member.discord_user_id)+'</small></div></div></td><td><span class="fbi6-state '+kind+'">'+status+'</span></td><td>'+esc(city)+'</td><td><span class="fbi6-badge">'+esc(callsign)+'</span></td><td>'+action+'</td></tr>';
 }).join("")||'<tr><td colspan="5" class="fbi6-muted">لا يوجد أعضاء في الدليل حاليًا.</td></tr>';
}
function ensureStats(){
 if(page.dataset.redlineUnifiedDepartmentWorkspace==="1"){var obsolete=workspace.querySelector(".fbi6-stats");if(obsolete)obsolete.remove();return;}
 var data=getData()||{},members=Array.isArray(data.members)?data.members:[];
 var roles=data.rolesByDepartment&&Array.isArray(data.rolesByDepartment.fbi)?data.rolesByDepartment.fbi:[];
 var assigned=members.filter(function(member){var a=member.departments&&member.departments.fbi;return a&&a.status==="assigned";}).length;
 var stats=workspace.querySelector(".fbi6-stats");
 if(!stats){
  stats=document.createElement("div");stats.className="fbi6-stats";
  stats.innerHTML='<div class="fbi6-stat"><span>إجمالي أفراد الدليل</span><strong data-fbi-stat="total">0</strong></div><div class="fbi6-stat"><span>تعيينات FBI</span><strong data-fbi-stat="assigned">0</strong></div><div class="fbi6-stat"><span>بدون تعيين FBI</span><strong data-fbi-stat="unassigned">0</strong></div><div class="fbi6-stat"><span>رتب FBI المعروفة</span><strong data-fbi-stat="roles">0</strong></div>';
 }
 var layout=workspace.querySelector(".redline-dept-layout");
 if(stats.parentNode!==workspace)workspace.insertBefore(stats,workspace.firstChild);
 else if(layout&&stats.nextElementSibling!==layout)workspace.insertBefore(stats,layout);
 var set=function(key,value){var node=stats.querySelector('[data-fbi-stat="'+key+'"]');if(node)node.textContent=String(value);};
 set("total",members.length);set("assigned",assigned);set("unassigned",Math.max(0,members.length-assigned));set("roles",roles.length);
}
function apply(){
 if(page.dataset.redlineUnifiedDepartmentWorkspace==="1"){
  page.classList.remove("redline-fbi-step5","redline-fbi-experience-step6");
  clearOldEditor();
  var legacyStats=workspace.querySelector(".fbi6-stats");if(legacyStats)legacyStats.remove();
  return;
 }
 var fbi=isFbi();
 page.classList.toggle("redline-fbi-step5",fbi);
 page.classList.toggle("redline-fbi-experience-step6",fbi);
 if(!fbi){
  clearOldEditor();
  var previousStats=workspace.querySelector(".fbi6-stats");if(previousStats)previousStats.remove();
  return;
 }
 ensureStats();
 var oldSummary=page.querySelector(".assignment-summary");
 if(oldSummary)oldSummary.style.setProperty("display","none","important");
 ["legacyAssignmentMarkup","assignmentModal","assignmentBotNotice","assignmentSyncNotice","redlineDepartmentNotice"].forEach(function(id){
  var node=page.querySelector("#"+id);if(node)node.style.setProperty("display","none","important");
 });
 var tabs=page.querySelector("#redlineDepartmentTabs");if(tabs)tabs.style.setProperty("display","none","important");
 var settingsButton=page.querySelector("#fbiDepartmentSettingsButton");if(settingsButton)settingsButton.remove();
 var oldStats=page.querySelector("#redlineFbiStats");if(oldStats)oldStats.remove();
 var layout=workspace.querySelector(".redline-dept-layout");
 var stats=workspace.querySelector(".fbi6-stats");
 if(stats&&layout&&stats.parentNode===workspace&&stats.nextElementSibling!==layout)workspace.insertBefore(stats,layout);
 if(layout)layout.classList.add("fbi6-editor-placeholder");
 moveEditorIntoModal();
 renderDirectory();
}
function schedule(){
 if(queued)return;
 queued=true;
 window.requestAnimationFrame(function(){queued=false;apply();});
}
ensureModal();
var obsoleteFbiStats=page.querySelector("#redlineFbiStats");if(obsoleteFbiStats)obsoleteFbiStats.remove();
document.addEventListener("keydown",function(event){if(event.key==="Escape"&&modal&&!modal.hidden)closeModal();});
document.addEventListener("click",function(event){
 var nav=event.target&&event.target.closest?event.target.closest("[data-page]"):null;
 if(nav&&nav.getAttribute("data-page")!=="assignments")closeModal();
 var back=event.target&&event.target.closest?event.target.closest(".rah-back-button"):null;
 if(back)closeModal();
});
if(!workspace.dataset.redlineFbiDelegatedClick){
  workspace.addEventListener("click",function(event){
   var button=event.target&&event.target.closest?event.target.closest("[data-fbi-edit]"):null;
   if(!button||!workspace.contains(button)||button.disabled||!isFbi()||page.dataset.redlineUnifiedDepartmentWorkspace==="1")return;
   var memberId=button.getAttribute("data-fbi-edit");
   if(!memberId||typeof window.redlineEditMember!=="function")return;
   event.preventDefault();
   event.stopPropagation();
   window.redlineEditMember(memberId);
  },true);
  workspace.dataset.redlineFbiDelegatedClick="1";
 }
 var originalEdit=window.redlineEditMember;
if(typeof originalEdit==="function"&&!originalEdit.__fbiExperienceWrapped){
 var wrappedEdit=function(id){
  var fbi=isFbi();
  var result=originalEdit.apply(this,arguments);
  if(fbi&&page.dataset.redlineUnifiedDepartmentWorkspace!=="1"){
   window.requestAnimationFrame(function(){
    window.requestAnimationFrame(function(){moveEditorIntoModal();renderDirectory();openModal();});
   });
  }
  return result;
 };
 wrappedEdit.__fbiExperienceWrapped=true;
 window.redlineEditMember=wrappedEdit;
}
function selectedRoleIds(){return Array.prototype.map.call(document.querySelectorAll("#redlineDeptRoleOptions input:checked"),function(input){return String(input.value);}).sort();}
function memberBySelectedId(id){
 var d=getData();return d&&Array.isArray(d.members)?d.members.find(function(m){return String(m.discord_user_id)===String(id);})||null:null;
}
window.addEventListener("redline:department-workspace-rendered",schedule);
schedule();
})();
</script>`;

const SHERIFF_ASSIGNMENT_EXPERIENCE_RUNTIME_PATCH = String.raw`<script id="redlineSheriffAssignmentExperienceRuntime">
(function(){
"use strict";
var page=document.getElementById("page-assignments");
if(!page||page.dataset.redlineSheriffExperienceReady==="1")return;
page.dataset.redlineSheriffExperienceReady="1";
var workspace=page.querySelector("#redlineDepartmentWorkspace");
if(!workspace)return;
var modal=null,modalBody=null,personName=null,personHandle=null,personAvatar=null,personStatus=null;
var currentPanel=null,queued=false,framePending=false;
function readState(){return window.redlineDepartmentState||null;}
function getData(){var s=readState();return s&&s.data||null;}
function isSheriff(){var s=readState();return Boolean(s&&String(s.department||"")==="sheriff");}
function esc(value){
 return String(value==null?"":value).replace(/[&<>"']/g,function(ch){
  return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[ch];
 });
}
var style=document.createElement("style");
style.id="redlineSheriffAssignmentExperienceStyles";
style.textContent="\n#page-assignments.redline-sheriff-step4 .rah-back-button{border:1px solid rgba(215,165,44,.6)!important;background:linear-gradient(135deg,#342b17,#171a20)!important;color:#fff1c7!important}\n#page-assignments.redline-sheriff-step4 .rah-back-button .rah-back-arrow{color:#e4bd5d!important}\n#page-assignments.redline-sheriff-step4 #openRedlineCardManagerButton{display:none!important}\n#page-assignments.redline-sheriff-step4 .sheriff4-stats{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:11px;margin:0 0 15px}\n#page-assignments.redline-sheriff-step4 .sheriff4-stat{padding:15px 16px;border:1px solid #49402c;border-radius:12px;background:linear-gradient(145deg,#252217,#111722);box-shadow:0 8px 20px #0003;display:grid;gap:8px}\n#page-assignments.redline-sheriff-step4 .sheriff4-stat span{color:#c4b58b;font-size:11px;font-weight:700}\n#page-assignments.redline-sheriff-step4 .sheriff4-stat strong{color:#fff5d9;font-size:25px;line-height:1.1;font-weight:950}\n#page-assignments.redline-sheriff-step4 #redlineDepartmentWorkspace>.panel{margin-top:0!important}\n#page-assignments.redline-sheriff-step4 #redlineDepartmentWorkspace>.panel .panelhead{padding:16px 18px}\n#page-assignments.redline-sheriff-step4 #redlineDepartmentWorkspace>.panel .panelhead h3{font-size:16px;font-weight:900}\n#page-assignments.redline-sheriff-step4 #redlineDepartmentWorkspace>.panel .panelhead .sub{font-size:11px;line-height:1.7}\n#page-assignments.redline-sheriff-step4 #redlineDepartmentWorkspace>.panel .panelbody{padding:14px 16px}\n#page-assignments.redline-sheriff-step4 #redlineDepartmentWorkspace .redline-table-wrap{overflow-x:auto;border:1px solid #3b372c;border-radius:12px;background:#0d1521}\n#page-assignments.redline-sheriff-step4 #redlineDepartmentWorkspace .redline-table{width:100%;min-width:690px;border-collapse:separate;border-spacing:0}\n#page-assignments.redline-sheriff-step4 #redlineDepartmentWorkspace .redline-table thead th{padding:14px 13px;background:linear-gradient(180deg,#302a1c,#211e17);color:#e4d2a0;font-size:11px;font-weight:850;white-space:nowrap;border-bottom:1px solid #5c4c2e}\n#page-assignments.redline-sheriff-step4 #redlineDepartmentWorkspace .redline-table tbody tr{background:#101a29;transition:background .15s ease}\n#page-assignments.redline-sheriff-step4 #redlineDepartmentWorkspace .redline-table tbody tr:nth-child(even){background:#171d24}\n#page-assignments.redline-sheriff-step4 #redlineDepartmentWorkspace .redline-table tbody tr:hover{background:#282316}\n#page-assignments.redline-sheriff-step4 #redlineDepartmentWorkspace .redline-table tbody td{padding:12px 13px;border-bottom:1px solid #3a3425;color:#f0ead8;font-size:12px;vertical-align:middle}\n#page-assignments.redline-sheriff-step4 #redlineDepartmentWorkspace .redline-table tbody tr:last-child td{border-bottom:0}\n#page-assignments .sheriff5-member{display:flex;align-items:center;gap:11px;min-width:190px}\n#page-assignments .sheriff5-member img{width:39px;height:39px;flex:0 0 39px;border-radius:50%;object-fit:cover;border:1px solid #78643c;background:#111b2a}\n#page-assignments .sheriff5-member-info{display:grid;gap:4px;min-width:0}\n#page-assignments .sheriff5-member-info strong{color:#fff5dc;font-size:12px;font-weight:900;overflow-wrap:anywhere}\n#page-assignments .sheriff5-member-info small{color:#b2a37d;font-size:10px;direction:ltr;text-align:right}\n#page-assignments .sheriff5-state{display:inline-flex;align-items:center;gap:6px;padding:6px 10px;border:1px solid #5e5236;border-radius:999px;background:#211c10;color:#e8d5a0;font-size:10px;font-weight:850;white-space:nowrap}\n#page-assignments .sheriff5-state:before{content:'';width:6px;height:6px;border-radius:50%;background:#a99d7c}\n#page-assignments .sheriff5-state.assigned{border-color:rgba(57,177,122,.42);background:rgba(34,137,89,.13);color:#9be2bd}\n#page-assignments .sheriff5-state.assigned:before{background:#50d392;box-shadow:0 0 9px #50d392}\n#page-assignments .sheriff5-state.unassigned{border-color:rgba(206,158,73,.4);background:rgba(206,158,73,.11);color:#edc779}\n#page-assignments .sheriff5-state.unassigned:before{background:#e8b956}\n#page-assignments .sheriff5-state.inactive{border-color:rgba(215,80,80,.4);background:rgba(175,48,48,.12);color:#ffaaaa}\n#page-assignments .sheriff5-state.inactive:before{background:#f16b6b}\n#page-assignments .sheriff5-badge{display:inline-flex;min-width:65px;justify-content:center;padding:7px 10px;border:1px solid #655633;border-radius:8px;background:#17160f;color:#f1d180;font:800 11px/1.2 ui-monospace,Consolas,monospace;direction:ltr}\n#page-assignments .sheriff5-muted{color:#9d9275;font-size:11px}\n#page-assignments .sheriff5-action{min-width:120px;padding:9px 13px;border:1px solid #97752e;border-radius:9px;background:linear-gradient(135deg,#87651e,#584315);color:#fff5dc;font-size:11px;font-weight:900;cursor:pointer;box-shadow:0 5px 14px rgba(114,85,21,.2);transition:filter .15s ease,transform .15s ease}\n#page-assignments .sheriff5-action:hover{filter:brightness(1.16);transform:translateY(-1px)}\n#page-assignments .sheriff5-action:disabled{opacity:.45;cursor:not-allowed;transform:none}\n.sheriff5-assignment-modal{position:fixed;inset:0;z-index:14005;display:flex;align-items:center;justify-content:center;padding:clamp(10px,2.5vw,28px);background:rgba(2,5,10,.84);backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px)}\n.sheriff5-assignment-modal[hidden]{display:none!important}\n.sheriff5-assignment-dialog{position:relative;display:flex;flex-direction:column;width:min(900px,100%);max-height:min(94vh,1050px);overflow:hidden;border:1px solid #78643c;border-radius:18px;background:linear-gradient(145deg,#211f17 0%,#0d131e 58%,#111720 100%);box-shadow:0 30px 110px #000d,0 0 0 1px rgba(215,165,44,.08);color:#f4f6fa}\n.sheriff5-assignment-dialog:before{content:'';position:absolute;top:0;left:0;right:0;height:3px;background:linear-gradient(90deg,transparent,#d7a52c 18%,#f2d27a 50%,#d7a52c 82%,transparent)}\n.sheriff5-assignment-head{display:flex;align-items:flex-start;justify-content:space-between;gap:16px;padding:22px 24px 17px;border-bottom:1px solid #3c3524;background:linear-gradient(110deg,rgba(48,41,25,.86),rgba(17,24,36,.95))}\n.sheriff5-assignment-title{display:grid;gap:6px;min-width:0}\n.sheriff5-assignment-kicker{color:#e4bd5d;font-size:10px;font-weight:950;letter-spacing:1.8px}\n.sheriff5-assignment-title h2{margin:0;color:#fff4d4;font-size:22px;font-weight:950;letter-spacing:.1px}\n.sheriff5-assignment-title p{margin:0;color:#b6a77d;font-size:11px;line-height:1.7}\n.sheriff5-assignment-close{width:39px;height:39px;flex:0 0 39px;border:1px solid #6b5933;border-radius:10px;background:#171b22;color:#f5e8c4;font-size:19px;cursor:pointer}\n.sheriff5-assignment-close:hover{border-color:#d7a52c;background:#2c2516}\n.sheriff5-person-summary{display:flex;align-items:center;justify-content:space-between;gap:14px;margin:17px 20px 0;padding:13px 15px;border:1px solid #51452c;border-radius:12px;background:linear-gradient(110deg,#2a261a,#111a28)}\n.sheriff5-person-identity{display:flex;align-items:center;gap:12px;min-width:0}\n.sheriff5-person-avatar{width:48px;height:48px;flex:0 0 48px;border:1px solid #78643c;border-radius:50%;object-fit:cover;background:#0c1521}\n.sheriff5-person-info{display:grid;gap:4px;min-width:0}\n.sheriff5-person-info small{color:#e4bd5d;font-size:9px;font-weight:900;letter-spacing:1.1px}\n.sheriff5-person-info strong{color:#fff4d4;font-size:14px;font-weight:950;overflow-wrap:anywhere}\n.sheriff5-person-info span{color:#b6a77d;font-size:10px;direction:ltr;text-align:right}\n.sheriff5-person-status{padding:7px 10px;border:1px solid #5e5236;border-radius:999px;background:#211c10;color:#d9c58f;font-size:10px;font-weight:850;white-space:nowrap}\n.sheriff5-person-status.assigned{border-color:rgba(58,177,123,.4);background:rgba(34,137,89,.12);color:#9be2bd}\n.sheriff5-person-status.unassigned{border-color:rgba(206,158,73,.35);color:#edc779}\n.sheriff5-assignment-body{flex:1;min-height:0;overflow:auto;padding:16px 20px 18px;overscroll-behavior:contain}\n.sheriff5-assignment-body>.panel{margin:0!important;border:0!important;background:transparent!important;box-shadow:none!important}\n.sheriff5-assignment-body>.panel>.panelhead{display:none!important}\n.sheriff5-assignment-body>.panel>.panelbody{padding:0!important;display:grid!important;gap:16px!important}\n.sheriff5-assignment-body .redline-form-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:13px}\n.sheriff5-assignment-body .redline-field{min-width:0;padding:13px;border:1px solid #51452c;border-radius:11px;background:rgba(24,22,15,.84)}\n.sheriff5-assignment-body .redline-field>label,.sheriff5-assignment-body .redline-field>div>label{display:block;margin-bottom:8px;color:#e4d7b3;font-size:11px;font-weight:850}\n.sheriff5-assignment-body .redline-field .redline-control{width:100%;min-height:46px;border:1px solid #665638;border-radius:9px;background:#0b1421;color:#f4f6fa;padding:10px 12px;font:inherit;box-sizing:border-box}\n.sheriff5-assignment-body .redline-field .redline-control:focus{outline:2px solid rgba(215,165,44,.3);border-color:#d7a52c}\n.sheriff5-assignment-body #redlineDeptRoleOptions{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:9px}\n.sheriff5-assignment-body .redline-role-option{display:flex;align-items:center;gap:10px;min-width:0;padding:11px 12px;border:1px solid #51452c;border-radius:9px;background:#1a1b17;color:#f1ead6;font-size:11px;font-weight:750;cursor:pointer}\n.sheriff5-assignment-body .redline-role-option:has(input:checked){border-color:#987526;background:rgba(177,139,41,.16)}\n.sheriff5-assignment-body .redline-role-option input{width:16px;height:16px;flex:0 0 16px;accent-color:#d7a52c}\n.sheriff5-assignment-body .redline-role-option span{min-width:0;overflow-wrap:anywhere}\n.sheriff5-assignment-body .redline-role-option small{display:block;margin-top:4px;color:#d6bd82;font-size:9px}\n.sheriff5-assignment-body .redline-warning{margin-top:9px;padding:9px 11px;border:1px solid rgba(204,151,57,.35);border-radius:8px;background:rgba(167,112,26,.1);color:#e7c27a;font-size:10px}\n.sheriff5-assignment-footer{display:grid;gap:9px;padding:13px 20px 19px;border-top:1px solid #3c3524;background:rgba(10,16,25,.72)}\n.sheriff5-assignment-footer .redline-status{min-height:18px;margin:0;color:#d9c58f;font-size:11px}\n.sheriff5-assignment-footer .redline-status.success{color:#8ee0b6}\n.sheriff5-assignment-footer .redline-status.error{color:#ff9e9e}\n.sheriff5-assignment-footer .redline-actions{display:flex;gap:10px;flex-wrap:wrap}\n.sheriff5-assignment-footer .redline-actions .btn{min-height:44px;padding:10px 15px;border-radius:9px;font-size:11px;font-weight:900}\n.sheriff5-assignment-footer #redlineSaveDept{flex:1 1 240px;border:1px solid #d7a52c;background:linear-gradient(135deg,#c59a33,#72571f);color:#fff;box-shadow:0 7px 18px rgba(145,110,34,.24)}\n.sheriff5-assignment-footer #redlineRemoveDept{flex:1 1 240px;border:1px solid #78643c;background:linear-gradient(135deg,#2d291b,#1c1b17);color:#f0e1b3}\n.sheriff5-assignment-footer .redline-actions .btn:disabled{opacity:.4;cursor:not-allowed}\nbody.sheriff5-assignment-open{overflow:hidden}\n@media(max-width:720px){.sheriff5-assignment-dialog{max-height:96vh;border-radius:13px}.sheriff5-assignment-head{padding:16px}.sheriff5-assignment-title h2{font-size:18px}.sheriff5-person-summary{margin:12px 12px 0;padding:10px}.sheriff5-assignment-body{padding:12px}.sheriff5-assignment-footer{padding:11px 12px 14px}.sheriff5-assignment-body .redline-form-grid{grid-template-columns:1fr}.sheriff5-assignment-body #redlineDeptRoleOptions{grid-template-columns:1fr}.sheriff5-person-avatar{width:42px;height:42px;flex-basis:42px}.sheriff5-person-info strong{font-size:12px}}\n@media(max-width:420px){.sheriff5-person-summary{align-items:flex-start;flex-direction:column}.sheriff5-assignment-footer .redline-actions{display:grid;grid-template-columns:1fr}.sheriff5-assignment-footer .redline-actions .btn{width:100%}}\n/* Sheriff settings use the same catalogue geometry as the approved SWAT settings, in gold. */\n.sheriff4-settings-dialog{width:min(1040px,100%);max-height:min(94vh,1100px)}\n.sheriff4-settings-content{padding:20px;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:15px;align-items:start}\n.sheriff4-settings-note{grid-column:1/-1;display:grid;gap:6px;padding:14px 16px;border:1px solid rgba(215,165,44,.35);border-radius:11px;background:linear-gradient(110deg,rgba(141,109,31,.13),rgba(17,25,37,.85))}\n.sheriff4-settings-note strong{color:#f0d99a;font-size:13px}\n.sheriff4-settings-note span{color:#b6a77d;font-size:11px;line-height:1.7}\n.sheriff4-settings-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px;grid-column:1/-1}\n.sheriff4-settings-section{min-width:0;padding:16px;border:1px solid #594a2c;border-radius:13px;background:linear-gradient(145deg,#211f17,#0d1521);display:grid;gap:13px}\n.sheriff4-settings-section h3{margin:0;color:#f0d99a;font-size:16px;font-weight:950}\n.sheriff4-settings-section p{margin:5px 0 0;color:#a99e80;font-size:10px;line-height:1.75}\n.sheriff4-settings-form{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:8px;align-items:end}\n.sheriff4-settings-form label{display:block;margin-bottom:7px;color:#e4d7b3;font-size:11px;font-weight:850}\n.sheriff4-settings-form input{width:100%;min-height:44px;box-sizing:border-box;border:1px solid #6b5933;border-radius:9px;background:#0a1320;color:#fff;padding:10px 12px;font:inherit}\n.sheriff4-settings-form input:focus{outline:2px solid rgba(215,165,44,.28);border-color:#d7a52c}\n.sheriff4-settings-form button{min-height:41px;padding:9px 13px;border:1px solid #94753b;border-radius:9px;background:linear-gradient(135deg,#87651e,#584315);color:#fff4d8;font-size:11px;font-weight:900;cursor:pointer}\n.sheriff4-catalog-list{display:grid;gap:7px;max-height:270px;overflow:auto;padding:2px 3px 2px 0}\n.sheriff4-catalog-row{display:flex;align-items:center;justify-content:space-between;gap:10px;min-width:0;padding:10px 11px;border:1px solid #51452c;border-radius:9px;background:#101a28;color:#f3ead1;font-size:11px}\n.sheriff4-catalog-row strong{color:#fff3d2;font-size:11px;font-weight:850;overflow-wrap:anywhere}\n.sheriff4-catalog-row small{display:block;color:#a89d81;font-size:9px;margin-top:4px}\n.sheriff4-catalog-row button{border:1px solid rgba(201,74,74,.45);border-radius:7px;background:rgba(173,60,60,.16);color:#ffb0a8;padding:6px 9px;cursor:pointer;flex:0 0 auto}\n.sheriff4-catalog-row button:disabled{opacity:.35;cursor:not-allowed}\n.sheriff4-catalog-empty{padding:17px 12px;border:1px dashed #665638;border-radius:9px;color:#a99e80;text-align:center;font-size:10px;line-height:1.7}\n.sheriff4-settings-status{grid-column:1/-1;min-height:18px;padding:9px 11px;border:1px solid #51452c;border-radius:8px;background:#0e1927;color:#d9c58f;font-size:10px}\n@media(max-width:800px){.sheriff4-settings-grid,.sheriff4-settings-content{grid-template-columns:1fr}.sheriff4-settings-note,.sheriff4-settings-status{grid-column:1}.sheriff4-settings-section{padding:13px}}\n@media(max-width:720px){#page-assignments.redline-sheriff-step4 .sheriff4-stats{grid-template-columns:repeat(2,minmax(0,1fr))}.sheriff5-assignment-dialog{max-height:96vh}.sheriff4-settings-backdrop{padding:8px}.sheriff4-settings-dialog{max-height:96vh;border-radius:12px}.sheriff4-settings-head{padding:14px}.sheriff4-settings-content{padding:12px}.sheriff4-settings-grid{grid-template-columns:1fr}.sheriff4-settings-form{grid-template-columns:1fr}}\n";
document.head.appendChild(style);
var sheriffUnifiedAppointmentStyle=document.createElement("style");
sheriffUnifiedAppointmentStyle.id="redlineSheriffUnifiedAppointmentStyle";
sheriffUnifiedAppointmentStyle.textContent=[
 ".sheriff5-assignment-dialog{width:min(760px,100%);max-height:min(92vh,900px);border:1px solid #735b26;border-radius:16px;background:linear-gradient(145deg,#201b11,#0b1018);box-shadow:0 25px 90px #000b;color:#f4f6fa}",
 ".sheriff5-assignment-dialog:before{height:3px;background:linear-gradient(90deg,transparent,#d7a52c 18%,#f3d678 50%,#d7a52c 82%,transparent)}",
 ".sheriff5-assignment-head{align-items:center;padding:17px 19px;border-bottom:1px solid #493b1d;background:linear-gradient(120deg,#2a2418,#121722)}",
 ".sheriff5-assignment-title{gap:5px}.sheriff5-assignment-kicker,.sheriff5-person-info small{color:#d7a52c}.sheriff5-assignment-title h2{font-size:21px}.sheriff5-assignment-title p{color:#c4b893;font-size:11px}",
 ".sheriff5-assignment-close{width:38px;height:38px;flex-basis:38px;border-color:#735b26;background:#171610;color:#fff1c7}.sheriff5-assignment-close:hover{border-color:#d7a52c;background:#342b17}",
 ".sheriff5-person-summary{margin:12px 18px 0;padding:12px 14px;border-color:#5c4a25;border-radius:11px;background:linear-gradient(110deg,#2a2418,#121720)}.sheriff5-person-avatar{width:44px;height:44px;flex-basis:44px;border-color:#d7a52c}",
 ".sheriff5-person-info strong{font-size:13px}.sheriff5-person-info span{font-size:10px}.sheriff5-person-status{padding:6px 9px;border-color:#735b26;border-radius:999px;background:#2c2518;color:#e4c66d;font-size:9px}.sheriff5-person-status.unassigned{border-color:rgba(215,165,44,.42);background:rgba(215,165,44,.12);color:#f0d58b}.sheriff5-person-status.assigned{border-color:rgba(57,177,122,.42);background:rgba(34,137,89,.13);color:#9be2bd}",
 ".sheriff5-assignment-body{flex:0 1 auto;min-height:0;overflow:auto;padding:12px 18px 0;display:grid;gap:12px}.sheriff5-assignment-body>.panel{margin:0!important;border:0!important;background:transparent!important;box-shadow:none!important}.sheriff5-assignment-body>.panel>.panelhead{display:none!important}.sheriff5-assignment-body>.panel>.panelbody{padding:0!important;display:grid!important;gap:12px!important;border:1px solid #493b1d;border-radius:12px;background:linear-gradient(145deg,#17150f,#10151e)}",
 ".sheriff5-assignment-body .redline-form-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:11px}.sheriff5-assignment-body .redline-field{min-width:0;padding:12px;border:1px solid #5c4a25;border-radius:10px;background:#171610}.sheriff5-assignment-body .redline-field>label,.sheriff5-assignment-body .redline-field>div>label{display:block;margin-bottom:8px;color:#e4d7b3;font-size:10px;font-weight:850}.sheriff5-assignment-body .redline-field .redline-control{width:100%;min-height:43px;box-sizing:border-box;border:1px solid #735b26;border-radius:9px;background:#0c121b;color:#f4f6fa;padding:10px 12px;font:inherit}.sheriff5-assignment-body .redline-field .redline-control:focus{outline:2px solid rgba(215,165,44,.3);border-color:#d7a52c}",
 ".sheriff5-assignment-footer{display:grid;gap:9px;padding:12px 18px 18px;border-top:1px solid #493b1d;background:rgba(10,16,25,.72)}.sheriff5-assignment-footer .redline-status{min-height:18px;margin:0;color:#d9c58f;font-size:11px}.sheriff5-assignment-footer .redline-status:empty{display:none}.sheriff5-assignment-footer .redline-status.success{color:#8ee0b6}.sheriff5-assignment-footer .redline-status.error{color:#ff9e9e}",
 ".sheriff5-assignment-footer .redline-actions{display:grid;grid-template-columns:1fr 1fr;gap:9px}.sheriff5-assignment-footer .redline-actions .btn{min-height:42px;padding:10px 12px;border-radius:9px;font-size:11px;font-weight:900}.sheriff5-assignment-footer #redlineSaveDept{border:1px solid #d7a52c;background:linear-gradient(135deg,#c59a33,#72571f);color:#fff;box-shadow:0 7px 18px rgba(145,110,34,.24)}.sheriff5-assignment-footer #redlineRemoveDept{border:1px solid #735b26;background:linear-gradient(135deg,#2d291b,#1c1b17);color:#f0e1b3}.sheriff5-assignment-footer .redline-actions .btn:disabled{opacity:.4;cursor:not-allowed}body.sheriff5-assignment-open{overflow:hidden}",
 "@media(max-width:720px){.sheriff5-assignment-dialog{max-height:96vh;border-radius:13px}.sheriff5-assignment-head{padding:16px}.sheriff5-assignment-title h2{font-size:18px}.sheriff5-person-summary{margin:12px 12px 0;padding:10px}.sheriff5-assignment-body{padding:12px 12px 0}.sheriff5-assignment-footer{padding:11px 12px 14px}.sheriff5-assignment-body .redline-form-grid{grid-template-columns:1fr}.sheriff5-person-avatar{width:42px;height:42px;flex-basis:42px}.sheriff5-person-info strong{font-size:12px}}@media(max-width:420px){.sheriff5-person-summary{align-items:flex-start;flex-direction:column}.sheriff5-assignment-footer .redline-actions{grid-template-columns:1fr}.sheriff5-assignment-footer .redline-actions .btn{width:100%}}"
].join("\n");
document.head.appendChild(sheriffUnifiedAppointmentStyle);


function ensureModal(){
 if(modal&&modal.isConnected)return;
 modal=document.getElementById("sheriffAssignmentExperienceModal");
 if(!modal){
  modal=document.createElement("div");
  modal.id="sheriffAssignmentExperienceModal";
  modal.className="sheriff5-assignment-modal";
  modal.hidden=true;
  modal.setAttribute("aria-hidden","true");
  modal.innerHTML=
   '<section class="sheriff5-assignment-dialog" role="dialog" aria-modal="true" aria-labelledby="sheriff4AssignmentTitle">'+
    '<header class="sheriff5-assignment-head">'+
      '<div class="sheriff5-assignment-title"><span class="sheriff5-assignment-kicker">SHERIFF • PERSONNEL COMMAND</span><h2 id="sheriff4AssignmentTitle">إدارة تعيين عضو SHERIFF</h2><p>اختر City Rank وBadge / Call Sign الخاصين بالقطاع، ثم احفظ التعيين لإشعار العضو.</p></div>'+
     '<button type="button" class="sheriff5-assignment-close" aria-label="إغلاق نافذة التعيين">✕</button>'+
    '</header>'+
    '<div class="sheriff5-person-summary">'+
     '<div class="sheriff5-person-identity"><img class="sheriff5-person-avatar" id="sheriff4PersonAvatar" alt=""><div class="sheriff5-person-info"><small>PERSONNEL RECORD</small><strong id="sheriff4PersonName">اختر عضوًا من الدليل</strong><span id="sheriff4PersonHandle"></span></div></div>'+
     '<span class="sheriff5-person-status unassigned" id="sheriff4PersonStatus">غير معيّن</span>'+
    '</div>'+
    '<div class="sheriff5-assignment-body" id="sheriff4AssignmentBody"></div>'+
    '<footer class="sheriff5-assignment-footer" id="sheriff4AssignmentFooter"></footer>'+
   '</section>';
  document.body.appendChild(modal);
 }
 modalBody=modal.querySelector("#sheriff4AssignmentBody");
 personName=modal.querySelector("#sheriff4PersonName");
 personHandle=modal.querySelector("#sheriff4PersonHandle");
 personAvatar=modal.querySelector("#sheriff4PersonAvatar");
 personStatus=modal.querySelector("#sheriff4PersonStatus");
 modal.querySelector(".sheriff5-assignment-close").addEventListener("click",closeModal);
 modal.addEventListener("click",function(event){if(event.target===modal)closeModal();});
}
function findSelectedMember(){
 var s=readState(),d=s&&s.data,memberId=String(s&&s.selectedId||"");
 return d&&Array.isArray(d.members)?d.members.find(function(m){return String(m.discord_user_id)===memberId;})||null:null;
}
function updatePerson(){
 var member=findSelectedMember(),assignment=member&&member.departments&&member.departments.sheriff;
 if(personName)personName.textContent=member?(member.display_name||member.username||member.discord_user_id):"اختر عضوًا من الدليل";
 if(personHandle)personHandle.textContent=member?(member.username?"@"+member.username+" • "+member.discord_user_id:member.discord_user_id):"";
 if(personAvatar){
  if(member&&member.avatar_url){personAvatar.src=member.avatar_url;personAvatar.style.display="block";}
  else{personAvatar.removeAttribute("src");personAvatar.style.display="none";}
 }
 if(personStatus){
  var assigned=Boolean(assignment&&assignment.status==="assigned");
  personStatus.textContent=assigned?"مُعيّن في SHERIFF":"غير معيّن";
  personStatus.classList.toggle("assigned",assigned);
  personStatus.classList.toggle("unassigned",!assigned);
 }
}
function currentEditorPanel(){
 var layout=workspace.querySelector(".redline-dept-layout");
 if(!layout)return null;
 var field=layout.querySelector("#redlineDeptMember");
 return field?field.closest(".panel"):null;
}
function moveEditorIntoModal(){
 if(!isSheriff())return;
 ensureModal();
 var layout=workspace.querySelector(".redline-dept-layout");
 var panel=currentEditorPanel();
 if(layout){
  var stats=workspace.querySelector(".sheriff4-stats");
  if(stats&&stats.parentNode!==workspace)workspace.insertBefore(stats,workspace.firstChild);
  else if(stats&&layout.parentNode===workspace&&stats.nextElementSibling!==layout)workspace.insertBefore(stats,layout);
  layout.classList.add("sheriff5-editor-placeholder");
 }
 if(!panel)return;
 if(currentPanel&&currentPanel!==panel){var oldFooter=modal.querySelector("#sheriff4AssignmentFooter");if(oldFooter)oldFooter.innerHTML="";if(currentPanel.parentNode)currentPanel.remove();}
 if(panel.parentNode!==modalBody){
  modalBody.appendChild(panel);
  currentPanel=panel;
 }
 panel.classList.add("sheriff5-editor-panel");
 var head=panel.querySelector(".panelhead");
 if(head)head.style.display="none";
 var memberField=panel.querySelector("#redlineDeptMember");
 if(memberField&&memberField.closest(".redline-field"))memberField.closest(".redline-field").style.display="none";
 var prefix=panel.querySelector("#redlineDeptPrefix");
 if(prefix&&prefix.closest(".redline-field"))prefix.closest(".redline-field").style.display="none";
 var roleField=panel.querySelector("#redlineDeptRoleOptions");
 if(roleField){
  var roleFieldWrap=roleField.closest(".redline-field");
  if(roleFieldWrap){
   roleFieldWrap.classList.add("sheriff5-rank-field");
   var label=roleFieldWrap.querySelector("label");
   if(label)label.textContent="رتب SHERIFF المرتبطة بالتعيين";
  }
 }
 var notes=panel.querySelectorAll(".redline-muted");
 notes.forEach(function(note){if((note.textContent||"").indexOf("التعيين قد يجمع")>=0)note.style.display="none";});
 var status=panel.querySelector("#redlineDeptStatus");
 var actions=panel.querySelector(".redline-actions");
 var footer=modal.querySelector("#sheriff4AssignmentFooter");
 if(status&&status.parentNode!==footer)footer.appendChild(status);
 if(actions){
  var remove=actions.querySelector("#redlineRemoveDept");
  if(remove)remove.textContent="إنهاء تعيين هذا الشخص من قطاع SHERIFF";
  var save=actions.querySelector("#redlineSaveDept");
   if(save)save.textContent="حفظ التعيين وإشعار العضو";
  if(actions.parentNode!==footer)footer.appendChild(actions);
 }
 updatePerson();
}
function openModal(){
 if(!isSheriff())return;
 ensureModal();
 moveEditorIntoModal();
 updatePerson();
 modal.hidden=false;
 modal.setAttribute("aria-hidden","false");
 document.body.classList.add("sheriff5-assignment-open");
 var close=modal.querySelector(".sheriff5-assignment-close");if(close)close.focus();
}
window.openSheriffAssignmentExperienceModal=openModal;
function closeModal(){
 if(!modal)return;
 modal.hidden=true;
 modal.setAttribute("aria-hidden","true");
 document.body.classList.remove("sheriff5-assignment-open");
}
window.closeSheriffAssignmentExperienceModal=closeModal;
function clearOldEditor(){
 closeModal();
 if(currentPanel&&currentPanel.parentNode)currentPanel.remove();
 currentPanel=null;
 if(modalBody)modalBody.innerHTML="";
 var footer=modal&&modal.querySelector("#sheriff4AssignmentFooter");if(footer)footer.innerHTML="";
}
function renderDirectory(){
 if(page.dataset.redlineUnifiedDepartmentWorkspace==="1")return;
 if(!isSheriff())return;
 var data=getData();if(!data||!Array.isArray(data.members))return;
 var tbody=workspace.querySelector("#redlineDeptRows");
 if(!tbody)return;
 var panel=tbody.closest(".panel");if(!panel)return;
 var heading=panel.querySelector(".panelhead h3"),sub=panel.querySelector(".panelhead .sub"),count=panel.querySelector(".panelhead .tag");
 if(heading)heading.textContent="سجل أفراد SHERIFF";
 if(sub)sub.textContent="جميع أعضاء الدليل، مع حالة انتساب كل عضو لقطاع SHERIFF وإمكانية بدء التعيين أو تعديله.";
 if(count)count.textContent=data.members.length+" فرد";
 var search=panel.querySelector("#redlineDeptSearch");
 if(search&&search.closest(".redline-field"))search.closest(".redline-field").remove();
 var table=tbody.closest("table"),thead=table&&table.querySelector("thead");
 if(thead)thead.innerHTML="<tr><th>العضو</th><th>حالة التعيين</th><th>City Rank</th><th>Badge / Call Sign</th><th>الإجراء</th></tr>";
 var cityRanks=data.cityRanksByDepartment&&Array.isArray(data.cityRanksByDepartment.sheriff)?data.cityRanksByDepartment.sheriff:[];
 tbody.innerHTML=data.members.map(function(member){
  var assignment=member.departments&&member.departments.sheriff&&member.departments.sheriff.status==="assigned"?member.departments.sheriff:null;
  var city=assignment&&assignment.city_rank_key?((cityRanks.find(function(rank){return rank.key===assignment.city_rank_key;})||{}).label||"لا شيء"):"—";
  var badge=assignment&&assignment.callsign?assignment.callsign:"—";
  var banned=member.is_banned===true,inactive=member.is_active===false;
  var state=banned?"محظور":inactive?"موقوف":assignment?"مُعيّن":"غير معيّن";
  var stateClass=banned||inactive?"inactive":assignment?"assigned":"unassigned";
  var name=member.display_name||member.username||member.discord_user_id;
  var avatar=member.avatar_url?'<img src="'+esc(member.avatar_url)+'" alt="" loading="lazy">':"";
  var action=banned||inactive?'<button type="button" class="sheriff5-action" disabled>الحساب '+(banned?"محظور":"موقوف")+'</button>':'<button type="button" class="sheriff5-action" data-sheriff-edit="'+esc(member.discord_user_id)+'">'+(assignment?"تعديل التعيين":"بدء التعيين")+'</button>';
  return '<tr><td><div class="sheriff5-member">'+avatar+'<div class="sheriff5-member-info"><strong>'+esc(name)+'</strong><small>'+esc(member.username?"@"+member.username:member.discord_user_id)+'</small></div></div></td><td><span class="sheriff5-state '+stateClass+'">'+state+'</span></td><td>'+esc(city)+'</td><td><span class="sheriff5-badge">'+esc(badge)+'</span></td><td>'+action+'</td></tr>';
 }).join("")||'<tr><td colspan="5" class="sheriff5-muted">لا يوجد أعضاء في الدليل حاليًا.</td></tr>';
}
function ensureStats(){
 if(page.dataset.redlineUnifiedDepartmentWorkspace==="1"){var obsolete=workspace.querySelector(".sheriff4-stats");if(obsolete)obsolete.remove();return;}
 var data=getData()||{},members=Array.isArray(data.members)?data.members:[];
 var roles=data.rolesByDepartment&&Array.isArray(data.rolesByDepartment.sheriff)?data.rolesByDepartment.sheriff:[];
 var assigned=members.filter(function(member){var a=member.departments&&member.departments.sheriff;return a&&a.status==="assigned";}).length;
 var stats=workspace.querySelector(".sheriff4-stats");
 if(!stats){
  stats=document.createElement("div");stats.className="sheriff4-stats";
  stats.innerHTML='<div class="sheriff4-stat"><span>إجمالي أفراد الدليل</span><strong data-sheriff-stat="total">0</strong></div><div class="sheriff4-stat"><span>تعيينات SHERIFF</span><strong data-sheriff-stat="assigned">0</strong></div><div class="sheriff4-stat"><span>بدون تعيين SHERIFF</span><strong data-sheriff-stat="unassigned">0</strong></div><div class="sheriff4-stat"><span>رتب SHERIFF المعروفة</span><strong data-sheriff-stat="roles">0</strong></div>';
 }
 var layout=workspace.querySelector(".redline-dept-layout");
 if(stats.parentNode!==workspace)workspace.insertBefore(stats,workspace.firstChild);
 else if(layout&&stats.nextElementSibling!==layout)workspace.insertBefore(stats,layout);
 var set=function(key,value){var node=stats.querySelector('[data-sheriff-stat="'+key+'"]');if(node)node.textContent=String(value);};
 set("total",members.length);set("assigned",assigned);set("unassigned",Math.max(0,members.length-assigned));set("roles",roles.length);
}
function apply(){
 if(page.dataset.redlineUnifiedDepartmentWorkspace==="1"){
  page.classList.remove("redline-sheriff-experience-step5");
  clearOldEditor();
  var legacyStats=workspace.querySelector(".sheriff4-stats");if(legacyStats)legacyStats.remove();
  return;
 }
 var sheriff=isSheriff();
 page.classList.toggle("redline-sheriff-experience-step5",sheriff);
 if(!sheriff){clearOldEditor();return;}
 ensureStats();
 var oldSummary=page.querySelector(".assignment-summary");
 if(oldSummary)oldSummary.style.setProperty("display","none","important");
 ["legacyAssignmentMarkup","assignmentModal","assignmentBotNotice","assignmentSyncNotice","redlineDepartmentNotice"].forEach(function(id){
  var node=page.querySelector("#"+id);if(node)node.style.setProperty("display","none","important");
 });
 var tabs=page.querySelector("#redlineDepartmentTabs");
 if(tabs)tabs.style.setProperty("display","none","important");
 var layout=workspace.querySelector(".redline-dept-layout");
 var stats=workspace.querySelector(".sheriff4-stats");
 if(stats&&layout&&stats.parentNode===workspace&&stats.nextElementSibling!==layout)workspace.insertBefore(stats,layout);
 if(layout)layout.classList.add("sheriff5-editor-placeholder");
 moveEditorIntoModal();
 renderDirectory();
}
function schedule(){
 if(queued)return;
 queued=true;
 window.requestAnimationFrame(function(){queued=false;apply();});
}
ensureModal();
document.addEventListener("keydown",function(event){if(event.key==="Escape"&&modal&&!modal.hidden)closeModal();});
document.addEventListener("click",function(event){
 var nav=event.target&&event.target.closest?event.target.closest("[data-page]"):null;
 if(nav&&nav.getAttribute("data-page")!=="assignments")closeModal();
 var back=event.target&&event.target.closest?event.target.closest(".rah-back-button"):null;
 if(back)closeModal();
});
if(!workspace.dataset.redlineSheriffDelegatedClick){
  workspace.addEventListener("click",function(event){
   var button=event.target&&event.target.closest?event.target.closest("[data-sheriff-edit]"):null;
   if(!button||!workspace.contains(button)||button.disabled||!isSheriff()||page.dataset.redlineUnifiedDepartmentWorkspace==="1")return;
   var memberId=button.getAttribute("data-sheriff-edit");
   if(!memberId||typeof window.redlineEditMember!=="function")return;
   event.preventDefault();
   event.stopPropagation();
   window.redlineEditMember(memberId);
  },true);
  workspace.dataset.redlineSheriffDelegatedClick="1";
 }
 var originalEdit=window.redlineEditMember;
if(typeof originalEdit==="function"&&!originalEdit.__sheriffExperienceWrapped){
 var wrappedEdit=function(id){
  var sheriff=isSheriff();
  var result=originalEdit.apply(this,arguments);
  if(sheriff&&page.dataset.redlineUnifiedDepartmentWorkspace!=="1"){
   window.requestAnimationFrame(function(){
    window.requestAnimationFrame(function(){moveEditorIntoModal();renderDirectory();openModal();});
   });
  }
  return result;
 };
 wrappedEdit.__sheriffExperienceWrapped=true;
 window.redlineEditMember=wrappedEdit;
}
function selectedRoleIds(){return Array.prototype.map.call(document.querySelectorAll("#redlineDeptRoleOptions input:checked"),function(input){return String(input.value);}).sort();}
function memberBySelectedId(id){
 var d=getData();return d&&Array.isArray(d.members)?d.members.find(function(m){return String(m.discord_user_id)===String(id);})||null:null;
}
window.addEventListener("redline:department-workspace-rendered",schedule);
schedule();
})();
</script>`;

const SWAT_ASSIGNMENT_EXPERIENCE_RUNTIME_PATCH = String.raw`<script id="redlineSwatAssignmentExperienceRuntime">
(function(){
"use strict";
var page=document.getElementById("page-assignments");
if(page&&page.dataset.redlineSwatCoreWorkspaceReady==="1")return;
if(!page||page.dataset.redlineSwatExperienceReady==="1")return;
page.dataset.redlineSwatExperienceReady="1";
var workspace=page.querySelector("#redlineDepartmentWorkspace");
if(!workspace)return;
var modal=null,modalBody=null,personName=null,personHandle=null,personAvatar=null,personStatus=null;
var currentPanel=null,queued=false,framePending=false;
function readState(){return window.redlineDepartmentState||null;}
function getData(){var s=readState();return s&&s.data||null;}
function isSwat(){var s=readState();return Boolean(s&&String(s.department||"")==="swat");}
function esc(value){
 return String(value==null?"":value).replace(/[&<>"']/g,function(ch){
  return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[ch];
 });
}
var style=document.createElement("style");
style.id="redlineSwatAssignmentExperienceStyles";
style.textContent=[
"#page-assignments.redline-swat-step3 .assignment-summary{display:none!important}",
"#page-assignments.redline-swat-experience-step4 #fbiDepartmentSettingsButton{display:none!important}",
"#page-assignments.redline-swat-step3 #legacyAssignmentMarkup,#page-assignments.redline-swat-step3 #assignmentModal,#page-assignments.redline-swat-step3 #assignmentBotNotice,#page-assignments.redline-swat-step3 #assignmentSyncNotice,#page-assignments.redline-swat-step3 #redlineDepartmentNotice{display:none!important}",
"#page-assignments.redline-swat-step3 .redline-dept-layout.swat4-editor-placeholder{display:none!important}",
"#page-assignments.redline-swat-step3 .swat3-stats{margin:0 0 15px!important}",
"#page-assignments.redline-swat-step3 #redlineDepartmentWorkspace>.panel{margin-top:0!important}",
"#page-assignments.redline-swat-step3 #redlineDepartmentWorkspace>.panel .panelhead{padding:16px 18px}",
"#page-assignments.redline-swat-step3 #redlineDepartmentWorkspace>.panel .panelhead h3{font-size:16px;font-weight:900;letter-spacing:.1px}",
"#page-assignments.redline-swat-step3 #redlineDepartmentWorkspace>.panel .panelhead .sub{font-size:11px;line-height:1.7}",
"#page-assignments.redline-swat-step3 #redlineDepartmentWorkspace>.panel .panelbody{padding:14px 16px}",
"#page-assignments.redline-swat-step3 #redlineDepartmentWorkspace .redline-table-wrap{overflow-x:auto;border:1px solid #28374a;border-radius:12px;background:#0d1521}",
"#page-assignments.redline-swat-step3 #redlineDepartmentWorkspace .redline-table{width:100%;min-width:690px;border-collapse:separate;border-spacing:0}",
"#page-assignments.redline-swat-step3 #redlineDepartmentWorkspace .redline-table thead th{padding:14px 13px;background:linear-gradient(180deg,#1b2a3e,#152235);color:#c6d0df;font-size:11px;font-weight:850;white-space:nowrap;border-bottom:1px solid #35465e}",
"#page-assignments.redline-swat-step3 #redlineDepartmentWorkspace .redline-table tbody tr{background:#101a29;transition:background .15s ease}",
"#page-assignments.redline-swat-step3 #redlineDepartmentWorkspace .redline-table tbody tr:nth-child(even){background:#141f30}",
"#page-assignments.redline-swat-step3 #redlineDepartmentWorkspace .redline-table tbody tr:hover{background:#1a293d}",
"#page-assignments.redline-swat-step3 #redlineDepartmentWorkspace .redline-table tbody td{padding:12px 13px;border-bottom:1px solid #27364a;color:#e9edf4;font-size:12px;vertical-align:middle}",
"#page-assignments.redline-swat-step3 #redlineDepartmentWorkspace .redline-table tbody tr:last-child td{border-bottom:0}",
"#page-assignments .swat4-member{display:flex;align-items:center;gap:11px;min-width:190px}",
"#page-assignments .swat4-member img{width:39px;height:39px;flex:0 0 39px;border-radius:50%;object-fit:cover;border:1px solid #45556d;background:#111b2a}",
"#page-assignments .swat4-member-info{display:grid;gap:4px;min-width:0}",
"#page-assignments .swat4-member-info strong{color:#f5f7fb;font-size:12px;font-weight:900;overflow-wrap:anywhere}",
"#page-assignments .swat4-member-info small{color:#8e9cb0;font-size:10px;direction:ltr;text-align:right}",
"#page-assignments .swat4-state{display:inline-flex;align-items:center;gap:6px;padding:6px 10px;border:1px solid #3b4a5d;border-radius:999px;background:#172235;color:#b8c7d9;font-size:10px;font-weight:850;white-space:nowrap}",
"#page-assignments .swat4-state:before{content:'';width:6px;height:6px;border-radius:50%;background:#8f9caf}",
"#page-assignments .swat4-state.assigned{border-color:rgba(57,177,122,.42);background:rgba(34,137,89,.13);color:#9be2bd}",
"#page-assignments .swat4-state.assigned:before{background:#50d392;box-shadow:0 0 9px #50d392}",
"#page-assignments .swat4-state.unassigned{border-color:rgba(206,158,73,.35);background:rgba(206,158,73,.1);color:#edc779}",
"#page-assignments .swat4-state.unassigned:before{background:#e8b956}",
"#page-assignments .swat4-state.inactive{border-color:rgba(215,80,80,.4);background:rgba(175,48,48,.12);color:#ffaaaa}",
"#page-assignments .swat4-state.inactive:before{background:#f16b6b}",
"#page-assignments .swat4-callsign{display:inline-flex;min-width:65px;justify-content:center;padding:7px 10px;border:1px solid #34455d;border-radius:8px;background:#0c1522;color:#f1c36f;font:800 11px/1.2 ui-monospace,Consolas,monospace;direction:ltr}",
"#page-assignments .swat4-muted{color:#8794a7;font-size:11px}",
"#page-assignments .swat4-action{min-width:120px;padding:9px 13px;border:1px solid #ba3443;border-radius:9px;background:linear-gradient(135deg,#a52c3b,#651b27);color:#fff;font-size:11px;font-weight:900;cursor:pointer;box-shadow:0 5px 14px rgba(114,21,34,.2);transition:filter .15s ease,transform .15s ease}",
"#page-assignments .swat4-action:hover{filter:brightness(1.16);transform:translateY(-1px)}",
"#page-assignments .swat4-action:disabled{opacity:.45;cursor:not-allowed;transform:none}",
".swat4-assignment-modal{position:fixed;inset:0;z-index:14000;display:flex;align-items:center;justify-content:center;padding:clamp(10px,2.5vw,28px);background:rgba(2,5,10,.84);backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px)}",
".swat4-assignment-modal[hidden]{display:none!important}",
".swat4-assignment-dialog{position:relative;display:flex;flex-direction:column;width:min(900px,100%);max-height:min(94vh,1050px);overflow:hidden;border:1px solid #4a3541;border-radius:18px;background:linear-gradient(145deg,#151e2d 0%,#0d131e 58%,#111720 100%);box-shadow:0 30px 110px #000d,0 0 0 1px rgba(220,45,61,.08);color:#f4f6fa}",
".swat4-assignment-dialog:before{content:'';position:absolute;top:0;left:0;right:0;height:3px;background:linear-gradient(90deg,transparent,#d92735 18%,#ed5964 50%,#d92735 82%,transparent)}",
".swat4-assignment-head{display:flex;align-items:flex-start;justify-content:space-between;gap:16px;padding:22px 24px 17px;border-bottom:1px solid #283648;background:linear-gradient(110deg,rgba(34,45,63,.86),rgba(17,24,36,.95))}",
".swat4-assignment-title{display:grid;gap:6px;min-width:0}",
".swat4-assignment-kicker{color:#e85a66;font-size:10px;font-weight:950;letter-spacing:1.8px}",
".swat4-assignment-title h2{margin:0;color:#fff;font-size:22px;font-weight:950;letter-spacing:.1px}",
".swat4-assignment-title p{margin:0;color:#9eacbf;font-size:11px;line-height:1.7}",
".swat4-assignment-close{width:39px;height:39px;flex:0 0 39px;border:1px solid #46536a;border-radius:10px;background:#121b29;color:#e8edf5;font-size:19px;cursor:pointer;transition:background .15s,border-color .15s}",
".swat4-assignment-close:hover{border-color:#d84a57;background:#2a1c27}",
".swat4-person-summary{display:flex;align-items:center;justify-content:space-between;gap:14px;margin:17px 20px 0;padding:13px 15px;border:1px solid #34445a;border-radius:12px;background:linear-gradient(110deg,#192638,#111a28)}",
".swat4-person-identity{display:flex;align-items:center;gap:12px;min-width:0}",
".swat4-person-avatar{width:48px;height:48px;flex:0 0 48px;border:1px solid #526078;border-radius:50%;object-fit:cover;background:#0c1521}",
".swat4-person-info{display:grid;gap:4px;min-width:0}",
".swat4-person-info small{color:#e45c69;font-size:9px;font-weight:900;letter-spacing:1.1px}",
".swat4-person-info strong{color:#f4f7fb;font-size:14px;font-weight:950;overflow-wrap:anywhere}",
".swat4-person-info span{color:#91a1b6;font-size:10px;direction:ltr;text-align:right}",
".swat4-person-status{padding:7px 10px;border:1px solid #3c4a5e;border-radius:999px;background:#111b2a;color:#bdc9d8;font-size:10px;font-weight:850;white-space:nowrap}",
".swat4-person-status.assigned{border-color:rgba(58,177,123,.4);background:rgba(34,137,89,.12);color:#9be2bd}",
".swat4-person-status.unassigned{border-color:rgba(206,158,73,.35);color:#edc779}",
".swat4-assignment-body{flex:1;min-height:0;overflow:auto;padding:16px 20px 18px;overscroll-behavior:contain}",
".swat4-assignment-body>.panel{margin:0!important;border:0!important;background:transparent!important;box-shadow:none!important}",
".swat4-assignment-body>.panel>.panelhead{display:none!important}",
".swat4-assignment-body>.panel>.panelbody{padding:0!important;display:grid!important;gap:16px!important}",
".swat4-assignment-body .redline-form-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:13px}",
".swat4-assignment-body .redline-field{min-width:0;padding:13px;border:1px solid #304158;border-radius:11px;background:rgba(14,23,36,.84)}",
".swat4-assignment-body .redline-field>label,.swat4-assignment-body .redline-field>div>label{display:block;margin-bottom:8px;color:#c9d5e5;font-size:11px;font-weight:850}",
".swat4-assignment-body .redline-field .redline-control{width:100%;min-height:46px;border:1px solid #3b506b;border-radius:9px;background:#0b1421;color:#f4f6fa;padding:10px 12px;font:inherit;box-sizing:border-box}",
".swat4-assignment-body .redline-field .redline-control:focus{outline:2px solid rgba(217,39,53,.3);border-color:#d74653}",
".swat4-assignment-body #redlineDeptRoleOptions{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:9px}",
".swat4-assignment-body .redline-role-option{display:flex;align-items:center;gap:10px;min-width:0;padding:11px 12px;border:1px solid #34465e;border-radius:9px;background:#121d2b;color:#eaf0f7;font-size:11px;font-weight:750;cursor:pointer;transition:border-color .15s,background .15s}",
".swat4-assignment-body .redline-role-option:has(input:checked){border-color:#a93845;background:rgba(150,37,52,.16)}",
".swat4-assignment-body .redline-role-option input{width:16px;height:16px;flex:0 0 16px;accent-color:#d92735}",
".swat4-assignment-body .redline-role-option span{min-width:0;overflow-wrap:anywhere}",
".swat4-assignment-body .redline-role-option small{display:block;margin-top:4px;color:#d19a72;font-size:9px}",
".swat4-assignment-body .redline-warning{margin-top:9px;padding:9px 11px;border:1px solid rgba(204,151,57,.35);border-radius:8px;background:rgba(167,112,26,.1);color:#e7c27a;font-size:10px}",
".swat4-assignment-footer{display:grid;gap:9px;padding:13px 20px 19px;border-top:1px solid #29384b;background:rgba(10,16,25,.72)}",
".swat4-assignment-footer .redline-status{min-height:18px;margin:0;color:#aebdd0;font-size:11px}",
".swat4-assignment-footer .redline-status.success{color:#8ee0b6}",
".swat4-assignment-footer .redline-status.error{color:#ff9e9e}",
".swat4-assignment-footer .redline-actions{display:flex;gap:10px;flex-wrap:wrap}",
".swat4-assignment-footer .redline-actions .btn{min-height:44px;padding:10px 15px;border-radius:9px;font-size:11px;font-weight:900}",
".swat4-assignment-footer #redlineSaveDept{flex:1 1 240px;border:1px solid #e04a58;background:linear-gradient(135deg,#d93445,#862332);color:#fff;box-shadow:0 7px 18px rgba(143,30,44,.24)}",
".swat4-assignment-footer #redlineRemoveDept{flex:1 1 240px;border:1px solid #76505a;background:linear-gradient(135deg,#35212a,#1e1a24);color:#f0c7cb}",
".swat4-assignment-footer .redline-actions .btn:disabled{opacity:.4;cursor:not-allowed}",
"body.swat4-assignment-open{overflow:hidden}",
"@media(max-width:720px){.swat4-assignment-dialog{max-height:96vh;border-radius:13px}.swat4-assignment-head{padding:16px}.swat4-assignment-title h2{font-size:18px}.swat4-person-summary{margin:12px 12px 0;padding:10px}.swat4-assignment-body{padding:12px}.swat4-assignment-footer{padding:11px 12px 14px}.swat4-assignment-body .redline-form-grid{grid-template-columns:1fr}.swat4-assignment-body #redlineDeptRoleOptions{grid-template-columns:1fr}.swat4-person-avatar{width:42px;height:42px;flex-basis:42px}.swat4-person-info strong{font-size:12px}}",
"@media(max-width:420px){.swat4-person-summary{align-items:flex-start;flex-direction:column}.swat4-assignment-footer .redline-actions{display:grid;grid-template-columns:1fr}.swat4-assignment-footer .redline-actions .btn{width:100%}}"
].join("\n");
document.head.appendChild(style);

function ensureModal(){
 if(modal&&modal.isConnected)return;
 modal=document.getElementById("swatAssignmentExperienceModal");
 if(!modal){
  modal=document.createElement("div");
  modal.id="swatAssignmentExperienceModal";
  modal.className="swat4-assignment-modal";
  modal.hidden=true;
  modal.setAttribute("aria-hidden","true");
  modal.innerHTML=
   '<section class="swat4-assignment-dialog" role="dialog" aria-modal="true" aria-labelledby="swat4AssignmentTitle">'+
    '<header class="swat4-assignment-head">'+
     '<div class="swat4-assignment-title"><span class="swat4-assignment-kicker">S.W.A.T • PERSONNEL COMMAND</span><h2 id="swat4AssignmentTitle">إدارة تعيين عضو S.W.A.T</h2><p>حدد City Rank وكود النداء ورتبة القطاع، ثم احفظ التعيين لمزامنته مع Discord.</p></div>'+
     '<button type="button" class="swat4-assignment-close" aria-label="إغلاق نافذة التعيين">✕</button>'+
    '</header>'+
    '<div class="swat4-person-summary">'+
     '<div class="swat4-person-identity"><img class="swat4-person-avatar" id="swat4PersonAvatar" alt=""><div class="swat4-person-info"><small>PERSONNEL RECORD</small><strong id="swat4PersonName">اختر عضوًا من الدليل</strong><span id="swat4PersonHandle"></span></div></div>'+
     '<span class="swat4-person-status unassigned" id="swat4PersonStatus">غير معيّن</span>'+
    '</div>'+
    '<div class="swat4-assignment-body" id="swat4AssignmentBody"></div>'+
    '<footer class="swat4-assignment-footer" id="swat4AssignmentFooter"></footer>'+
   '</section>';
  document.body.appendChild(modal);
 }
 modalBody=modal.querySelector("#swat4AssignmentBody");
 personName=modal.querySelector("#swat4PersonName");
 personHandle=modal.querySelector("#swat4PersonHandle");
 personAvatar=modal.querySelector("#swat4PersonAvatar");
 personStatus=modal.querySelector("#swat4PersonStatus");
 modal.querySelector(".swat4-assignment-close").addEventListener("click",closeModal);
 modal.addEventListener("click",function(event){if(event.target===modal)closeModal();});
}
function findSelectedMember(){
 var s=readState(),d=s&&s.data,memberId=String(s&&s.selectedId||"");
 return d&&Array.isArray(d.members)?d.members.find(function(m){return String(m.discord_user_id)===memberId;})||null:null;
}
function updatePerson(){
 var member=findSelectedMember(),assignment=member&&member.departments&&member.departments.swat;
 if(personName)personName.textContent=member?(member.display_name||member.username||member.discord_user_id):"اختر عضوًا من الدليل";
 if(personHandle)personHandle.textContent=member?(member.username?"@"+member.username+" • "+member.discord_user_id:member.discord_user_id):"";
 if(personAvatar){
  if(member&&member.avatar_url){personAvatar.src=member.avatar_url;personAvatar.style.display="block";}
  else{personAvatar.removeAttribute("src");personAvatar.style.display="none";}
 }
 if(personStatus){
  var assigned=Boolean(assignment&&assignment.status==="assigned");
  personStatus.textContent=assigned?"مُعيّن في S.W.A.T":"غير معيّن";
  personStatus.classList.toggle("assigned",assigned);
  personStatus.classList.toggle("unassigned",!assigned);
 }
}
function currentEditorPanel(){
 var layout=workspace.querySelector(".redline-dept-layout");
 if(!layout)return null;
 var field=layout.querySelector("#redlineDeptMember");
 return field?field.closest(".panel"):null;
}
function moveEditorIntoModal(){
 if(!isSwat())return;
 ensureModal();
 var layout=workspace.querySelector(".redline-dept-layout");
 var panel=currentEditorPanel();
 if(layout){
  var stats=workspace.querySelector(".swat3-stats");
  if(stats&&stats.parentNode!==workspace)workspace.insertBefore(stats,workspace.firstChild);
  else if(stats&&layout.parentNode===workspace&&stats.nextElementSibling!==layout)workspace.insertBefore(stats,layout);
  layout.classList.add("swat4-editor-placeholder");
 }
 if(!panel)return;
 if(currentPanel&&currentPanel!==panel){var oldFooter=modal.querySelector("#swat4AssignmentFooter");if(oldFooter)oldFooter.innerHTML="";if(currentPanel.parentNode)currentPanel.remove();}
 if(panel.parentNode!==modalBody){
  modalBody.appendChild(panel);
  currentPanel=panel;
 }
 panel.classList.add("swat4-editor-panel");
 var head=panel.querySelector(".panelhead");
 if(head)head.style.display="none";
 var memberField=panel.querySelector("#redlineDeptMember");
 if(memberField&&memberField.closest(".redline-field"))memberField.closest(".redline-field").style.display="none";
 var prefix=panel.querySelector("#redlineDeptPrefix");
 if(prefix&&prefix.closest(".redline-field"))prefix.closest(".redline-field").style.display="none";
 var roleField=panel.querySelector("#redlineDeptRoleOptions");
 if(roleField){
  var roleFieldWrap=roleField.closest(".redline-field");
  if(roleFieldWrap){
   roleFieldWrap.classList.add("swat4-rank-field");
   var label=roleFieldWrap.querySelector("label");
   if(label)label.textContent="رتب S.W.A.T المرتبطة بالتعيين";
  }
 }
 var notes=panel.querySelectorAll(".redline-muted");
 notes.forEach(function(note){if((note.textContent||"").indexOf("التعيين قد يجمع")>=0)note.style.display="none";});
 var status=panel.querySelector("#redlineDeptStatus");
 var actions=panel.querySelector(".redline-actions");
 var footer=modal.querySelector("#swat4AssignmentFooter");
 if(status&&status.parentNode!==footer)footer.appendChild(status);
 if(actions){
  var remove=actions.querySelector("#redlineRemoveDept");
  if(remove)remove.textContent="إنهاء تعيين هذا الشخص من قطاع S.W.A.T";
  var save=actions.querySelector("#redlineSaveDept");
   if(save)save.textContent="حفظ التعيين وإشعار العضو";
  if(actions.parentNode!==footer)footer.appendChild(actions);
 }
 updatePerson();
}
function openModal(){
 if(!isSwat())return;
 ensureModal();
 moveEditorIntoModal();
 updatePerson();
 modal.hidden=false;
 modal.setAttribute("aria-hidden","false");
 document.body.classList.add("swat4-assignment-open");
 var close=modal.querySelector(".swat4-assignment-close");if(close)close.focus();
}
function closeModal(){
 if(!modal)return;
 modal.hidden=true;
 modal.setAttribute("aria-hidden","true");
 document.body.classList.remove("swat4-assignment-open");
}
window.closeSwatAssignmentExperienceModal=closeModal;
function clearOldEditor(){
 closeModal();
 if(currentPanel&&currentPanel.parentNode)currentPanel.remove();
 currentPanel=null;
 if(modalBody)modalBody.innerHTML="";
 var footer=modal&&modal.querySelector("#swat4AssignmentFooter");if(footer)footer.innerHTML="";
}
function renderDirectory(){
 if(!isSwat())return;
 var data=getData();if(!data||!Array.isArray(data.members))return;
 var tbody=workspace.querySelector("#redlineDeptRows");
 if(!tbody)return;
 var panel=tbody.closest(".panel");if(!panel)return;
 var heading=panel.querySelector(".panelhead h3"),sub=panel.querySelector(".panelhead .sub"),count=panel.querySelector(".panelhead .tag");
 if(heading)heading.textContent="سجل أفراد S.W.A.T";
 if(sub)sub.textContent="جميع أعضاء الدليل، مع حالة انتساب كل عضو للقطاع وإمكانية بدء التعيين أو تعديله.";
 if(count)count.textContent=data.members.length+" فرد";
 var search=panel.querySelector("#redlineDeptSearch");
 if(search&&search.closest(".redline-field"))search.closest(".redline-field").remove();
 var table=tbody.closest("table"),thead=table&&table.querySelector("thead");
 if(thead)thead.innerHTML="<tr><th>العضو</th><th>حالة التعيين</th><th>City Rank</th><th>Call Sign</th><th>الإجراء</th></tr>";
 var cityRanks=data.cityRanksByDepartment&&Array.isArray(data.cityRanksByDepartment.swat)?data.cityRanksByDepartment.swat:[];
 tbody.innerHTML=data.members.map(function(member){
  var assignment=member.departments&&member.departments.swat&&member.departments.swat.status==="assigned"?member.departments.swat:null;
  var city=assignment&&assignment.city_rank_key?((cityRanks.find(function(rank){return rank.key===assignment.city_rank_key;})||{}).label||"لا شيء"):"—";
  var callsign=assignment&&assignment.callsign?assignment.callsign:"—";
  var banned=member.is_banned===true,inactive=member.is_active===false;
  var state=banned?"محظور":inactive?"موقوف":assignment?"مُعيّن":"غير معيّن";
  var stateClass=banned||inactive?"inactive":assignment?"assigned":"unassigned";
  var name=member.display_name||member.username||member.discord_user_id;
  var avatar=member.avatar_url?'<img src="'+esc(member.avatar_url)+'" alt="" loading="lazy">':"";
  var action=banned||inactive?'<button type="button" class="swat4-action" disabled>الحساب '+(banned?"محظور":"موقوف")+'</button>':'<button type="button" class="swat4-action" data-swat-edit="'+esc(member.discord_user_id)+'">'+(assignment?"تعديل التعيين":"بدء التعيين")+'</button>';
  return '<tr><td><div class="swat4-member">'+avatar+'<div class="swat4-member-info"><strong>'+esc(name)+'</strong><small>'+esc(member.username?"@"+member.username:member.discord_user_id)+'</small></div></div></td><td><span class="swat4-state '+stateClass+'">'+state+'</span></td><td>'+esc(city)+'</td><td><span class="swat4-callsign">'+esc(callsign)+'</span></td><td>'+action+'</td></tr>';
 }).join("")||'<tr><td colspan="5" class="swat4-muted">لا يوجد أعضاء في الدليل حاليًا.</td></tr>';
}
function apply(){
 var s=readState(),swat=Boolean(s&&String(s.department||"")==="swat");
 page.classList.toggle("redline-swat-experience-step4",swat);
 if(!swat){clearOldEditor();return;}
 var oldSummary=page.querySelector(".assignment-summary");
 if(oldSummary)oldSummary.style.setProperty("display","none","important");
 ["legacyAssignmentMarkup","assignmentModal","assignmentBotNotice","assignmentSyncNotice","redlineDepartmentNotice"].forEach(function(id){
  var node=page.querySelector("#"+id);
  if(node)node.style.setProperty("display","none","important");
 });
 var tabs=page.querySelector("#redlineDepartmentTabs");if(tabs)tabs.style.setProperty("display","none","important");
 var layout=workspace.querySelector(".redline-dept-layout");
 var stats=workspace.querySelector(".swat3-stats");
 if(stats&&layout&&stats.parentNode!==workspace)workspace.insertBefore(stats,workspace.firstChild);
 else if(stats&&layout&&stats.nextElementSibling!==layout)workspace.insertBefore(stats,layout);
 if(layout)layout.classList.add("swat4-editor-placeholder");
 moveEditorIntoModal();
 renderDirectory();
}
function schedule(){
 if(queued)return;
 queued=true;
 window.requestAnimationFrame(function(){queued=false;apply();});
}
ensureModal();
document.addEventListener("keydown",function(event){if(event.key==="Escape"&&modal&&!modal.hidden)closeModal();});
document.addEventListener("click",function(event){
 var nav=event.target&&event.target.closest?event.target.closest("[data-page]"):null;
 if(nav&&nav.getAttribute("data-page")!=="assignments")closeModal();
 var back=event.target&&event.target.closest?event.target.closest(".rah-back-button"):null;
 if(back)closeModal();
});
var originalEdit=window.redlineEditMember;
if(typeof originalEdit==="function"&&!originalEdit.__swatExperienceWrapped){
 var wrappedEdit=function(id){
  var swat=isSwat();
  var result=originalEdit.apply(this,arguments);
  if(swat){
   window.requestAnimationFrame(function(){
    window.requestAnimationFrame(function(){moveEditorIntoModal();renderDirectory();openModal();});
   });
  }
  return result;
 };
 wrappedEdit.__swatExperienceWrapped=true;
 window.redlineEditMember=wrappedEdit;
}
function selectedRoleIds(){return Array.prototype.map.call(document.querySelectorAll("#redlineDeptRoleOptions input:checked"),function(input){return String(input.value);}).sort();}
function memberBySelectedId(id){
 var d=getData();return d&&Array.isArray(d.members)?d.members.find(function(m){return String(m.discord_user_id)===String(id);})||null:null;
}
function syncDepartmentSettingsButtons(){
 var state=window.redlineDepartmentState||null;
 var department=String(state&&state.department||"");
 var selectors={swat:"#swatDepartmentSettingsButton,.swat3-settings-trigger",sheriff:"#sheriffDepartmentSettingsButton",fbi:"#fbiDepartmentSettingsButton"};
 Object.keys(selectors).forEach(function(key){
  document.querySelectorAll(selectors[key]).forEach(function(button){
   var visible=department===key;
   button.hidden=!visible;
   button.setAttribute("aria-hidden",visible?"false":"true");
   button.style.setProperty("display",visible?"inline-flex":"none","important");
  });
 });
}
var settingsVisibilityStyle=document.createElement("style");
settingsVisibilityStyle.id="redlineDepartmentSettingsVisibilityStyles";
settingsVisibilityStyle.textContent="#page-assignments .redline-dept-layout.sheriff5-editor-placeholder,#page-assignments .redline-dept-layout.fbi6-editor-placeholder{display:none!important}";
document.head.appendChild(settingsVisibilityStyle);
window.addEventListener("redline:department-workspace-rendered",syncDepartmentSettingsButtons);
window.redlineSyncDepartmentSettingsButtons=syncDepartmentSettingsButtons;
syncDepartmentSettingsButtons();
window.setTimeout(syncDepartmentSettingsButtons,0);
window.addEventListener("redline:department-workspace-rendered",schedule);
schedule();
})();
</script>`;
const FBI_DEPARTMENT_RUNTIME_PATCH = String.raw`<script id="redlineFbiDepartmentRuntime">
(function(){
"use strict";
var page=document.getElementById("page-assignments");
if(!page||page.dataset.redlineFbiStep5Ready==="1")return;
page.dataset.redlineFbiStep5Ready="1";
var workspace=page.querySelector("#redlineDepartmentWorkspace"),header=page.querySelector(".sectionhead");
if(!workspace)return;
var title=header&&header.querySelector("h2"),subtitle=header&&header.querySelector(".sub");
var originalTitle=title?title.textContent:"التعيينات والنداءات",originalSubtitle=subtitle?subtitle.textContent:"";
var current="swat",queued=false;
function app(){try{if(typeof state!=="undefined"&&state)return state;}catch(e){}return window.redlineDepartmentState||null;}
function data(){var s=app();return s&&s.data||null;}
function active(){var s=app();return String(s&&s.department||current)==="fbi";}
function esc(v){return String(v==null?"":v).replace(/[&<>"']/g,function(c){return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c];});}
function listRanks(d){return d&&d.cityRanksByDepartment&&Array.isArray(d.cityRanksByDepartment.fbi)?d.cityRanksByDepartment.fbi:[];}
function listCalls(d){return d&&d.callsignsByDepartment&&Array.isArray(d.callsignsByDepartment.fbi)?d.callsignsByDepartment.fbi:[];}
function listRoles(d){return d&&d.rolesByDepartment&&Array.isArray(d.rolesByDepartment.fbi)?d.rolesByDepartment.fbi:[];}
function assignment(m){var a=m&&m.departments&&m.departments.fbi;return a&&a.status==="assigned"?a:null;}
var css=document.createElement("style");
css.id="redlineFbiStep5Css";
css.textContent=[
"#page-assignments.redline-fbi-step5 .redline-dept-layout{grid-template-columns:minmax(0,1fr)!important}",
"#page-assignments.redline-fbi-step5 .redline-dept-layout>.panel:nth-child(2){display:none!important}",
"#page-assignments.redline-fbi-step5 .assignment-summary,#page-assignments.redline-fbi-step5 #legacyAssignmentMarkup,#page-assignments.redline-fbi-step5 #assignmentBotNotice,#page-assignments.redline-fbi-step5 #assignmentSyncNotice,#page-assignments.redline-fbi-step5 #openRedlineCardManagerButton,#page-assignments.redline-fbi-step5 #swatDepartmentSettingsButton,#page-assignments.redline-fbi-step5 .sheriff4-settings-trigger,#page-assignments.redline-fbi-step5 #assignmentRoleCards,#page-assignments.redline-fbi-step5 #redlineDepartmentTabs{display:none!important}",
"#page-assignments.redline-fbi-step5 .redline-dept-layout>.panel{width:100%;min-width:0}",
"#page-assignments.redline-fbi-step5 .redline-control{border-color:#395778;background:#101a28;color:#f4f7fc}",
"#page-assignments #redlineFbiStats{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px;margin:0 0 14px}",
"#page-assignments .fbi5-stat{padding:13px 15px;border:1px solid #304966;border-radius:11px;background:linear-gradient(145deg,#172b43,#101722);display:grid;gap:6px}",
"#page-assignments .fbi5-stat span{font-size:11px;color:#a9c5e5}#page-assignments .fbi5-stat strong{font-size:23px;color:#eff6ff}",
"#page-assignments .fbi5-member{display:flex;align-items:center;gap:9px;min-width:170px}#page-assignments .fbi5-member img{width:34px;height:34px;object-fit:cover;border-radius:50%;border:1px solid #43678d}#page-assignments .fbi5-member span{display:grid;gap:3px}#page-assignments .fbi5-member small{font-size:10px;color:#91a9c7;direction:ltr}",
"#page-assignments .fbi5-state{display:inline-block;padding:5px 8px;border-radius:20px;font-size:10px;background:#1b3049;color:#c9e0fb}#page-assignments .fbi5-state.assigned{background:#123528;color:#a6e5c1}#page-assignments .fbi5-state.inactive{background:#411d22;color:#ffb2b2}",
"#page-assignments .fbi5-action{border:1px solid #426b97;background:#1c3959;color:#edf6ff;border-radius:7px;padding:7px 10px;font-weight:800;cursor:pointer}",
".fbi5-modal{position:fixed;inset:0;z-index:13020;background:#020711dc;display:flex;align-items:center;justify-content:center;padding:14px}.fbi5-modal[hidden]{display:none!important}.fbi5-dialog{width:min(920px,100%);max-height:94vh;overflow:auto;border:1px solid #3c6088;border-radius:14px;background:#101a28;color:#edf4fd;box-shadow:0 22px 70px #000c}.fbi5-head{display:flex;justify-content:space-between;align-items:center;padding:17px 20px;border-bottom:1px solid #304760;background:#172a40}.fbi5-head h3{margin:5px 0;font-size:19px}.fbi5-head p{margin:0;color:#9fb7d3;font-size:11px}.fbi5-close{width:36px;height:36px;border:1px solid #426184;border-radius:8px;background:#142033;color:#fff;font-size:17px;cursor:pointer}.fbi5-content{padding:16px;display:grid;gap:13px}.fbi5-note{padding:11px 13px;border:1px solid #35577d;border-radius:9px;background:#14243a;color:#aecaeb;font-size:11px;line-height:1.7}.fbi5-grid{display:grid;grid-template-columns:1fr 1fr;gap:12px}.fbi5-section{padding:13px;border:1px solid #304760;border-radius:10px;background:#121e2d;display:grid;gap:10px;min-width:0}.fbi5-section h4{margin:0;color:#c9e2ff;font-size:13px}.fbi5-section p{margin:0;color:#91a9c7;font-size:10px;line-height:1.7}.fbi5-form{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:7px;align-items:end}.fbi5-form label{display:block;margin-bottom:5px;font-size:10px;color:#bdd0e6}.fbi5-form input{width:100%;min-height:39px;padding:8px 10px;border:1px solid #3a5573;border-radius:7px;background:#0b1420;color:#fff;box-sizing:border-box}.fbi5-form button,.fbi5-row button{min-height:39px;padding:7px 10px;border:1px solid #426f9f;border-radius:7px;background:#1b3b5d;color:#edf6ff;font-weight:800;cursor:pointer}.fbi5-form button:disabled,.fbi5-row button:disabled{opacity:.4;cursor:not-allowed}.fbi5-list{display:grid;gap:6px;max-height:210px;overflow:auto}.fbi5-row{display:flex;justify-content:space-between;align-items:center;gap:9px;padding:8px 9px;border:1px solid #2b4058;border-radius:7px;background:#101a27;font-size:11px}.fbi5-row small{display:block;color:#91a9c7;font-size:9px;margin-top:3px}.fbi5-row button{min-height:30px;padding:5px 8px;background:#2b2025;border-color:#74404a;color:#ffc2c2}.fbi5-empty{padding:11px;border:1px dashed #3a5878;border-radius:8px;text-align:center;color:#91a9c7;font-size:10px}.fbi5-status{min-height:16px;color:#bdd5f2;font-size:11px}",
"@media(max-width:720px){#page-assignments #redlineFbiStats{grid-template-columns:repeat(2,minmax(0,1fr))}.fbi5-grid{grid-template-columns:1fr}.fbi5-form{grid-template-columns:1fr}.fbi5-head{padding:12px}.fbi5-content{padding:10px}}"
].join("\n");
document.head.appendChild(css);
var stats=page.querySelector("#redlineFbiStats");
 if(!stats){stats=document.createElement("div");stats.id="redlineFbiStats";stats.innerHTML='<div class="fbi5-stat"><span>إجمالي أفراد الدليل</span><strong data-fbi-stat="total">0</strong></div><div class="fbi5-stat"><span>تعيينات FBI</span><strong data-fbi-stat="assigned">0</strong></div><div class="fbi5-stat"><span>بدون تعيين FBI</span><strong data-fbi-stat="unassigned">0</strong></div><div class="fbi5-stat"><span>أكواد النداء المتاحة</span><strong data-fbi-stat="calls">0</strong></div>';if(header&&header.parentNode)header.parentNode.insertBefore(stats,header.nextSibling);}
var modal=document.getElementById("fbiDepartmentSettingsModal");
if(!modal){modal=document.createElement("div");modal.id="fbiDepartmentSettingsModal";modal.className="fbi5-modal";modal.hidden=true;modal.setAttribute("aria-hidden","true");modal.innerHTML='<section class="fbi5-dialog" role="dialog" aria-modal="true"><header class="fbi5-head"><div><span style="color:#8db9ed;font-size:10px;font-weight:900">FBI • DEPARTMENT SETTINGS</span><h3>إعدادات قطاع FBI</h3><p>إعدادات مستقلة عن S.W.A.T وSHERIFF</p></div><button type="button" class="fbi5-close" aria-label="إغلاق">✕</button></header><div class="fbi5-content" id="fbi5SettingsContent"></div></section>';document.body.appendChild(modal);}
var content=modal.querySelector("#fbi5SettingsContent"),settingsButton=page.querySelector("#fbiDepartmentSettingsButton");
if(settingsButton)settingsButton.remove();
function closeModal(){modal.hidden=true;modal.setAttribute("aria-hidden","true");document.body.style.overflow="";}
function status(message,error){var node=content&&content.querySelector("#fbi5Status");if(node){node.textContent=String(message||"");node.style.color=error?"#ffabab":"#bdd5f2";}}
function assignedForRank(d,key){return (d&&d.members||[]).filter(function(m){var a=assignment(m);return a&&String(a.city_rank_key||"")===String(key);}).length;}
function renderSettings(){
 var d=data();if(!d||!content)return;
 var rr=listRanks(d),cc=listCalls(d),rolesList=listRoles(d);
 var prefix=d.prefixes&&d.prefixes.fbi?String(d.prefixes.fbi.prefix||"FBI"):"FBI";
 var next=Number(d.prefixes&&d.prefixes.fbi&&d.prefixes.fbi.next_number||1);
 content.innerHTML=
 '<div class="fbi5-note"><b>رتب Discord تُضاف يدويًا.</b> بعد إضافتها في السيرفر ستظهر تلقائيًا هنا إذا احتوى اسم الرتبة على FBI. لا ينشئ الموقع رتب Discord ولا يخترع أسماء رتب.</div>'+
 '<div class="fbi5-grid">'+
 '<section class="fbi5-section"><h4>City Rank Catalog</h4><p>أضف City Rank المعتمدة لهذا القطاع فقط.</p><div class="fbi5-form"><div><label for="fbi5RankInput">City Rank جديد</label><input id="fbi5RankInput" maxlength="80" placeholder="اكتب اسم الرتبة"></div><button type="button" data-fbi-add-rank>＋ إضافة</button></div><div class="fbi5-list">'+(rr.length?rr.map(function(r){var used=assignedForRank(d,r.key);return '<div class="fbi5-row"><div><b>'+esc(r.label)+'</b><small>'+(used?used+" تعيين يستخدم الرتبة":"غير مستخدمة")+'</small></div><button type="button" data-fbi-del-rank="'+esc(r.key)+'">حذف</button></div>';}).join(""):'<div class="fbi5-empty">لم تتم إضافة أي City Rank بعد.</div>')+'</div></section>'+
 '<section class="fbi5-section"><h4>Call Sign</h4><p>بادئة وأكواد FBI مستقلة. الأكواد تُنشأ بالتسلسل ويمكن حذف غير المستخدم منها.</p><div class="fbi5-form"><div><label for="fbi5Prefix">Prefix</label><input id="fbi5Prefix" maxlength="20" value="'+esc(prefix)+'"></div><button type="button" data-fbi-save-prefix>حفظ البادئة</button></div><div class="fbi5-note">الكود التالي: <b>'+esc(prefix+String(next))+'</b></div><button type="button" data-fbi-add-call>＋ إنشاء كود النداء التالي</button><div class="fbi5-list">'+(cc.length?cc.map(function(c){return '<div class="fbi5-row"><div><b>'+esc(c.callsign)+'</b><small>'+(c.used_by?"محجوز لعضو":"متاح")+'</small></div><button type="button" data-fbi-del-call="'+esc(c.callsign)+'" '+(c.used_by?"disabled":"")+'>حذف</button></div>';}).join(""):'<div class="fbi5-empty">لا توجد أكواد نداء بعد.</div>')+'</div></section>'+
 '<section class="fbi5-section" style="grid-column:1/-1"><h4>Discord Roles المكتشفة</h4><p>قائمة الرتب الفعلية التي أضفتها يدويًا في Discord. اختيار رتبة العضو يتم من نموذج التعيين.</p><div class="fbi5-list">'+(rolesList.length?rolesList.map(function(r){return '<div class="fbi5-row"><div><b>'+esc(r.name)+'</b><small>'+(r.assignable?"متاحة للتعيين":"غير متاحة: "+esc(r.unavailable_reason||"صلاحية أو ترتيب"))+'</small></div><span>'+(r.assignable?"✓":"—")+'</span></div>';}).join(""):'<div class="fbi5-empty">لا توجد رتب FBI مكتشفة حاليًا. أضف الرتب في Discord ثم حدّث البيانات.</div>')+'</div></section>'+
 '</div><div id="fbi5Status" class="fbi5-status" aria-live="polite"></div>';
}
async function post(payload){var response=await fetch("/api/admin/members",{method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json"},body:JSON.stringify(payload)});var result=await response.json().catch(function(){return {};});if(!response.ok||result.ok===false)throw new Error(result.error||"تعذّر تنفيذ العملية.");return result;}
async function reload(){if(typeof window.loadDepartmentData==="function")await window.loadDepartmentData();renderSettings();schedule();}
function renderStats(d){
  var members=d&&d.members||[],cc=listCalls(d),assigned=members.filter(function(m){return Boolean(assignment(m));}).length;
  var values={total:members.length,assigned:assigned,unassigned:Math.max(0,members.length-assigned),calls:cc.filter(function(c){return !c.used_by;}).length};
 Object.keys(values).forEach(function(k){var n=stats&&stats.querySelector('[data-fbi-stat="'+k+'"]');if(n)n.textContent=String(values[k]);});
}
function renderMembers(){
 if(page.classList.contains("redline-fbi-experience-step6"))return;
 var d=data(),tbody=workspace.querySelector("#redlineDeptRows");if(!d||!tbody)return;
 var panel=tbody.closest(".panel"),heading=panel&&panel.querySelector(".panelhead h3"),sub=panel&&panel.querySelector(".panelhead .sub"),tag=panel&&panel.querySelector(".panelhead .tag");
 if(heading)heading.textContent="دليل أفراد FBI";
 if(sub)sub.textContent="جميع أفراد الدليل، مع حالة تعيين FBI فقط.";
 if(tag)tag.textContent=(d.members||[]).length+" فرد";
 var search=workspace.querySelector("#redlineDeptSearch");
 if(search){search.placeholder="بحث بالاسم أو Discord ID أو City Rank أو Call Sign";search.removeAttribute("oninput");search.oninput=renderMembers;}
 var table=tbody.closest("table"),thead=table&&table.querySelector("thead");
  if(thead)thead.innerHTML="<tr><th>العضو</th><th>حالة التعيين</th><th>City Rank</th><th>Call Sign</th><th>الإجراء</th></tr>";
 var q=String(search&&search.value||"").toLowerCase().trim(),rr=listRanks(d);
  var rows=(d.members||[]).filter(function(m){var a=assignment(m),city=a&&a.city_rank_key?((rr.find(function(r){return r.key===a.city_rank_key;})||{}).label||""):"",cs=a&&a.callsign||"";return !q||[m.display_name,m.username,m.discord_user_id,city,cs].join(" ").toLowerCase().includes(q);});
 tbody.innerHTML=rows.map(function(m){
  var a=assignment(m),city=a&&a.city_rank_key?((rr.find(function(r){return r.key===a.city_rank_key;})||{}).label||"لا شيء"):"لا شيء";
   var cs=a&&a.callsign||"لا شيء";
  var banned=m.is_banned===true,inactive=m.is_active===false,status=banned?"محظور":inactive?"موقوف":a?"مُعيّن":"غير معيّن";
  var kind=banned||inactive?"inactive":a?"assigned":"";
  var name=m.display_name||m.username||m.discord_user_id,avatar=m.avatar_url?'<img src="'+esc(m.avatar_url)+'" alt="" loading="lazy">':"";
  var action=banned||inactive?'<button class="fbi5-action" disabled>الحساب '+(banned?"محظور":"موقوف")+'</button>':'<button class="fbi5-action" data-fbi-edit="'+esc(m.discord_user_id)+'">'+(a?"تعديل التعيين":"بدء التعيين")+'</button>';
   return '<tr><td><div class="fbi5-member">'+avatar+'<span><b>'+esc(name)+'</b><small>'+esc(m.username?"@"+m.username:m.discord_user_id)+'</small></span></div></td><td><span class="fbi5-state '+kind+'">'+status+'</span></td><td>'+esc(city)+'</td><td><span class="fbi5-state">'+esc(cs)+'</span></td><td>'+action+'</td></tr>';
  }).join("")||'<tr><td colspan="5" class="redline-muted">لا توجد نتائج مطابقة.</td></tr>';
 tbody.querySelectorAll("[data-fbi-edit]").forEach(function(button){button.onclick=function(event){event.preventDefault();if(button.disabled)return;if(typeof window.redlineEditMember!=="function"){var notice=document.getElementById("redlineDeptStatus");if(notice){notice.textContent="واجهة التعيين لم تجهز بعد. حدّث الصفحة وحاول مرة أخرى.";notice.className="redline-status error";}return;}window.redlineEditMember(button.getAttribute("data-fbi-edit"));window.setTimeout(function(){var form=workspace.querySelector(".redline-dept-layout");if(form)form.scrollIntoView({behavior:"smooth",block:"start"});},80);};});
 renderStats(d);
}
function apply(){
 var s=app(),dept=String(s&&s.department||current||"swat"),fbi=dept==="fbi";
 page.classList.toggle("redline-fbi-step5",fbi);if(settingsButton)settingsButton.remove();
if(!fbi){closeModal();if(stats)stats.style.display="none";if(dept==="swat"){if(page.dataset.redlineSwatCoreWorkspaceReady==="1"){if(title)title.textContent="تعيينات S.W.A.T";}else{if(title)title.textContent=originalTitle;if(subtitle)subtitle.textContent=originalSubtitle;}}return;}
 if(stats)stats.style.display="grid";
 if(title)title.textContent="تعيينات FBI";
  if(subtitle)subtitle.textContent="إدارة أعضاء FBI وCity Rank وCall Sign الخاصة بالقطاع.";
 renderMembers();if(!modal.hidden)renderSettings();
}
function schedule(){if(queued)return;queued=true;window.requestAnimationFrame(function(){queued=false;apply();});}
modal.querySelector(".fbi5-close").addEventListener("click",closeModal);
modal.addEventListener("click",function(e){if(e.target===modal)closeModal();});
document.addEventListener("keydown",function(e){if(e.key==="Escape"&&!modal.hidden)closeModal();});
content.addEventListener("click",async function(e){
 var addRank=e.target.closest&&e.target.closest("[data-fbi-add-rank]"),delRank=e.target.closest&&e.target.closest("[data-fbi-del-rank]");
 var savePrefix=e.target.closest&&e.target.closest("[data-fbi-save-prefix]"),addCall=e.target.closest&&e.target.closest("[data-fbi-add-call]");
 var delCall=e.target.closest&&e.target.closest("[data-fbi-del-call]");
 try{
  if(addRank){var input=content.querySelector("#fbi5RankInput"),label=String(input&&input.value||"").trim();if(!label){status("اكتب اسم City Rank أولًا.",true);return;}addRank.disabled=true;status("جارٍ إضافة City Rank...");await post({action:"add_department_city_rank",department:"fbi",label:label});await reload();status("تمت إضافة City Rank: "+label);return;}
  if(delRank){var key=delRank.getAttribute("data-fbi-del-rank");if(!window.confirm("حذف City Rank من FBI وإفراغه من التعيينات المرتبطة؟"))return;delRank.disabled=true;status("جارٍ حذف City Rank...");await post({action:"delete_department_city_rank",department:"fbi",rank_key:key});await reload();status("تم حذف City Rank.");return;}
  if(savePrefix){var prefix=String(content.querySelector("#fbi5Prefix").value||"").trim();if(!prefix){status("اكتب Prefix أولًا.",true);return;}savePrefix.disabled=true;status("جارٍ حفظ Prefix...");await post({action:"set_department_call_prefix",department:"fbi",prefix:prefix});await reload();status("تم حفظ Prefix الخاص بـ FBI.");return;}
  if(addCall){var prefix2=String(content.querySelector("#fbi5Prefix").value||"").trim();if(!prefix2){status("اكتب Prefix أولًا.",true);return;}addCall.disabled=true;status("جارٍ إنشاء كود النداء...");await post({action:"set_department_call_prefix",department:"fbi",prefix:prefix2});var created=await post({action:"add_department_callsign",department:"fbi",prefix:prefix2});await reload();status("تم إنشاء "+String(created.callsign||"كود النداء")+".");return;}
  if(delCall){var code=delCall.getAttribute("data-fbi-del-call");if(!window.confirm("حذف كود النداء "+code+" من FBI؟"))return;delCall.disabled=true;status("جارٍ حذف كود النداء...");await post({action:"delete_department_callsign",department:"fbi",callsign:code});await reload();status("تم حذف "+code+".");return;}
 }catch(err){status(err&&err.message||"تعذّر تنفيذ العملية.",true);}
 finally{[addRank,delRank,savePrefix,addCall,delCall].forEach(function(b){if(b&&b.isConnected)b.disabled=false;});}
});
var oldChoose=window.redlineChooseDepartment;
if(typeof oldChoose==="function"&&!oldChoose.__fbi5Wrapped){var choose=function(dept){current=String(dept||"");var result=oldChoose.apply(this,arguments);schedule();return result;};choose.__fbi5Wrapped=true;window.redlineChooseDepartment=choose;}
var oldLoad=window.loadDepartmentData;
if(typeof oldLoad==="function"&&!oldLoad.__fbi5Wrapped){var load=async function(){try{return await oldLoad.apply(this,arguments);}finally{schedule();}};load.__fbi5Wrapped=true;window.loadDepartmentData=load;}
var oldFilter=window.redlineFilterDepartmentRows;
if(typeof oldFilter==="function"&&!oldFilter.__fbi5Wrapped){var filter=function(){if(active())return renderMembers();return oldFilter.apply(this,arguments);};filter.__fbi5Wrapped=true;window.redlineFilterDepartmentRows=filter;}
 schedule();
})();
</script>`;
const SHERIFF_DEPARTMENT_RUNTIME_PATCH = String.raw`<script id="redlineSheriffDepartmentRuntime">
(function(){
"use strict";
var page=document.getElementById("page-assignments");
if(!page||page.dataset.redlineSheriffStep4Ready==="1")return;
page.dataset.redlineSheriffStep4Ready="1";
var workspace=page.querySelector("#redlineDepartmentWorkspace");
if(!workspace)return;
var header=page.querySelector(".sectionhead");
var title=header&&header.querySelector("h2");
var subtitle=header&&header.querySelector(".sub");
var originalTitle=title?title.textContent:"التعيينات والنداءات";
var originalSubtitle=subtitle?subtitle.textContent:"";
var currentDepartment="swat",queued=false;

function readState(){
 try{
  if(typeof state!=="undefined"&&state&&typeof state==="object")return state;
 }catch(error){}
 return window.redlineDepartmentState||null;
}
function isSheriff(){
 var app=readState();
 return String(app&&app.department||currentDepartment||"")==="sheriff";
}
function esc(value){
 return String(value===null||value===undefined?"":value).replace(/[&<>"']/g,function(ch){
  return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[ch];
 });
}
function activeData(){
 if(typeof window.getRedlineDepartmentData==="function"){
  var coreData=window.getRedlineDepartmentData();
  if(coreData&&typeof coreData==="object")return coreData;
 }
 var app=readState();
 return app&&app.data&&typeof app.data==="object"?app.data:null;
}
function sheriffCalls(data){
 var calls=data&&data.callsignsByDepartment&&Array.isArray(data.callsignsByDepartment.sheriff)?data.callsignsByDepartment.sheriff:[];
 return calls.filter(function(item){return item&&item.callsign&&!/^alpha(?:\s|$)/i.test(String(item.callsign).trim());});
}
function sheriffRanks(data){
 return data&&data.cityRanksByDepartment&&Array.isArray(data.cityRanksByDepartment.sheriff)?data.cityRanksByDepartment.sheriff:[];
}
function removeAutomaticSheriffCalls(){
 var data=activeData();
 if(!data||!data.callsignsByDepartment||!Array.isArray(data.callsignsByDepartment.sheriff))return false;
 var before=data.callsignsByDepartment.sheriff;
 var after=sheriffCalls(data);
 if(before.length===after.length)return false;
 data.callsignsByDepartment.sheriff=after;
 return true;
}
var style=document.createElement("style");
style.id="redlineSheriffDepartmentStep4Styles";
style.textContent=[
"#page-assignments.redline-sheriff-step4 .redline-dept-layout{grid-template-columns:minmax(0,1fr)!important;gap:14px}",
"#page-assignments.redline-sheriff-step4 .redline-dept-layout>.panel{width:100%;min-width:0}",
"#page-assignments.redline-sheriff-step4 .redline-form-grid{grid-template-columns:repeat(2,minmax(0,1fr))}",
"#page-assignments.redline-sheriff-step4 .redline-control{min-height:44px;border:1px solid #4b4330;border-radius:9px;background:#111722;color:#f4f6fa;padding:10px 12px;max-width:100%;box-sizing:border-box}",
"#page-assignments.redline-sheriff-step4 .redline-control:focus{outline:2px solid rgba(215,165,44,.32);border-color:#d7a52c}",
"#page-assignments.redline-sheriff-step4 #redlineDeptPrefix{display:none!important}",
"#page-assignments.redline-sheriff-step4 .redline-dept-layout>.panel:nth-child(2){display:none!important}",
"#page-assignments.redline-sheriff-step4 .assignment-summary,#page-assignments.redline-sheriff-step4 #legacyAssignmentMarkup,#page-assignments.redline-sheriff-step4 #assignmentBotNotice,#page-assignments.redline-sheriff-step4 #assignmentSyncNotice{display:none!important}",
"#page-assignments.redline-sheriff-step4 #openRedlineCardManagerButton,#page-assignments.redline-sheriff-step4 #swatDepartmentSettingsButton,#page-assignments.redline-sheriff-step4 .swat3-settings-trigger{display:none!important}",
"#page-assignments.redline-sheriff-step4 #assignmentRoleCards{display:none!important}",
"#page-assignments.redline-sheriff-step4 #redlineDepartmentTabs{display:none!important}",
"#page-assignments .swat3-settings-trigger[hidden],#page-assignments .sheriff4-settings-trigger[hidden]{display:none!important}",
"#page-assignments .sheriff4-settings-trigger{display:inline-flex;align-items:center;gap:9px;border:1px solid rgba(215,165,44,.65);background:linear-gradient(135deg,#292519,#111722);color:#fff;font-weight:850;min-height:40px}",
"#page-assignments .sheriff4-settings-trigger span:first-child{color:#e4bd5d;font-size:18px}",
"#page-assignments .sheriff4-stats{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:11px;margin:0 0 14px}",
"#page-assignments .sheriff4-stat{padding:15px 16px;border:1px solid #49402c;border-radius:12px;background:linear-gradient(145deg,#252217,#111722);display:grid;gap:8px}",
"#page-assignments .sheriff4-stat span{color:#c4b58b;font-size:11px;font-weight:700}",
"#page-assignments .sheriff4-stat strong{color:#fff5d9;font-size:25px;font-weight:950}",
"#page-assignments #redlineDepartmentWorkspace .redline-table-wrap{overflow-x:auto}",
"#page-assignments #redlineDepartmentWorkspace .redline-table{min-width:760px;width:100%;border-collapse:separate;border-spacing:0 6px}",
"#page-assignments #redlineDepartmentWorkspace .redline-table thead th{background:#282316;color:#e0d2a7;font-size:11px;padding:12px 10px}",
"#page-assignments #redlineDepartmentWorkspace .redline-table tbody tr{background:#171a1e}",
"#page-assignments #redlineDepartmentWorkspace .redline-table tbody td{padding:11px 10px;border-top:1px solid #3d382a;border-bottom:1px solid #3d382a;color:#eee9db;font-size:12px;vertical-align:middle}",
"#page-assignments .sheriff4-member-cell{display:flex;align-items:center;gap:10px;min-width:180px}",
"#page-assignments .sheriff4-member-cell img{width:36px;height:36px;border-radius:50%;object-fit:cover;border:1px solid #76643c}",
"#page-assignments .sheriff4-member-cell span{display:grid;gap:3px;min-width:0}",
"#page-assignments .sheriff4-member-cell strong{color:#fff5dd;font-size:12px;overflow-wrap:anywhere}",
"#page-assignments .sheriff4-member-cell small{color:#a89d81;font-size:10px;direction:ltr;text-align:right}",
"#page-assignments .sheriff4-status{display:inline-flex;padding:5px 9px;border-radius:999px;font-size:10px;font-weight:850;white-space:nowrap}",
"#page-assignments .sheriff4-status.assigned{color:#a7e5ba;background:rgba(47,147,88,.13);border:1px solid rgba(47,147,88,.35)}",
"#page-assignments .sheriff4-status.unassigned{color:#e8cc83;background:rgba(196,151,45,.12);border:1px solid rgba(196,151,45,.35)}",
"#page-assignments .sheriff4-status.inactive{color:#ff9a9a;background:rgba(201,55,55,.12);border:1px solid rgba(201,55,55,.35)}",
"#page-assignments .sheriff4-badge{display:inline-block;padding:6px 9px;border-radius:7px;background:#211c10;border:1px solid #776334;color:#f0d17a;font-weight:850;direction:ltr}",
"#page-assignments .sheriff4-member-action{border:1px solid #856b32;background:linear-gradient(135deg,#69521e,#382d14);color:#fff5dc;padding:8px 11px;border-radius:8px;font-size:11px;font-weight:850;cursor:pointer;white-space:nowrap}",
".sheriff4-settings-backdrop{position:fixed;inset:0;z-index:13010;display:flex;align-items:center;justify-content:center;padding:18px;background:rgba(1,4,9,.84);backdrop-filter:blur(7px)}",
".sheriff4-settings-backdrop[hidden]{display:none!important}",
".sheriff4-settings-dialog{width:min(920px,100%);max-height:min(92vh,1000px);overflow:auto;border:1px solid #78643c;border-radius:16px;background:linear-gradient(145deg,#211f17,#0b111b);box-shadow:0 25px 90px #000b;color:#f4f6fa}",
".sheriff4-settings-head{display:flex;justify-content:space-between;align-items:center;gap:15px;padding:20px 22px;border-bottom:1px solid #514328;background:linear-gradient(100deg,#302919,#111925)}",
".sheriff4-settings-head h2{margin:6px 0;color:#fff4d4;font-size:21px;font-weight:950}",
".sheriff4-settings-head p{margin:0;color:#b6a77d;font-size:11px;line-height:1.7}",
".sheriff4-settings-kicker{color:#e4bd5d;font-size:10px;font-weight:900;letter-spacing:1.5px}",
".sheriff4-settings-close{width:38px;height:38px;border:1px solid #6b5933;border-radius:9px;background:#171b22;color:#fff;font-size:17px;cursor:pointer}",
".sheriff4-settings-content{padding:18px;display:grid;gap:16px}",
".sheriff4-settings-note{display:grid;gap:5px;padding:12px 14px;border:1px solid rgba(215,165,44,.35);border-radius:10px;background:rgba(141,109,31,.1)}",
".sheriff4-settings-note strong{color:#f0d99a;font-size:13px}",
".sheriff4-settings-note span{color:#b6a77d;font-size:11px;line-height:1.7}",
".sheriff4-settings-grid{display:grid;grid-template-columns:1fr 1fr;gap:14px}",
".sheriff4-settings-section{padding:15px;border:1px solid #594a2c;border-radius:12px;background:#131821;display:grid;gap:12px;min-width:0}",
".sheriff4-settings-section h3{margin:0;color:#f0d99a;font-size:14px;font-weight:900}",
".sheriff4-settings-section p{margin:0;color:#a99e80;font-size:11px;line-height:1.7}",
".sheriff4-settings-form{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:8px;align-items:end}",
".sheriff4-settings-form label{display:block;color:#e4d7b3;font-size:11px;font-weight:800;margin-bottom:7px}",
".sheriff4-settings-form input{width:100%;min-height:42px;box-sizing:border-box;border:1px solid #51462e;border-radius:8px;background:#0c121b;color:#fff;padding:9px 11px;font:inherit}",
".sheriff4-settings-form button{min-height:42px;padding:8px 13px;border:1px solid #94753b;border-radius:8px;background:#604b1d;color:#fff4d8;font-weight:850;cursor:pointer}",
".sheriff4-settings-form button:disabled{opacity:.5;cursor:not-allowed}",
".sheriff4-catalog-list{display:grid;gap:7px;max-height:270px;overflow:auto}",
".sheriff4-catalog-row{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:9px 10px;border:1px solid #373b36;border-radius:8px;background:#111820;color:#f3ead1;font-size:12px}",
".sheriff4-catalog-row strong{overflow-wrap:anywhere}",
".sheriff4-catalog-row small{display:block;color:#a89d81;font-size:10px;margin-top:3px}",
".sheriff4-catalog-row button{border:1px solid rgba(201,74,74,.45);border-radius:7px;background:rgba(173,60,60,.16);color:#ffb0a8;padding:6px 9px;cursor:pointer;flex:0 0 auto}",
".sheriff4-catalog-row button:disabled{opacity:.35;cursor:not-allowed}",
".sheriff4-catalog-empty{padding:12px;border:1px dashed #55482b;border-radius:8px;color:#a99e80;text-align:center;font-size:11px}",
".sheriff4-settings-status{min-height:18px;color:#d9c58f;font-size:11px}",
"body.sheriff4-settings-open{overflow:hidden}",
"@media(max-width:760px){#page-assignments.redline-sheriff-step4 .redline-form-grid{grid-template-columns:1fr}#page-assignments .sheriff4-stats{grid-template-columns:repeat(2,minmax(0,1fr))}.sheriff4-settings-backdrop{padding:8px}.sheriff4-settings-dialog{max-height:96vh;border-radius:12px}.sheriff4-settings-head{padding:14px}.sheriff4-settings-content{padding:12px}.sheriff4-settings-grid{grid-template-columns:1fr}.sheriff4-settings-form{grid-template-columns:1fr}}"
].join("\n");
document.head.appendChild(style);

var modal=document.getElementById("sheriffDepartmentSettingsModal");
if(!modal){
 modal=document.createElement("div");
 modal.id="sheriffDepartmentSettingsModal";
 modal.className="sheriff4-settings-backdrop";
 modal.hidden=true;
 modal.setAttribute("aria-hidden","true");
 modal.innerHTML='<section class="sheriff4-settings-dialog" role="dialog" aria-modal="true" aria-labelledby="sheriff4SettingsTitle"><header class="sheriff4-settings-head"><div><span class="sheriff4-settings-kicker">SHERIFF • DEPARTMENT SETTINGS</span><h2 id="sheriff4SettingsTitle">إعدادات قطاع SHERIFF</h2><p>كتالوج الشريف فقط. يعتمد القطاع على Badge / Call Sign اليدوي دون ترقيم تلقائي.</p></div><button type="button" class="sheriff4-settings-close" aria-label="إغلاق الإعدادات">✕</button></header><div class="sheriff4-settings-content" id="sheriff4SettingsDynamic"></div></section>';
 document.body.appendChild(modal);
}
var modalContent=modal.querySelector("#sheriff4SettingsDynamic");
var settingsButton=page.querySelector("#sheriffDepartmentSettingsButton");
if(!settingsButton){
 settingsButton=document.createElement("button");
 settingsButton.type="button";
 settingsButton.id="sheriffDepartmentSettingsButton";
 settingsButton.className="btn sheriff4-settings-trigger";
 settingsButton.innerHTML='<span aria-hidden="true">⚙</span><span>إعدادات SHERIFF</span>';
  var actionBox=header?header.lastElementChild:null;
  if(actionBox){
   var refreshButton=actionBox.querySelector('button[onclick="renderAssignments()"]')||actionBox.querySelector("button:not(#sheriffDepartmentSettingsButton)");
   if(refreshButton)actionBox.insertBefore(settingsButton,refreshButton.nextSibling);else actionBox.appendChild(settingsButton);
  }
}
settingsButton.hidden=true;
function closeSettings(){
 modal.hidden=true;
 modal.setAttribute("aria-hidden","true");
 document.body.classList.remove("sheriff4-settings-open");
}
function setStatus(message,isError){
 var node=modalContent&&modalContent.querySelector("#sheriff4SettingsStatus");
 if(node){node.textContent=String(message||"");node.style.color=isError?"#ffaaa3":"#d9c58f";}
}
function renderSettingsPanel(dataOverride){
  var data=dataOverride&&Array.isArray(dataOverride.members)?dataOverride:activeData();
 if(!modalContent)return;
 if(!data){
  modalContent.innerHTML='<div class="sheriff4-settings-note"><strong>إعدادات الشريف</strong><span>جارٍ تحميل بيانات كتالوج Badge / Call Sign وCity Rank...</span></div>';
  return;
 }
 var calls=sheriffCalls(data);
 var ranks=sheriffRanks(data);
 var assignedForRank=function(rankKey){
  return (data.members||[]).filter(function(member){
   var a=member.departments&&member.departments.sheriff;
   return a&&a.status==="assigned"&&String(a.city_rank_key||"")===String(rankKey);
  }).length;
 };
 modalContent.innerHTML=
 '<div class="sheriff4-settings-note"><strong>إعدادات الشريف مستقلة</strong><span>أضف Badge / Call Sign يدويًا بالاسم الذي تختاره، وأضف أو احذف City Rank. الشريف لا يستخدم Alpha ولا الترقيم التلقائي، وإعدادات هذا القطاع مستقلة عن بقية الأقسام.</span></div>'+
 '<div class="sheriff4-settings-grid">'+
  '<section class="sheriff4-settings-section"><div><h3>Badge / Call Sign Catalog</h3><p>قائمة أكواد الشريف فقط. الكود المستخدم في تعيين حالي لا يمكن حذفه.</p></div>'+
   '<div class="sheriff4-settings-form"><div><label for="sheriff4ManualBadgeInput">Badge / Call Sign جديد</label><input id="sheriff4ManualBadgeInput" maxlength="40" autocomplete="off" placeholder="مثال: C-1 أو Charlie 01"></div><button type="button" data-sheriff-add-badge>＋ إضافة</button></div>'+
   '<div class="sheriff4-catalog-list" id="sheriff4BadgeList">'+(calls.length?calls.map(function(item){
    var used=Boolean(item.used_by);
    return '<div class="sheriff4-catalog-row"><div><strong>'+esc(item.callsign)+'</strong><small>'+(used?"مستخدم في تعيين حالي":"متاح للتعيين")+'</small></div><button type="button" data-sheriff-delete-badge="'+esc(item.callsign)+'" '+(used?"disabled title=\"لا يمكن حذف كود مستخدم\"":"")+'>حذف</button></div>';
   }).join(""):'<div class="sheriff4-catalog-empty">كتالوج Badge / Call Sign فارغ حاليًا.</div>')+'</div>'+
  '</section>'+
  '<section class="sheriff4-settings-section"><div><h3>City Rank Catalog</h3><p>أسماء رتب المدينة الخاصة بقطاع SHERIFF فقط، بدون تعديل رتب Discord.</p></div>'+
   '<div class="sheriff4-settings-form"><div><label for="sheriff4NewCityRank">City Rank جديد</label><input id="sheriff4NewCityRank" maxlength="80" autocomplete="off" placeholder="اكتب اسم City Rank"></div><button type="button" data-sheriff-add-city-rank>＋ إضافة</button></div>'+
   '<div class="sheriff4-catalog-list" id="sheriff4CityRankList">'+(ranks.length?ranks.map(function(rank){
    var uses=assignedForRank(rank.key);
    return '<div class="sheriff4-catalog-row"><div><strong>'+esc(rank.label)+'</strong><small>'+(uses?uses+" تعيين يستخدم هذه الرتبة":"غير مستخدمة")+'</small></div><button type="button" data-sheriff-delete-city-rank="'+esc(rank.key)+'" title="'+(uses?"حذف الرتبة سيزيلها من تعيينات الشريف المرتبطة":"حذف City Rank")+'">حذف</button></div>';
   }).join(""):'<div class="sheriff4-catalog-empty">لا توجد City Rank مضافة لقطاع SHERIFF.</div>')+'</div>'+
  '</section>'+
 '</div>'+
 '<div id="sheriff4SettingsStatus" class="sheriff4-settings-status" aria-live="polite"></div>';
}
async function postAction(payload){
 var response=await fetch("/api/admin/members",{method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json"},body:JSON.stringify(payload)});
 var result=await response.json().catch(function(){return {};});
 if(!response.ok||result.ok===false)throw new Error(result.error||"تعذّر تنفيذ العملية.");
 return result;
}
async function fetchSheriffData(){
 var response=await fetch("/api/admin/members?departmentAssignments=1",{method:"GET",credentials:"same-origin",cache:"no-store"});
 var result=await response.json().catch(function(){return {};});
 if(!response.ok||!Array.isArray(result.members))throw new Error(result.error||"تعذّر تحميل بيانات أعضاء Sheriff من الخادم (HTTP "+response.status+").");
 if(typeof window.updateRedlineDepartmentData==="function")window.updateRedlineDepartmentData(result);
 else if(window.redlineDepartmentState)window.redlineDepartmentState.data=result;
 return result;
}
async function reloadSheriff(){
 var refreshed=await fetchSheriffData();
 renderSettingsPanel(refreshed);
 schedule();
}
async function openSheriffSettings(){
 if(!isSheriff())return;
 modal.hidden=false;
 modal.setAttribute("aria-hidden","false");
 document.body.classList.add("sheriff4-settings-open");
 modalContent.innerHTML='<div class="sheriff4-settings-note"><strong>إعدادات الشريف</strong><span>جارٍ تحميل بيانات الكتالوج...</span></div>';
 var cached=activeData();
 try{
  var refreshed=await fetchSheriffData();
  renderSettingsPanel(refreshed);
 }catch(error){
  var fallback=activeData()||cached;
  if(fallback){renderSettingsPanel(fallback);setStatus("تعذّر تحديث البيانات الآن؛ المعروض هو آخر كتالوج محمّل. "+(error&&error.message||""),true);}
  else modalContent.innerHTML='<div class="sheriff4-settings-note error"><strong>تعذّر تحميل إعدادات الشريف</strong><span>'+esc(error&&error.message||"خطأ غير معروف")+'</span><button type="button" data-sheriff-retry-settings>إعادة المحاولة</button></div>';
 }
}
settingsButton.addEventListener("click",function(){if(typeof window.openRedlineDepartmentSettings==="function"){window.openRedlineDepartmentSettings("sheriff");return;}openSheriffSettings();});
modal.querySelector(".sheriff4-settings-close").addEventListener("click",closeSettings);
modal.addEventListener("click",function(event){if(event.target===modal)closeSettings();});
document.addEventListener("keydown",function(event){if(event.key==="Escape"&&!modal.hidden)closeSettings();});
modalContent.addEventListener("click",async function(event){
 var addBadge=event.target&&event.target.closest?event.target.closest("[data-sheriff-add-badge]"):null;
 var deleteBadge=event.target&&event.target.closest?event.target.closest("[data-sheriff-delete-badge]"):null;
 var addRank=event.target&&event.target.closest?event.target.closest("[data-sheriff-add-city-rank]"):null;
 var deleteRank=event.target&&event.target.closest?event.target.closest("[data-sheriff-delete-city-rank]"):null;
  var retrySettings=event.target&&event.target.closest?event.target.closest("[data-sheriff-retry-settings]"):null;
 try{
   if(retrySettings){await openSheriffSettings();return;}
  if(addBadge){
   var badgeInput=modalContent.querySelector("#sheriff4ManualBadgeInput");
   var callsign=String(badgeInput&&badgeInput.value||"").trim();
   if(!callsign){setStatus("اكتب Badge / Call Sign أولًا.",true);return;}
   addBadge.disabled=true;
   setStatus("جارٍ إضافة Badge / Call Sign...");
   await postAction({action:"add_department_custom_callsign",department:"sheriff",callsign:callsign});
   await reloadSheriff();
   setStatus("تمت إضافة "+callsign+" إلى كتالوج الشريف.");
   return;
  }
  if(deleteBadge){
   var code=deleteBadge.getAttribute("data-sheriff-delete-badge");
   if(!code)return;
   deleteBadge.disabled=true;
   setStatus("جارٍ حذف "+code+"...");
   await postAction({action:"delete_department_callsign",department:"sheriff",callsign:code});
   await reloadSheriff();
   setStatus("تم حذف "+code+" من كتالوج الشريف.");
   return;
  }
  if(addRank){
   var rankInput=modalContent.querySelector("#sheriff4NewCityRank");
   var label=String(rankInput&&rankInput.value||"").trim();
   if(!label){setStatus("اكتب اسم City Rank أولًا.",true);return;}
   addRank.disabled=true;
   setStatus("جارٍ إضافة City Rank...");
   await postAction({action:"add_department_city_rank",department:"sheriff",label:label});
   await reloadSheriff();
   setStatus("تمت إضافة City Rank: "+label);
   return;
  }
  if(deleteRank){
   var key=deleteRank.getAttribute("data-sheriff-delete-city-rank");
   if(!key)return;
   deleteRank.disabled=true;
   setStatus("جارٍ حذف City Rank...");
   await postAction({action:"delete_department_city_rank",department:"sheriff",rank_key:key});
   await reloadSheriff();
   setStatus("تم حذف City Rank من كتالوج الشريف.");
   return;
  }
 }catch(error){
  setStatus(error&&error.message||"تعذّر تنفيذ العملية.",true);
 }finally{
  if(addBadge&&addBadge.isConnected)addBadge.disabled=false;
  if(deleteBadge&&deleteBadge.isConnected)deleteBadge.disabled=false;
  if(addRank&&addRank.isConnected)addRank.disabled=false;
  if(deleteRank&&deleteRank.isConnected)deleteRank.disabled=false;
 }
});

function renderStats(){
 if(page.dataset.redlineUnifiedDepartmentWorkspace==="1"){workspace.querySelectorAll(".sheriff4-stats").forEach(function(node){node.remove();});return;}
 var app=readState(),data=app&&app.data;
 var members=data&&Array.isArray(data.members)?data.members:[];
 var roles=data&&data.rolesByDepartment&&Array.isArray(data.rolesByDepartment.sheriff)?data.rolesByDepartment.sheriff:[];
 var assigned=members.filter(function(member){return member.departments&&member.departments.sheriff&&member.departments.sheriff.status==="assigned";}).length;
 var stats=workspace.querySelector(".sheriff4-stats");
 if(!stats){
  stats=document.createElement("div");stats.className="sheriff4-stats";
  stats.innerHTML='<div class="sheriff4-stat"><span>إجمالي أفراد الدليل</span><strong data-sheriff-stat="total">0</strong></div><div class="sheriff4-stat"><span>تعيينات SHERIFF</span><strong data-sheriff-stat="assigned">0</strong></div><div class="sheriff4-stat"><span>بدون تعيين SHERIFF</span><strong data-sheriff-stat="unassigned">0</strong></div><div class="sheriff4-stat"><span>رتب SHERIFF المعروفة</span><strong data-sheriff-stat="roles">0</strong></div>';
  var layout=workspace.querySelector(".redline-dept-layout");if(layout)layout.insertAdjacentElement("afterend",stats);
 }
 var put=function(key,value){var node=stats.querySelector('[data-sheriff-stat="'+key+'"]');if(node)node.textContent=String(value);};
 put("total",members.length);put("assigned",assigned);put("unassigned",Math.max(0,members.length-assigned));put("roles",roles.length);
}
function renderMembers(){
  if(page.dataset.redlineUnifiedDepartmentWorkspace==="1")return;
 if(!isSheriff())return;
 var data=readState()?.data;
 if(!data||!Array.isArray(data.members))return;
 var tbody=workspace.querySelector("#redlineDeptRows");if(!tbody)return;
 var panel=tbody.closest(".panel");if(!panel)return;
 var h=panel.querySelector(".panelhead h3"),sub=panel.querySelector(".panelhead .sub"),count=panel.querySelector(".panelhead .tag");
 if(h)h.textContent="دليل أفراد SHERIFF";
 if(sub)sub.textContent="يعرض هذا السجل جميع أفراد الدليل وحالة تعيين كل عضو في قطاع SHERIFF.";
 if(count)count.textContent=data.members.length+" فرد";
 var search=panel.querySelector("#redlineDeptSearch");
 if(search){search.placeholder="ابحث بالاسم أو Discord ID أو Badge / Call Sign...";search.removeAttribute("oninput");search.oninput=renderMembers;}
 var table=tbody.closest("table"),thead=table&&table.querySelector("thead");
 if(thead)thead.innerHTML="<tr><th>العضو</th><th>حالة تعيين SHERIFF</th><th>City Rank</th><th>Badge / Call Sign</th><th>رتب Discord في SHERIFF</th><th>الإجراء</th></tr>";
 var query=String(search&&search.value||"").trim().toLowerCase(),ranks=sheriffRanks(data);
 var members=data.members.filter(function(member){
  var a=member.departments&&member.departments.sheriff;
  var rankName=a&&Array.isArray(a.rank_role_names)?a.rank_role_names.join(" "):"";
  var city=a&&a.city_rank_key?((ranks.find(function(rank){return rank.key===a.city_rank_key;})||{}).label||""):"";
  var badge=a&&a.status==="assigned"&&a.callsign&&!/^alpha(?:\s|$)/i.test(String(a.callsign).trim())?a.callsign:"";
  var hay=[member.display_name,member.username,member.discord_user_id,rankName,city,badge].join(" ").toLowerCase();
  return !query||hay.indexOf(query)!==-1;
 });
 tbody.innerHTML=members.map(function(member){
  var raw=member.departments&&member.departments.sheriff;
  var assignment=raw&&raw.status==="assigned"?raw:null;
  var city=assignment&&assignment.city_rank_key?((ranks.find(function(rank){return rank.key===assignment.city_rank_key;})||{}).label||"لا شيء"):"لا شيء";
  var callsign=assignment&&assignment.callsign&&!/^alpha(?:\s|$)/i.test(String(assignment.callsign).trim())?assignment.callsign:"لا شيء";
  var roleNames=assignment&&Array.isArray(assignment.rank_role_names)&&assignment.rank_role_names.length?assignment.rank_role_names.join("، "):"لا يوجد تعيين";
  var banned=member.is_banned===true,inactive=member.is_active===false;
  var status=banned?"محظور":inactive?"موقوف":assignment?"مُعيّن":"غير معيّن";
  var statusClass=banned||inactive?"inactive":assignment?"assigned":"unassigned";
  var name=member.display_name||member.username||member.discord_user_id;
  var avatar=member.avatar_url?'<img src="'+esc(member.avatar_url)+'" alt="" loading="lazy">':"";
  var action=banned||inactive?'<button type="button" class="sheriff4-member-action" disabled>الحساب '+(banned?"محظور":"موقوف")+'</button>':'<button type="button" class="sheriff4-member-action" data-sheriff-edit="'+esc(member.discord_user_id)+'">'+(assignment?"تعديل التعيين":"بدء التعيين")+'</button>';
  return '<tr><td><div class="sheriff4-member-cell">'+avatar+'<span><strong>'+esc(name)+'</strong><small>'+esc(member.username?"@"+member.username:member.discord_user_id)+'</small></span></div></td><td><span class="sheriff4-status '+statusClass+'">'+status+'</span></td><td>'+esc(city)+'</td><td><span class="sheriff4-badge">'+esc(callsign)+'</span></td><td>'+esc(roleNames)+'</td><td>'+action+'</td></tr>';
 }).join("")||'<tr><td colspan="6" class="redline-muted">لا توجد نتائج مطابقة للبحث.</td></tr>';
 tbody.querySelectorAll("[data-sheriff-edit]").forEach(function(button){button.onclick=function(event){event.preventDefault();if(button.disabled)return;if(typeof window.redlineEditMember!=="function"){var notice=document.getElementById("redlineDeptStatus");if(notice){notice.textContent="واجهة التعيين لم تجهز بعد. حدّث الصفحة وحاول مرة أخرى.";notice.className="redline-status error";}return;}window.redlineEditMember(button.getAttribute("data-sheriff-edit"));window.setTimeout(function(){var form=workspace.querySelector(".redline-dept-layout");if(form)form.scrollIntoView({behavior:"smooth",block:"start"});},100);};});
 renderStats();
}
function hideSheriffForeignControls(){
 var swatSettings=page.querySelector("#swatDepartmentSettingsButton");
 if(swatSettings){swatSettings.hidden=true;swatSettings.style.setProperty("display","none","important");}
 var swatUnits=page.querySelector("#openRedlineCardManagerButton");
 if(swatUnits){swatUnits.hidden=true;swatUnits.style.setProperty("display","none","important");}
 var legacy=page.querySelector("#legacyAssignmentMarkup");
 if(legacy){legacy.hidden=true;legacy.style.setProperty("display","none","important");legacy.setAttribute("aria-hidden","true");}
 var unitOrder=page.querySelector("#unitCardOrderPanel");
 if(unitOrder){unitOrder.hidden=true;unitOrder.style.setProperty("display","none","important");}
 var summary=page.querySelector(".assignment-summary");
 if(summary){summary.hidden=true;summary.style.setProperty("display","none","important");}
 var roleGrid=page.querySelector("#assignmentRoleCards"),rolePanel=roleGrid&&roleGrid.closest(".panel");
 if(rolePanel){rolePanel.hidden=true;rolePanel.style.setProperty("display","none","important");}
 ["assignmentBotNotice","assignmentSyncNotice"].forEach(function(id){
  var node=page.querySelector("#"+id);if(node){node.hidden=true;node.style.setProperty("display","none","important");}
 });
 var cardModal=page.querySelector("#redlineCardManagerModal");
 if(cardModal){cardModal.hidden=true;cardModal.setAttribute("aria-hidden","true");}
 var tabs=page.querySelector("#redlineDepartmentTabs");
 if(tabs){tabs.hidden=true;tabs.style.setProperty("display","none","important");}
 var layout=workspace.querySelector(".redline-dept-layout");
 if(layout){
  var panels=Array.prototype.filter.call(layout.children,function(node){return node.classList&&node.classList.contains("panel");});
  if(panels[1]){panels[1].hidden=true;panels[1].style.setProperty("display","none","important");}
  var prefix=layout.querySelector("#redlineDeptPrefix");
  var prefixField=prefix&&prefix.closest(".redline-field");
  if(prefixField){prefixField.hidden=true;prefixField.style.setProperty("display","none","important");}
 }
}
function restoreSheriffForeignControls(department){
 var swat=department==="swat";
 var swatSettings=page.querySelector("#swatDepartmentSettingsButton");
 if(swatSettings){swatSettings.style.removeProperty("display");swatSettings.hidden=!swat;}
 var swatUnits=page.querySelector("#openRedlineCardManagerButton");
 if(swatUnits){swatUnits.style.removeProperty("display");swatUnits.hidden=!swat;}
 var legacy=page.querySelector("#legacyAssignmentMarkup");
 if(legacy){legacy.style.removeProperty("display");legacy.hidden=false;legacy.removeAttribute("aria-hidden");}
 var unitOrder=page.querySelector("#unitCardOrderPanel");
 if(unitOrder){unitOrder.style.removeProperty("display");unitOrder.hidden=!swat;}
 var summary=page.querySelector(".assignment-summary");
 if(summary){summary.style.removeProperty("display");summary.hidden=swat;}
 var roleGrid=page.querySelector("#assignmentRoleCards"),rolePanel=roleGrid&&roleGrid.closest(".panel");
 if(rolePanel){rolePanel.style.removeProperty("display");rolePanel.hidden=swat;}
 ["assignmentBotNotice","assignmentSyncNotice"].forEach(function(id){
  var node=page.querySelector("#"+id);if(node){node.style.removeProperty("display");node.hidden=false;}
 });
 var tabs=page.querySelector("#redlineDepartmentTabs");
 if(tabs){tabs.style.removeProperty("display");tabs.hidden=swat;}
 var layout=workspace.querySelector(".redline-dept-layout");
 if(layout){
  var panels=Array.prototype.filter.call(layout.children,function(node){return node.classList&&node.classList.contains("panel");});
  if(panels[1]){panels[1].style.removeProperty("display");panels[1].hidden=false;}
  var prefix=layout.querySelector("#redlineDeptPrefix");
  var prefixField=prefix&&prefix.closest(".redline-field");
  if(prefixField){prefixField.style.removeProperty("display");prefixField.hidden=false;}
 }
}
function applyMode(){
 var app=readState();
 var dept=String(app&&app.department||currentDepartment||"swat");
 var sheriff=dept==="sheriff";
 page.classList.toggle("redline-sheriff-step4",sheriff);
 settingsButton.hidden=!sheriff;
 if(!sheriff){
  closeSettings();
  page.querySelectorAll(".sheriff4-stats").forEach(function(node){node.remove();});
  restoreSheriffForeignControls(dept);
  if(dept==="swat"&&page.dataset.redlineSwatCoreWorkspaceReady==="1"){if(title)title.textContent="تعيينات S.W.A.T";}
  else{if(title)title.textContent=originalTitle;if(subtitle)subtitle.textContent=originalSubtitle;}
  return;
 }
  var actionBox=header?header.lastElementChild:null;
  if(actionBox){
   var refreshButton=actionBox.querySelector('button[onclick="renderAssignments()"]')||actionBox.querySelector("button:not(#sheriffDepartmentSettingsButton)");
   if(settingsButton.parentNode===actionBox&&refreshButton&&refreshButton.nextElementSibling!==settingsButton)actionBox.insertBefore(settingsButton,refreshButton.nextSibling);
  }
 if(removeAutomaticSheriffCalls()&&typeof renderWorkspace==="function")renderWorkspace();
 if(title)title.textContent="تعيينات SHERIFF";
  if(subtitle)subtitle.textContent=page.dataset.redlineUnifiedDepartmentWorkspace==="1"?"إدارة تعيينات الشريف وCity Rank وBadge / Call Sign الخاصة بالشريف فقط.":"إدارة تعيينات الشريف ورتب Discord وBadge / Call Sign وCity Rank الخاصة بالشريف فقط.";
 hideSheriffForeignControls();
 renderSettingsPanel();renderMembers();
}
function schedule(){if(queued)return;queued=true;window.requestAnimationFrame(function(){queued=false;applyMode();});}
var originalChoose=window.redlineChooseDepartment;
if(typeof originalChoose==="function"&&!originalChoose.__sheriff4Wrapped){
 var wrappedChoose=function(department){currentDepartment=String(department||"");var result=originalChoose.apply(this,arguments);schedule();return result;};
 wrappedChoose.__sheriff4Wrapped=true;window.redlineChooseDepartment=wrappedChoose;
}
var originalLoad=window.loadDepartmentData;
if(typeof originalLoad==="function"&&!originalLoad.__sheriff4Wrapped){
 var wrappedLoad=async function(){
  try{
   var result=await originalLoad.apply(this,arguments);
   var app=readState();
   if(app&&app.department==="sheriff"&&removeAutomaticSheriffCalls()&&typeof renderWorkspace==="function")renderWorkspace();
   return result;
  }finally{schedule();}
 };
 wrappedLoad.__sheriff4Wrapped=true;window.loadDepartmentData=wrappedLoad;
}
var originalFilter=window.redlineFilterDepartmentRows;
if(typeof originalFilter==="function"&&!originalFilter.__sheriff4Wrapped){
 var wrappedFilter=function(){if(isSheriff())return renderMembers();return originalFilter.apply(this,arguments);};
 wrappedFilter.__sheriff4Wrapped=true;window.redlineFilterDepartmentRows=wrappedFilter;
}
schedule();
})();
</script>`;

const REDLINE_STARTUP_AND_DISCORD_ROLES_RUNTIME_PATCH = String.raw`<script>
(function(){
 "use strict";
 if(window.__redlineStartupAndDiscordRolesInstalled)return;
 window.__redlineStartupAndDiscordRolesInstalled=true;
 const nativeFetch=window.fetch.bind(window),apiCache=new Map(),apiInflight=new Map(),cacheTtl=90000;
 let cacheGeneration=0;
 function clearApiCache(){cacheGeneration++;apiCache.clear();apiInflight.clear();}
 window.fetch=async function(input,init){
  let url,method;
  try{url=new URL(input instanceof Request?input.url:String(input),location.href);method=String((init&&init.method)||(input instanceof Request?input.method:"GET")).toUpperCase();}
  catch{return nativeFetch(input,init);}
  if(url.origin!==location.origin||!url.pathname.startsWith("/api/"))return nativeFetch(input,init);
  if(method!=="GET"){
   clearApiCache();
   try{return await nativeFetch(input,init);}finally{clearApiCache();}
  }
  if(url.pathname==="/api/auth/session"||url.pathname==="/api/auth/logout"){
   clearApiCache();
   try{return await nativeFetch(input,init);}finally{clearApiCache();}
  }
  let bypassCache=false;
  try{
   const requestCache=String((init&&init.cache)||(input instanceof Request?input.cache:"")||"").toLowerCase();
   const requestHeaders=new Headers((init&&init.headers)||(input instanceof Request?input.headers:undefined));
   const cacheControl=requestHeaders.get("cache-control")||"";
   bypassCache=requestCache==="no-store"||/no-cache|no-store/i.test(cacheControl)||requestHeaders.get("pragma")==="no-cache";
  }catch{}
  if(bypassCache)return nativeFetch(input,init);
  const key=url.pathname+url.search,now=Date.now(),cached=apiCache.get(key);
  if(cached&&now-cached.at<cacheTtl)return cached.response.clone();
  if(cached)apiCache.delete(key);
  let pending=apiInflight.get(key);
  if(!pending){
   const requestGeneration=cacheGeneration;
   pending=nativeFetch(input,init).then(response=>{
    if(requestGeneration===cacheGeneration&&response.ok&&String(response.headers.get("content-type")||"").toLowerCase().includes("application/json")){
     apiCache.set(key,{at:Date.now(),response:response.clone()});
     while(apiCache.size>180)apiCache.delete(apiCache.keys().next().value);
    }
    return response;
   }).finally(()=>{if(apiInflight.get(key)===pending)apiInflight.delete(key);});
   apiInflight.set(key,pending);
  }
  return (await pending).clone();
 };
 const splash=document.getElementById("portalSplash");
 if(splash)splash.classList.add("is-ready");
 window.setTimeout(function(){try{portalSplashHoldElapsed=true;dismissPortalSplash();}catch{}},10000);
 window.setTimeout(function(){
  try{
   portalSplashHoldElapsed=true;
   if(!portalBootReady){
    portalBootReady=true;
    const app=document.querySelector(".app");
    if(app&&app.classList.contains("auth-locked")){
     const gate=document.getElementById("authGate");
     if(gate)gate.style.display="grid";
    }
   }
   dismissPortalSplash();
  }catch{}
 },15000);
 const style=document.createElement("style");
 style.id="redlineStartupAndDiscordRolesStyles";
 style.textContent=
 '#page-assignments #redlineDepartmentTabs [data-dept="discord"]{display:none!important}'+
 '#redlineDiscordRolesEmbedded .droles-hero{display:flex;align-items:flex-start;justify-content:space-between;gap:16px;flex-wrap:wrap;margin-bottom:16px}'+
 '#redlineDiscordRolesEmbedded .droles-hero h2{margin:0 0 6px;font-size:20px;font-weight:950;color:#f4f6fa}'+
 '#redlineDiscordRolesEmbedded .droles-hero p{margin:0;color:#9ca8b8;font-size:12px;line-height:1.8}'+
 '#redlineDiscordRolesEmbedded .droles-stats{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:11px;margin-bottom:15px}'+
 '#redlineDiscordRolesEmbedded .droles-stat{padding:15px 16px;border:1px solid #303b4c;border-radius:12px;background:linear-gradient(145deg,#1a2433,#101720);display:grid;gap:7px;box-shadow:0 8px 22px #0003}'+
 '#redlineDiscordRolesEmbedded .droles-stat span{font-size:11px;color:#aab6c7;font-weight:750}'+
 '#redlineDiscordRolesEmbedded .droles-stat strong{font-size:25px;color:#f4f6fa;font-weight:950;line-height:1.1}'+
 '#redlineDiscordRolesEmbedded .droles-layout{display:grid;grid-template-columns:minmax(260px,.82fr) minmax(430px,1.45fr);gap:14px;align-items:start}'+
 '#redlineDiscordRolesEmbedded .droles-panel{min-width:0;border:1px solid #303b4c;border-radius:13px;background:linear-gradient(145deg,#17202d,#0e141d);overflow:hidden}'+
 '#redlineDiscordRolesEmbedded .droles-panel-head{padding:15px 17px;border-bottom:1px solid #303b4c;background:linear-gradient(110deg,#202c3d,#151d29)}'+
 '#redlineDiscordRolesEmbedded .droles-panel-head h3{margin:0;color:#f1f4fa;font-size:14px;font-weight:900}'+
 '#redlineDiscordRolesEmbedded .droles-panel-head p{margin:5px 0 0;color:#98a6b9;font-size:10px;line-height:1.7}'+
 '#redlineDiscordRolesEmbedded .droles-panel-body{padding:14px;display:grid;gap:12px}'+
 '#redlineDiscordRolesEmbedded .droles-search{width:100%;min-height:41px;padding:9px 12px;border:1px solid #38475b;border-radius:9px;background:#0b121c;color:#f3f6fb;font:inherit;box-sizing:border-box}'+
 '#redlineDiscordRolesEmbedded .droles-search:focus{outline:2px solid #3a76bf55;border-color:#5595dc}'+
 '#redlineDiscordRolesEmbedded .droles-member-list{display:grid;gap:7px;max-height:610px;overflow:auto;padding:1px}'+
 '#redlineDiscordRolesEmbedded .droles-member{display:flex;align-items:center;gap:10px;width:100%;min-width:0;padding:10px;border:1px solid #2d3b4e;border-radius:10px;background:#101a28;color:#edf3fb;text-align:right;cursor:pointer;transition:border-color .14s,background .14s}'+
 '#redlineDiscordRolesEmbedded .droles-member:hover{border-color:#527ca9;background:#16243a}'+
 '#redlineDiscordRolesEmbedded .droles-member.active{border-color:#5d9bd8;background:linear-gradient(110deg,#1d3653,#162337);box-shadow:inset -3px 0 #5d9bd8}'+
 '#redlineDiscordRolesEmbedded .droles-member img{width:38px;height:38px;flex:0 0 38px;border-radius:50%;object-fit:cover;border:1px solid #3b526d;background:#0a111a}'+
 '#redlineDiscordRolesEmbedded .droles-member-info{display:grid;gap:4px;min-width:0;flex:1}'+
 '#redlineDiscordRolesEmbedded .droles-member-info strong{font-size:11px;font-weight:900;overflow-wrap:anywhere;color:#f2f6fb}'+
 '#redlineDiscordRolesEmbedded .droles-member-info small{font-size:9px;color:#92a2b7;direction:ltr;text-align:right}'+
 '#redlineDiscordRolesEmbedded .droles-member-meta{font-size:9px;color:#a6c7e8;white-space:nowrap}'+
 '#redlineDiscordRolesEmbedded .droles-empty{padding:20px 12px;border:1px dashed #3c4b60;border-radius:9px;text-align:center;color:#9cabbf;font-size:11px;line-height:1.8}'+
 '#redlineDiscordRolesEmbedded .droles-selected{display:flex;align-items:center;gap:13px;padding:13px;border:1px solid #3d5068;border-radius:11px;background:linear-gradient(110deg,#1b2b40,#101925)}'+
 '#redlineDiscordRolesEmbedded .droles-selected img{width:54px;height:54px;flex:0 0 54px;object-fit:cover;border-radius:50%;border:1px solid #628ab6;background:#0b1420}'+
 '#redlineDiscordRolesEmbedded .droles-selected div{display:grid;gap:5px;min-width:0}'+
 '#redlineDiscordRolesEmbedded .droles-selected strong{font-size:14px;color:#f4f6fa;overflow-wrap:anywhere}'+
 '#redlineDiscordRolesEmbedded .droles-selected small{font-size:10px;color:#9fb0c5;direction:ltr;text-align:right}'+
 '#redlineDiscordRolesEmbedded .droles-status{padding:10px 12px;border:1px solid #34455a;border-radius:9px;background:#0c1521;color:#b8c9dc;font-size:11px;line-height:1.7;min-height:18px}'+
 '#redlineDiscordRolesEmbedded .droles-status.success{border-color:#27634a;color:#9be2bd;background:#10251f}'+
 '#redlineDiscordRolesEmbedded .droles-status.error{border-color:#743e45;color:#ffb3b3;background:#2a171c}'+
 '#redlineDiscordRolesEmbedded .droles-role-list{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;max-height:430px;overflow:auto}'+
 '#redlineDiscordRolesEmbedded .droles-role{display:flex;align-items:flex-start;gap:9px;min-width:0;padding:11px;border:1px solid #304158;border-radius:9px;background:#111c2a;color:#eef3fa;cursor:pointer}'+
 '#redlineDiscordRolesEmbedded .droles-role:has(input:checked){border-color:#4e8ecb;background:#162c45}'+
 '#redlineDiscordRolesEmbedded .droles-role.unavailable{opacity:.68;cursor:not-allowed}'+
 '#redlineDiscordRolesEmbedded .droles-role input{margin-top:2px;flex:0 0 15px;accent-color:#5394d4}'+
 '#redlineDiscordRolesEmbedded .droles-role span{display:grid;gap:4px;min-width:0}'+
 '#redlineDiscordRolesEmbedded .droles-role b{font-size:11px;font-weight:850;overflow-wrap:anywhere}'+
 '#redlineDiscordRolesEmbedded .droles-role small{font-size:9px;color:#98acc4;line-height:1.55;overflow-wrap:anywhere}'+
 '#redlineDiscordRolesEmbedded .droles-actions{display:flex;gap:9px;flex-wrap:wrap}'+
 '#redlineDiscordRolesEmbedded .droles-actions .btn{min-height:42px;font-weight:850}'+
 '#redlineDiscordRolesEmbedded .droles-actions .btn:disabled{opacity:.45;cursor:not-allowed}'+
 '#redlineDiscordRolesEmbedded .droles-assignment-table{width:100%;border-collapse:separate;border-spacing:0;min-width:610px}'+
 '#redlineDiscordRolesEmbedded .droles-assignment-table th{padding:12px 11px;background:#1b293a;color:#bfd2e8;font-size:10px;text-align:right;border-bottom:1px solid #354a62;white-space:nowrap}'+
 '#redlineDiscordRolesEmbedded .droles-assignment-table td{padding:11px;border-bottom:1px solid #28384c;color:#e4ebf4;font-size:11px;vertical-align:middle}'+
 '#redlineDiscordRolesEmbedded .droles-table-wrap{overflow-x:auto;border:1px solid #334257;border-radius:10px}'+
 '#redlineDiscordRolesEmbedded .droles-inline-btn{padding:6px 10px;border:1px solid #496786;border-radius:7px;background:#16283c;color:#deedfc;font-size:10px;cursor:pointer}'+
 '@media(max-width:980px){#redlineDiscordRolesEmbedded .droles-layout{grid-template-columns:1fr}#redlineDiscordRolesEmbedded .droles-member-list{max-height:300px}}'+
 '@media(max-width:640px){#redlineDiscordRolesEmbedded .droles-stats{grid-template-columns:repeat(2,minmax(0,1fr))}#redlineDiscordRolesEmbedded .droles-role-list{grid-template-columns:1fr}#redlineDiscordRolesEmbedded .droles-hero h2{font-size:17px}}';
 document.head.appendChild(style);
 const adminPageState={selectedId:"",memberQuery:"",roleQuery:"",status:"",statusType:"",busy:false};let dedicatedPage=null;
 function ensureDiscordRolesPage(){
  const hub=document.getElementById("redlineAssignmentsHub");
  const legacyView=document.getElementById("redlineAssignmentsLegacyView");
  if(!dedicatedPage)dedicatedPage=document.getElementById("redlineDiscordRolesEmbedded");
  if(!dedicatedPage&&(legacyView||hub)){
   dedicatedPage=document.createElement("section");
   dedicatedPage.id="redlineDiscordRolesEmbedded";
   dedicatedPage.hidden=true;
   dedicatedPage.style.display="none";
   dedicatedPage.innerHTML='<div class="sectionhead"><div><h2>إدارة رتب وصلاحيات Discord</h2><div class="sub">إدارة الرتب الإدارية العامة للأعضاء، بمعزل عن رتب S.W.A.T وSHERIFF وFBI.</div></div><button class="btn" type="button" data-droles-action="refresh">↻ تحديث البيانات</button></div><div class="droles-root"><div class="droles-empty">جارٍ تجهيز إدارة رتب Discord...</div></div>';
   (legacyView||hub).appendChild(dedicatedPage);
  }else if(dedicatedPage&&legacyView&&dedicatedPage.parentElement!==legacyView){
   legacyView.appendChild(dedicatedPage);
  }
  return dedicatedPage;
 }
 function roleEscape(value){return String(value===undefined||value===null?"":value).replace(/[&<>"']/g,ch=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[ch]));}
 function currentDepartmentData(){const state=window.redlineDepartmentState;return state&&state.data&&Array.isArray(state.data.members)?state.data:null;}
 function activeMember(member){return member&&member.is_active!==false&&!member.is_banned;}
 function assignedAdminMembers(data){return (data.members||[]).filter(member=>Array.isArray(member.admin_assignment?.role_ids)&&member.admin_assignment.role_ids.length);}
 function renderDiscordRoleMemberList(data){
  if(!dedicatedPage)return;const root=dedicatedPage.querySelector("#drolesMemberList");if(!root)return;
  const query=String(adminPageState.memberQuery||"").trim().toLowerCase(),members=(data.members||[]).filter(member=>{const text=[member.display_name,member.username,member.discord_user_id,(member.admin_assignment?.role_names||[]).join(" ")].join(" ").toLowerCase();return !query||text.includes(query);});
  if(!members.length){root.innerHTML='<div class="droles-empty">لا يوجد أعضاء يطابقون البحث.</div>';return;}
  root.innerHTML=members.map(member=>{
   const id=String(member.discord_user_id),current=member.admin_assignment?.role_names||[],selected=id===String(adminPageState.selectedId);
   const avatar=member.avatar_url?'<img src="'+roleEscape(member.avatar_url)+'" alt="" loading="lazy">':'<div style="width:38px;height:38px;border-radius:50%;background:#1b2b40;border:1px solid #3b526d;display:grid;place-items:center;color:#c9d7e8;font-weight:900">'+roleEscape(String(member.display_name||member.username||"?").slice(0,1))+'</div>';
   const state=!activeMember(member)?"حساب موقوف/محظور":current.length?current.length+" رتبة إدارية":"بدون رتب إدارية";
   return '<button type="button" class="droles-member '+(selected?"active":"")+'" data-droles-member="'+roleEscape(id)+'">'+avatar+'<span class="droles-member-info"><strong>'+roleEscape(member.display_name||member.username||"Discord user")+'</strong><small>'+roleEscape(member.username?"@"+member.username+" • "+id:id)+'</small></span><span class="droles-member-meta">'+roleEscape(state)+'</span></button>';
  }).join("");
 }
 function renderDiscordRoleOptions(data,member){
  if(!dedicatedPage)return;const root=dedicatedPage.querySelector("#drolesRoleList");if(!root)return;
  const query=String(adminPageState.roleQuery||"").trim().toLowerCase(),roles=(Array.isArray(data.adminRoles)?data.adminRoles:[]).filter(role=>!query||String(role.name||"").toLowerCase().includes(query));
  if(!roles.length){root.innerHTML='<div class="droles-empty" style="grid-column:1/-1">لا توجد رتب إدارية متاحة تطابق البحث. يتم استبعاد رتب القطاعات تلقائيًا.</div>';return;}
  const selectedIds=new Set((member?.admin_assignment?.role_ids||[]).map(String)),canManage=Boolean(data.bot?.can_manage_roles);
  root.innerHTML=roles.map(role=>{
   const id=String(role.id),checked=selectedIds.has(id),assignable=Boolean(role.assignable)&&canManage;
   const unavailable=role.assignable?(!canManage?"البوت لا يمتلك Manage Roles حاليًا":String(role.unavailable_reason||"غير متاحة حاليًا")):String(role.unavailable_reason||"غير متاحة بسبب صلاحية Discord أو ترتيب البوت");
   return '<label class="droles-role '+(assignable?"":"unavailable")+'"><input type="checkbox" data-admin-role="'+roleEscape(id)+'" '+(checked?"checked ":"")+(assignable?"":"disabled")+'><span><b>'+roleEscape(role.name||"Role")+'</b><small>'+(assignable?"متاحة للتعيين بواسطة البوت":roleEscape(unavailable))+(checked&&!assignable?" • محفوظة ولا يمكن تغييرها من صلاحيات البوت الحالية":"")+'</small></span></label>';
  }).join("");
 }
 function renderDiscordRoleAssignmentsTable(data){
  if(!dedicatedPage)return;const root=dedicatedPage.querySelector("#drolesAssignmentsRows");if(!root)return;const rows=assignedAdminMembers(data);
  if(!rows.length){root.innerHTML='<tr><td colspan="4"><div class="droles-empty">لا توجد تعيينات إدارية مسجلة حتى الآن.</div></td></tr>';return;}
  root.innerHTML=rows.map(member=>{const names=Array.isArray(member.admin_assignment?.role_names)?member.admin_assignment.role_names:[],updated=member.admin_assignment?.updated_at?new Date(member.admin_assignment.updated_at).toLocaleString("ar-SA"):"—";return '<tr><td>'+roleEscape(member.display_name||member.username||member.discord_user_id)+'</td><td>'+roleEscape(member.discord_user_id)+'</td><td>'+roleEscape(names.join(" • ")||"—")+'</td><td>'+roleEscape(updated)+' <button type="button" class="droles-inline-btn" data-droles-member="'+roleEscape(member.discord_user_id)+'">تعديل</button></td></tr>';}).join("");
 }
 function setDiscordRoleStatus(message,type){adminPageState.status=String(message||"");adminPageState.statusType=type||"";const root=dedicatedPage&&dedicatedPage.querySelector("#drolesStatus");if(root){root.textContent=adminPageState.status;root.className="droles-status"+(type?" "+type:"");}}
 window.renderDedicatedDiscordRolesPage=function(){
  const page=ensureDiscordRolesPage();if(!page)return;const root=page.querySelector(".droles-root"),data=currentDepartmentData();
  if(!page.dataset.bound){
   page.addEventListener("click",async function(event){
    const memberButton=event.target&&event.target.closest?event.target.closest("[data-droles-member]"):null;
    if(memberButton&&page.contains(memberButton)){adminPageState.selectedId=String(memberButton.getAttribute("data-droles-member")||"");adminPageState.status="";adminPageState.statusType="";window.renderDedicatedDiscordRolesPage();return;}
    const actionButton=event.target&&event.target.closest?event.target.closest("[data-droles-action]"):null;
    if(actionButton&&page.contains(actionButton)){
     const action=actionButton.getAttribute("data-droles-action");
     if(action==="refresh"){if(typeof window.loadDepartmentData==="function"){actionButton.disabled=true;setDiscordRoleStatus("جارٍ تحديث الأعضاء والرتب الإدارية...");try{const result=await window.loadDepartmentData();if(!result||!currentDepartmentData())throw new Error("تعذّر تحميل بيانات Discord. حاول مرة أخرى.");adminPageState.status="تم تحديث البيانات.";adminPageState.statusType="success";}catch(error){adminPageState.status=error?.message||"تعذّر تحميل بيانات Discord. حاول مرة أخرى.";adminPageState.statusType="error";}window.renderDedicatedDiscordRolesPage();}return;}
     await saveDiscordAdminRoles(action==="remove");
    }
   });
   page.addEventListener("input",function(event){
    const target=event.target,data=currentDepartmentData();if(!data)return;
    if(target&&target.id==="drolesMemberSearch"){adminPageState.memberQuery=target.value;renderDiscordRoleMemberList(data);}
    else if(target&&target.id==="drolesRoleSearch"){adminPageState.roleQuery=target.value;const member=(data.members||[]).find(item=>String(item.discord_user_id)===String(adminPageState.selectedId))||null;renderDiscordRoleOptions(data,member);}
   });
   page.dataset.bound="1";
  }
  if(!data){if(root)root.innerHTML='<div class="droles-empty">'+roleEscape(adminPageState.statusType==="error"?adminPageState.status:"جارٍ تحميل دليل الأفراد ورتب Discord الإدارية...")+'<br><button type="button" class="droles-inline-btn" data-droles-action="refresh" style="margin-top:10px">إعادة المحاولة</button></div>';return;}
  const members=data.members||[],roles=data.adminRoles||[];
  if(!members.some(member=>String(member.discord_user_id)===String(adminPageState.selectedId))){const first=members.find(activeMember)||members[0];adminPageState.selectedId=first?String(first.discord_user_id):"";}
  const selected=members.find(member=>String(member.discord_user_id)===String(adminPageState.selectedId))||null,currentIds=selected?.admin_assignment?.role_ids||[],assigned=assignedAdminMembers(data).length,available=roles.filter(role=>role.assignable).length,canManage=Boolean(data.bot?.can_manage_roles);
  const image=selected?.avatar_url?'<img src="'+roleEscape(selected.avatar_url)+'" alt="">':'<div style="width:54px;height:54px;flex:0 0 54px;border-radius:50%;background:#1b2b40;border:1px solid #628ab6;display:grid;place-items:center;color:#c9d7e8;font-size:18px;font-weight:900">'+roleEscape(String(selected?.display_name||selected?.username||"?").slice(0,1))+'</div>';
  root.innerHTML=
   '<div class="droles-stats"><div class="droles-stat"><span>أفراد الدليل</span><strong>'+members.length+'</strong></div><div class="droles-stat"><span>أعضاء لديهم رتب إدارية</span><strong>'+assigned+'</strong></div><div class="droles-stat"><span>رتب إدارية قابلة للتعيين</span><strong>'+available+'</strong></div><div class="droles-stat"><span>صلاحية البوت</span><strong style="font-size:15px;color:'+(canManage?"#9be2bd":"#ffb3b3")+'">'+(canManage?"متاحة":"غير متاحة")+'</strong></div></div>'+
   '<div class="droles-layout"><section class="droles-panel"><header class="droles-panel-head"><h3>اختيار العضو</h3><p>اختر عضوًا من دليل الأفراد لعرض الرتب الإدارية المسجلة له.</p></header><div class="droles-panel-body"><input class="droles-search" id="drolesMemberSearch" type="search" autocomplete="off" placeholder="ابحث باسم العضو أو Discord ID..." value="'+roleEscape(adminPageState.memberQuery)+'"><div class="droles-member-list" id="drolesMemberList"></div></div></section>'+
   '<section class="droles-panel"><header class="droles-panel-head"><h3>إدارة الرتب الإدارية</h3><p>هذه القائمة تستبعد رتب S.W.A.T وSHERIFF وFBI. لا يتم تعديل City Rank أو Call Sign من هنا.</p></header><div class="droles-panel-body">'+
    (selected?'<div class="droles-selected">'+image+'<div><strong>'+roleEscape(selected.display_name||selected.username||"Discord user")+'</strong><small>'+roleEscape(selected.discord_user_id)+'</small><span class="droles-member-meta">'+(activeMember(selected)?"حساب نشط":selected.is_banned?"محظور":"موقوف")+'</span></div></div>':'<div class="droles-empty">لا يوجد عضو محدد.</div>')+
    '<div class="droles-status">'+roleEscape(canManage?"البوت متصل ويستطيع إدارة الرتب الواقعة أسفل رتبته. الرتب الأعلى أو المحمية ستظل معطلة.":"البوت لا يمتلك صلاحية Manage Roles حاليًا؛ التعيين والمزامنة متوقفان حتى إصلاح الصلاحية.")+'</div>'+
    '<input class="droles-search" id="drolesRoleSearch" type="search" autocomplete="off" placeholder="ابحث باسم الرتبة الإدارية..." value="'+roleEscape(adminPageState.roleQuery)+'"><div class="droles-role-list" id="drolesRoleList"></div>'+
    (selected&&currentIds.length?'<div class="droles-status">الرتب المحفوظة لهذا العضو: '+roleEscape((selected.admin_assignment.role_names||[]).join(" • ")||currentIds.join(", "))+'</div>':'')+
    '<div class="droles-actions"><button class="btn primary" type="button" data-droles-action="save" '+(!selected||!activeMember(selected)||!canManage||adminPageState.busy?"disabled":"")+'>حفظ ومزامنة Discord</button><button class="btn danger" type="button" data-droles-action="remove" '+(!selected||!activeMember(selected)||!canManage||!currentIds.length||adminPageState.busy?"disabled":"")+'>إزالة الرتب الإدارية</button></div>'+
    '<div id="drolesStatus" class="droles-status '+(adminPageState.statusType||"")+'" aria-live="polite">'+roleEscape(adminPageState.status)+'</div></div></section></div>'+
   '<section class="droles-panel" style="margin-top:14px"><header class="droles-panel-head"><h3>سجل التعيينات الإدارية</h3><p>ملخص التعيينات المحفوظة في قاعدة البيانات، دون إظهار رتب القطاعات.</p></header><div class="droles-panel-body"><div class="droles-table-wrap"><table class="droles-assignment-table"><thead><tr><th>العضو</th><th>Discord ID</th><th>الرتب الإدارية</th><th>آخر تحديث</th></tr></thead><tbody id="drolesAssignmentsRows"></tbody></table></div></div></section>';
  renderDiscordRoleMemberList(data);renderDiscordRoleOptions(data,selected);renderDiscordRoleAssignmentsTable(data);
 };
 async function saveDiscordAdminRoles(remove){
  const data=currentDepartmentData(),member=(data?.members||[]).find(item=>String(item.discord_user_id)===String(adminPageState.selectedId));
  if(!member){setDiscordRoleStatus("اختر عضوًا أولًا.","error");return;}
  if(!activeMember(member)){setDiscordRoleStatus("لا يمكن إدارة رتب حساب موقوف أو محظور.","error");return;}
  const roleIds=remove?[]:Array.from(dedicatedPage.querySelectorAll("#drolesRoleList input[data-admin-role]:checked:not(:disabled)")).map(input=>String(input.value));
  if(!remove&&!roleIds.length){setDiscordRoleStatus("اختر رتبة إدارية واحدة على الأقل. لإزالة الرتب الحالية استخدم زر إزالة الرتب الإدارية.","error");return;}
  if(!window.confirm(remove?"تأكيد إزالة الرتب الإدارية القابلة للإدارة لهذا العضو؟ رتب القطاعات والرتب المحمية ستظل كما هي.":"تأكيد حفظ الرتب الإدارية المحددة ومزامنتها مع Discord؟"))return;
  adminPageState.busy=true;setDiscordRoleStatus(remove?"جارٍ إزالة الرتب الإدارية فقط...":"جارٍ حفظ الرتب الإدارية ومزامنتها مع Discord...");
  const buttons=dedicatedPage.querySelectorAll("[data-droles-action]");buttons.forEach(button=>{if(["save","remove"].includes(button.getAttribute("data-droles-action")))button.disabled=true;});
  try{
   const response=await window.fetch("/api/admin/members?departmentAssignments=1",{method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json"},body:JSON.stringify({action:remove?"remove_admin_roles":"save_admin_role_assignment",discord_user_id:adminPageState.selectedId,role_ids:roleIds})});
   const result=await response.json().catch(()=>({}));
   if(!response.ok||result.ok===false)throw new Error(result.error||"تعذّر تنفيذ العملية على Discord.");
   if(typeof window.loadDepartmentData==="function")await window.loadDepartmentData();
   adminPageState.status=remove?"تمت إزالة الرتب الإدارية القابلة للإدارة. رتب القطاعات والرتب المحمية لم تتغير.":"تم حفظ الرتب الإدارية ومزامنتها بنجاح.";
   adminPageState.statusType="success";adminPageState.busy=false;window.renderDedicatedDiscordRolesPage();
  }catch(error){adminPageState.status=error?.message||"تعذّر حفظ الرتب الإدارية.";adminPageState.statusType="error";adminPageState.busy=false;window.renderDedicatedDiscordRolesPage();}
 }
 window.preloadPortalStartupData=async function(){
  if(window.__redlinePortalPreloadPromise)return window.__redlinePortalPreloadPromise;
  window.__redlinePortalPreloadPromise=(async function(){
   const started=Date.now(),tasks=[],errors=[];
   function add(name,fn){
    if(typeof fn!=="function")return;
    tasks.push({name:name,fn:fn});
   }
   add("public-site-images-and-gallery",async function(){
    if(typeof loadPublicSiteImages==="function")await loadPublicSiteImages();
    if(typeof renderSiteGallery==="function")renderSiteGallery();
   });
   add("site-notice-rows-and-status",async function(){
    if(typeof renderSiteNotices==="function")renderSiteNotices(true);
    if(typeof refreshSiteNoticeStatuses==="function")await refreshSiteNoticeStatuses(true);
   });
   add("discord-notification-preference",typeof loadDiscordNotificationPreference==="function"?loadDiscordNotificationPreference:null);
   add("personnel-and-login-activity",typeof renderPersonnel==="function"?renderPersonnel:null);
   add("department-assignments",typeof window.loadDepartmentData==="function"?window.loadDepartmentData:null);
   add("warnings",typeof renderWarnings==="function"&&typeof currentCanManageWarnings!=="undefined"&&currentCanManageWarnings?renderWarnings:null);
   add("attention-alerts",async function(){
    if(typeof currentCanManageWarnings==="undefined"||!currentCanManageWarnings)return;
    if(typeof attentionAlertsBusy!=="undefined"&&attentionAlertsBusy){
     while(attentionAlertsBusy)await new Promise(resolve=>setTimeout(resolve,40));
     return;
    }
    if(typeof refreshAttentionAlerts==="function")await refreshAttentionAlerts(true);
   });
   add("attendance-and-administrative-leave-requests",typeof renderAttendance==="function"&&typeof currentCanManageWarnings!=="undefined"&&currentCanManageWarnings?renderAttendance:null);
   add("my-leave-requests",typeof loadMyAttendanceLeaveRequests==="function"?loadMyAttendanceLeaveRequests:null);
   add("resignation-requests",typeof window.loadPortalResignations==="function"?window.loadPortalResignations:null);
   add("saved-discord-messages-and-recipients",typeof loadDiscordSavedMessages==="function"&&typeof currentCanManageWarnings!=="undefined"&&currentCanManageWarnings?loadDiscordSavedMessages:null);
   add("discord-message-channels",typeof loadDiscordMessageChannels==="function"&&typeof currentCanManageWarnings!=="undefined"&&currentCanManageWarnings?()=>loadDiscordMessageChannels(true):null);
   add("discord-message-mentions",typeof loadDiscordMentionOptions==="function"&&typeof currentCanManageWarnings!=="undefined"&&currentCanManageWarnings?()=>loadDiscordMentionOptions(true):null);
   add("github-code-center",typeof loadSiteCodeCenterStatus==="function"&&typeof currentIsOwner!=="undefined"&&currentIsOwner?loadSiteCodeCenterStatus:null);
   let taskCursor=0;
   async function preloadWorker(){
    while(true){
     const task=tasks[taskCursor++];
     if(!task)return;
     await new Promise(resolve=>{
      let settled=false;
      const finish=function(error){
       if(settled)return;
       settled=true;
       clearTimeout(timer);
       if(error)errors.push({name:task.name,error:String(error?.message||error||"unknown")});
       resolve();
      };
      const timer=setTimeout(()=>finish(new Error("preload timeout after 4500ms")),4500);
      Promise.resolve().then(task.fn).then(()=>finish(),finish);
     });
    }
   }
   await Promise.allSettled(Array.from({length:Math.min(4,tasks.length)},preloadWorker));
   const urls=new Set();
   function addUrl(value){
    if(typeof value!=="string"||!value.trim())return;
    try{const url=new URL(value,location.href);if(["http:","https:"].includes(url.protocol))urls.add(url.href);}catch{}
   }
   function collectImages(value,depth){
    if(!value||depth>4)return;
    if(Array.isArray(value)){value.slice(0,200).forEach(item=>collectImages(item,depth+1));return;}
    if(typeof value!=="object")return;
    for(const key of ["avatar_url","image","image_url","url","src","banner","background","logo","logoSidebar","logoLoading","logoLogin"])if(typeof value[key]==="string")addUrl(value[key]);
    if(value.siteImages)collectImages(value.siteImages,depth+1);
    if(Array.isArray(value.images))value.images.slice(0,40).forEach(addUrl);
    if(Array.isArray(value.gallery))value.gallery.slice(0,50).forEach(item=>{if(typeof item==="string")addUrl(item);else addUrl(item?.url);});
    if(depth<3)for(const key of ["people","cases","investigations","members","announcements","siteNotices"])if(value[key])collectImages(value[key],depth+1);
   }
   try{
    if(typeof siteSettings!=="undefined")collectImages(siteSettings,0);
    if(typeof people!=="undefined")collectImages(people,0);
    if(typeof cases!=="undefined")collectImages(cases,0);
    if(typeof investigations!=="undefined")collectImages(investigations,0);
   }catch{}
   const departmentData=currentDepartmentData();
   if(departmentData)collectImages(departmentData,0);
   if(window.redlineDepartmentState){
    addUrl(window.redlineDepartmentState.templateUrl);
    addUrl(window.redlineDepartmentState.data?.swatUnitBanner?.templateUrl);
   }
   const list=Array.from(urls).slice(0,32);
   let cursor=0;
   async function imageWorker(){
    while(true){
     const n=cursor++;
     if(n>=list.length)return;
     await new Promise(resolve=>{
      const img=new Image();
      const timer=setTimeout(()=>{img.onload=null;img.onerror=null;resolve();},1500);
      img.onload=()=>{clearTimeout(timer);resolve();};
      img.onerror=()=>{clearTimeout(timer);resolve();};
      img.decoding="async";
      img.src=list[n];
     });
    }
   }
   await Promise.all(Array.from({length:Math.min(16,list.length)},imageWorker));
   try{if(document.fonts&&document.fonts.ready)await Promise.race([document.fonts.ready,new Promise(resolve=>setTimeout(resolve,800))]);}catch{}
   window.__redlinePreloadSummary={completed:tasks.length,errors:errors,imagesWarmed:list.length,durationMs:Date.now()-started};
   ensureDiscordRolesPage();
   window.renderDedicatedDiscordRolesPage();
   return window.__redlinePreloadSummary;
  })();
  return window.__redlinePortalPreloadPromise;
 };
 ensureDiscordRolesPage();window.renderDedicatedDiscordRolesPage();
 window.dispatchEvent(new CustomEvent("redline-startup-runtime-ready"));
})();
</script>`;

const REDLINE_TRIPLE_CARD_EDITOR_RUNTIME_PATCH = String.raw`<script id="redlineTripleCardEditorRuntime">
(function(){
 "use strict";
 if(window.__redlineTripleCardEditorInstalled)return;
 window.__redlineTripleCardEditorInstalled=true;
 var FIELD_LABELS={
  name:"اسم العضو",
  swat_callsign:"S.W.A.T • Call Sign",
  swat_rank:"S.W.A.T • City Rank",
  sheriff_callsign:"SHERIFF • Call Sign",
  sheriff_rank:"SHERIFF • City Rank",
  fbi_callsign:"FBI • Call Sign",
  fbi_rank:"FBI • City Rank"
 };
 var DEFAULT_DESIGN={
   name:{x:410,y:432,size:34,width:690,rotation:0,color:"#f4f5f7",align:"center",font:"Noto Sans Condensed",opacity:1},
   swat_callsign:{x:169,y:276,size:20,width:220,rotation:0,color:"#f4f5f7",align:"center",font:"Noto Sans Condensed",opacity:1},
   swat_rank:{x:169,y:351,size:18,width:220,rotation:0,color:"#f4f5f7",align:"center",font:"Noto Sans Condensed",opacity:1},
   sheriff_callsign:{x:419,y:276,size:20,width:220,rotation:0,color:"#f4f5f7",align:"center",font:"Noto Sans Condensed",opacity:1},
   sheriff_rank:{x:419,y:351,size:18,width:220,rotation:0,color:"#f4f5f7",align:"center",font:"Noto Sans Condensed",opacity:1},
   fbi_callsign:{x:665,y:276,size:20,width:220,rotation:0,color:"#f4f5f7",align:"center",font:"Noto Sans Condensed",opacity:1},
   fbi_rank:{x:665,y:351,size:18,width:220,rotation:0,color:"#f4f5f7",align:"center",font:"Noto Sans Condensed",opacity:1},
  avatar:{x:918,y:267,size:220,zoom:1,cropX:0,cropY:0}
 };
 var state={
  data:null,members:[],selectedId:"",search:"",design:clone(DEFAULT_DESIGN),templateUrl:"",
  templateImage:null,imageCache:new Map(),activeField:"name",dragging:false,busy:false,drawToken:0
 };
 function clone(value){return JSON.parse(JSON.stringify(value));}
 function $(id){return document.getElementById(id);}
 function esc(value){return String(value===undefined||value===null?"":value).replace(/[&<>"']/g,function(ch){return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[ch];});}
 function isActive(member){return member&&member.is_active!==false&&!member.is_banned;}
 function assignment(member,department){var row=member&&member.departments&&member.departments[department];return row&&row.status==="assigned"?row:null;}
 function selectedMember(){return state.members.find(function(member){return String(member.discord_user_id)===String(state.selectedId);})||null;}
 function rankLabel(department,key){
  var rows=state.data&&state.data.cityRanksByDepartment&&state.data.cityRanksByDepartment[department]||[];
  var found=rows.find(function(row){return String(row.key)===String(key);});
  return found&&found.label||"";
 }
 function cardFieldText(member,key){
  if(key==="name")return member&&String(member.display_name||member.username||"REDLINE MEMBER")||"REDLINE MEMBER";
  var department=key.indexOf("swat_")===0?"swat":key.indexOf("sheriff_")===0?"sheriff":"fbi";
  var row=assignment(member,department);
   if(!row)return "";
   if(key.endsWith("_callsign")){var callsign=String(row.callsign||"").trim();return callsign==="لا شيء"?"":callsign;}
   if(!row.city_rank_key)return "";
   var cityRank=String(rankLabel(department,row.city_rank_key)||"").trim();
   return cityRank==="لا شيء"?"":cityRank;
 }function activeAssignments(member){return ["swat","sheriff","fbi"].filter(function(department){return Boolean(assignment(member,department));});}
 function status(message,type){
  var node=$("redlineTripleCardStatus");
  if(node){node.textContent=String(message||"");node.className="rtc-status"+(type?" "+type:"");}
 }
 function setBusy(value){
  state.busy=Boolean(value);
  ["redlineTripleCardSaveDesign","redlineTripleCardUploadTemplate","redlineTripleCardPublish"].forEach(function(id){var button=$(id);if(button)button.disabled=state.busy;});
 }
 async function api(body){
  var response=await fetch("/api/admin/members?departmentAssignments=1",{
   method:body?"POST":"GET",credentials:"same-origin",cache:"no-store",
   headers:body?{"Content-Type":"application/json"}:{},
   body:body?JSON.stringify(body):undefined
  });
  var result=await response.json().catch(function(){return {};});
  if(!response.ok||result.ok===false)throw new Error(result.error||"تعذّر تنفيذ العملية.");
  return result;
 }
 function normalizeDesign(value){
  var result=clone(DEFAULT_DESIGN);
  if(value&&typeof value==="object"){
    Object.keys(FIELD_LABELS).forEach(function(key){
     if(value[key]&&typeof value[key]==="object")result[key]=Object.assign({},result[key],value[key]);
     if(key!=="avatar"){
      var fonts=["Noto Sans Condensed","Noto Kufi Arabic","Arial","serif","Impact"];
      if(!fonts.includes(result[key].font))result[key].font=DEFAULT_DESIGN[key].font;
      var opacity=Number(result[key].opacity);
      result[key].opacity=Number.isFinite(opacity)?Math.max(0,Math.min(1,opacity)):1;
     }
   });
   if(value.avatar&&typeof value.avatar==="object")result.avatar=Object.assign({},result.avatar,value.avatar);
  }
  return result;
 }
 function image(src){
  return new Promise(function(resolve,reject){
   if(!src){reject(new Error("No image source"));return;}
   var cached=state.imageCache.get(String(src));
   if(cached){resolve(cached);return;}
   var img=new Image();
   if(!String(src).startsWith("data:"))img.crossOrigin="anonymous";
   img.onload=function(){state.imageCache.set(String(src),img);resolve(img);};
   img.onerror=function(){reject(new Error("تعذّر تحميل الصورة."));};
   img.src=src;
  });
 }
 function ensureStyles(){
  if($("redlineTripleCardEditorStyles"))return;
  var style=document.createElement("style");style.id="redlineTripleCardEditorStyles";
  style.textContent=
   "#redlineDiscordRolesEmbedded .rtc-launch{display:flex;align-items:center;justify-content:space-between;gap:16px;flex-wrap:wrap;padding:17px 18px;border:1px solid rgba(218,47,62,.58);border-radius:13px;background:linear-gradient(110deg,#20101a,#121b29 58%,#101722);box-shadow:0 12px 30px #0005}"+
   "#redlineDiscordRolesEmbedded .rtc-launch h3{margin:0 0 5px;color:#fff;font-size:15px;font-weight:950}"+
   "#redlineDiscordRolesEmbedded .rtc-launch p{margin:0;color:#aab7c8;font-size:11px;line-height:1.8}"+
   "#redlineDiscordRolesEmbedded .rtc-launch button{min-height:42px;padding:10px 16px;border:1px solid #d92d3b;border-radius:9px;background:linear-gradient(135deg,#e33140,#9e1725);color:#fff;font-weight:900;box-shadow:0 8px 18px #b01b2d35}"+
   "#redlineTripleCardEditorModal{position:fixed;inset:0;z-index:12500;display:flex;align-items:center;justify-content:center;padding:12px;background:rgba(2,4,8,.91);backdrop-filter:blur(10px)}"+
   "#redlineTripleCardEditorModal[hidden]{display:none!important}"+
   "#redlineTripleCardEditorModal .rtc-window{width:min(1680px,100%);height:min(96vh,1200px);display:flex;flex-direction:column;overflow:hidden;border:1px solid #414b5b;border-radius:16px;background:linear-gradient(145deg,#131b28,#090e16);box-shadow:0 28px 100px #000d;color:#edf2f8}"+
   "#redlineTripleCardEditorModal .rtc-head{display:flex;align-items:center;justify-content:space-between;gap:14px;padding:15px 19px;border-bottom:1px solid #303a49;background:linear-gradient(105deg,#202a39,#111823)}"+
   "#redlineTripleCardEditorModal .rtc-head h2{margin:0;color:#fff;font-size:19px;font-weight:950}"+
   "#redlineTripleCardEditorModal .rtc-head p{margin:5px 0 0;color:#a7b4c5;font-size:11px;line-height:1.7}"+
   "#redlineTripleCardEditorModal .rtc-head-actions{display:flex;gap:8px;align-items:center;flex-wrap:wrap}"+
   "#redlineTripleCardEditorModal .rtc-head button{min-height:38px;padding:8px 13px;border:1px solid #46536a;border-radius:8px;background:#182334;color:#edf3fa;font-weight:800}"+
   "#redlineTripleCardEditorModal .rtc-body{display:grid;grid-template-columns:minmax(0,1.35fr) minmax(330px,.78fr);gap:14px;min-height:0;flex:1;overflow:auto;padding:15px}"+
   "#redlineTripleCardEditorModal .rtc-panel{min-width:0;border:1px solid #303b4c;border-radius:12px;background:linear-gradient(150deg,#172131,#0d141f);overflow:hidden}"+
   "#redlineTripleCardEditorModal .rtc-panel-head{padding:12px 14px;border-bottom:1px solid #303b4c;background:#1b2839}"+
   "#redlineTripleCardEditorModal .rtc-panel-head strong{display:block;color:#f4f6fa;font-size:12px;font-weight:900}"+
   "#redlineTripleCardEditorModal .rtc-panel-head small{display:block;margin-top:4px;color:#97a7bc;font-size:10px;line-height:1.6}"+
   "#redlineTripleCardEditorModal .rtc-preview-wrap{padding:13px;display:grid;gap:11px}"+
   "#redlineTripleCardEditorModal #redlineTripleCardCanvas{display:block;width:100%;height:auto;aspect-ratio:2/1;object-fit:contain;border:1px solid #45536a;border-radius:9px;background:#080d14;box-shadow:0 15px 35px #0008;touch-action:none;cursor:crosshair}"+
   "#redlineTripleCardEditorModal .rtc-preview-note{font-size:10px;color:#93a3b8;line-height:1.7}"+
   "#redlineTripleCardEditorModal .rtc-form{padding:13px;display:grid;gap:11px}"+
   "#redlineTripleCardEditorModal .rtc-field{display:grid;gap:6px;min-width:0}"+
   "#redlineTripleCardEditorModal .rtc-field label{color:#cbd5e2;font-size:10px;font-weight:800}"+
   "#redlineTripleCardEditorModal .rtc-field input:not([type=range]):not([type=color]),#redlineTripleCardEditorModal .rtc-field select{width:100%;min-height:38px;padding:8px 10px;border:1px solid #3a485c;border-radius:8px;background:#0b131e;color:#eef3f8;font:inherit;font-size:11px;box-sizing:border-box}"+
   "#redlineTripleCardEditorModal .rtc-field input[type=file]{width:100%;color:#c8d2df;font-size:10px}"+
   "#redlineTripleCardEditorModal .rtc-field input[type=range]{width:100%;accent-color:#e13443}"+
   "#redlineTripleCardEditorModal .rtc-range{display:grid;grid-template-columns:1fr 58px;gap:8px;align-items:center}"+
   "#redlineTripleCardEditorModal .rtc-range output{color:#f18b95;font:10px ui-monospace,monospace;text-align:left}"+
   "#redlineTripleCardEditorModal .rtc-control-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}"+
   "#redlineTripleCardEditorModal .rtc-control-grid .rtc-wide{grid-column:1/-1}"+
   "#redlineTripleCardEditorModal .rtc-color-row{display:flex;align-items:center;gap:9px}"+
   "#redlineTripleCardEditorModal .rtc-color-row input{width:42px;height:32px;padding:0;border:0;background:transparent}"+
   "#redlineTripleCardEditorModal .rtc-actions{display:flex;gap:8px;flex-wrap:wrap;margin-top:3px}"+
   "#redlineTripleCardEditorModal .rtc-actions button{min-height:40px;padding:9px 12px;border:1px solid #3e4a5d;border-radius:8px;background:#172436;color:#edf3fa;font-size:10px;font-weight:900}"+
   "#redlineTripleCardEditorModal .rtc-actions button.primary{border-color:#e03140;background:linear-gradient(135deg,#e03342,#a71828);color:white}"+
   "#redlineTripleCardEditorModal .rtc-actions button:disabled{opacity:.45;cursor:not-allowed}"+
   "#redlineTripleCardEditorModal .rtc-status{padding:10px 11px;border:1px solid #34445a;border-radius:8px;background:#0a131e;color:#aebfd2;font-size:10px;line-height:1.7;overflow-wrap:anywhere}"+
   "#redlineTripleCardEditorModal .rtc-status.success{border-color:#27664a;background:#10251e;color:#9de3bd}"+
   "#redlineTripleCardEditorModal .rtc-status.error{border-color:#743c44;background:#2b171d;color:#ffb4bb}"+
   "#redlineTripleCardEditorModal .rtc-message-link{color:#8fc2ff;text-decoration:underline;font-weight:800}"+
   "#redlineTripleCardEditorModal .rtc-sectors{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:7px}"+
   "#redlineTripleCardEditorModal .rtc-sector-chip{padding:8px 7px;border:1px solid #344258;border-radius:7px;background:#0e1927;color:#b9c9dd;font-size:9px;text-align:center}"+
   "#redlineTripleCardEditorModal .rtc-sector-chip b{display:block;color:#f2f4f8;font-size:10px;margin-bottom:4px}"+
   "@media(max-width:980px){#redlineTripleCardEditorModal .rtc-body{grid-template-columns:1fr}#redlineTripleCardEditorModal .rtc-form{grid-template-columns:1fr 1fr}#redlineTripleCardEditorModal .rtc-form .rtc-form-full{grid-column:1/-1}}"+
   "@media(max-width:640px){#redlineTripleCardEditorModal{padding:0}#redlineTripleCardEditorModal .rtc-window{width:100%;height:100dvh;max-height:100dvh;border:0;border-radius:0}#redlineTripleCardEditorModal .rtc-head{padding:11px}#redlineTripleCardEditorModal .rtc-head h2{font-size:15px}#redlineTripleCardEditorModal .rtc-body{padding:9px;gap:9px}#redlineTripleCardEditorModal .rtc-form{grid-template-columns:1fr}#redlineTripleCardEditorModal .rtc-form .rtc-form-full{grid-column:auto}#redlineTripleCardEditorModal .rtc-control-grid{grid-template-columns:1fr}}";
  document.head.appendChild(style);
 }
 function ensureModal(){
  ensureStyles();
  if($("redlineTripleCardEditorModal"))return $("redlineTripleCardEditorModal");
  var modal=document.createElement("div");
  modal.id="redlineTripleCardEditorModal";
  modal.hidden=true;
  modal.innerHTML=
   '<section class="rtc-window" role="dialog" aria-modal="true" aria-labelledby="redlineTripleCardTitle">'+
    '<header class="rtc-head"><div><h2 id="redlineTripleCardTitle">محرر بطاقة REDLINE الثلاثية</h2><p>معاينة واحدة لأي عضو، وضبط مستقل للاسم والصورة وCall Sign وCity Rank لكل قطاع. الإرسال لا يحدث إلا عند الضغط على زر النشر.</p></div><div class="rtc-head-actions"><button type="button" id="redlineTripleCardRefresh">↻ تحديث البيانات</button><button type="button" id="redlineTripleCardClose">إغلاق ✕</button></div></header>'+
    '<div class="rtc-body">'+
     '<section class="rtc-panel"><div class="rtc-panel-head"><strong>المعاينة الحية للقالب الثلاثي</strong><small>اسحب العنصر المحدد فوق البطاقة لتغيير موضعه. التصميم المحفوظ يُطبّق على جميع الأعضاء.</small></div><div class="rtc-preview-wrap">'+
      '<div class="rtc-field"><label for="redlineTripleCardMember">معاينة عضو</label><select id="redlineTripleCardMember"></select></div>'+
      '<canvas id="redlineTripleCardCanvas" width="1100" height="550" aria-label="معاينة بطاقة REDLINE"></canvas>'+
      '<div class="rtc-sectors" id="redlineTripleCardSectors"></div>'+
      '<div class="rtc-preview-note">القيم مأخوذة من تعيين العضو الفعلي داخل S.W.A.T وSHERIFF وFBI. أي قطاع أو حقل غير معيّن يظهر فيه «لا شيء» دون اختراع Call Sign أو City Rank.</div>'+
      '<div class="rtc-status" id="redlineTripleCardStatus" aria-live="polite">جارٍ تحميل بيانات الأعضاء والقالب...</div>'+
     '</div></section>'+
     '<section class="rtc-panel"><div class="rtc-panel-head"><strong>إعدادات التصميم والنشر</strong><small>اختبر التصميم على اسم طويل قبل الحفظ. التعديلات على التصميم عامة، أما المعاينة فهي للعضو الذي تختاره فقط.</small></div><div class="rtc-form">'+
      '<div class="rtc-field rtc-form-full"><label for="redlineTripleCardSearch">البحث عن عضو</label><input type="search" id="redlineTripleCardSearch" placeholder="اكتب الاسم أو Discord ID..."></div>'+
      '<div class="rtc-field rtc-form-full"><label for="redlineTripleCardField">العنصر الذي تريد ضبطه</label><select id="redlineTripleCardField"><option value="name">اسم العضو</option><option value="avatar">الصورة الشخصية</option><option value="swat_callsign">S.W.A.T • Call Sign</option><option value="swat_rank">S.W.A.T • City Rank</option><option value="sheriff_callsign">SHERIFF • Call Sign</option><option value="sheriff_rank">SHERIFF • City Rank</option><option value="fbi_callsign">FBI • Call Sign</option><option value="fbi_rank">FBI • City Rank</option></select></div>'+
      '<div class="rtc-control-grid rtc-form-full" id="redlineTripleCardControls"></div>'+
      '<div class="rtc-field rtc-form-full"><label for="redlineTripleCardTemplateFile">قالب البطاقة (PNG / WEBP)</label><input type="file" id="redlineTripleCardTemplateFile" accept="image/png,image/webp"><small id="redlineTripleCardTemplateStatus" style="color:#91a2b7;font-size:9px">جارٍ التحقق من القالب المحفوظ...</small></div>'+
      '<div class="rtc-actions rtc-form-full"><button type="button" id="redlineTripleCardSaveDesign">حفظ التصميم العام</button><button type="button" id="redlineTripleCardUploadTemplate">رفع / استبدال القالب</button><button type="button" class="primary" id="redlineTripleCardPublish">نشر / تحديث البطاقة</button></div>'+
      '<div class="rtc-preview-note rtc-form-full">إذا كان للعضو مرجع رسالة محفوظ، سيُحدّث النظام البطاقة نفسها؛ وإن لم يوجد، ينشر رسالة جديدة في روم البطاقات.</div>'+
     '</div></section>'+
    '</div>'+
   '</section>';
  document.body.appendChild(modal);
  modal.addEventListener("click",function(event){if(event.target===modal)closeEditor();});
  $("redlineTripleCardClose").addEventListener("click",closeEditor);
  $("redlineTripleCardRefresh").addEventListener("click",function(){loadEditorData(true);});
  $("redlineTripleCardMember").addEventListener("change",function(){state.selectedId=this.value;drawPreview();renderSectorSummary();});
  $("redlineTripleCardField").addEventListener("change",function(){state.activeField=this.value;renderControls();});
  $("redlineTripleCardSearch").addEventListener("input",renderMemberOptions);
  $("redlineTripleCardSaveDesign").addEventListener("click",saveDesign);
  $("redlineTripleCardUploadTemplate").addEventListener("click",uploadTemplate);
  $("redlineTripleCardPublish").addEventListener("click",publishSelected);
  $("redlineTripleCardTemplateFile").addEventListener("change",function(){var label=$("redlineTripleCardTemplateStatus");if(label&&this.files&&this.files[0])label.textContent=this.files[0].name+" • جاهز للرفع";});
  $("redlineTripleCardControls").addEventListener("input",controlChanged);
  $("redlineTripleCardControls").addEventListener("change",controlChanged);
  bindCanvas();
  document.addEventListener("keydown",function(event){if(event.key==="Escape"&&!modal.hidden)closeEditor();});
  return modal;
 }
 var unitCardOrderPanelRef=null;
 function ensureLauncher(){
  var page=$("redlineDiscordRolesEmbedded");
  var root=page&&page.querySelector(".droles-root");
  if(!root)return;
  var launcher=root.querySelector("#drolesTripleCardLaunchPanel");
  if(!launcher){
   launcher=document.createElement("section");
   launcher.id="drolesTripleCardLaunchPanel";
   launcher.className="rtc-launch";
    launcher.innerHTML='<div><h3>إدارة بطاقة REDLINE الثلاثية</h3><p>محرر مستقل لمعاينة أي عضو وضبط القالب والحقول ثم نشر بطاقته أو تحديث رسالته المحفوظة.</p></div><button type="button" id="drolesTripleCardLaunch">فتح محرر البطاقة الثلاثية</button>';
   root.appendChild(launcher);
  }
  if(!unitCardOrderPanelRef)unitCardOrderPanelRef=$("unitCardOrderPanel");
  if(unitCardOrderPanelRef){
   unitCardOrderPanelRef.hidden=false;
   unitCardOrderPanelRef.style.removeProperty("display");
   unitCardOrderPanelRef.dataset.redlineMovedToDiscordRoles="1";
   var heading=unitCardOrderPanelRef.querySelector(".panelhead h3");
   var description=unitCardOrderPanelRef.querySelector(".panelhead .sub");
   if(heading&&heading.textContent!=="إدارة وترتيب بطاقات SWAT UNITS")heading.textContent="إدارة وترتيب بطاقات SWAT UNITS";
   if(description&&description.textContent!=="احفظ ترتيب الأعضاء يدويًا، ثم امسح رسائل الروم أو أعد نشر البطاقات الثلاثية الموحّدة بنفس الترتيب المحفوظ.")description.textContent="احفظ ترتيب الأعضاء يدويًا، ثم امسح رسائل الروم أو أعد نشر البطاقات الثلاثية الموحّدة بنفس الترتيب المحفوظ.";
    if(unitCardOrderPanelRef.parentElement!==root||launcher.nextElementSibling!==unitCardOrderPanelRef)launcher.insertAdjacentElement("afterend",unitCardOrderPanelRef);
    if(window.redlineAssignmentDataLoaded===true&&typeof window.redlineRenderUnitCardOrder==="function"){
     window.redlineRenderUnitCardOrder();
    }else if(typeof window.loadDepartmentData==="function"&&unitCardOrderPanelRef.dataset.redlineOrderLoadStarted!=="1"){
     unitCardOrderPanelRef.dataset.redlineOrderLoadStarted="1";
     Promise.resolve(window.loadDepartmentData()).then(function(result){
      unitCardOrderPanelRef.dataset.redlineOrderLoadStarted="0";
      if(result&&typeof window.redlineRenderUnitCardOrder==="function")window.redlineRenderUnitCardOrder();
     }).catch(function(error){
      unitCardOrderPanelRef.dataset.redlineOrderLoadStarted="0";
      var status=unitCardOrderPanelRef.querySelector("#unitCardOrderStatus");
      if(status&&status.textContent==="جارٍ تحميل ترتيب البطاقات...")status.textContent=error&&error.message?error.message:"تعذّر تحميل ترتيب البطاقات.";
     });
    }
  }
 }
 function closeEditor(){
  var modal=$("redlineTripleCardEditorModal");
  if(modal)modal.hidden=true;
  document.body.classList.remove("redline-triple-card-open");
 }
 async function openEditor(){
  var modal=ensureModal();
  modal.hidden=false;
  document.body.classList.add("redline-triple-card-open");
  status("جارٍ تحميل أعضاء الدليل والتعيينات والقالب...");
  await loadEditorData(false);
 }
 function renderMemberOptions(){
  var select=$("redlineTripleCardMember");if(!select)return;
  var query=String($("redlineTripleCardSearch").value||"").trim().toLowerCase();
  var members=state.members.filter(function(member){
   var haystack=[member.display_name,member.username,member.discord_user_id].join(" ").toLowerCase();
   return !query||haystack.indexOf(query)>=0;
  });
  select.innerHTML=members.map(function(member){
   var id=String(member.discord_user_id);
   var name=member.display_name||member.username||id;
   var sectors=activeAssignments(member);
   return '<option value="'+esc(id)+'">'+esc(name)+' • '+esc(id)+' • '+(sectors.length?esc(sectors.map(function(d){return d.toUpperCase();}).join(" / ")):"بدون تعيين")+'</option>';
  }).join("")||'<option value="">لا توجد نتائج</option>';
  if(members.some(function(member){return String(member.discord_user_id)===String(state.selectedId);}))select.value=state.selectedId;
  else if(members.length){state.selectedId=String(members[0].discord_user_id);select.value=state.selectedId;}
  else state.selectedId="";
 }
 async function loadEditorData(force){
  try{
   var result=await api(null);
   state.data=result;
   state.members=Array.isArray(result.members)?result.members:[];
   if(window.redlineDepartmentState)window.redlineDepartmentState.data=result;
   state.design=normalizeDesign(result.cardDesign);
   state.templateUrl=String(result.cardTemplateUrl||"");
   state.templateImage=null;
   if(state.templateUrl){
    try{state.templateImage=await image(state.templateUrl);}
    catch(error){console.warn("Triple card template load failed:",error?.message||"unknown");}
   }
   renderMemberOptions();
   renderControls();
   renderSectorSummary();
   var templateStatus=$("redlineTripleCardTemplateStatus");
   if(templateStatus)templateStatus.textContent=state.templateImage?"القالب المحفوظ جاهز • 1100 × 550":"لا يوجد قالب صالح محمّل. ارفع صورة القالب الثلاثي.";
   await drawPreview();
   status("تم تحميل "+state.members.length+" عضوًا. يمكنك تجربة التصميم على أي عضو في القائمة.", "success");
   if(force)window.renderDedicatedDiscordRolesPage?.();
  }catch(error){
   status(error?.message||"تعذّر تحميل بيانات البطاقة.","error");
  }
 }
 function renderSectorSummary(){
  var root=$("redlineTripleCardSectors"),member=selectedMember();if(!root)return;
  root.innerHTML=["swat","sheriff","fbi"].map(function(department){
   var row=assignment(member,department);
   var callsign=row?String(row.callsign||"").trim():"";
   var cityRank=row&&row.city_rank_key?String(rankLabel(department,row.city_rank_key)||"").trim():"";
   if(callsign==="لا شيء")callsign="";
   if(cityRank==="لا شيء")cityRank="";
   return '<div class="rtc-sector-chip"><b>'+department.toUpperCase()+'</b>'+(callsign?esc(callsign):"")+'<br>'+(cityRank?esc(cityRank):"")+'</div>';
  }).join("");
 }
 function renderControls(){
  var root=$("redlineTripleCardControls");if(!root)return;
  var isAvatar=state.activeField==="avatar";
  var model=state.design[state.activeField];
  var definitions=isAvatar?[
   ["x","الموضع الأفقي للصورة",0,1100,1],
   ["y","الموضع الرأسي للصورة",0,550,1],
   ["size","حجم الصورة",80,500,1],
   ["zoom","تكبير الصورة",1,3,.05],
   ["cropX","قص أفقي",-100,100,1],
   ["cropY","قص رأسي",-100,100,1]
  ]:[
   ["x","الموضع الأفقي",0,1100,1],
   ["y","الموضع الرأسي",0,550,1],
   ["size","حجم الخط",10,64,1],
   ["width","حد العرض",40,1000,1],
   ["rotation","زاوية الدوران",-45,45,1]
  ];
  root.innerHTML=definitions.map(function(item){
   var key=item[0],value=Number(model[key]===undefined?0:model[key]);
   return '<div class="rtc-field"><label for="rtcControl_'+key+'">'+item[1]+'</label><div class="rtc-range"><input id="rtcControl_'+key+'" type="range" min="'+item[2]+'" max="'+item[3]+'" step="'+item[4]+'" value="'+value+'" data-card-prop="'+key+'"><output>'+value+'</output></div></div>';
  }).join("");
  if(!isAvatar){
    var opacity=Math.round(Math.max(0,Math.min(1,Number(model.opacity===undefined?1:model.opacity)))*100);
    var fonts=["Noto Sans Condensed","Noto Kufi Arabic","Arial","serif","Impact"];
    root.innerHTML+='<div class="rtc-field rtc-wide"><label for="rtcTextFont">نوع الخط</label><select id="rtcTextFont" data-card-prop="font">'+fonts.map(function(font){return '<option value="'+esc(font)+'" '+(model.font===font?"selected":"")+'>'+esc(font)+'</option>';}).join("")+'</select></div>';
   root.innerHTML+='<div class="rtc-field"><label for="rtcTextColor">لون النص</label><div class="rtc-color-row"><input id="rtcTextColor" type="color" value="'+esc(model.color||"#f4f5f7")+'" data-card-prop="color"><span style="font-size:9px;color:#95a5b8">لون مستقل لكل خانة</span></div></div>';
   root.innerHTML+='<div class="rtc-field"><label for="rtcTextAlign">محاذاة النص</label><select id="rtcTextAlign" data-card-prop="align"><option value="left" '+(model.align==="left"?"selected":"")+'>يسار</option><option value="center" '+(model.align==="center"?"selected":"")+'>وسط</option><option value="right" '+(model.align==="right"?"selected":"")+'>يمين</option></select></div>';
    root.innerHTML+='<div class="rtc-field rtc-wide"><label for="rtcTextOpacity">شفافية النص</label><div class="rtc-range"><input id="rtcTextOpacity" type="range" min="0" max="100" step="1" value="'+opacity+'" data-card-prop="opacity"><output>'+opacity+'%</output></div></div>';
  }
 }
 function controlChanged(event){
  var target=event.target,key=target&&target.getAttribute("data-card-prop");
  if(!key)return;
  var model=state.design[state.activeField];
   model[key]=key==="color"||key==="align"||key==="font"?target.value:key==="opacity"?Number(target.value)/100:Number(target.value);
  var output=target.parentElement&&target.parentElement.querySelector("output");
   if(output)output.textContent=key==="opacity"?String(target.value)+"%":String(target.value);
  drawPreview();
 }
 async function drawPreview(){
  var canvas=$("redlineTripleCardCanvas");if(!canvas)return;
  var token=++state.drawToken,ctx=canvas.getContext("2d"),member=selectedMember();
  ctx.clearRect(0,0,1100,550);
  ctx.fillStyle="#070b11";ctx.fillRect(0,0,1100,550);
  var avatar=member&&member.avatar_url?member.avatar_url:"";
  if(avatar){
   try{
    var img=await image(avatar);
    if(token!==state.drawToken)return;
    var p=state.design.avatar,size=Number(p.size)||220,cx=Number(p.x)||918,cy=Number(p.y)||267;
    var zoom=Number(p.zoom)||1,scale=Math.max(size/img.width,size/img.height)*zoom;
    var width=img.width*scale,height=img.height*scale;
    var dx=cx-width/2+(Number(p.cropX)||0)*size/100;
    var dy=cy-height/2+(Number(p.cropY)||0)*size/100;
    ctx.save();
    ctx.beginPath();
    if(typeof ctx.roundRect==="function")ctx.roundRect(cx-size/2,cy-size/2,size,size,5);
    else ctx.rect(cx-size/2,cy-size/2,size,size);
    ctx.clip();
    ctx.drawImage(img,dx,dy,width,height);
    ctx.restore();
   }catch(error){
    if(token!==state.drawToken)return;
    ctx.save();ctx.fillStyle="#182438";ctx.fillRect(808,160,220,220);
    ctx.fillStyle="#e6edf7";ctx.font="900 44px Arial";ctx.textAlign="center";ctx.textBaseline="middle";
    ctx.fillText(String(member.display_name||member.username||"?").trim().slice(0,1).toUpperCase(),918,270);ctx.restore();
   }
  }
  if(state.templateImage){
   ctx.drawImage(state.templateImage,0,0,1100,550);
  }else{
   ctx.fillStyle="#151c28";ctx.fillRect(8,8,1084,534);
   ctx.strokeStyle="#d92735";ctx.lineWidth=3;ctx.strokeRect(8,8,1084,534);
   ctx.fillStyle="#f3f5f8";ctx.font="900 22px Arial";ctx.textAlign="center";
   ctx.fillText("ارفع قالب REDLINE الثلاثي لعرض التصميم الحقيقي",550,70);
  }
  if(member){
   Object.keys(FIELD_LABELS).forEach(function(key){
    var p=state.design[key],text=cardFieldText(member,key);
    if(!text)return;
    ctx.save();ctx.translate(Number(p.x)||0,Number(p.y)||0);ctx.rotate((Number(p.rotation)||0)*Math.PI/180);
    ctx.textAlign=p.align||"center";ctx.textBaseline="middle";
    var size=Number(p.size)||18,widthLimit=Number(p.width)||220;
     var family=String(p.font||"Noto Sans Condensed");
     var fontCss=family==="serif"?"serif":family==="Impact"?"Impact, sans-serif":'"'+family.replace(/"/g,"")+ '",Arial,sans-serif';
     var fontSize=size;ctx.font="900 "+fontSize+"px "+fontCss;
     while(ctx.measureText(text).width>widthLimit&&fontSize>10){fontSize--;ctx.font="900 "+fontSize+"px "+fontCss;}
    ctx.direction=/[\u0600-\u06ff]/.test(text)?"rtl":"ltr";
     ctx.globalAlpha=Math.max(0,Math.min(1,Number(p.opacity===undefined?1:p.opacity)));
    ctx.shadowColor="rgba(0,0,0,.9)";ctx.shadowBlur=3;ctx.shadowOffsetX=1;ctx.shadowOffsetY=1;
    ctx.lineWidth=Math.max(1,fontSize*.045);ctx.strokeStyle="rgba(0,0,0,.7)";
    ctx.strokeText(text,0,0,widthLimit);
    ctx.fillStyle=p.color||"#f4f5f7";ctx.fillText(text,0,0,widthLimit);
    ctx.restore();
   });
  }
 }
 function bindCanvas(){
  var canvas=$("redlineTripleCardCanvas");if(!canvas)return;
  canvas.addEventListener("pointerdown",function(event){
   state.dragging=true;canvas.setPointerCapture?.(event.pointerId);
  });
  canvas.addEventListener("pointermove",function(event){
   if(!state.dragging)return;
   var rect=canvas.getBoundingClientRect(),x=(event.clientX-rect.left)*1100/rect.width,y=(event.clientY-rect.top)*550/rect.height;
   var model=state.design[state.activeField];
   model.x=Math.max(0,Math.min(1100,Math.round(x)));
   model.y=Math.max(0,Math.min(550,Math.round(y)));
   var xInput=$("rtcControl_x"),yInput=$("rtcControl_y");
   if(xInput){xInput.value=model.x;xInput.parentElement.querySelector("output").textContent=model.x;}
   if(yInput){yInput.value=model.y;yInput.parentElement.querySelector("output").textContent=model.y;}
   drawPreview();
  });
  ["pointerup","pointercancel","lostpointercapture"].forEach(function(name){canvas.addEventListener(name,function(){state.dragging=false;});});
 }
 async function saveDesign(){
  setBusy(true);status("جارٍ حفظ مواضع وحجم وألوان جميع عناصر البطاقة...");
  try{
   var result=await api({action:"save_department_card_design",design:state.design});
   state.design=normalizeDesign(result.design||state.design);
   status("تم حفظ التصميم العام. سيُستخدم نفس الضبط عند معاينة أي عضو أو نشر بطاقته.","success");
   await drawPreview();renderControls();
  }catch(error){status(error?.message||"تعذّر حفظ التصميم.","error");}
  finally{setBusy(false);}
 }
 async function uploadTemplate(){
  var file=$("redlineTripleCardTemplateFile")?.files?.[0];
  if(!file){status("اختر قالب PNG أو WEBP أولًا.","error");return;}
  if(!["image/png","image/webp"].includes(file.type)||file.size>1900000){status("القالب يجب أن يكون PNG أو WEBP وأقل من 1.9MB.","error");return;}
  setBusy(true);status("جارٍ رفع القالب وحفظه...");
  try{
   var data=await new Promise(function(resolve,reject){var reader=new FileReader();reader.onload=function(){resolve(reader.result);};reader.onerror=reject;reader.readAsDataURL(file);});
   var result=await api({action:"save_department_card_template",image_data:data,mime_type:file.type});
   state.templateUrl=result.url;state.templateImage=await image(result.url);
   var label=$("redlineTripleCardTemplateStatus");if(label)label.textContent="تم حفظ القالب الثلاثي في التخزين المشترك.";
   await drawPreview();status("تم رفع القالب وحفظه. ستظهر البطاقة عليه مباشرة.","success");
  }catch(error){status(error?.message||"تعذّر رفع القالب.","error");}
  finally{setBusy(false);}
 }
 async function publishSelected(){
  var member=selectedMember();if(!member){status("اختر عضوًا أولًا.","error");return;}
  if(!activeAssignments(member).length){status("هذا العضو ليس لديه تعيين في S.W.A.T أو SHERIFF أو FBI؛ يمكن معاينته لكن لا يمكن نشر بطاقة فارغة.","error");return;}
  if(!state.templateImage){status("ارفع قالب البطاقة الثلاثية أولًا.","error");return;}
   var identity=member.identity||{},willUpdate=String(identity.channel_id||"")==="1561490450953670817"&&Boolean(identity.message_id);
   var prompt=willUpdate?"سيتم تحديث بطاقة "+(member.display_name||member.username||"العضو")+" في رسالة Discord المحفوظة. هل تتابع؟":"سيتم نشر بطاقة جديدة لـ "+(member.display_name||member.username||"العضو")+" في روم البطاقات. هل تتابع؟";
  if(!window.confirm(prompt))return;
  setBusy(true);status("جارٍ تجهيز صورة البطاقة وإرسالها إلى Discord...");
  try{
   await drawPreview();
   var imageData=$("redlineTripleCardCanvas").toDataURL("image/png");
    var result=await api({action:"publish_department_member_card",discord_user_id:String(member.discord_user_id),image_data:imageData});
    await loadEditorData(true);
    status(result.updated?"تم تحديث بطاقة العضو في رسالتها المحفوظة.":"تم نشر بطاقة العضو في رسالة جديدة.","success");
   var link=$("redlineTripleCardStatus"),anchor=document.createElement("a");
   anchor.href=result.message_url;anchor.target="_blank";anchor.rel="noopener noreferrer";anchor.className="rtc-message-link";anchor.textContent="فتح البطاقة في Discord";
   if(link)link.appendChild(document.createTextNode(" ")),link.appendChild(anchor);
  }catch(error){status(error?.message||"تعذّر نشر البطاقة. راجع اتصال Discord وصلاحية إرفاق الملفات.","error");}
  finally{setBusy(false);}
 }
   async function loadTripleCardImages(discordUserIds){
   ensureModal();
   await loadEditorData(false);
   if(!state.data||!state.templateImage)throw new Error("ارفع قالب البطاقة الثلاثية أولًا قبل إرسال البطاقات.");
   if(!Array.isArray(discordUserIds)||!discordUserIds.length)throw new Error("لا توجد قائمة أعضاء لتجهيز البطاقات.");
   var seen=new Set(),images=[];
   for(var rawId of discordUserIds){
    var id=String(rawId||"");
    if(!/^\d{15,22}$/.test(id)||seen.has(id))throw new Error("قائمة الأعضاء غير صالحة أو تحتوي على عضو مكرر.");
    seen.add(id);
    var member=state.members.find(function(item){return String(item.discord_user_id)===id;});
    if(!member||!isActive(member)||!activeAssignments(member).length)throw new Error("العضو "+id+" ليس لديه تعيين فعال يمكن نشر بطاقته.");
    state.selectedId=id;
    var picker=$("redlineTripleCardMember");if(picker)picker.value=id;
    await drawPreview();
    var canvas=$("redlineTripleCardCanvas");if(!canvas)throw new Error("معاينة البطاقة الثلاثية غير متاحة.");
    images.push({discord_user_id:id,image_data:canvas.toDataURL("image/png")});
   }
   return images;
  }
  window.renderRedlineTripleCardImages=loadTripleCardImages;
  window.renderRedlineTripleCardImageForMember=async function(discordUserId){
   var images=await loadTripleCardImages([String(discordUserId||"")]);
   return images[0].image_data;
  };
document.addEventListener("click",function(event){
  var launch=event.target&&event.target.closest?event.target.closest("#drolesTripleCardLaunch"):null;
  if(launch){openEditor();return;}
 });
 var originalRender=window.renderDedicatedDiscordRolesPage;
 if(typeof originalRender==="function"&&!originalRender.__tripleCardWrapped){
  var wrapped=function(){var result=originalRender.apply(this,arguments);window.setTimeout(ensureLauncher,0);return result;};
  wrapped.__tripleCardWrapped=true;window.renderDedicatedDiscordRolesPage=wrapped;
 }
  window.addEventListener("hashchange",ensureLauncher);
 ensureLauncher();
})();
</script>`;

const REDLINE_UNIT_CARD_WORKFLOW_RUNTIME_PATCH = String.raw`<script id="redlineUnitCardWorkflowRuntime">
(function(){
 "use strict";
 if(window.__redlineUnitCardWorkflowInstalled)return;
 window.__redlineUnitCardWorkflowInstalled=true;
 window.memberHasDepartmentAppointment=function(member){
  return Boolean(member&&member.is_active!==false&&!member.is_banned&&["swat","sheriff","fbi"].some(function(department){return member.departments?.[department]?.status==="assigned";}));
 };
 var departmentCardButtonStyle=document.createElement("style");
 departmentCardButtonStyle.id="redlineDepartmentCardSendButtonStyle";
 departmentCardButtonStyle.textContent="#redlineDepartmentWorkspace .redline-new-card-button{border:1px solid #ff4655;background:linear-gradient(135deg,#d92735,#821b28);color:#fff;font-weight:850;white-space:nowrap}#redlineDepartmentWorkspace .redline-new-card-button:hover{filter:brightness(1.12)}#redlineDepartmentWorkspace .redline-new-card-button:disabled{opacity:.55;cursor:wait}";
 document.head.appendChild(departmentCardButtonStyle);
 function departmentCardManager(){return Boolean((typeof currentCanAdmin!=="undefined"&&currentCanAdmin)||(typeof currentCanManageAssignments!=="undefined"&&currentCanManageAssignments));}
 function syncDepartmentCardSendButtons(){
  var state=window.redlineDepartmentState||null,department=String(state?.department||""),data=state?.data||null;
  var root=document.getElementById("redlineDepartmentWorkspace"),body=root?.querySelector("#redlineDeptRows");
  if(!body||!data||!Array.isArray(data.members))return;
  body.querySelectorAll("tr").forEach(function(row){
   var edit=row.querySelector("[data-swat-edit],[data-sheriff-edit],[data-fbi-edit],[data-swat-core-edit]");
   var id=edit?.getAttribute("data-swat-edit")||edit?.getAttribute("data-sheriff-edit")||edit?.getAttribute("data-fbi-edit")||edit?.getAttribute("data-swat-core-edit")||String(row.cells?.[0]?.textContent||"").match(/\b\d{15,22}\b/)?.[0]||"";
   var member=data.members.find(function(item){return String(item.discord_user_id)===String(id);});
   var existing=row.querySelector("[data-redline-send-triple-card]");
   var assignment=member?.departments?.[department];
   if(!departmentCardManager()||!member||!memberHasDepartmentAppointment(member)||assignment?.status!=="assigned"){
    existing?.remove();
    return;
   }
   var cell=row.lastElementChild;if(!cell)return;
   if(!cell.dataset.redlineCardActionCell){
    cell.dataset.redlineCardActionCell="1";
    cell.style.display="flex";cell.style.alignItems="center";cell.style.gap="8px";cell.style.flexWrap="wrap";
   }
   var button=existing;
   if(!button){
    button=document.createElement("button");
    button.type="button";button.className="btn primary redline-new-card-button";
    button.setAttribute("data-redline-send-triple-card",String(id));
    button.textContent="إرسال بطاقة التعيين";
    button.title="إرسال صورة بطاقة REDLINE الثلاثية إلى روم SWAT UNITS كرسالة جديدة";
    cell.appendChild(button);
   }
   var label=member.identity?.message_id?"إرسال بطاقة تعيين جديدة":"إرسال بطاقة التعيين";
   if(button.textContent!==label)button.textContent=label;
  });
 }
 var departmentCardSyncQueued=false;
 function queueDepartmentCardButtonSync(){
  if(departmentCardSyncQueued)return;
  departmentCardSyncQueued=true;
  window.requestAnimationFrame(function(){departmentCardSyncQueued=false;syncDepartmentCardSendButtons();});
 }
 window.addEventListener("redline:department-workspace-rendered",queueDepartmentCardButtonSync);
 var departmentWorkspace=document.getElementById("redlineDepartmentWorkspace");
 if(departmentWorkspace)new MutationObserver(queueDepartmentCardButtonSync).observe(departmentWorkspace,{childList:true,subtree:true});
 queueDepartmentCardButtonSync();
 document.addEventListener("click",async function(event){
  var button=event.target?.closest?.("[data-redline-send-triple-card]");
  if(!button||button.disabled)return;
  event.preventDefault();event.stopPropagation();
  var id=String(button.getAttribute("data-redline-send-triple-card")||"");
  var state=window.redlineDepartmentState||null,member=state?.data?.members?.find(function(item){return String(item.discord_user_id)===id;});
  if(!member||!memberHasDepartmentAppointment(member)){toast("لا يمكن إرسال بطاقة عضو ليس لديه تعيين فعال.");return;}
  if(typeof window.renderRedlineTripleCardImageForMember!=="function"){toast("محرّك إنشاء البطاقة الثلاثية غير جاهز. حدّث الصفحة وحاول مرة أخرى.");return;}
  var previousLabel=member.identity?.message_id?"إرسال بطاقة تعيين جديدة":"إرسال بطاقة التعيين";
  var cardPicker=document.getElementById("redlineTripleCardMember"),previousCardMember=cardPicker?.value||"";
  button.disabled=true;button.textContent="جارٍ تجهيز البطاقة...";
  try{
   var imageData=await window.renderRedlineTripleCardImageForMember(id);
   if(cardPicker&&previousCardMember){cardPicker.value=previousCardMember;cardPicker.dispatchEvent(new Event("change",{bubbles:true}));}
   var response=await fetch("/api/admin/members",{method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json"},body:JSON.stringify({action:"publish_new_unit_card",discord_user_id:id,image_data:imageData})});
   var result=await response.json().catch(function(){return {};});
   if(!response.ok||!result.ok||!result.created_new)throw new Error(result.error||"تعذّر إرسال بطاقة تعيين جديدة.");
   member.identity=Object.assign({},member.identity||{},{channel_id:result.channel_id,message_id:String(result.message_id),published_at:new Date().toISOString()});
   button.textContent="إرسال بطاقة تعيين جديدة";
   var link=result.message_url?" "+result.message_url:"";
   toast(result.dm_sent
    ?"تم إرسال بطاقة التعيين إلى روم SWAT UNITS وإرسال نسخة إلى الخاص."+link
    :"تم إرسال البطاقة إلى روم SWAT UNITS، لكن تعذّر إرسال نسخة الخاص: "+String(result.dm_error&&result.dm_error.message||"لم يؤكد Discord الإرسال.")+link);
  }catch(error){
   button.textContent=previousLabel;
   toast(error?.message||"تعذّر إرسال بطاقة التعيين.");
  }finally{button.disabled=false;queueDepartmentCardButtonSync();}
 },true);
 window.publishUnitCardsInOrder=async function(){
  if(!currentCanAdmin||unitCardOrderBusy)return;
  if(unitCardOrderDirty){toast("احفظ الترتيب أولًا قبل نشر البطاقات.");return;}
  var ids=[...unitCardOrderIds],count=ids.length;
  if(!count){toast("لا توجد بطاقات جاهزة للنشر.");return;}
  if(typeof window.renderRedlineTripleCardImages!=="function"){toast("محرّك إنشاء البطاقة الثلاثية غير جاهز. حدّث الصفحة وحاول مرة أخرى.");return;}
  if(!window.confirm("سيتم إنشاء ونشر "+count+" صورة بطاقة ثلاثية، صورة واحدة لكل عضو لديه تعيين فعال، داخل روم SWAT UNITS وبالترتيب المحفوظ. يجب أن تكون الروم فارغة. متابعة؟"))return;
  var button=document.getElementById("publishUnitCardsButton");
  var clear=document.getElementById("clearUnitChannelButton");
  var status=document.getElementById("unitCardOrderStatus");
  unitCardOrderBusy=true;
  renderUnitCardOrder();
  if(button)button.textContent="جارٍ تجهيز الصور...";
  if(clear)clear.disabled=true;
  if(status)status.textContent="جارٍ تجهيز صورة بطاقة واحدة لكل عضو ثم إرسالها بالترتيب المحفوظ. لا تغلق الصفحة أثناء التنفيذ.";
  try{
   var cards=await window.renderRedlineTripleCardImages(ids);
   if(!Array.isArray(cards)||cards.length!==ids.length)throw new Error("لم يتم تجهيز صورة مستقلة لكل عضو. لم يبدأ النشر.");
   if(button)button.textContent="جارٍ النشر...";
   if(status)status.textContent="تم تجهيز "+cards.length+" صورة. جارٍ إرسال البطاقات الموحّدة إلى Discord...";
   var response=await fetch("/api/admin/members",{
    method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json"},
    body:JSON.stringify({action:"publish_all_unit_cards",discord_user_ids:ids,cards:cards})
   });
   var data=await response.json().catch(function(){return {};});
   if(!response.ok||!data.ok||!data.complete){
    var countText=Number.isFinite(Number(data.published_count))?" تم نشر "+Number(data.published_count)+" من "+Number(data.total_count||count)+" بطاقة.":"";
    throw new Error((data.error||"تعذّر نشر كل البطاقات.")+countText);
   }
   var channelCount=Number(data.published_count||0);
   var dmSentCount=Number(data.dm_sent_count||0);
   var dmFailedCount=Number(data.dm_failed_count||0);
   toast("تم نشر "+channelCount+" بطاقة في روم SWAT UNITS، وإرسال "+dmSentCount+" نسخة في الخاص."+(dmFailedCount?" تعذّر الخاص لـ "+dmFailedCount+" عضو.":""));
   if(status)status.textContent="الروم: "+channelCount+" بطاقة. الخاص: "+dmSentCount+" ناجحة، "+dmFailedCount+" متعذرة.";
   await renderAssignments();
  }catch(error){
   toast(error?.message||"تعذّر نشر البطاقات.");
   if(status)status.textContent=error?.message||"تعذّر نشر البطاقات.";
  }finally{
   unitCardOrderBusy=false;
   if(button)button.textContent="نشر جميع البطاقات الموحّدة";
   renderUnitCardOrder();
  }
 };
})();
</script>`;

const REDLINE_BOOT_FETCH_GUARD_SCRIPT = String.raw`<script id="redlineBootFetchGuard">
(function(){
 "use strict";
 if(window.__redlineBootFetchGuardInstalled)return;
 window.__redlineBootFetchGuardInstalled=true;
 var nativeFetch=window.fetch.bind(window);
 window.fetch=function(input,init){
  var url;
  try{url=new URL(input instanceof Request?input.url:String(input),location.href);}
  catch(error){return nativeFetch(input,init);}
  var method=String((init&&init.method)||(input instanceof Request?input.method:"GET")).toUpperCase();
   if(method!=="GET"||url.origin!==location.origin||!url.pathname.startsWith("/api/")||url.pathname==="/api/admin/members"||window.__redlineBootCompleted===true)return nativeFetch(input,init);
  var controller=new AbortController();
  var externalSignal=(init&&init.signal)||(input instanceof Request?input.signal:null);
  var abortFromCaller=null;
  if(externalSignal){
   if(externalSignal.aborted)controller.abort(externalSignal.reason);
   else{
    abortFromCaller=function(){controller.abort(externalSignal.reason);};
    externalSignal.addEventListener("abort",abortFromCaller,{once:true});
   }
  }
  var timer=window.setTimeout(function(){
   try{
    controller.abort(typeof DOMException==="function"?new DOMException("REDLINE startup API request timed out","TimeoutError"):new Error("REDLINE startup API request timed out"));
   }catch{}
  },15000);
  var requestOptions=Object.assign({},init||{},{signal:controller.signal});
  return nativeFetch(input,requestOptions).finally(function(){
   clearTimeout(timer);
   if(externalSignal&&abortFromCaller)externalSignal.removeEventListener("abort",abortFromCaller);
  });
 };
 window.setTimeout(function(){
  if(window.__redlineBootCompleted===true)return;
  var splash=document.getElementById("portalSplash");
  if(!splash)return;
  var status=splash.querySelector(".splash-status span:last-child");
  if(status)status.textContent="SECURE CONNECTION DELAYED";
  var card=splash.querySelector(".splash-card");
  if(!card||document.getElementById("redlineBootRetry"))return;
  var note=document.createElement("div");
  note.textContent="The secure connection did not finish. Reload to retry.";
  note.style.cssText="margin-top:12px;color:#aab3c1;font-size:11px;text-align:center";
  var button=document.createElement("button");
  button.id="redlineBootRetry";
  button.type="button";
  button.textContent="إعادة المحاولة / RETRY";
  button.style.cssText="display:block;margin:14px auto 0;padding:9px 18px;border:1px solid #d52c3b;border-radius:8px;background:#821b29;color:#fff;font-weight:800;cursor:pointer";
  button.addEventListener("click",function(){location.reload();});
  card.appendChild(note);
  card.appendChild(button);
 },22000);
})();
</script>`;

function patchSavedMessagePickerHtml(html) {
  const replacements=[
    {
      label:"mention picker signature",
      old:"function renderDiscordMentionPicker(messageId,restoreFocus=false){",
      next:"function renderDiscordMentionPicker(messageId,restoreFocus=false,renderOptions=true){",
      expected:1
    },
    {
      label:"mention picker deferred options",
      old:" if(toggle)toggle.textContent=selected.length?'المنشنات المختارة ('+selected.length+')':'اختيار المنشنات';\n const query=String(discordMentionSearchQuery[messageId]||'').trim().toLowerCase();",
      next:" if(toggle)toggle.textContent=selected.length?'المنشنات المختارة ('+selected.length+')':'اختيار المنشنات';\n if(!renderOptions){dropdown.innerHTML='';dropdown.hidden=true;return;}\n const query=String(discordMentionSearchQuery[messageId]||'').trim().toLowerCase();",
      expected:1
    },
    {
      label:"channel picker signature",
      old:"function renderDiscordChannelPicker(messageId,restoreFocus=false){",
      next:"function renderDiscordChannelPicker(messageId,restoreFocus=false,renderOptions=true){",
      expected:1
    },
    {
      label:"channel picker deferred options",
      old:" if(toggle)toggle.textContent=selected.length?'القنوات المحددة ('+selected.length+')':'اختيار قنوات الإرسال';\n const query=String(discordChannelSearchQuery[messageId]||'').trim().toLowerCase();",
      next:" if(toggle)toggle.textContent=selected.length?'القنوات المحددة ('+selected.length+')':'اختيار قنوات الإرسال';\n if(!renderOptions){dropdown.innerHTML='';dropdown.hidden=true;return;}\n const query=String(discordChannelSearchQuery[messageId]||'').trim().toLowerCase();",
      expected:1
    },
    {
      label:"initial mention picker renders",
      old:"renderDiscordMentionPicker(item.id);",
      next:"renderDiscordMentionPicker(item.id,false,false);",
      expected:2
    },
    {
      label:"initial channel picker renders",
      old:"renderDiscordChannelPicker(item.id);",
      next:"renderDiscordChannelPicker(item.id,false,false);",
      expected:1
    }
  ];
  const count=(source,value)=>source.split(value).length-1;
  const alreadyPatched=replacements.every(item=>count(html,item.next)===item.expected);
  if(alreadyPatched)return html;
  const matchesExpectedSource=replacements.every(item=>count(html,item.old)===item.expected);
  if(!matchesExpectedSource){
    console.warn("Skipping saved-message picker performance patch because the portal source differs.");
    return html;
  }
  for(const item of replacements)html=html.replaceAll(item.old,item.next);
  return html;
}

function patchPortalRuntimePerformanceHtml(html) {
  const savedMessageLoaderOld=`async function loadDiscordSavedMessages(){
 if(!currentCanManageWarnings||discordSavedMessagesBusy)return;
 discordSavedMessagesBusy=true;
 setDiscordMessagesStatus('جارٍ تحميل الرسائل المحفوظة...');
 try{
  const response=await fetch(discordMessagesApiUrl('list'),{credentials:'same-origin',cache:'no-store'});
  const data=await response.json().catch(()=>({}));
  if(!response.ok)throw new Error(data.error||'تعذّر تحميل الرسائل.');
  discordSavedMessages=Array.isArray(data.messages)?data.messages:[];
  renderDiscordSavedMessages();
  if(!discordDmRecipientsState.loaded)await loadDiscordDmRecipients();
  setDiscordMessagesStatus('');
 }catch(error){
  setDiscordMessagesStatus(error.message||'تعذّر تحميل الرسائل.',true);
  const list=document.getElementById('discordSavedMessageList');
  if(list)list.innerHTML='<div class="empty">تعذّر تحميل الرسائل المحفوظة.</div>';
 }finally{discordSavedMessagesBusy=false;}
}`;
  const savedMessageLoaderNew=`let discordSavedMessagesLoadPromise=null;
let discordSavedMessagesReloadQueued=false;
async function loadDiscordSavedMessages(){
 if(!currentCanManageWarnings)return;
 if(discordSavedMessagesLoadPromise){
  discordSavedMessagesReloadQueued=true;
  return discordSavedMessagesLoadPromise;
 }
 discordSavedMessagesBusy=true;
 discordSavedMessagesLoadPromise=(async function(){
  do{
   discordSavedMessagesReloadQueued=false;
   setDiscordMessagesStatus('جارٍ تحميل الرسائل المحفوظة...');
   try{
    const response=await fetch(discordMessagesApiUrl('list'),{credentials:'same-origin',cache:'no-store'});
    const data=await response.json().catch(()=>({}));
    if(!response.ok)throw new Error(data.error||'تعذّر تحميل الرسائل.');
    discordSavedMessages=Array.isArray(data.messages)?data.messages:[];
    renderDiscordSavedMessages();
    if(!discordDmRecipientsState.loaded)await loadDiscordDmRecipients();
    setDiscordMessagesStatus('');
   }catch(error){
    setDiscordMessagesStatus(error.message||'تعذّر تحميل الرسائل.',true);
    const list=document.getElementById('discordSavedMessageList');
    if(list)list.innerHTML='<div class="empty">تعذّر تحميل الرسائل المحفوظة.</div>';
   }
  }while(discordSavedMessagesReloadQueued);
 })();
 try{await discordSavedMessagesLoadPromise;}
 finally{discordSavedMessagesBusy=false;discordSavedMessagesLoadPromise=null;}
}`;
  const replacements=[
    {label:"audit page visibility helper",old:"function jsArg(value){return esc(JSON.stringify(String(value??'')))}\nfunction log(type,detail,ref='—'){",next:"function jsArg(value){return esc(JSON.stringify(String(value??'')))}\nfunction isPortalPageActive(page){return document.getElementById('page-'+page)?.classList.contains('active')===true}\nfunction log(type,detail,ref='—'){",expected:1},
    {label:"hidden audit DOM rendering",old:"  renderAudit();renderActivity();",next:"  if(isPortalPageActive('audit'))renderAudit();\n  if(isPortalPageActive('dashboard'))renderActivity();",expected:2},
    {label:"audit page refresh on navigation",old:"if(page==='audit'&&currentCanAdmin)renderAudit();",next:"if(page==='audit'&&currentCanAdmin){renderAudit();loadAuditLog();}",expected:1},
    {label:"visible-page audit polling",old:"setInterval(()=>{pullSharedState(false);if(currentCanAdmin)loadAuditLog();},15000);",next:"setInterval(()=>{pullSharedState(false);if(currentCanAdmin&&(isPortalPageActive('dashboard')||isPortalPageActive('audit'))&&document.visibilityState!=='hidden')loadAuditLog();},15000);",expected:1},
    {label:"saved-message refresh queue",old:savedMessageLoaderOld,next:savedMessageLoaderNew,expected:1}
  ];
  const count=(source,value)=>source.split(value).length-1;
  if(replacements.every(item=>count(html,item.next)===item.expected))return html;
  if(!replacements.every(item=>count(html,item.old)===item.expected)){
    console.warn("Skipping portal refresh improvements because the portal source differs.");
    return html;
  }
  for(const item of replacements)html=html.replaceAll(item.old,item.next);
  return html;
}

function patchAuditRefreshHtml(html) {
  if(html.includes("let auditLoadPromise=null;")&&html.includes("if(auditLoadPromise){auditReloadQueued=true;return auditLoadPromise;}"))return html;
  const stateOld="let discordSavedMessagesLoadPromise=null;\nlet discordSavedMessagesReloadQueued=false;";
  const stateNew=stateOld+"\nlet auditLoadPromise=null;\nlet auditReloadQueued=false;";
  const loaderStartOld="async function loadAuditLog(){";
  const loaderStartNew="function loadAuditLog(){\n  if(auditLoadPromise){auditReloadQueued=true;return auditLoadPromise;}\n  auditLoadPromise=(async()=>{";
  const loaderEndOld="}function fmtTime(t){";
  const loaderEndNew="  })().finally(()=>{\n    auditLoadPromise=null;\n    if(auditReloadQueued){\n      auditReloadQueued=false;\n      if((isPortalPageActive('audit')||isPortalPageActive('dashboard'))&&document.visibilityState!=='hidden')void loadAuditLog();\n    }\n  });\n  return auditLoadPromise;\n}function fmtTime(t){";
  const count=(source,value)=>source.split(value).length-1;
  if(count(html,stateOld)!==1||count(html,loaderStartOld)!==1||count(html,loaderEndOld)!==1){
    console.warn("Skipping audit refresh queue because the portal source differs.");
    return html;
  }
  return html.replace(stateOld,stateNew).replace(loaderStartOld,loaderStartNew).replace(loaderEndOld,loaderEndNew);
}

function patchPortalStartupHtml(html) {
  const auditOld="    if(currentCanAdmin)await loadAuditLog();";
  const auditNew="    if(currentCanAdmin)void loadAuditLog();";
  if(html.includes(auditOld))html=html.replace(auditOld,auditNew);
  const startupLoadOld="    loadSiteSettings();\n    renderAll();";
  const startupLoadNew='    void loadSiteSettings();\n    try{renderAll();}catch(error){console.warn("REDLINE initial render:",error?.message||"unknown");}\n    const scheduleRedlineStartupPreload=()=>{\n      if(typeof window.preloadPortalStartupData!=="function"){document.addEventListener("redline-startup-runtime-ready",scheduleRedlineStartupPreload,{once:true});return;}\n      const run=()=>{Promise.resolve().then(()=>window.preloadPortalStartupData()).catch(error=>console.warn("REDLINE background preload:",error?.message||"unknown"));};\n      if(typeof window.requestIdleCallback==="function")window.requestIdleCallback(run,{timeout:2000});else window.setTimeout(run,250);\n    };\n    scheduleRedlineStartupPreload();';
  if(html.includes(startupLoadOld))html=html.replace(startupLoadOld,startupLoadNew);
  else if(!html.includes("scheduleRedlineStartupPreload"))console.warn("Startup preload insertion point was not found.");
  return html;
}

export async function transformUpdatedIndexResponse(response) {
  const contentType=response.headers.get("content-type")||"";
  if(!response.ok||!contentType.toLowerCase().includes("text/html"))return response;
  let html=await response.text();
  html=patchSavedMessagePickerHtml(html);
  html=patchPortalRuntimePerformanceHtml(html);
  html=patchAuditRefreshHtml(html);
  html=patchPortalStartupHtml(html);
  const headEnd=html.toLowerCase().indexOf("</head>");
  if(headEnd>=0&&!html.includes('id="redlineBootFetchGuard"')){
    html=html.slice(0,headEnd)+REDLINE_BOOT_FETCH_GUARD_SCRIPT+html.slice(headEnd);
  }
  // The production portal HTML is embedded in the legacy Worker module.
  // Keep Sheriff role selection optional in the served HTML without rebuilding
  // or replacing that preserved legacy asset bundle.

  // Discord administration lives inside the assignments hub card, never in the sidebar.
  const personnelActivityOld='if(currentCanAdmin)renderLoginActivity();';
  if(html.includes(personnelActivityOld))html=html.replace(personnelActivityOld,'if(currentCanAdmin)await renderLoginActivity();');
  const attendanceLeaveOld='  loadAttendanceLeaveRequests();\n }catch(error){';
  if(html.includes(attendanceLeaveOld))html=html.replace(attendanceLeaveOld,'  await loadAttendanceLeaveRequests();\n }catch(error){');
  const splashFinishOld='  }finally{\n    portalBootReady=true;\n    document.getElementById(\'portalSplash\')?.classList.add(\'is-ready\');\n    setTimeout(()=>{portalSplashHoldElapsed=true;dismissPortalSplash();},10000);\n  }';
  const splashFinishNew='  }finally{\n    window.__redlineBootCompleted=true;\n    portalBootReady=true;\n    portalSplashHoldElapsed=true;\n    dismissPortalSplash();\n  }';
  const splashFinishPattern=/  }finally\{\r?\n    portalBootReady=true;\r?\n    document\.getElementById\('portalSplash'\)\?\.classList\.add\('is-ready'\);\r?\n    setTimeout\(\(\)=>\{portalSplashHoldElapsed=true;dismissPortalSplash\(\);\},10000\);\r?\n  }/;
  if(splashFinishPattern.test(html)){
    const lineEnding=html.includes("\r\n")?"\r\n":"\n";
    html=html.replace(splashFinishPattern,splashFinishNew.replace(/\n/g,lineEnding));
  }else if(!/portalBootReady=true;\r?\n    portalSplashHoldElapsed=true;\r?\n    dismissPortalSplash\(\);/.test(html))console.warn("Splash completion block was not found.");

  const sheriffRoleValidationOld='if(action==="save_department_assignment"&&!rankRoleIds.length){deptStatus("اختر رتبة Discord واحدة على الأقل.","error");return;}';
  const sheriffRoleValidationNew='if(action==="save_department_assignment"&&dept!=="sheriff"&&dept!=="fbi"&&!rankRoleIds.length){deptStatus("اختر رتبة Discord واحدة على الأقل.","error");return;}';
  const sheriffSavingStatusOld='deptStatus("جارٍ حفظ التعيين وإشعار العضو...");';
  const sheriffSavingStatusNew='deptStatus((dept==="sheriff"||dept==="fbi")&&!rankRoleIds.length?"جارٍ حفظ التعيين دون تغيير رتب Discord...":"جارٍ حفظ التعيين وإشعار العضو...");';
  const sheriffSuccessStatusOld='deptStatus(action==="remove_department_assignment"?"تم إنهاء تعيين القطاع المحدد فقط.":"تم حفظ التعيين ومزامنة رتب Discord.","success");';
  const sheriffSuccessStatusNew='deptStatus(action==="remove_department_assignment"?"تم إنهاء تعيين القطاع المحدد فقط.":(dept==="sheriff"||dept==="fbi")&&!rankRoleIds.length?"تم حفظ تعيين "+(dept==="fbi"?"FBI":"الشريف")+" دون تغيير رتب Discord.":"تم حفظ التعيين ومزامنة رتب Discord.","success");';
  if(html.includes(sheriffRoleValidationOld))html=html.replace(sheriffRoleValidationOld,sheriffRoleValidationNew);
  else if(!html.includes(sheriffRoleValidationNew))console.warn("Sheriff optional Discord-role validation was not found in the embedded portal HTML.");
  if(html.includes(sheriffSavingStatusOld))html=html.replace(sheriffSavingStatusOld,sheriffSavingStatusNew);
  else if(!html.includes(sheriffSavingStatusNew))console.warn("Sheriff no-sync saving status was not found in the embedded portal HTML.");
  if(html.includes(sheriffSuccessStatusOld))html=html.replace(sheriffSuccessStatusOld,sheriffSuccessStatusNew);
  else if(!html.includes(sheriffSuccessStatusNew))console.warn("Sheriff no-sync success status was not found in the embedded portal HTML.");
  const navOld='<button data-page="leaves" id="leavesNav"><span class="ico">▣</span> الإجازات</button>';
  if(html.includes(navOld))html=html.replace(navOld,'<button data-page="leaves" id="leavesNav"><span class="ico">▣</span> الإجازات والاستقالات</button>');
  if(html.includes(navOld))html=html.replace(navOld,'<button data-page="leaves" id="leavesNav"><span class="ico">▣</span> الإجازات والاستقالات</button>');
  const leavesPageStart=html.indexOf('<section class="page" id="page-leaves">');
  const leavesPageEnd=html.indexOf('<div class="modalback" id="attendanceLeaveModalBack"',leavesPageStart);
  if(leavesPageStart>=0&&leavesPageEnd>leavesPageStart){
    html=html.slice(0,leavesPageStart)+RESIGNATION_PAGE_HTML+html.slice(leavesPageEnd);
  }else{
    console.warn("Resignation restoration: expected leave page boundaries were not found.");
  }
  const roleDataOld='roles:result.rolesByDepartment?.swat||[],\n   callsigns:result.callsignsByDepartment?.swat||[],';
  const roleDataNew='roles:result.rolesByDepartment?.swat||[],\n   discordRoles:result.discordRoles||[],\n   callsigns:result.callsignsByDepartment?.swat||[],';
  if(html.includes(roleDataOld))html=html.replace(roleDataOld,roleDataNew);
  else if(!html.includes('discordRoles:result.discordRoles||[],'))console.warn("All-Discord-roles data binding was not found in the portal asset.");

  const discordRolesRenderer=String.raw`function renderAssignmentRoles(){
 const root=document.getElementById('assignmentRoleCards');if(!root)return;
 const roles=Array.isArray(assignmentData.discordRoles)?assignmentData.discordRoles:[];
 const count=document.getElementById('assignmentRoleCount');
 if(count)count.textContent=roles.length+' رول من السيرفر';
 const botInfo=document.getElementById('assignmentBotRoleInfo');
 if(botInfo){
  const botName=assignmentData.bot?.top_role||'غير محددة';
  const permission=assignmentData.bot?.can_manage_roles?'صلاحية Manage Roles متاحة':'صلاحية Manage Roles غير متاحة';
  botInfo.textContent='أعلى رول للبوت: '+botName+' • '+permission+'. الرولات الأعلى من البوت أو المُدارة من Discord ستظهر كغير متاحة.';
 }
 root.innerHTML=roles.map(role=>{
  const available=Boolean(role.assignable);
  const reason=assignmentRoleUnavailableReason(role);
  return '<div class="assignment-role-card '+(available?'':'unavailable')+'"><div style="display:flex;align-items:center;justify-content:space-between;gap:6px"><b>'+assignmentEscape(role.name||role.label)+'</b><span class="tag '+(available?'green':'red')+'">'+(available?'البوت يستطيع تعيينها':'البوت لا يستطيع تعيينها')+'</span></div><div class="muted" style="margin-top:6px">Position: '+Number(role.position||0)+'</div>'+(reason?'<div class="muted" style="margin-top:5px;color:#e7a3a3">'+assignmentEscape(reason)+'</div>':'<div class="muted" style="margin-top:5px;color:#86d5ad">متاحة للتعيين بواسطة البوت</div>')+'</div>';
 }).join('')||'<div class="empty" style="grid-column:1/-1">لم يتم إرجاع أي رولات من Discord.</div>';
}`;
  const discordRolesRendererStart=html.indexOf('function renderAssignmentRoles(){');
  const discordRolesRendererEnd=html.indexOf('\nfunction renderAssignmentRolePicker(',discordRolesRendererStart);
  if(discordRolesRendererStart>=0&&discordRolesRendererEnd>discordRolesRendererStart){
    html=html.slice(0,discordRolesRendererStart)+discordRolesRenderer+'\n'+html.slice(discordRolesRendererEnd+1);
  }else console.warn("Discord Roles renderer was not found in the portal asset.");
  const renderOld='async function renderAssignments(){\n if(!currentCanAdmin&&!currentCanManageAssignments)return;\n await loadDepartmentData();\n}';
  const renderNew='async function renderAssignments(){\n if(!currentCanAdmin&&!currentCanManageAssignments)return;\n if(typeof window.loadDepartmentData!=="function"){\n  const message="محمّل بيانات التعيينات غير جاهز. حدّث الصفحة وحاول مرة أخرى.";\n  const status=document.getElementById("unitCardOrderStatus");\n  if(status)status.textContent=message;\n  return;\n }\n await window.loadDepartmentData();\n}';
  if(html.includes(renderOld))html=html.replace(renderOld,renderNew);
  else if(!html.includes('await window.loadDepartmentData();'))console.warn("Global assignments loader was not found for the safe scope patch.");
  const initOld='const photoInput=$("redlineCardPhotoFile");\nbindDesigner();\n$("redlineCardMember")?.addEventListener("change",redrawCard);\nrenderAssignments();';
  const initNew='const photoInput=$("redlineCardPhotoFile");\nif($("redlineCardControls")&&$("redlineCardField")&&$("redlineUnitCardCanvas"))bindDesigner();\n$("redlineCardMember")?.addEventListener("change",redrawCard);\nwindow.loadDepartmentData=loadDepartmentData;\nrenderAssignments();';
  if(html.includes(initOld))html=html.replace(initOld,initNew);
  else if(!html.includes("window.loadDepartmentData=loadDepartmentData;"))console.warn("Department loader export point was not found in the portal script.");
  // Export at IIFE entry as well: function declarations are hoisted, so the
  // global page controller can call the data loader before the rest initializes.
  const iifeOld='(function(){\n"use strict";\nconst DEPTS={swat:"S.W.A.T",sheriff:"SHERIFF",fbi:"FBI"};';
  const iifeNew='(function(){\n"use strict";\nconst DEPTS={swat:"S.W.A.T",sheriff:"SHERIFF",fbi:"FBI"};\nwindow.loadDepartmentData=loadDepartmentData;\nwindow.redlineChooseDepartment=redlineChooseDepartment;';
  if(html.includes(iifeOld))html=html.replace(iifeOld,iifeNew);
  else console.warn("Department IIFE entry was not found for early loader export.");
  const departmentStateExportOld='window.redlineEditMember=redlineEditMember;';
  const departmentStateExportNew='window.redlineEditMember=redlineEditMember;\nwindow.redlineDepartmentState=state;';
  if(!html.includes("window.redlineDepartmentState=state;")&&html.includes(departmentStateExportOld))html=html.replace(departmentStateExportOld,departmentStateExportNew);
  else if(!html.includes("window.redlineDepartmentState=state;"))console.warn("Department state export point was not found.");
  const swatAssignmentSuccessOld='state.selectedId=id;renderWorkspace();renderCardMemberList();redrawCard();\n  if(typeof loadAuditLog==="function")loadAuditLog();';
  const swatAssignmentSuccessNew='state.selectedId=id;renderWorkspace();renderCardMemberList();redrawCard();\n  if(dept==="swat"&&typeof window.closeSwatAssignmentExperienceModal==="function")window.closeSwatAssignmentExperienceModal();\n  if(typeof loadAuditLog==="function")loadAuditLog();';
  if(html.includes(swatAssignmentSuccessOld))html=html.replace(swatAssignmentSuccessOld,swatAssignmentSuccessNew);
  else if(!html.includes('window.closeSwatAssignmentExperienceModal();'))console.warn("S.W.A.T modal success-close hook was not found in the embedded save handler.");
  const sheriffAssignmentSuccessOld='state.selectedId=id;renderWorkspace();renderCardMemberList();redrawCard();\n  if(dept==="swat"&&typeof window.closeSwatAssignmentExperienceModal==="function")window.closeSwatAssignmentExperienceModal();\n  if(typeof loadAuditLog==="function")loadAuditLog();';
  const sheriffAssignmentSuccessNew='state.selectedId=id;renderWorkspace();renderCardMemberList();redrawCard();\n  if(dept==="swat"&&typeof window.closeSwatAssignmentExperienceModal==="function")window.closeSwatAssignmentExperienceModal();\n  if(dept==="sheriff"&&typeof window.closeSheriffAssignmentExperienceModal==="function")window.closeSheriffAssignmentExperienceModal();\n  if(typeof loadAuditLog==="function")loadAuditLog();';
  const fbiAssignmentSuccessOld='state.selectedId=id;renderWorkspace();renderCardMemberList();redrawCard();\n  if(dept==="swat"&&typeof window.closeSwatAssignmentExperienceModal==="function")window.closeSwatAssignmentExperienceModal();\n  if(dept==="sheriff"&&typeof window.closeSheriffAssignmentExperienceModal==="function")window.closeSheriffAssignmentExperienceModal();\n  if(typeof loadAuditLog==="function")loadAuditLog();';
  const fbiAssignmentSuccessNew='state.selectedId=id;renderWorkspace();renderCardMemberList();redrawCard();\n  if(dept==="swat"&&typeof window.closeSwatAssignmentExperienceModal==="function")window.closeSwatAssignmentExperienceModal();\n  if(dept==="sheriff"&&typeof window.closeSheriffAssignmentExperienceModal==="function")window.closeSheriffAssignmentExperienceModal();\n  if(dept==="fbi"&&typeof window.closeFbiAssignmentExperienceModal==="function")window.closeFbiAssignmentExperienceModal();\n  if(typeof loadAuditLog==="function")loadAuditLog();';
  if(html.includes(fbiAssignmentSuccessOld))html=html.replace(fbiAssignmentSuccessOld,fbiAssignmentSuccessNew);
  else if(!html.includes('window.closeFbiAssignmentExperienceModal();'))console.warn("FBI modal close hook was not found in embedded HTML.");

  if(html.includes(sheriffAssignmentSuccessOld))html=html.replace(sheriffAssignmentSuccessOld,sheriffAssignmentSuccessNew);
  else if(!html.includes('window.closeSheriffAssignmentExperienceModal();'))console.warn("SHERIFF assignment modal success-close hook was not found in the embedded portal source.");

  // Attendance roster visibility: list every active staff profile and show live Discord role status.
  const attendanceSubtitleOld='<div class="sub">متابعة حاملي رتبة SWAT الحالية مع سجل المفصولين من روم البصمة في Discord</div>';
  const attendanceSubtitleNew='<div class="sub">عرض جميع ملفات الموظفين النشطة مع توضيح حالة عضوية Discord ورتبة SWAT مباشرة</div>';
  if(html.includes(attendanceSubtitleOld))html=html.replace(attendanceSubtitleOld,attendanceSubtitleNew);
  const attendanceCountOld='<div class="panel"><div class="muted">الأعضاء النشطون</div><strong id="attendanceMemberCount">0</strong></div>';
  const attendanceCountNew='<div class="panel"><div class="muted">أعضاء يحملون رتبة SWAT</div><strong id="attendanceMemberCount">0</strong></div>';
  if(html.includes(attendanceCountOld))html=html.replace(attendanceCountOld,attendanceCountNew);
  const attendanceExemptOld='<div class="panel"><div class="muted">معفون من البصمة</div><strong id="attendanceExemptCount">0</strong></div>';
  const attendanceExemptNew=attendanceExemptOld+'\n  <div class="panel"><div class="muted">ملفات لا تحمل رتبة SWAT حاليًا</div><strong id="attendanceUnmatchedCount">0</strong></div>';
  if(html.includes(attendanceExemptOld)&&!html.includes('id="attendanceUnmatchedCount"'))html=html.replace(attendanceExemptOld,attendanceExemptNew);
  const attendanceGridOld='#page-attendance .attendance-summary{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:12px;margin-bottom:15px}';
  if(html.includes(attendanceGridOld))html=html.replace(attendanceGridOld,'#page-attendance .attendance-summary{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:12px;margin-bottom:15px}');
  const attendanceExemptSetOld="  set('attendanceExemptCount',exempt);";
  const attendanceExemptSetNew=attendanceExemptSetOld+"\n  set('attendanceUnmatchedCount',attendanceData.members.filter(member=>!member.is_swat_member&&!member.is_owner&&member.warning_status!=='dismissed').length);";
  if(html.includes(attendanceExemptSetOld)&&!html.includes("set('attendanceUnmatchedCount'"))html=html.replace(attendanceExemptSetOld,attendanceExemptSetNew);
  const attendanceBadgeOld=`function attendanceWarningBadge(member){
 if(member.warning_status==='dismissed')return '<span class="attendance-badge dismissed">فصل</span>';
 if(member.is_attendance_exempt)return '<span class="attendance-badge exempt">معفى</span>';
 if(member.is_on_approved_leave)return '<span class="attendance-badge leave">إجازة</span>';
 if(Number(member.warning_level)===2)return '<span class="attendance-badge warn">الإنذار الثاني</span>';
 if(Number(member.warning_level)===1)return '<span class="attendance-badge warn">الإنذار الأول</span>';
 return '<span class="attendance-badge present">بدون إنذار</span>';
}`;
  const attendanceBadgeNew=`function attendanceWarningBadge(member){
 let warningBadge='';
 if(member.warning_status==='dismissed')warningBadge='<span class="attendance-badge dismissed">فصل</span>';
 else if(member.is_attendance_exempt)warningBadge='<span class="attendance-badge exempt">معفى</span>';
 else if(member.is_on_approved_leave)warningBadge='<span class="attendance-badge leave">إجازة</span>';
 else if(Number(member.warning_level)===2)warningBadge='<span class="attendance-badge warn">الإنذار الثاني</span>';
 else if(Number(member.warning_level)===1)warningBadge='<span class="attendance-badge warn">الإنذار الأول</span>';
 else warningBadge='<span class="attendance-badge present">بدون إنذار</span>';
 if(member.is_owner)return '<span class="attendance-badge exempt">مالك السيرفر • مستثنى من رتبة SWAT</span>';
 if(member.is_swat_member)return warningBadge;
 const roleBadge=member.discord_membership_status==='missing_swat_role'
  ?'<span class="attendance-badge warn">رتبة SWAT غير موجودة</span>'
  :'<span class="attendance-badge absent">العضو غير موجود في السيرفر</span>';
 return roleBadge+' '+warningBadge;
}`;
  if(html.includes(attendanceBadgeOld))html=html.replace(attendanceBadgeOld,attendanceBadgeNew);
  const attendanceOwnerGuardOld=" if(!member.is_swat_member)return english?'Only active SWAT members can use this action.':'الإجراء متاح لأعضاء SWAT النشطين فقط.';";
  const attendanceOwnerGuardNew=" if(member.is_owner)return english?'Server owner is exempt from SWAT attendance discipline.':'مالك السيرفر مستثنى من إجراءات بصمة SWAT.';"+String.fromCharCode(10)+attendanceOwnerGuardOld;
  if(html.includes(attendanceOwnerGuardOld))html=html.replace(attendanceOwnerGuardOld,attendanceOwnerGuardNew);
  const attendanceNoteOld='يعرض السجل حاملي رتبة SWAT الحالية بعد التحقق من Discord مباشرة، ويُبقي المفصولين ظاهرين لسجلهم التأديبي.';
  const attendanceNoteNew='يعرض السجل جميع ملفات الموظفين النشطة، ويُظهر بوضوح ما إذا كان العضو موجودًا في Discord ويحمل رتبة SWAT. لا يمكن تنفيذ إجراء تأديبي إلا بعد التحقق من رتبة SWAT الحالية. ويظل المفصولون ظاهرين لسجلهم التأديبي.';
  if(html.includes(attendanceNoteOld))html=html.replace(attendanceNoteOld,attendanceNoteNew);
  const startMarker='<section class="page" id="page-assignments">';
  const endMarker='<section class="page" id="page-warnings">';
  const start=html.indexOf(startMarker),end=html.indexOf(endMarker,start);
  if(start<0||end<0){
    console.error("REDLINE assignment overlay: expected page boundaries were not found; serving the original portal page.");
    const headers=new Headers(response.headers);
    headers.delete("content-length");
    headers.set("cache-control","no-store");
    return new Response(html,{status:response.status,statusText:response.statusText,headers});
  }
  html=html.slice(0,start)+ASSIGNMENT_PAGE+html.slice(end);
  const legacyCardButtonStyle='<style id="redlineHideLegacySwatCardButton">#openRedlineCardManagerButton{display:none!important}</style>';
  const assignmentsHeadEnd=html.toLowerCase().indexOf("</head>");
  if(assignmentsHeadEnd>=0&&!html.includes('id="redlineHideLegacySwatCardButton"'))html=html.slice(0,assignmentsHeadEnd)+legacyCardButtonStyle+html.slice(assignmentsHeadEnd);
  const orderSaveButton='<button class="btn primary" id="saveUnitCardOrderButton" type="button" onclick="saveUnitCardOrder()" disabled>حفظ الترتيب</button>';
  const bodyEnd=html.toLowerCase().lastIndexOf("</body>");
  if(bodyEnd<0)return new Response(html,{status:response.status,headers:{"content-type":"text/html; charset=utf-8","cache-control":"no-store"}});
  html=html.slice(0,bodyEnd)+CITY_RANK_RUNTIME_PATCH+"\n"+REDLINE_CARD_MANAGER_RUNTIME_PATCH+"\n"+SWAT_UNIT_BANNER_RUNTIME_PATCH+"\n"+RESIGNATION_RUNTIME_PATCH+"\n"+ASSIGNMENT_HUB_RUNTIME_PATCH+"\n"+SWAT_DEPARTMENT_RUNTIME_PATCH+"\n"+SHERIFF_DEPARTMENT_RUNTIME_PATCH+"\n"+FBI_DEPARTMENT_RUNTIME_PATCH+"\n"+SWAT_ASSIGNMENT_EXPERIENCE_RUNTIME_PATCH+"\n"+SHERIFF_ASSIGNMENT_EXPERIENCE_RUNTIME_PATCH+"\n"+FBI_ASSIGNMENT_EXPERIENCE_RUNTIME_PATCH+"\n"+REDLINE_STARTUP_AND_DISCORD_ROLES_RUNTIME_PATCH+"\n"+REDLINE_TRIPLE_CARD_EDITOR_RUNTIME_PATCH+"\n"+REDLINE_UNIT_CARD_WORKFLOW_RUNTIME_PATCH+"\n"+REDLINE_DESIGN_LAYER_TAGS+"\n"+html.slice(bodyEnd);
  // Keep the original portal assignment controller from the ASSETS page. Do not override its handlers.
  const headers=new Headers(response.headers);
  headers.delete("content-length");
  headers.delete("etag");
  headers.set("content-type","text/html; charset=utf-8");
  headers.set("cache-control","no-store");
  return new Response(html,{status:response.status,statusText:response.statusText,headers});
}
export default {
  async fetch(request,env,ctx) {
    syncProcessEnvironment(env);
    const url=new URL(request.url);
    const staticResponse=serveStaticAsset(request);
    if(staticResponse)return staticResponse;

    if(url.pathname==="/api/admin/members"){
      try{return await fetchDepartmentApi(request,url);}
      catch(error){
        console.error(JSON.stringify({event:"department_api_overlay_error",message:error?.message||"unknown"}));
        return Response.json({error:"An internal server error occurred."},{status:500,headers:{"cache-control":"no-store"}});
      }
    }
    if(url.pathname==="/api/audit/log"){
      try{return await fetchAuditLogApi(request,url);}
      catch(error){
        console.error(JSON.stringify({event:"audit_log_overlay_error",message:error?.message||"unknown"}));
        return Response.json({error:"An internal server error occurred."},{status:500,headers:{"cache-control":"no-store"}});
      }
    }
    if(url.pathname==="/api/notifications/send"){
      try{return await fetchNotificationsSendApi(request,url);}
      catch(error){
        console.error(JSON.stringify({event:"notifications_send_overlay_error",message:error?.message||"unknown"}));
        return Response.json({error:"An internal server error occurred."},{status:500,headers:{"cache-control":"no-store"}});
      }
    }
    if(url.pathname==="/"||url.pathname==="/index.html"||url.pathname==="/_redline-command"){
      try{
        const response=await env.ASSETS.fetch(request);
        return await transformUpdatedIndexResponse(response);
      }
      catch(error){
        console.error("REDLINE assignment overlay failed; serving the unmodified portal page:",error?.message||"unknown");
        return await env.ASSETS.fetch(request);
      }
    }
    if(!url.pathname.startsWith("/api/")){
      return await env.ASSETS.fetch(request);
    }
    return Response.json({error:"API route not found"},{status:404,headers:{"cache-control":"no-store"}});
  }
};
