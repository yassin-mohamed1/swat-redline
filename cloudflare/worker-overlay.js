
import legacy from "./legacy.js";
import adminMembers from "../api/admin/members.js";

const ASSIGNMENT_PAGE = "<section class=\"page\" id=\"page-assignments\">\n<style>\n#page-assignments .assignment-summary{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px;margin-bottom:15px}\n#page-assignments .assignment-summary .panel{padding:15px}\n#page-assignments .assignment-summary strong{font-size:27px;display:block}\n#page-assignments .assignment-toolbar{display:flex;gap:9px;flex-wrap:wrap;align-items:center}\n#page-assignments .assignment-input{display:block;box-sizing:border-box;background:#101216;color:#e8e9ec;border:1px solid #353a43;border-radius:8px;padding:11px 12px;font:inherit;min-height:42px}\n#page-assignments .assignment-input:focus{outline:2px solid rgba(217,39,53,.35);border-color:#d92735}\n#page-assignments .assignment-modal{position:fixed;inset:0;z-index:10030;background:rgba(0,0,0,.76);display:flex;align-items:center;justify-content:center;padding:18px;overflow:auto}\n#page-assignments .assignment-modal[hidden]{display:none!important}\n#page-assignments .assignment-modal-card{width:min(700px,100%);max-height:min(92vh,940px);overflow:auto;background:#111318;border:1px solid #3b414b;border-radius:15px;box-shadow:0 24px 80px rgba(0,0,0,.6)}\n#page-assignments .assignment-modal-head{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:17px 19px;border-bottom:1px solid #2b3038}\n#page-assignments .assignment-modal-body{padding:19px;display:grid;gap:15px}\n#page-assignments .assignment-field{display:grid;gap:7px}\n#page-assignments .assignment-actions{display:flex;gap:9px;flex-wrap:wrap}\n#page-assignments .assignment-role-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:9px}\n#page-assignments .assignment-role-card{padding:11px;border:1px solid #343a44;background:#15181d;border-radius:9px}\n#page-assignments .assignment-role-card.unavailable{opacity:.55}\n#page-assignments .assignment-role-choice{display:flex;align-items:flex-start;gap:9px;padding:10px;border:1px solid #343a44;background:#15181d;border-radius:9px;cursor:pointer;min-width:0}\n#page-assignments .assignment-role-choice input{margin-top:3px;accent-color:#d92735;flex:0 0 auto}\n#page-assignments .assignment-role-choice span{display:grid;gap:4px;min-width:0}\n#page-assignments .assignment-role-choice small{color:#9ba0aa;font-size:10px;line-height:1.5;overflow-wrap:anywhere}\n#page-assignments .assignment-role-choice.unavailable{opacity:.55;cursor:not-allowed}\n#page-assignments .unit-order-list{display:grid;gap:8px}\n#page-assignments .unit-order-row{display:grid;grid-template-columns:42px minmax(0,1fr) auto;align-items:center;gap:12px;padding:10px 12px;border:1px solid #303744;background:#11151c;border-radius:10px}\n#page-assignments .unit-order-number{width:32px;height:32px;display:grid;place-items:center;border-radius:9px;background:rgba(217,39,53,.13);color:#fff;font-weight:800}\n#page-assignments .unit-order-meta{min-width:0;display:grid;gap:3px}\n#page-assignments .unit-order-meta small{color:#9ba4b2;overflow-wrap:anywhere}\n#page-assignments .unit-order-controls{display:flex;gap:6px;flex-wrap:wrap;justify-content:flex-end}\n#page-assignments .unit-order-controls .btn{min-width:72px;padding:7px 10px}\n#page-assignments .unit-order-controls .btn:disabled{opacity:.3;cursor:not-allowed}\n#page-assignments .unit-order-status{font-size:12px;color:#aab4c2}\n\n#page-assignments .unit-order-status.dirty{color:#ffc46b}\nbody.redline-card-manager-open{overflow:hidden}\n.redline-card-manager-backdrop{position:fixed;inset:0;z-index:12000;display:flex;align-items:center;justify-content:center;padding:clamp(8px,2vw,24px);background:rgba(3,5,8,.9);backdrop-filter:blur(9px)}\n.redline-card-manager-backdrop[hidden]{display:none!important}\n.redline-card-manager{width:min(1500px,100%);height:min(96vh,1200px);display:flex;flex-direction:column;overflow:hidden;border:1px solid #454b56;border-radius:16px;background:linear-gradient(145deg,#141923,#090d13);box-shadow:0 28px 110px #000d}\n.redline-card-manager-head{flex:0 0 auto;display:flex;align-items:center;justify-content:space-between;gap:16px;padding:16px 20px;border-bottom:1px solid #303744;background:linear-gradient(100deg,#1c202b,#11151d)}\n.redline-card-manager-heading{min-width:0;display:grid;gap:4px}\n.redline-card-manager-heading h2{margin:0;color:#fff;font-size:19px;font-weight:800}\n.redline-card-manager-heading p{margin:0;color:#aab2c0;font-size:12px;line-height:1.7}\n.redline-card-manager-close{flex:0 0 auto;min-width:88px}\n.redline-card-manager-body{flex:1;min-height:0;overflow:auto;padding:18px;overscroll-behavior:contain}\n#swatUnitBannerEditorPanel{margin-top:18px}\n#swatUnitBannerCanvas{display:block;width:100%;height:auto;aspect-ratio:2/1;border:1px solid #39485a;border-radius:12px;background:#10141b;box-shadow:0 18px 38px #0006;touch-action:none}\n.swat-unit-banner-layout{display:grid;grid-template-columns:minmax(0,1.1fr) minmax(280px,.9fr);gap:16px;align-items:start}\n.swat-unit-banner-preview-column{min-width:0}\n.swat-unit-banner-controls{display:grid;gap:12px;align-content:start}\n.swat-unit-banner-controls .redline-field{min-width:0}\n.swat-unit-banner-controls input[type=color]{width:44px;height:32px;padding:0;border:0;background:transparent}\n.swat-unit-banner-two-col{display:grid;grid-template-columns:1fr 1fr;gap:10px}\n.swat-unit-banner-inline{display:flex;align-items:center;gap:9px;flex-wrap:wrap;margin-top:8px}\n.swat-unit-banner-opacity{display:flex;align-items:center;gap:10px}\n.swat-unit-banner-opacity input{flex:1;accent-color:#ed3545}\n.swat-unit-banner-opacity output{min-width:38px;color:#f0939b;font-size:11px}\n.swat-unit-banner-range label{display:flex;align-items:center;justify-content:space-between;gap:10px}\n.swat-unit-banner-range output{font:10px monospace;color:#f0939b}\n.swat-unit-banner-range input[type=range]{accent-color:#ed3545;padding:0}\n@media(max-width:900px){.swat-unit-banner-layout{grid-template-columns:1fr}.swat-unit-banner-preview-column{max-width:900px;width:100%;margin:auto}}\n@media(max-width:520px){.swat-unit-banner-two-col{grid-template-columns:1fr}.redline-card-manager-body{padding:10px}#swatUnitBannerCanvas{border-radius:8px}}\n\n.redline-card-manager-body #redlineDepartmentTabs{margin-top:0}\n@media(max-width:760px){.redline-card-manager-backdrop{padding:0}.redline-card-manager{width:100%;height:100dvh;max-height:100dvh;border-radius:0;border:0}.redline-card-manager-head{padding:13px}.redline-card-manager-heading h2{font-size:16px}.redline-card-manager-heading p{font-size:11px}.redline-card-manager-body{padding:12px}.redline-card-manager-close{min-width:72px;padding:8px 10px}}\n\n@media(max-width:640px){#page-assignments .unit-order-row{grid-template-columns:34px minmax(0,1fr)}#page-assignments .unit-order-controls{grid-column:1/-1;justify-content:flex-start}}\n\n\n@media(max-width:760px){#page-assignments .assignment-summary{grid-template-columns:repeat(2,minmax(0,1fr))}#page-assignments .assignment-role-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}\n</style>\n<div class=\"sectionhead\">\n <div><h2>التعيينات والنداءات</h2><div class=\"sub\">إدارة مستقلة لقطاعات S.W.A.T وSheriff وFBI، مع أدوات بطاقات SWAT UNITS</div></div>\n <div style=\"display:flex;gap:8px;flex-wrap:wrap\">\n  <button class=\"btn primary\" id=\"openRedlineCardManagerButton\" type=\"button\" onclick=\"openRedlineCardManager()\">إضافة عضو إلى SWAT UNITS</button>\n  <button class=\"btn\" type=\"button\" onclick=\"renderAssignments()\">↻ تحديث البيانات</button>\n </div>\n</div>\n<div class=\"redline-dept-tabs\" id=\"redlineDepartmentTabs\">\n <button class=\"redline-dept-tab active\" data-dept=\"swat\" onclick=\"redlineChooseDepartment('swat')\"><span class=\"symbol\">🛡️</span> S.W.A.T <small>رتب السوات وأكواد Alpha</small></button>\n <button class=\"redline-dept-tab\" data-dept=\"sheriff\" onclick=\"redlineChooseDepartment('sheriff')\"><span class=\"symbol\">⭐</span> SHERIFF <small>رتب وأكواد الشريف</small></button>\n <button class=\"redline-dept-tab\" data-dept=\"fbi\" onclick=\"redlineChooseDepartment('fbi')\"><span class=\"symbol\">🕵️</span> FBI <small>رتب وأكواد المكتب الفيدرالي</small></button>\n <button class=\"redline-dept-tab\" data-dept=\"discord\" onclick=\"redlineChooseDepartment('discord')\"><span class=\"symbol\">⚙️</span> Discord Roles <small>تعيينات الإدارة والصلاحيات فقط</small></button>\n</div>\n<div id=\"redlineDepartmentNotice\" class=\"redline-warning redline-hidden\" style=\"margin-bottom:12px\"></div>\n<div id=\"redlineDepartmentWorkspace\" class=\"redline-dept-workspace\"></div>\n\n<div class=\"assignment-summary\">\n <div class=\"panel\"><div class=\"muted\">إجمالي أفراد الدليل</div><strong id=\"assignmentTotal\">0</strong></div>\n <div class=\"panel\"><div class=\"muted\">تعيينات S.W.A.T</div><strong id=\"assignmentAssigned\">0</strong></div>\n <div class=\"panel\"><div class=\"muted\">تعيينات SHERIFF</div><strong id=\"assignmentUnassigned\">0</strong></div>\n <div class=\"panel\"><div class=\"muted\">تعيينات FBI</div><strong id=\"assignmentInGuild\">0</strong></div>\n</div>\n<div id=\"assignmentBotNotice\" class=\"notice\" style=\"display:none;margin:0 0 14px\"></div>\n<div id=\"assignmentSyncNotice\" class=\"notice\" style=\"display:none;margin:0 0 14px\"></div>\n<div class=\"panel\" id=\"unitCardOrderPanel\" style=\"margin-bottom:14px\">\n <div class=\"panelhead\">\n  <div><h3>ترتيب بطاقات الوحدات</h3><span class=\"sub\">رتّب أعضاء SWAT UNITS. سيتم تفعيل النشر الجماعي بنفس القالب بعد اعتماد معاينة بطاقة العضو الأولى.</span></div>\n  <span class=\"tag gray\" id=\"unitCardOrderCount\">0 بطاقة</span>\n </div>\n <div class=\"panelbody\">\n  <div class=\"unit-order-status\" id=\"unitCardOrderStatus\" aria-live=\"polite\">جارٍ تحميل ترتيب البطاقات...</div>\n  <div class=\"unit-order-list\" id=\"unitCardOrderRows\" style=\"margin-top:11px\"></div>\n  <div class=\"assignment-actions\" style=\"justify-content:space-between;margin-top:14px\">\n   <button class=\"btn\" type=\"button\" onclick=\"resetUnitCardOrderToAlpha()\">ترتيب حسب Alpha</button>\n   <button class=\"btn primary\" id=\"saveUnitCardOrderButton\" type=\"button\" onclick=\"saveUnitCardOrder()\" disabled>حفظ الترتيب</button>\n  </div>\n  <div class=\"assignment-actions\" style=\"justify-content:space-between;margin-top:12px;padding-top:12px;border-top:1px solid #303744\">\n   <button class=\"btn danger\" id=\"clearUnitChannelButton\" type=\"button\" onclick=\"clearUnitChannelMessages()\">مسح كل رسائل الروم</button>\n   <button class=\"btn primary\" id=\"publishUnitCardsButton\" type=\"button\" disabled title=\"سيتم تفعيله بعد اعتماد بطاقة SWAT UNITS الموحدة\">النشر الجماعي بعد اعتماد القالب</button>\n  </div>\n  <div class=\"muted\" style=\"margin-top:10px;line-height:1.8\">ملاحظة: مسح رسائل الروم إجراء نهائي للرسائل فقط. النشر الجماعي متوقف مؤقتًا حتى نعتمد شكل البطاقة الموحدة ونتأكد من نتيجة عضو واحد.</div>\n </div>\n</div>\n<div id=\"redlineCardManagerModal\" class=\"redline-card-manager-backdrop\" hidden aria-hidden=\"true\">\n <section class=\"redline-card-manager\" role=\"dialog\" aria-modal=\"true\" aria-labelledby=\"redlineCardManagerTitle\">\n  <header class=\"redline-card-manager-head\">\n   <div class=\"redline-card-manager-heading\">\n    <h2 id=\"redlineCardManagerTitle\">إضافة عضو إلى SWAT UNITS</h2>\n    <p>اختَر العضو والقطاع، واضبط City Rank وكود النداء ورتب Discord، ثم جهّز البطاقة وانشرها.</p>\n   </div>\n   <button class=\"btn danger redline-card-manager-close\" type=\"button\" onclick=\"closeRedlineCardManager()\">إغلاق ✕</button>\n  </header>\n  <div class=\"redline-card-manager-body\" id=\"redlineCardManagerBody\">\n   <section class=\"panel\" id=\"swatUnitBannerEditorPanel\" style=\"margin-top:16px\">\n    <div class=\"panelhead\"><div><h3>تصميم بطاقة SWAT UNITS الموحدة</h3><span class=\"sub\">قالب واحد محفوظ لكل الأعضاء؛ الاسم وCity Rank وCall Sign وصورة العضو تتغير تلقائيًا حسب العضو المختار.</span></div><span class=\"tag gray\" id=\"swatUnitBannerStateTag\">تحميل البيانات...</span></div>\n    <div class=\"panelbody\" id=\"swatUnitBannerEditorContent\"><div class=\"notice\">جاري تحميل أعضاء SWAT UNITS...</div></div>\n   </section>\n  </div>\n </section>\n</div>\n<div id=\"legacyAssignmentMarkup\" class=\"redline-hidden\" aria-hidden=\"true\"><div class=\"panel\">\n <div class=\"panelhead\"><div><h3>دليل الأفراد والتعيينات</h3><span class=\"sub\">كل عضو يظهر هنا مع رتب Discord والتعيين وكود النداء ورتبته الرسمية في المدينة، مع إمكانية نشر هويته في روم الهويات.</span></div><span class=\"tag gray\" id=\"assignmentMemberCount\">0 عضو</span></div>\n <div class=\"panelbody\">\n  <div class=\"assignment-toolbar\" style=\"margin-bottom:12px\">\n   <input id=\"assignmentSearch\" class=\"assignment-input\" style=\"flex:1;min-width:220px\" placeholder=\"ابحث باسم العضو أو Discord ID أو كود النداء...\" oninput=\"renderAssignmentRows()\">\n   <select id=\"assignmentFilter\" class=\"assignment-input\" style=\"min-width:170px\" onchange=\"renderAssignmentRows()\">\n    <option value=\"all\">كل الأعضاء</option><option value=\"assigned\">لديهم تعيين</option><option value=\"unassigned\">بدون تعيين</option><option value=\"outside\">ليسوا في السيرفر</option><option value=\"inactive\">حسابات موقوفة</option>\n   </select>\n  </div>\n  <div class=\"tablewrap\"><table><thead><tr><th>الفرد</th><th>Discord ID</th><th>رتبته الحالية في Discord</th><th>التعيين المسجل بالموقع</th><th>كود النداء</th><th>City Rank</th><th>حالة الحساب</th><th>هوية Discord</th><th>إدارة</th></tr></thead><tbody id=\"assignmentRows\"><tr><td colspan=\"9\">جارٍ تحميل الأعضاء...</td></tr></tbody></table></div>\n  <div class=\"muted\" style=\"margin-top:10px;line-height:1.8\">يمكن إضافة عضو يدويًا باستخدام Discord ID دون تسجيل دخوله للموقع. يجب أن يكون العضو موجودًا بالفعل في سيرفر Discord حتى يستطيع البوت جلب اسمه وصورته وإدارة رتبته. لا يتم تعيين رتبة أو كود نداء دون اختيارك وحفظك.</div>\n </div>\n</div>\n<div class=\"panel\" style=\"margin-bottom:15px\">\n <div class=\"panelhead\"><div><h3>رولات الديسكورد</h3><span class=\"sub\">كل رولات السيرفر مرتبة حسب موقعها، مع توضيح الرولات التي يستطيع البوت تعيينها والتي لا يستطيع</span></div><span class=\"tag gray\" id=\"assignmentRoleCount\">0 رتبة</span></div>\n <div class=\"panelbody\"><div id=\"assignmentBotRoleInfo\" class=\"muted\" style=\"margin-bottom:10px\"></div><div class=\"assignment-role-grid\" id=\"assignmentRoleCards\"><div class=\"muted\">جارٍ تحميل رتب Discord...</div></div></div>\n</div>\n<div id=\"assignmentModal\" class=\"assignment-modal\" hidden>\n <div class=\"assignment-modal-card\">\n  <div class=\"assignment-modal-head\">\n   <div><h3 style=\"margin:0\">إدارة تعيين الفرد</h3><div class=\"muted\" id=\"assignmentModalMember\"></div></div>\n   <button class=\"btn\" type=\"button\" onclick=\"closeAssignmentModal()\">إغلاق</button>\n  </div>\n  <div class=\"assignment-modal-body\">\n   <div id=\"assignmentLiveSummary\" class=\"notice\" style=\"margin:0\"></div>\n   <div class=\"assignment-field\">\n    <label>الرتب التي تريد تعيينها</label>\n    <div id=\"assignmentRankOptions\" class=\"assignment-role-grid\" style=\"grid-template-columns:repeat(2,minmax(0,1fr))\"></div>\n    <div class=\"muted\">يمكن اختيار أكثر من رتبة للشخص نفسه. الرتب غير المتاحة للبوت ستظهر مع سبب تعطيلها.</div>\n   </div>\n   <div class=\"assignment-field\">\n    <label for=\"assignmentCityRank\">الرتبة الرسمية في المدينة (City Rank)</label>\n    <select id=\"assignmentCityRank\" class=\"assignment-input\" style=\"width:100%\">\n     <option value=\"\">اختر رتبة المدينة</option>\n     <option value=\"swat_commander\">S.W.A.T COMMANDER</option>\n     <option value=\"deputy_swat_commander\">DEPUTY S.W.A.T COMMANDER</option>\n     <option value=\"swat_team_leader\">S.W.A.T TEAM LEADER</option>\n     <option value=\"swat_supervisor\">S.W.A.T SUPERVISOR</option>\n     <option value=\"swat_operator\">S.W.A.T OPERATOR</option>\n    </select>\n    <div class=\"muted\">هذه رتبة العضو الرسمية في المدينة، مستقلة عن Discord Roles والصلاحيات الإدارية.</div>\n    <button class=\"btn\" type=\"button\" id=\"saveCityRankButton\" onclick=\"saveAssignmentCityRank()\">حفظ City Rank فقط</button>\n   </div>\n   <div class=\"assignment-field\">\n    <div class=\"assignment-toolbar\" style=\"justify-content:space-between\">\n     <label for=\"assignmentCallsignSelect\">كود النداء</label>\n     <button class=\"btn\" type=\"button\" id=\"addCallsignButton\" onclick=\"addNextCallsign()\">＋ إضافة كود نداء جديد</button>\n    </div>\n    <select id=\"assignmentCallsignSelect\" class=\"assignment-input\" style=\"width:100%\"></select>\n    <div id=\"assignmentCallsignAvailability\" class=\"muted\" aria-live=\"polite\">الأكواد المحجوزة لأعضاء آخرين تظهر معطّلة.</div>\n   </div>\n   <div id=\"assignmentActionStatus\" class=\"muted\" aria-live=\"polite\"></div>\n   <div class=\"assignment-actions\">\n    <button class=\"btn primary\" id=\"assignmentSaveButton\" type=\"button\" onclick=\"submitStaffAssignment('assign')\">حفظ التعيين ومزامنة Discord</button>\n    <button class=\"btn danger\" id=\"assignmentRemoveButton\" type=\"button\" onclick=\"submitStaffAssignment('remove')\">إنهاء التعيين وإزالة الرتبة</button>\n    <button class=\"btn\" type=\"button\" onclick=\"closeAssignmentModal()\">إلغاء</button>\n   </div>\n   <div class=\"muted\" style=\"line-height:1.8\">عند الحفظ، سيضيف البوت رتب Discord التي اخترتها ويحفظ التعيين وكود النداء في سجل الموقع. سيحاول إرسال رسالة خاصة رسمية؛ وإذا منع Discord الرسائل الخاصة، سيظل التعيين محفوظًا ولن تُزال الرتب.</div>\n  </div>\n </div>\n</div></div></section>\n"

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
 const observer=new MutationObserver(function(){
  const select=document.getElementById("assignmentCityRank");
  if(select&&select.options.length!==ranks.length+1)ensureCityRankOptions();
  patchOpenHandler();
 });
 observer.observe(document.documentElement,{subtree:true,childList:true});
})();
</script>`;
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

async function fetchUpdatedIndex(request,env,ctx) {
  const response=await legacy.fetch(request,env,ctx);
  const contentType=response.headers.get("content-type")||"";
  if(!response.ok||!contentType.toLowerCase().includes("text/html"))return response;
  let html=await response.text();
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
  const initNew='const photoInput=$("redlineCardPhotoFile");\nbindDesigner();\n$("redlineCardMember")?.addEventListener("change",redrawCard);\nwindow.loadDepartmentData=loadDepartmentData;\nrenderAssignments();';
  if(html.includes(initOld))html=html.replace(initOld,initNew);
  else if(!html.includes("window.loadDepartmentData=loadDepartmentData;"))console.warn("Department loader export point was not found in the portal script.");
  // Export at IIFE entry as well: function declarations are hoisted, so the
  // global page controller can call the data loader before the rest initializes.
  const iifeOld='(function(){\n"use strict";\nconst DEPTS={swat:"S.W.A.T",sheriff:"SHERIFF",fbi:"FBI"};';
  const iifeNew='(function(){\n"use strict";\nconst DEPTS={swat:"S.W.A.T",sheriff:"SHERIFF",fbi:"FBI"};\nwindow.loadDepartmentData=loadDepartmentData;';
  if(html.includes(iifeOld))html=html.replace(iifeOld,iifeNew);
  else console.warn("Department IIFE entry was not found for early loader export.");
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
  const bodyEnd=html.toLowerCase().lastIndexOf("</body>");
  if(bodyEnd<0)return new Response(html,{status:response.status,headers:{"content-type":"text/html; charset=utf-8","cache-control":"no-store"}});
  html=html.slice(0,bodyEnd)+CITY_RANK_RUNTIME_PATCH+"\\n"+REDLINE_CARD_MANAGER_RUNTIME_PATCH+"\\n"+SWAT_UNIT_BANNER_RUNTIME_PATCH+"\\n"+html.slice(bodyEnd);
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
    const url=new URL(request.url);
    if(url.pathname==="/api/admin/members"){
      try{return await fetchDepartmentApi(request,url);}
      catch(error){
        console.error(JSON.stringify({event:"department_api_overlay_error",message:error?.message||"unknown"}));
        return Response.json({error:"An internal server error occurred."},{status:500,headers:{"cache-control":"no-store"}});
      }
    }
    if(url.pathname==="/"||url.pathname==="/index.html"){
      try{return await fetchUpdatedIndex(request,env,ctx);}
      catch(error){
        console.error("REDLINE assignment overlay failed; serving the original portal page:",error?.message||"unknown");
        try {
          return await legacy.fetch(request,env,ctx);
        } catch(fallbackError) {
          console.error("REDLINE original portal fallback failed:",fallbackError?.message||"unknown");
          return new Response("The portal is temporarily unavailable. Please refresh in a moment.",{status:503,headers:{"content-type":"text/plain; charset=utf-8","cache-control":"no-store"}});
        }
      }
    }
    return legacy.fetch(request,env,ctx);
  }
};
