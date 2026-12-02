
import legacy from "./legacy.js";
import adminMembers from "../api/admin/members.js";

const ASSIGNMENT_PAGE = "<section class=\"page\" id=\"page-assignments\">\n<style>\n#page-assignments .assignment-summary{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px;margin-bottom:15px}\n#page-assignments .assignment-summary .panel{padding:15px}\n#page-assignments .assignment-summary strong{font-size:27px;display:block}\n#page-assignments .assignment-toolbar{display:flex;gap:9px;flex-wrap:wrap;align-items:center}\n#page-assignments .assignment-input{display:block;box-sizing:border-box;background:#101216;color:#e8e9ec;border:1px solid #353a43;border-radius:8px;padding:11px 12px;font:inherit;min-height:42px}\n#page-assignments .assignment-input:focus{outline:2px solid rgba(217,39,53,.35);border-color:#d92735}\n#page-assignments .assignment-modal{position:fixed;inset:0;z-index:10030;background:rgba(0,0,0,.76);display:flex;align-items:center;justify-content:center;padding:18px;overflow:auto}\n#page-assignments .assignment-modal[hidden]{display:none!important}\n#page-assignments .assignment-modal-card{width:min(700px,100%);max-height:min(92vh,940px);overflow:auto;background:#111318;border:1px solid #3b414b;border-radius:15px;box-shadow:0 24px 80px rgba(0,0,0,.6)}\n#page-assignments .assignment-modal-head{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:17px 19px;border-bottom:1px solid #2b3038}\n#page-assignments .assignment-modal-body{padding:19px;display:grid;gap:15px}\n#page-assignments .assignment-field{display:grid;gap:7px}\n#page-assignments .assignment-actions{display:flex;gap:9px;flex-wrap:wrap}\n#page-assignments .assignment-role-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:9px}\n#page-assignments .assignment-role-card{padding:11px;border:1px solid #343a44;background:#15181d;border-radius:9px}\n#page-assignments .assignment-role-card.unavailable{opacity:.55}\n#page-assignments .assignment-role-choice{display:flex;align-items:flex-start;gap:9px;padding:10px;border:1px solid #343a44;background:#15181d;border-radius:9px;cursor:pointer;min-width:0}\n#page-assignments .assignment-role-choice input{margin-top:3px;accent-color:#d92735;flex:0 0 auto}\n#page-assignments .assignment-role-choice span{display:grid;gap:4px;min-width:0}\n#page-assignments .assignment-role-choice small{color:#9ba0aa;font-size:10px;line-height:1.5;overflow-wrap:anywhere}\n#page-assignments .assignment-role-choice.unavailable{opacity:.55;cursor:not-allowed}\n#page-assignments .unit-order-list{display:grid;gap:8px}\n#page-assignments .unit-order-row{display:grid;grid-template-columns:42px minmax(0,1fr) auto;align-items:center;gap:12px;padding:10px 12px;border:1px solid #303744;background:#11151c;border-radius:10px}\n#page-assignments .unit-order-number{width:32px;height:32px;display:grid;place-items:center;border-radius:9px;background:rgba(217,39,53,.13);color:#fff;font-weight:800}\n#page-assignments .unit-order-meta{min-width:0;display:grid;gap:3px}\n#page-assignments .unit-order-meta small{color:#9ba4b2;overflow-wrap:anywhere}\n#page-assignments .unit-order-controls{display:flex;gap:6px;flex-wrap:wrap;justify-content:flex-end}\n#page-assignments .unit-order-controls .btn{min-width:72px;padding:7px 10px}\n#page-assignments .unit-order-controls .btn:disabled{opacity:.3;cursor:not-allowed}\n#page-assignments .unit-order-status{font-size:12px;color:#aab4c2}\n#page-assignments .unit-order-status.dirty{color:#ffc46b}\n@media(max-width:640px){#page-assignments .unit-order-row{grid-template-columns:34px minmax(0,1fr)}#page-assignments .unit-order-controls{grid-column:1/-1;justify-content:flex-start}}\n\n\n@media(max-width:760px){#page-assignments .assignment-summary{grid-template-columns:repeat(2,minmax(0,1fr))}#page-assignments .assignment-role-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}\n\n#page-assignments select#assignmentCityRank{color-scheme:dark;background-color:#101216!important;color:#f6f7fa!important}\n#page-assignments select#assignmentCityRank option{background-color:#101216!important;color:#f6f7fa!important}\n\n#page-assignments .city-rank-choice-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin-top:2px;direction:rtl}\n#page-assignments .city-rank-choice{display:flex;align-items:center;gap:10px;min-width:0;min-height:52px;padding:10px 12px;border:1px solid #39465a;border-radius:9px;background:#101a28;color:#edf3fb;cursor:pointer;box-sizing:border-box;transition:border-color .15s,background .15s}\n#page-assignments .city-rank-choice:hover{border-color:#8a9bb2}\n#page-assignments .city-rank-choice:has(input:checked){border-color:#e23b4c;background:rgba(217,39,53,.16);box-shadow:inset 0 0 0 1px rgba(226,59,76,.16)}\n#page-assignments .city-rank-choice input{flex:0 0 auto;width:16px;height:16px;margin:0;accent-color:#e23b4c}\n#page-assignments .city-rank-choice span{display:grid;gap:3px;min-width:0}\n#page-assignments .city-rank-choice b{font-size:12px;line-height:1.5;color:#f4f7fb}\n#page-assignments .city-rank-choice small{font-size:10px;color:#9cabc0;line-height:1.5}\n@media(max-width:520px){#page-assignments .city-rank-choice-grid{grid-template-columns:1fr}}\n</style>\n<div class=\"sectionhead\">\n <div><h2>التعيينات والنداءات</h2><div class=\"sub\">إدارة الرتب الرسمية وأكواد النداء للأعضاء المسجلين في بوابة S.W.A.T. REDLINE</div></div>\n <button class=\"btn\" type=\"button\" onclick=\"renderAssignments()\">↻ تحديث القائمة</button>\n</div>\n<div class=\"assignment-summary\">\n <div class=\"panel\"><div class=\"muted\">أفراد في الدليل</div><strong id=\"assignmentTotal\">0</strong></div>\n <div class=\"panel\"><div class=\"muted\">تعيينات مسجلة</div><strong id=\"assignmentAssigned\">0</strong></div>\n <div class=\"panel\"><div class=\"muted\">بدون تعيين</div><strong id=\"assignmentUnassigned\">0</strong></div>\n <div class=\"panel\"><div class=\"muted\">متصلون بسيرفر Discord</div><strong id=\"assignmentInGuild\">0</strong></div>\n</div>\n<div id=\"assignmentBotNotice\" class=\"notice\" style=\"display:none;margin:0 0 14px\"></div>\n<div id=\"assignmentSyncNotice\" class=\"notice\" style=\"display:none;margin:0 0 14px\"></div>\n<div class=\"panel\" id=\"unitCardOrderPanel\" style=\"margin-bottom:14px\">\n <div class=\"panelhead\">\n  <div><h3>ترتيب بطاقات الوحدات</h3><span class=\"sub\">رتّب البطاقات كما تريد، ثم امسح رسائل الروم وأعد نشرها كلها بنفس الترتيب. الترتيب محفوظ حتى بعد المسح.</span></div>\n  <span class=\"tag gray\" id=\"unitCardOrderCount\">0 بطاقة</span>\n </div>\n <div class=\"panelbody\">\n  <div class=\"unit-order-status\" id=\"unitCardOrderStatus\" aria-live=\"polite\">جارٍ تحميل ترتيب البطاقات...</div>\n  <div class=\"unit-order-list\" id=\"unitCardOrderRows\" style=\"margin-top:11px\"></div>\n  <div class=\"assignment-actions\" style=\"justify-content:space-between;margin-top:14px\">\n   <button class=\"btn\" type=\"button\" onclick=\"resetUnitCardOrderToAlpha()\">ترتيب حسب Alpha</button>\n   <button class=\"btn primary\" id=\"saveUnitCardOrderButton\" type=\"button\" onclick=\"saveUnitCardOrder()\" disabled>حفظ الترتيب</button>\n  </div>\n  <div class=\"assignment-actions\" style=\"justify-content:space-between;margin-top:12px;padding-top:12px;border-top:1px solid #303744\">\n   <button class=\"btn danger\" id=\"clearUnitChannelButton\" type=\"button\" onclick=\"clearUnitChannelMessages()\">مسح كل رسائل الروم</button>\n   <button class=\"btn primary\" id=\"publishUnitCardsButton\" type=\"button\" onclick=\"publishUnitCardsInOrder()\">نشر كل البطاقات بالترتيب</button>\n  </div>\n  <div class=\"muted\" style=\"margin-top:10px;line-height:1.8\">ملاحظة: زر المسح يحذف كل رسائل روم SWAT UNITS المحددة، وبعده زر النشر ينشئ بطاقات الأعضاء من جديد حسب الترتيب المحفوظ. لن تُحذف بيانات الأعضاء أو التعيينات أو أكواد النداء. استخدم المسح فقط بعد التأكد من محتويات الروم.</div>\n </div>\n</div>\n<div class=\"panel\">\n <div class=\"panelhead\"><div><h3>دليل الأفراد والتعيينات</h3><span class=\"sub\">كل عضو يظهر هنا مع رتب Discord والتعيين وكود النداء ورتبته الرسمية في المدينة، مع إمكانية نشر هويته في روم الهويات.</span></div><span class=\"tag gray\" id=\"assignmentMemberCount\">0 عضو</span></div>\n <div class=\"panelbody\">\n  <div class=\"assignment-toolbar\" style=\"margin-bottom:12px\">\n   <input id=\"assignmentSearch\" class=\"assignment-input\" style=\"flex:1;min-width:220px\" placeholder=\"ابحث باسم العضو أو Discord ID أو كود النداء...\" oninput=\"renderAssignmentRows()\">\n   <select id=\"assignmentFilter\" class=\"assignment-input\" style=\"min-width:170px\" onchange=\"renderAssignmentRows()\">\n    <option value=\"all\">كل الأعضاء</option><option value=\"assigned\">لديهم تعيين</option><option value=\"unassigned\">بدون تعيين</option><option value=\"outside\">ليسوا في السيرفر</option><option value=\"inactive\">حسابات موقوفة</option>\n   </select>\n  </div>\n  <div class=\"tablewrap\"><table><thead><tr><th>الفرد</th><th>Discord ID</th><th>رتبته الحالية في Discord</th><th>التعيين المسجل بالموقع</th><th>كود النداء</th><th>City Rank</th><th>حالة الحساب</th><th>هوية Discord</th><th>إدارة</th></tr></thead><tbody id=\"assignmentRows\"><tr><td colspan=\"9\">جارٍ تحميل الأعضاء...</td></tr></tbody></table></div>\n  <div class=\"muted\" style=\"margin-top:10px;line-height:1.8\">يمكن إضافة عضو يدويًا باستخدام Discord ID دون تسجيل دخوله للموقع. يجب أن يكون العضو موجودًا بالفعل في سيرفر Discord حتى يستطيع البوت جلب اسمه وصورته وإدارة رتبته. لا يتم تعيين رتبة أو كود نداء دون اختيارك وحفظك.</div>\n </div>\n</div>\n<div class=\"panel\" style=\"margin-bottom:15px\">\n <div class=\"panelhead\"><div><h3>الرتب المتاحة من سيرفر Discord</h3><span class=\"sub\">القائمة تُقرأ مباشرةً من الرتب الموجودة في السيرفر، ولا تنشئ رتبًا جديدة</span></div><span class=\"tag gray\" id=\"assignmentRoleCount\">0 رتبة</span></div>\n <div class=\"panelbody\"><div id=\"assignmentBotRoleInfo\" class=\"muted\" style=\"margin-bottom:10px\"></div><div class=\"assignment-role-grid\" id=\"assignmentRoleCards\"><div class=\"muted\">جارٍ تحميل رتب Discord...</div></div></div>\n</div>\n<div id=\"assignmentModal\" class=\"assignment-modal\" hidden>\n <div class=\"assignment-modal-card\">\n  <div class=\"assignment-modal-head\">\n   <div><h3 style=\"margin:0\">إدارة تعيين الفرد</h3><div class=\"muted\" id=\"assignmentModalMember\"></div></div>\n   <button class=\"btn\" type=\"button\" onclick=\"closeAssignmentModal()\">إغلاق</button>\n  </div>\n  <div class=\"assignment-modal-body\">\n   <div id=\"assignmentLiveSummary\" class=\"notice\" style=\"margin:0\"></div>\n   <div class=\"assignment-field\">\n    <label>الرتب التي تريد تعيينها</label>\n    <div id=\"assignmentRankOptions\" class=\"assignment-role-grid\" style=\"grid-template-columns:repeat(2,minmax(0,1fr))\"></div>\n    <div class=\"muted\">يمكن اختيار أكثر من رتبة للشخص نفسه. الرتب غير المتاحة للبوت ستظهر مع سبب تعطيلها.</div>\n   </div>\n   <div class=\"assignment-field\">\n    <label for=\"assignmentCityRank\">الرتبة الرسمية في المدينة (City Rank)</label>\n    <select id=\"assignmentCityRank\" class=\"assignment-input\" style=\"display:none\" aria-hidden=\"true\" tabindex=\"-1\"><option value=\"\">اختر رتبة المدينة</option><option value=\"swat_commander\">S.W.A.T COMMANDER</option><option value=\"deputy_swat_commander\">DEPUTY S.W.A.T COMMANDER</option><option value=\"swat_team_leader\">S.W.A.T TEAM LEADER</option><option value=\"swat_supervisor\">S.W.A.T SUPERVISOR</option><option value=\"swat_operator\">S.W.A.T OPERATOR</option></select><div id=\"assignmentCityRankChoices\" class=\"city-rank-choice-grid\" role=\"radiogroup\" aria-label=\"الرتبة الرسمية في المدينة\"><label class=\"city-rank-choice\"><input type=\"radio\" name=\"assignmentCityRankChoice\" value=\"swat_commander\" onchange=\"const s=document.getElementById('assignmentCityRank');s.value=this.value;s.dispatchEvent(new Event('change',{bubbles:true}))\"><span><b>S.W.A.T COMMANDER</b><small>القيادة العامة</small></span></label><label class=\"city-rank-choice\"><input type=\"radio\" name=\"assignmentCityRankChoice\" value=\"deputy_swat_commander\" onchange=\"const s=document.getElementById('assignmentCityRank');s.value=this.value;s.dispatchEvent(new Event('change',{bubbles:true}))\"><span><b>DEPUTY S.W.A.T COMMANDER</b><small>نائب قائد القطاع</small></span></label><label class=\"city-rank-choice\"><input type=\"radio\" name=\"assignmentCityRankChoice\" value=\"swat_team_leader\" onchange=\"const s=document.getElementById('assignmentCityRank');s.value=this.value;s.dispatchEvent(new Event('change',{bubbles:true}))\"><span><b>S.W.A.T TEAM LEADER</b><small>قائد فريق</small></span></label><label class=\"city-rank-choice\"><input type=\"radio\" name=\"assignmentCityRankChoice\" value=\"swat_supervisor\" onchange=\"const s=document.getElementById('assignmentCityRank');s.value=this.value;s.dispatchEvent(new Event('change',{bubbles:true}))\"><span><b>S.W.A.T SUPERVISOR</b><small>مشرف</small></span></label><label class=\"city-rank-choice\"><input type=\"radio\" name=\"assignmentCityRankChoice\" value=\"swat_operator\" onchange=\"const s=document.getElementById('assignmentCityRank');s.value=this.value;s.dispatchEvent(new Event('change',{bubbles:true}))\"><span><b>S.W.A.T OPERATOR</b><small>فرد عمليات</small></span></label></div>\n    <div class=\"muted\">هذه رتبة العضو الرسمية في المدينة، مستقلة عن Discord Roles والصلاحيات الإدارية.</div>\n    <button class=\"btn\" type=\"button\" id=\"saveCityRankButton\" onclick=\"saveAssignmentCityRank()\">حفظ City Rank فقط</button>\n   </div>\n   <div class=\"assignment-field\">\n    <div class=\"assignment-toolbar\" style=\"justify-content:space-between\">\n     <label for=\"assignmentCallsignSelect\">كود النداء</label>\n     <button class=\"btn\" type=\"button\" id=\"addCallsignButton\" onclick=\"addNextCallsign()\">＋ إضافة كود نداء جديد</button>\n    </div>\n    <select id=\"assignmentCallsignSelect\" class=\"assignment-input\" style=\"width:100%\"></select>\n    <div id=\"assignmentCallsignAvailability\" class=\"muted\" aria-live=\"polite\">الأكواد المحجوزة لأعضاء آخرين تظهر معطّلة.</div>\n   </div>\n   <div id=\"assignmentActionStatus\" class=\"muted\" aria-live=\"polite\"></div>\n   <div class=\"assignment-actions\">\n    <button class=\"btn primary\" id=\"assignmentSaveButton\" type=\"button\" onclick=\"submitStaffAssignment('assign')\">حفظ التعيين ومزامنة Discord</button>\n    <button class=\"btn danger\" id=\"assignmentRemoveButton\" type=\"button\" onclick=\"submitStaffAssignment('remove')\">إنهاء التعيين وإزالة الرتبة</button>\n    <button class=\"btn\" type=\"button\" onclick=\"closeAssignmentModal()\">إلغاء</button>\n   </div>\n   <div class=\"muted\" style=\"line-height:1.8\">عند الحفظ، سيضيف البوت رتب Discord التي اخترتها ويحفظ التعيين وكود النداء في سجل الموقع. سيحاول إرسال رسالة خاصة رسمية؛ وإذا منع Discord الرسائل الخاصة، سيظل التعيين محفوظًا ولن تُزال الرتب.</div>\n  </div>\n </div>\n</div>\n\n<script>\n(function(){\n const CITY_RANK_OPTIONS=[\n  [\"swat_commander\",\"S.W.A.T COMMANDER\"],\n  [\"deputy_swat_commander\",\"DEPUTY S.W.A.T COMMANDER\"],\n  [\"swat_team_leader\",\"S.W.A.T TEAM LEADER\"],\n  [\"swat_supervisor\",\"S.W.A.T SUPERVISOR\"],\n  [\"swat_operator\",\"S.W.A.T OPERATOR\"]\n ];\n function ensureCityRankOptions(){\n  const select=document.getElementById(\"assignmentCityRank\");\n  if(!select)return;\n  const existing=Array.from(select.options||[]).map(option=>String(option.value));\n  const complete=CITY_RANK_OPTIONS.every(([value])=>existing.includes(value));\n  if(!complete){\n   const selected=String(select.value||\"\");\n   select.innerHTML='<option value=\"\">اختر رتبة المدينة</option>'+\n    CITY_RANK_OPTIONS.map(([value,label])=>'<option value=\"'+value+'\">'+label+'</option>').join(\"\");\n   if(CITY_RANK_OPTIONS.some(([value])=>value===selected))select.value=selected;\n  }\n  select.style.colorScheme=\"dark\";\n  Array.from(select.options).forEach(option=>{\n   option.style.backgroundColor=\"#101216\";\n   option.style.color=\"#f6f7fa\";\n  });\n }\n ensureCityRankOptions();\n document.addEventListener(\"click\",function(event){\n  if(event.target&&event.target.closest&&event.target.closest('[onclick*=\"openAssignmentModal\"]')){\n   ensureCityRankOptions();\n  }\n },true);\n document.addEventListener(\"DOMContentLoaded\",ensureCityRankOptions,{once:true});\n})();\n</script>\n\n<script>\n(function(){\n function syncCityRankChoices(){\n  const select=document.getElementById(\"assignmentCityRank\");\n  if(!select)return;\n  document.querySelectorAll('input[name=\"assignmentCityRankChoice\"]').forEach(input=>{\n   input.checked=input.value===select.value;\n  });\n }\n const modal=document.getElementById(\"assignmentModal\");\n if(modal&&typeof MutationObserver!==\"undefined\"){\n  new MutationObserver(syncCityRankChoices).observe(modal,{attributes:true,attributeFilter:[\"hidden\"]});\n }\n document.addEventListener(\"change\",event=>{\n  if(event.target&&event.target.id===\"assignmentCityRank\")syncCityRankChoices();\n });\n document.addEventListener(\"click\",event=>{\n  if(event.target&&event.target.closest&&event.target.closest('[onclick*=\"openAssignmentModal\"]'))queueMicrotask(syncCityRankChoices);\n },true);\n syncCityRankChoices();\n})();\n</script></section>\n"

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
  return nodeResponse.toResponse();
}
async function fetchUpdatedIndex(request,env,ctx) {
  const response=await legacy.fetch(request,env,ctx);
  const contentType=response.headers.get("content-type")||"";
  if(!response.ok||!contentType.toLowerCase().includes("text/html"))return response;
  let html=await response.text();
  const startMarker='<section class="page" id="page-assignments">';
  const endMarker='<section class="page" id="page-warnings">';
  const start=html.indexOf(startMarker),end=html.indexOf(endMarker,start);
  if(start<0||end<0){
    console.error("REDLINE assignment overlay: expected page boundaries were not found.");
    return new Response("The updated assignment interface could not be attached to the portal page.",{
      status:503,headers:{"content-type":"text/plain; charset=utf-8","cache-control":"no-store"}
    });
  }
  html=html.slice(0,start)+ASSIGNMENT_PAGE+html.slice(end);
  const bodyEnd=html.toLowerCase().lastIndexOf("</body>");
  if(bodyEnd<0)return new Response(html,{status:response.status,headers:{"content-type":"text/html; charset=utf-8","cache-control":"no-store"}});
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
        console.error("REDLINE assignment overlay failed:",error?.message||"unknown");
        return new Response("The portal could not load the updated page.",{status:503,headers:{"content-type":"text/plain; charset=utf-8","cache-control":"no-store"}});
      }
    }
    return legacy.fetch(request,env,ctx);
  }
};
