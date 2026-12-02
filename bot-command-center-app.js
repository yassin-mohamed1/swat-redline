(() => {
"use strict";
const API="/api/bot/command-center";
const state={data:null,view:"overview",lang:"ar",busy:false};
const $=s=>document.querySelector(s);
const $$=s=>[...document.querySelectorAll(s)];
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const ar=()=>state.lang==="ar";
const t=(a,e)=>ar()?a:e;
function toast(message){const node=$("#toast");node.textContent=message;node.classList.add("show");setTimeout(()=>node.classList.remove("show"),3300);}
function badge(label,kind){return '<span class="badge '+(kind||"")+'">'+label+'</span>';}
function metric(label,value,note){return '<div class="card"><div class="kicker">'+label+'</div><div class="value">'+esc(value)+'</div><div class="caption">'+note+'</div></div>';}
function head(title,description,action){return '<div class="view-head"><div><h1>'+title+'</h1><p>'+description+'</p></div>'+(action||"")+'</div>';}
function apiError(data){return data&&data.error?data.error:t("تعذر تنفيذ العملية.","The request could not be completed.");}
async function request(path,options){const response=await fetch(path,{credentials:"same-origin",cache:"no-store",...(options||{})});const data=await response.json().catch(()=>({}));if(!response.ok)throw new Error(apiError(data));return data;}
async function post(data){return request(API,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(data)});}
function render(){
  const data=state.data||{};
  $$("[data-view]").forEach(button=>button.classList.toggle("active",button.dataset.view===state.view));
  $("#mainView").dir=ar()?"rtl":"ltr";
  if(state.view==="overview")renderOverview(data);
  else if(state.view==="server")renderServer(data);
  else if(state.view==="messages")renderMessages(data);
  else if(state.view==="moderation")renderModeration();
  else if(state.view==="automod")renderAutoMod(data);
  else if(state.view==="logs")renderLogs(data);
  else if(state.view==="welcome")renderWelcome(data);
  else if(state.view==="integrations")renderIntegrations();
  else renderModules(data);
  $("#connectionBadge").textContent=data.connection&&data.connection.rest==="verified"?t("Discord API تم التحقق","Discord API verified"):t("الاتصال غير متاح","Connection unavailable");
  $("#connectionBadge").style.color=data.connection&&data.connection.rest==="verified"?"#7fe5ba":"#f3c477";
}
function renderOverview(data){
  const guild=data.guild||{},bot=data.bot||{},caps=data.capabilities||[];
  $("#mainView").innerHTML=
    head(t("نظرة عامة","Overview"),t("حالة اتصال Discord الفعلية وملخص السيرفر والأنظمة الموجودة في مشروعك.","Verified Discord API connection, server summary and existing project capabilities."))+
    '<div class="grid">'+
      metric(t("السيرفر","Server"),guild.name||"—",t("تم جلب البيانات من Discord","Fetched from Discord"))+
      metric(t("عدد الأعضاء التقريبي","Approx. members"),Number(guild.approximateMemberCount||0).toLocaleString(),t("بحسب Discord","Reported by Discord"))+
      metric(t("الرتب","Roles"),(data.roles||[]).length,t("رتب السيرفر","Server roles"))+
      metric(t("القنوات","Channels"),(data.channels||[]).length,t("قنوات يمكن للبوت قراءتها","Channels visible to the bot"))+
    '</div>'+
    '<div class="grid two">'+
      '<section class="panel"><div class="panel-head"><h2>'+t("هوية البوت","Bot identity")+'</h2>'+badge(t("REST متحقق","REST verified"))+'</div><div class="panel-body">'+
        '<div class="row">'+(bot.avatar?'<img src="'+esc(bot.avatar)+'" alt="" style="width:48px;height:48px;border-radius:14px">':"")+
        '<div><b>'+esc(bot.globalName||bot.username||"S.W.A.T. Bot")+'</b><div class="muted">@'+esc(bot.username||"")+' · '+esc(bot.id||"")+'</div></div></div>'+
        '<p class="muted">'+t("تم التحقق من التوكن وقدرة الموقع على الاتصال بـ Discord REST. هذا لا يؤكد وحده أن عملية Gateway المستمرة تعمل.","The token and Discord REST API are verified. This alone does not prove that the persistent Gateway worker is connected.")+'</p>'+
        badge(t("حالة Gateway غير مقاسة بعد","Gateway heartbeat not measured"),"warn")+
      '</div></section>'+
      '<section class="panel"><div class="panel-head"><h2>'+t("الأنظمة الموجودة حاليًا","Existing capabilities")+'</h2>'+badge(caps.filter(x=>x.status==="existing").length+" "+t("موجود","existing"))+'</div><div class="panel-body"><div class="list">'+
        caps.filter(x=>x.status==="existing"||x.status==="available_now").map(x=>'<div class="item"><span>'+esc(x.label)+'</span>'+badge(x.status==="existing"?t("موجود بالفعل","Existing"):t("متاح الآن","Available now"),x.status==="existing"?"":"warn")+'</div>').join("")+
      '</div></div></section>'+
    '</div>'+
    '<div class="notice">'+t("ملاحظة مهمة: الترحيب التلقائي وAutoMod والتذاكر والمستويات تحتاج مستمعات Gateway وخدمات تشغيل داخل البوت. لن نعرض أي نظام منها على أنه مفعّل قبل تنفيذه واختباره.","Important: welcome automation, AutoMod, tickets and leveling require Gateway event listeners and persistent bot services. They will not be shown as enabled until implemented and tested.")+'</div>';

 $("#mainView").insertAdjacentHTML("beforeend",
  '<section class="panel"><div class="panel-head"><h2>'+t("أدوات S.W.A.T. الموجودة بالفعل","Existing S.W.A.T. tools")+'</h2>'+badge(t("مرتبطة بالبوابة","Linked to portal"))+'</div><div class="panel-body"><div class="row">'+
  '<button class="btn" type="button" data-portal-page="personnel">'+t("الأفراد","Personnel")+'</button>'+
  '<button class="btn" type="button" data-portal-page="warnings">'+t("التحذيرات","Warnings")+'</button>'+
  '<button class="btn" type="button" data-portal-page="messages">'+t("إرسال الرسائل","Messaging")+'</button>'+
  '<button class="btn" type="button" data-portal-page="attendance">'+t("البصمة والإجازات","Attendance & leaves")+'</button>'+
  '<button class="btn" type="button" data-portal-page="audit">'+t("سجل الإدارة","Audit log")+'</button>'+
  '</div><p class="muted">'+t("هذه الوظائف موجودة بالفعل في بوابة S.W.A.T. ويمكن فتحها من هنا.","These capabilities already exist in the S.W.A.T. portal and can be opened here.")+'</p></div></section>');
 Array.prototype.forEach.call(document.querySelectorAll("[data-portal-page]"),button=>button.addEventListener("click",()=>window.parent.postMessage({type:"swat-bot-open-portal-page",page:button.dataset.portalPage},location.origin)));
}
function renderServer(data){
 const roles=data.roles||[],channels=data.channels||[];
 const roleOptions=roles.filter(r=>!r.managed&&r.id!==(data.guild||{}).id).map(r=>'<option value="'+esc(r.id)+'">'+esc(r.name)+' · '+esc(r.id)+'</option>').join("");
 const textChannels=channels.filter(c=>[0,5].includes(c.type));
 $("#mainView").innerHTML=
  head(t("السيرفر والرتب","Server & roles"),t("عرض الرتب والقنوات وإدارة رتب الأعضاء باستخدام اتصال البوت الحالي.","Inspect roles and channels, and manage member roles through the existing bot connection."))+
  '<div class="grid">'+metric(t("الرتب","Roles"),roles.length,t("مرتبة حسب الموقع","Sorted by position"))+
  metric(t("قنوات النصوص","Text channels"),textChannels.length,t("تشمل الإعلانات","Including announcements"))+
  metric(t("قنوات الصوت","Voice channels"),channels.filter(c=>[2,13].includes(c.type)).length,t("صوت ومسرح","Voice and stage"))+
  metric(t("الفئات","Categories"),channels.filter(c=>c.type===4).length,t("تنظيم القنوات","Channel categories"))+'</div>'+
  '<div class="grid two">'+
   '<section class="panel"><div class="panel-head"><h2>'+t("إدارة رتبة عضو","Member role manager")+'</h2></div><div class="panel-body">'+
    '<form id="roleForm"><div class="field"><label>'+t("Discord User ID","Discord User ID")+'</label><input name="userId" inputmode="numeric" pattern="[0-9]{15,22}" required placeholder="123456789012345678"></div>'+
    '<div class="field"><label>'+t("الرتبة","Role")+'</label><select name="roleId" required><option value="">'+t("اختر رتبة","Select role")+'</option>'+roleOptions+'</select></div>'+
    '<div class="row"><button class="btn primary" type="submit" data-action="add_role">'+t("إضافة الرتبة","Add role")+'</button><button class="btn danger" type="submit" data-action="remove_role">'+t("إزالة الرتبة","Remove role")+'</button></div></form>'+
    '<p class="muted">'+t("يتم فحص ترتيب الرتب. لا يمكن تعديل الرتب الأعلى من رتبة البوت أو حساب المالك المحمي.","Role hierarchy is checked. Roles above the bot and the protected owner account cannot be modified.")+'</p>'+
   '</div></section>'+
   '<section class="panel"><div class="panel-head"><h2>'+t("رتب السيرفر","Server roles")+'</h2>'+badge(roles.length)+'</div><div class="panel-body"><div class="list">'+roles.map(r=>'<div class="item"><span><i class="dot" style="background:'+(r.color?"#"+Number(r.color).toString(16).padStart(6,"0"):"#69788b")+'"></i>'+esc(r.name)+'</span><span class="muted">#'+r.position+(r.managed?" · Managed":"")+'</span></div>').join("")+'</div></div></section>'+
  '</div>'+
  '<section class="panel"><div class="panel-head"><h2>'+t("قنوات السيرفر","Server channels")+'</h2>'+badge(channels.length)+'</div><div class="panel-body"><div class="list">'+channels.map(c=>'<div class="item"><span>'+(c.type===2||c.type===13?"◖":c.type===4?"▱":c.type===5?"▤":"#")+' '+esc(c.name)+'</span><span class="muted">'+esc(c.id)+'</span></div>').join("")+'</div></div></section>';
 const roleForm=$("#roleForm");
 roleForm.addEventListener("submit",async event=>{
  event.preventDefault();const action=event.submitter&&event.submitter.dataset.action||"add_role";const values=new FormData(roleForm);
  const payload={action,userId:String(values.get("userId")||"").trim(),roleId:String(values.get("roleId")||"")};
  if(!confirm(t(action==="add_role"?"تأكيد إضافة الرتبة للعضو؟":"تأكيد إزالة الرتبة من العضو؟",action==="add_role"?"Confirm adding the role?":"Confirm removing the role?")))return;
  try{await post(payload);toast(t("تم تحديث رتب العضو.","Member roles updated."));roleForm.reset();}catch(error){toast(error.message);}
 });
}
function mentionPicker(data){
 const roles=(data.roles||[]).filter(role=>role.id!==(data.guild||{}).id);
 const roleOptions=roles.map(role=>'<option value="'+esc(role.id)+'">'+esc(role.name)+'</option>').join("");
 return '<div class="field"><label>'+t("نوع المنشن","Mention type")+'</label>'+
  '<select name="mentionType" data-mention-type>'+
   '<option value="none">'+t("بدون منشن","No mention")+'</option>'+
   '<option value="everyone">@everyone</option>'+
   '<option value="here">@here</option>'+
   '<option value="role">'+t("رتبة / مجموعة","Role / group")+'</option>'+
   '<option value="user">'+t("شخص محدد","Specific member")+'</option>'+
  '</select></div>'+
  '<div class="field" data-mention-role-wrap hidden><label>'+t("اختر الرتبة","Select role")+'</label>'+
   '<select name="mentionRoleId" data-mention-role><option value="">'+t("اختر رتبة من السيرفر","Choose a server role")+'</option>'+roleOptions+'</select></div>'+
  '<div class="field" data-mention-user-wrap hidden><label>'+t("ابحث عن العضو","Find a member")+'</label>'+
   '<input type="search" data-mention-user-query autocomplete="off" placeholder="'+t("اكتب اسم العضو أو اسم المستخدم...","Type a member name or username...")+'">'+
   '<select name="mentionUserId" data-mention-user-results><option value="">'+t("اكتب حرفين على الأقل للبحث","Type at least 2 characters to search")+'</option></select>'+
   '<div class="muted" data-mention-user-status>'+t("سيظهر الأعضاء المطابقون من نفس السيرفر هنا.","Matching members from this server will appear here.")+'</div></div>';
}
function bindMentionPicker(form){
 const type=form.querySelector("[data-mention-type]");
 const roleWrap=form.querySelector("[data-mention-role-wrap]");
 const roleSelect=form.querySelector("[data-mention-role]");
 const userWrap=form.querySelector("[data-mention-user-wrap]");
 const userQuery=form.querySelector("[data-mention-user-query]");
 const userResults=form.querySelector("[data-mention-user-results]");
 const userStatus=form.querySelector("[data-mention-user-status]");
 if(!type||!roleWrap||!roleSelect||!userWrap||!userQuery||!userResults||!userStatus)return;
 const sync=()=>{
  const mode=type.value;
  roleWrap.hidden=mode!=="role";
  userWrap.hidden=mode!=="user";
  roleSelect.required=mode==="role";
  userResults.required=mode==="user";
 };
 type.addEventListener("change",sync);
 sync();
 let timer=null,sequence=0;
 userQuery.addEventListener("input",()=>{
  if(timer)clearTimeout(timer);
  const query=userQuery.value.trim();
  const current=++sequence;
  userResults.innerHTML='<option value="">'+t("اختر عضوًا من نتائج البحث","Select a member from the results")+'</option>';
  if(query.length<2){
   userStatus.textContent=t("اكتب حرفين على الأقل للبحث.","Type at least 2 characters to search.");
   return;
  }
  userStatus.textContent=t("جاري البحث في أعضاء السيرفر...","Searching server members...");
  timer=setTimeout(async()=>{
   try{
    const result=await post({action:"search_members",query});
    if(current!==sequence||userQuery.value.trim()!==query)return;
    const members=Array.isArray(result.members)?result.members:[];
    userResults.innerHTML='<option value="">'+t("اختر العضو المطلوب","Choose the member")+'</option>'+
     members.map(member=>'<option value="'+esc(member.id)+'">'+esc(member.displayName)+(member.username&&member.username!==member.displayName?' · @'+esc(member.username):'')+'</option>').join("");
    userStatus.textContent=members.length?t("تم العثور على "+members.length+" عضو مطابق.","Found "+members.length+" matching member(s)."):t("لم يتم العثور على أعضاء بهذا الاسم.","No members matched that name.");
   }catch(error){
    if(current!==sequence)return;
    userStatus.textContent=error.message;
   }
  },350);
 });
 form.addEventListener("reset",()=>{
  setTimeout(()=>{
   sequence++;
   if(timer)clearTimeout(timer);
   userQuery.value="";
   userResults.innerHTML='<option value="">'+t("اكتب حرفين على الأقل للبحث","Type at least 2 characters to search")+'</option>';
   userStatus.textContent=t("سيظهر الأعضاء المطابقون من نفس السيرفر هنا.","Matching members from this server will appear here.");
   sync();
  },0);
 });
}
function mentionPayload(form){
 const values=new FormData(form);
 const mentionType=String(values.get("mentionType")||"none");
 const mentionTargetId=mentionType==="role"?String(values.get("mentionRoleId")||"").trim()
  :mentionType==="user"?String(values.get("mentionUserId")||"").trim():"";
 return {mentionType,mentionTargetId};
}
function renderMessages(data){
 const channels=(data.channels||[]).filter(c=>[0,5].includes(c.type));
 $("#mainView").innerHTML=head(t("الرسائل والإعلانات","Messages & announcements"),t("إرسال رسالة إلى قناة نصية أو قناة إعلانات داخل سيرفر S.W.A.T.","Send a message to a text or announcement channel in your S.W.A.T. server."))+
 '<section class="panel"><div class="panel-head"><h2>'+t("إنشاء رسالة","Compose message")+'</h2>'+badge(t("إرسال مباشر","Direct send"),"warn")+'</div><div class="panel-body">'+
 '<form id="messageForm"><div class="field"><label>'+t("القناة المستهدفة","Target channel")+'</label><select name="channelId" required><option value="">'+t("اختر القناة","Select channel")+'</option>'+channels.map(c=>'<option value="'+esc(c.id)+'"># '+esc(c.name)+'</option>').join("")+'</select></div>'+
 '<div class="field"><label>'+t("محتوى الرسالة","Message content")+'</label><textarea name="content" maxlength="2000" required placeholder="'+t("اكتب الإعلان أو الرسالة...","Write the announcement or message...")+'"></textarea><div class="muted">'+t("حتى 2000 حرف. اختر نوع المنشن؛ الوضع الافتراضي بدون منشن.","Up to 2,000 characters. Choose a mention type; the default is no mention.")+'</div></div>'+
 mentionPicker(data)+
 '<div class="row"><button class="btn primary" type="submit">'+t("إرسال إلى Discord","Send to Discord")+'</button><button class="btn" type="reset">'+t("مسح","Clear")+'</button></div></form></div></section>'+
 '<div class="notice">'+t("لن تُرسل أي رسالة إلا بعد ضغطك على إرسال وتأكيد العملية. المنشن الجماعي يحتاج تأكيدك، وكل إرسال يُسجّل في سجل الإدارة.","No message is sent until you submit and confirm. Mass mentions require your confirmation, and every send is recorded in the admin audit log.")+'</div>'+
 '<section class="panel"><div class="panel-head"><h2>'+t("محرر رسائل Embed","Embed message builder")+'</h2>'+badge("DISCORD EMBED","neutral")+'</div><div class="panel-body">'+
 '<form id="embedForm"><div class="field"><label>'+t("القناة المستهدفة","Target channel")+'</label><select name="channelId" required><option value="">'+t("اختر القناة","Select channel")+'</option>'+channels.map(c=>'<option value="'+esc(c.id)+'"># '+esc(c.name)+'</option>').join("")+'</select></div>'+
 '<div class="split"><div class="field"><label>'+t("العنوان","Title")+'</label><input name="title" maxlength="256" placeholder="'+t("عنوان الإعلان","Announcement title")+'"></div><div class="field"><label>'+t("لون الشريط","Accent color")+'</label><input type="color" name="color" value="#ed3545" style="height:42px;padding:4px"></div></div>'+
 '<div class="field"><label>'+t("الوصف","Description")+'</label><textarea name="description" maxlength="4096" placeholder="'+t("اكتب تفاصيل الإعلان...","Write the announcement details...")+'"></textarea></div>'+
 '<div class="field"><label>'+t("تذييل الرسالة (اختياري)","Footer (optional)")+'</label><input name="footer" maxlength="2048" placeholder="S.W.A.T. REDLINE"></div>'+
 mentionPicker(data)+
 '<div class="row"><button class="btn primary" type="submit">'+t("إرسال Embed","Send Embed")+'</button><button class="btn" type="reset">'+t("مسح","Clear")+'</button></div></form></div></section>';
 const messageForm=$("#messageForm");
 const embedForm=$("#embedForm");
 bindMentionPicker(messageForm);
 bindMentionPicker(embedForm);
 messageForm.addEventListener("submit",async event=>{
  event.preventDefault();
  const form=event.currentTarget;
  const values=new FormData(form);
  const channelId=String(values.get("channelId")||"");
  const content=String(values.get("content")||"").trim();
  const mention=mentionPayload(form);
  if(!channelId||!content)return;
  if(["role","user"].includes(mention.mentionType)&&!mention.mentionTargetId){toast(t("اختر الرتبة أو العضو المطلوب لمنشن.","Choose the role or member to mention."));return;}
  const confirmation=["everyone","here"].includes(mention.mentionType)
   ?t("تنبيه: سيتم إرسال منشن جماعي إلى "+(mention.mentionType==="everyone"?"@everyone":"@here")+". هل تريد المتابعة؟","Warning: this will send a mass mention to "+(mention.mentionType==="everyone"?"@everyone":"@here")+". Continue?")
   :t("سيتم إرسال الرسالة الآن إلى القناة المحددة. هل تريد المتابعة؟","Send this message to the selected channel now?");
  if(!confirm(confirmation))return;
  try{
   const result=await post({action:"send_message",channelId,content,...mention});
   toast(t("تم إرسال الرسالة إلى #"+result.channelName,"Message sent to #"+result.channelName));
   form.reset();
  }catch(error){toast(error.message);}
 });
 embedForm.addEventListener("submit",async event=>{
  event.preventDefault();
  const form=event.currentTarget;
  const values=new FormData(form);
  const mention=mentionPayload(form);
  const payload={action:"send_embed",channelId:String(values.get("channelId")||""),title:String(values.get("title")||"").trim(),description:String(values.get("description")||"").trim(),footer:String(values.get("footer")||"").trim(),color:String(values.get("color")||"#ed3545"),...mention};
  if(!payload.channelId||(!payload.title&&!payload.description)){toast(t("اختر قناة واكتب عنوانًا أو وصفًا.","Choose a channel and enter a title or description."));return;}
  if(["role","user"].includes(mention.mentionType)&&!mention.mentionTargetId){toast(t("اختر الرتبة أو العضو المطلوب لمنشن.","Choose the role or member to mention."));return;}
  const confirmation=["everyone","here"].includes(mention.mentionType)
   ?t("تنبيه: سيتم إرسال Embed مع منشن جماعي إلى "+(mention.mentionType==="everyone"?"@everyone":"@here")+". هل تريد المتابعة؟","Warning: this embed will include a mass mention to "+(mention.mentionType==="everyone"?"@everyone":"@here")+". Continue?")
   :t("سيتم إرسال Embed الآن إلى القناة المختارة. هل تريد المتابعة؟","Send this embed to the selected channel now?");
  if(!confirm(confirmation))return;
  try{
   const result=await post(payload);
   toast(t("تم إرسال Embed إلى #"+result.channelName,"Embed sent to #"+result.channelName));
   form.reset();
  }catch(error){toast(error.message);}
 });
}
function renderModeration(){
 $("#mainView").innerHTML=head(t("الإشراف والعقوبات","Moderation"),t("تنفيذ Timeout أو Kick أو Ban أو Unban من خلال البوت مع فحص ترتيب الرتب.","Apply Timeout, Kick, Ban or Unban through the bot with role hierarchy checks."))+
 '<section class="panel"><div class="panel-head"><h2>'+t("إجراء إشرافي","Moderation action")+'</h2>'+badge(t("يتطلب تأكيدًا","Confirmation required"),"warn")+'</div><div class="panel-body">'+
 '<form id="moderationForm"><div class="split"><div class="field"><label>Discord User ID</label><input name="userId" inputmode="numeric" pattern="[0-9]{15,22}" required placeholder="123456789012345678"></div>'+
 '<div class="field"><label>'+t("نوع الإجراء","Action")+'</label><select name="kind"><option value="timeout">Timeout</option><option value="kick">Kick</option><option value="ban">Ban</option><option value="unban">Unban</option></select></div></div>'+
 '<div class="field" id="timeoutField"><label>'+t("مدة Timeout بالدقائق","Timeout duration in minutes")+'</label><select name="minutes"><option value="10">10</option><option value="60">60</option><option value="1440">24 hours</option><option value="10080">7 days</option><option value="40320">28 days</option></select></div>'+
 '<div class="field"><label>'+t("السبب","Reason")+'</label><textarea name="reason" maxlength="400" placeholder="'+t("سبب الإجراء وسيُسجل في Discord Audit Log","Reason, recorded in Discord Audit Log")+'"></textarea></div>'+
 '<button class="btn danger" type="submit">'+t("تنفيذ الإجراء","Execute action")+'</button></form></div></section>'+
 '<div class="notice">'+t("الإجراءات الحساسة لا يمكن التراجع عنها دائمًا. تأكد من Discord User ID والسبب. لن يتم استهداف حساب المالك المحمي أو عضو أعلى من البوت في ترتيب الرتب.","Sensitive actions may not be reversible. Verify the User ID and reason. The protected owner and members above the bot hierarchy cannot be targeted.")+'</div>';
 const form=$("#moderationForm"),kind=form.elements.kind,timeout=$("#timeoutField");
 kind.addEventListener("change",()=>timeout.style.display=kind.value==="timeout"?"":"none");
 timeout.style.display=kind.value==="timeout"?"":"none";
 form.addEventListener("submit",async event=>{
  event.preventDefault();const values=new FormData(form);const payload={action:"moderate",userId:String(values.get("userId")||"").trim(),kind:String(values.get("kind")||""),minutes:Number(values.get("minutes")||10),reason:String(values.get("reason")||"").trim()};
  if(!payload.userId)return;
  const names={timeout:"Timeout",kick:"Kick",ban:"Ban",unban:"Unban"};
  if(!confirm(t("تأكيد تنفيذ "+names[payload.kind]+" على العضو "+payload.userId+"؟","Confirm "+names[payload.kind]+" for member "+payload.userId+"?")))return;
  try{await post(payload);toast(t("تم تنفيذ الإجراء بنجاح.","Moderation action completed."));form.reset();timeout.style.display="";}catch(error){toast(error.message);}
 });
}
function renderAutoMod(data){
 const automod=data.automod||{available:false,rules:[]};
 const channels=(data.channels||[]).filter(c=>[0,5].includes(c.type));
 const rules=automod.rules||[];
 const unavailable=!automod.available;
 $("#mainView").innerHTML=
  head(t("الحماية التلقائية","Auto Moderation"),t("إنشاء وإدارة قواعد الحماية الأصلية في Discord. القواعد تعمل من Discord نفسه بعد تفعيلها.","Create and manage native Discord Auto Moderation rules. Discord enforces enabled rules directly."))+
  (unavailable?'<div class="notice">'+t("البوت لم يحصل بعد على صلاحية Manage Server / Manage Guild أو قراءة قواعد AutoMod. امنحه الصلاحية ثم حدّث الصفحة.","The bot does not currently have the Manage Server / Manage Guild permission to read AutoMod rules. Grant the permission and refresh.")+'</div>':'')+
  '<div class="grid">'+metric(t("قواعد الحماية","Protection rules"),rules.length,t("قواعد موجودة في Discord","Rules configured in Discord"))+
  metric(t("القواعد النشطة","Enabled rules"),rules.filter(r=>r.enabled).length,t("يتم تطبيقها من Discord","Enforced by Discord"))+
  metric(t("قواعد الكلمات","Keyword rules"),rules.filter(r=>r.triggerType===1).length,t("فلترة الكلمات والعبارات","Keyword and phrase filtering"))+
  metric(t("منع المنشن الزائد","Mention spam"),rules.filter(r=>r.triggerType===5).length,t("الحد من الإشارات الجماعية","Limit excessive mentions"))+'</div>'+
  '<div class="grid two">'+
   '<section class="panel"><div class="panel-head"><h2>'+t("إنشاء قاعدة حماية","Create a protection rule")+'</h2>'+badge(t("Discord Native","Discord Native"))+'</div><div class="panel-body">'+
    '<form id="autoModCreateForm">'+
     '<div class="field"><label>'+t("اسم القاعدة","Rule name")+'</label><input name="name" maxlength="100" required placeholder="'+t("مثال: منع الكلمات غير المسموحة","Example: Block prohibited words")+'"></div>'+
     '<div class="field"><label>'+t("نوع القاعدة","Rule type")+'</label><select name="kind" id="autoModKind"><option value="keyword">'+t("الكلمات والعبارات الممنوعة","Blocked keywords and phrases")+'</option><option value="mention_spam">'+t("منع الإشارات المتكررة","Excessive mention spam")+'</option></select></div>'+
     '<div class="field" id="autoModKeywordsField"><label>'+t("الكلمات — كل كلمة في سطر","Keywords — one per line")+'</label><textarea name="keywords" maxlength="6500" placeholder="'+t("كلمة ممنوعة\nعبارة ممنوعة","blocked-word\nblocked phrase")+'"></textarea><div class="muted">'+t("حتى 100 كلمة، 60 حرفًا لكل كلمة. Discord سيمنع الرسالة المخالفة.","Up to 100 terms, 60 characters each. Discord blocks matching messages.")+'</div></div>'+
     '<div class="field" id="autoModMentionField" style="display:none"><label>'+t("أقصى عدد من المنشن في الرسالة","Maximum mentions per message")+'</label><select name="mentionLimit"><option value="3">3</option><option value="5" selected>5</option><option value="8">8</option><option value="10">10</option><option value="15">15</option></select></div>'+
     '<div class="field"><label>'+t("قناة تنبيهات الإدارة (اختياري)","Admin alert channel (optional)")+'</label><select name="alertChannelId"><option value="">'+t("بدون تنبيه إضافي","No extra alert")+'</option>'+channels.map(c=>'<option value="'+esc(c.id)+'"># '+esc(c.name)+'</option>').join("")+'</select></div>'+
     '<button class="btn primary" type="submit" '+(unavailable?'disabled':'')+'>'+t("إنشاء وتفعيل القاعدة","Create and enable rule")+'</button>'+
    '</form></div></section>'+
    '<section class="panel"><div class="panel-head"><h2>'+t("قواعد السيرفر الحالية","Current server rules")+'</h2>'+badge(rules.length)+'</div><div class="panel-body">'+
     (rules.length?'<div class="list">'+rules.map(rule=>'<div class="item" style="align-items:flex-start"><div style="min-width:0"><b>'+esc(rule.name)+'</b><div class="muted">'+(rule.triggerType===1?t("فلترة كلمات","Keyword filter") : rule.triggerType===5?t("منع المنشن الزائد","Mention spam"):t("نوع آخر","Other trigger"))+' · '+(rule.triggerType===1?rule.keywordCount+" "+t("كلمة","terms"):rule.mentionLimit+" "+t("منشن","mentions"))+'</div></div><div class="row">'+badge(rule.enabled?t("نشطة","Enabled"):t("متوقفة","Disabled"),rule.enabled?"":"warn")+'<button class="btn" type="button" data-automod-toggle="'+esc(rule.id)+'" data-enabled="'+(!rule.enabled)+'">'+(rule.enabled?t("إيقاف","Disable"):t("تفعيل","Enable"))+'</button><button class="btn danger" type="button" data-automod-delete="'+esc(rule.id)+'">'+t("حذف","Delete")+'</button></div></div>').join("")+'</div>':'<div class="empty">'+t("لا توجد قواعد AutoMod بعد. أنشئ أول قاعدة من النموذج.","No AutoMod rules yet. Create your first rule using the form.")+'</div>')+
    '</div></section>'+
  '</div>'+
  '<div class="notice">'+t("تنبيه: قاعدة الكلمات تستخدم إجراء Block Message. قناة التنبيه اختيارية. تأكد من إعفاء قنوات الإدارة والرتب المناسبة داخل إعدادات Discord قبل تفعيل سياسات واسعة.","Note: keyword rules use the Block Message action. The alert channel is optional. Review exemptions for staff roles and channels in Discord before applying broad policies.")+'</div>';
 const form=$("#autoModCreateForm"),kind=$("#autoModKind"),words=$("#autoModKeywordsField"),mentions=$("#autoModMentionField");
 kind.addEventListener("change",()=>{const keyword=kind.value==="keyword";words.style.display=keyword?"":"none";mentions.style.display=keyword?"none":"";});
 form.addEventListener("submit",async event=>{
  event.preventDefault();const values=new FormData(form);
  const payload={action:"create_automod_rule",name:String(values.get("name")||"").trim(),kind:String(values.get("kind")||""),keywords:String(values.get("keywords")||""),mentionLimit:Number(values.get("mentionLimit")||5),alertChannelId:String(values.get("alertChannelId")||"")};
  if(payload.kind==="keyword"&&!payload.keywords.trim()){toast(t("أدخل كلمة واحدة على الأقل.","Enter at least one keyword."));return;}
  if(!confirm(t("سيتم إنشاء قاعدة وتفعيلها داخل سيرفر Discord. هل تريد المتابعة؟","This will create and enable a rule in your Discord server. Continue?")))return;
  try{await post(payload);toast(t("تم إنشاء قاعدة الحماية وتفعيلها.","Auto Moderation rule created and enabled."));await load();state.view="automod";render();}catch(error){toast(error.message);}
 });
 $("[data-automod-toggle]").forEach(button=>button.addEventListener("click",async()=>{
  const enabled=button.dataset.enabled==="true";
  if(!confirm(t(enabled?"تفعيل قاعدة الحماية؟":"إيقاف قاعدة الحماية؟",enabled?"Enable this protection rule?":"Disable this protection rule?")))return;
  try{await post({action:"toggle_automod_rule",ruleId:button.dataset.automodToggle,enabled});toast(t("تم تحديث حالة القاعدة.","Rule status updated."));await load();state.view="automod";render();}catch(error){toast(error.message);}
 }));
 $("[data-automod-delete]").forEach(button=>button.addEventListener("click",async()=>{
  if(!confirm(t("حذف قاعدة AutoMod نهائيًا؟","Permanently delete this AutoMod rule?")))return;
  try{await post({action:"delete_automod_rule",ruleId:button.dataset.automodDelete});toast(t("تم حذف القاعدة.","Rule deleted."));await load();state.view="automod";render();}catch(error){toast(error.message);}
 }));
}
const LOG_CATEGORY_UI=[
 {id:"messages",title:["الرسائل","Messages"],description:["حذف وتعديل الرسائل والتثبيت والحذف الجماعي","Message delete, edits, pins and bulk deletion"],events:["messageDelete","messageUpdate","messageBulkDelete","messageDeleteAudit","messageBulkDeleteAudit","messagePin","messageUnpin"]},
 {id:"members",title:["الأعضاء","Members"],description:["الدخول والمغادرة وتعديل بيانات العضو","Join, leave and member updates"],events:["memberJoin","memberLeave","memberNicknameUpdate","memberUpdate"]},
 {id:"voice",title:["الرومات الصوتية","Voice channels"],description:["الدخول والخروج والانتقال بين الرومات","Voice join, leave and channel moves"],events:["voiceJoin","voiceLeave","voiceMove"]},
 {id:"roles",title:["الرتب","Roles"],description:["تغييرات رتب الأعضاء والرتب نفسها وترتيبها","Member role changes, role edits and ordering"],events:["memberRoleUpdate","roleCreate","roleUpdate","roleDelete","rolePositionUpdate"]},
 {id:"moderation",title:["الإشراف والعقوبات","Moderation"],description:["Kick وBan وUnban وTimeout وتنظيف ونقل الأعضاء","Kick, ban, unban, timeout, prune and member moves"],events:["kick","memberPrune","ban","unban","timeout","memberMove","memberDisconnect","botAdd"]},
 {id:"channels",title:["القنوات والصلاحيات","Channels & permissions"],description:["إنشاء القنوات وتعديلها وحذفها وكل تغييرات صلاحيات الرتب والأعضاء","Channel changes and all role/member permission overwrite changes"],events:["channelCreate","channelUpdate","channelDelete","channelOverwriteCreate","channelOverwriteUpdate","channelOverwriteDelete","channelPositionUpdate"]},
 {id:"server",title:["إعدادات السيرفر","Server settings"],description:["تغييرات إعدادات السيرفر الرئيسية","Guild-level settings changes"],events:["guildUpdate"]},
 {id:"audit",title:["سجل الإدارة والتكاملات","Audit log & integrations"],description:["الدعوات وWebhooks وAutoMod والفعاليات وThreads وباقي أحداث Audit Log","Invites, webhooks, AutoMod, events, threads and other audit actions"],events:["inviteCreate","inviteUpdate","inviteDelete","webhookCreate","webhookUpdate","webhookDelete","emojiCreate","emojiUpdate","emojiDelete","integrationCreate","integrationUpdate","integrationDelete","stageInstanceCreate","stageInstanceUpdate","stageInstanceDelete","stickerCreate","stickerUpdate","stickerDelete","guildScheduledEventCreate","guildScheduledEventUpdate","guildScheduledEventDelete","threadCreate","threadUpdate","threadDelete","applicationCommandPermissionUpdate","soundboardSoundCreate","soundboardSoundUpdate","soundboardSoundDelete","autoModerationRuleCreate","autoModerationRuleUpdate","autoModerationRuleDelete","autoModerationBlockMessage","autoModerationFlagToChannel","autoModerationUserCommunicationDisabled","autoModerationQuarantineUser","creatorMonetizationRequestCreated","creatorMonetizationTermsAccepted","onboardingPromptCreate","onboardingPromptUpdate","onboardingPromptDelete","onboardingCreate","onboardingUpdate","homeSettingsCreate","homeSettingsUpdate","voiceChannelStatusCreate","voiceChannelStatusDelete","auditLogOther"]}
];
const LOG_EVENT_LABELS={
 messageDelete:["حذف الرسائل","Message deleted"],messageUpdate:["تعديل الرسائل","Message edited"],messageBulkDelete:["حذف مجموعة رسائل","Bulk message delete"],messageDeleteAudit:["سجل حذف رسالة","Message deletion audit"],messageBulkDeleteAudit:["سجل حذف رسائل جماعي","Bulk deletion audit"],messagePin:["تثبيت رسالة","Message pinned"],messageUnpin:["إزالة تثبيت رسالة","Message unpinned"],
 memberJoin:["دخول عضو","Member joined"],memberLeave:["مغادرة عضو","Member left"],memberNicknameUpdate:["تغيير الاسم","Nickname changed"],memberUpdate:["تعديل بيانات عضو","Member updated"],
 voiceJoin:["دخول روم صوتي","Joined voice"],voiceLeave:["خروج من روم صوتي","Left voice"],voiceMove:["انتقال بين الرومات","Moved voice channel"],
 memberRoleUpdate:["تغيير رتب عضو","Member roles changed"],roleCreate:["إنشاء رتبة","Role created"],roleUpdate:["تعديل رتبة","Role updated"],roleDelete:["حذف رتبة","Role deleted"],rolePositionUpdate:["تغيير ترتيب الرتب","Role position changed"],
 kick:["طرد عضو","Member kicked"],memberPrune:["تنظيف أعضاء غير نشطين","Member prune"],ban:["حظر عضو","Member banned"],unban:["إلغاء حظر عضو","Member unbanned"],timeout:["Timeout","Timeout"],memberMove:["نقل عضو صوتيًا","Member moved"],memberDisconnect:["فصل عضو صوتيًا","Member disconnected"],botAdd:["إضافة بوت","Bot added"],
 channelCreate:["إنشاء قناة","Channel created"],channelUpdate:["تعديل إعدادات قناة","Channel updated"],channelDelete:["حذف قناة","Channel deleted"],channelOverwriteCreate:["إضافة صلاحيات قناة","Channel permissions added"],channelOverwriteUpdate:["تعديل صلاحيات قناة","Channel permissions updated"],channelOverwriteDelete:["حذف صلاحيات قناة","Channel permissions removed"],channelPositionUpdate:["تغيير ترتيب القنوات","Channel position changed"],
 guildUpdate:["تعديل إعدادات السيرفر","Server settings updated"],
 auditLogOther:["أحداث Audit Log غير المصنفة","Unclassified audit event"]
};
const auditLabels={
 inviteCreate:["إنشاء دعوة","Invite created"],inviteUpdate:["تعديل دعوة","Invite updated"],inviteDelete:["حذف دعوة","Invite deleted"],
 webhookCreate:["إنشاء Webhook","Webhook created"],webhookUpdate:["تعديل Webhook","Webhook updated"],webhookDelete:["حذف Webhook","Webhook deleted"],
 emojiCreate:["إضافة Emoji","Emoji created"],emojiUpdate:["تعديل Emoji","Emoji updated"],emojiDelete:["حذف Emoji","Emoji deleted"],
 integrationCreate:["إضافة تكامل","Integration created"],integrationUpdate:["تعديل تكامل","Integration updated"],integrationDelete:["حذف تكامل","Integration deleted"],
 stageInstanceCreate:["إنشاء Stage","Stage created"],stageInstanceUpdate:["تعديل Stage","Stage updated"],stageInstanceDelete:["حذف Stage","Stage deleted"],
 stickerCreate:["إضافة ملصق","Sticker created"],stickerUpdate:["تعديل ملصق","Sticker updated"],stickerDelete:["حذف ملصق","Sticker deleted"],
 guildScheduledEventCreate:["إنشاء فعالية","Scheduled event created"],guildScheduledEventUpdate:["تعديل فعالية","Scheduled event updated"],guildScheduledEventDelete:["حذف فعالية","Scheduled event deleted"],
 threadCreate:["إنشاء Thread","Thread created"],threadUpdate:["تعديل Thread","Thread updated"],threadDelete:["حذف Thread","Thread deleted"],
 applicationCommandPermissionUpdate:["تعديل صلاحيات أوامر التطبيقات","Application command permissions updated"],
 soundboardSoundCreate:["إضافة صوت Soundboard","Soundboard sound created"],soundboardSoundUpdate:["تعديل صوت Soundboard","Soundboard sound updated"],soundboardSoundDelete:["حذف صوت Soundboard","Soundboard sound deleted"],
 autoModerationRuleCreate:["إنشاء قاعدة AutoMod","AutoMod rule created"],autoModerationRuleUpdate:["تعديل قاعدة AutoMod","AutoMod rule updated"],autoModerationRuleDelete:["حذف قاعدة AutoMod","AutoMod rule deleted"],autoModerationBlockMessage:["AutoMod منع رسالة","AutoMod blocked a message"],autoModerationFlagToChannel:["AutoMod أرسل تنبيهًا","AutoMod flagged a message"],autoModerationUserCommunicationDisabled:["AutoMod قيّد عضوًا","AutoMod timed out a member"],autoModerationQuarantineUser:["AutoMod عزل عضوًا","AutoMod quarantined a member"],
 creatorMonetizationRequestCreated:["طلب Creator Monetization","Creator monetization request"],creatorMonetizationTermsAccepted:["قبول شروط Creator Monetization","Creator terms accepted"],
 onboardingPromptCreate:["إنشاء سؤال Onboarding","Onboarding prompt created"],onboardingPromptUpdate:["تعديل سؤال Onboarding","Onboarding prompt updated"],onboardingPromptDelete:["حذف سؤال Onboarding","Onboarding prompt deleted"],onboardingCreate:["إنشاء Onboarding","Onboarding created"],onboardingUpdate:["تعديل Onboarding","Onboarding updated"],
 homeSettingsCreate:["إنشاء Home Settings","Home settings created"],homeSettingsUpdate:["تعديل Home Settings","Home settings updated"],voiceChannelStatusCreate:["تعيين حالة روم صوتي","Voice channel status set"],voiceChannelStatusDelete:["إزالة حالة روم صوتي","Voice channel status removed"]
};
Object.assign(LOG_EVENT_LABELS,Object.fromEntries(Object.entries(auditLabels)));
const LOGGING_DEFAULTS={
 enabled:true,defaultChannelId:"1561771014977753268",
 categories:Object.fromEntries(LOG_CATEGORY_UI.map(item=>[item.id,{enabled:true,channelId:""}])),
 events:Object.fromEntries(Object.keys(LOG_EVENT_LABELS).map(key=>[key,true]))
};
const WELCOME_DEFAULTS={enabled:false,channelId:"",message:"",imageUrl:"",goodbyeEnabled:false,goodbyeChannelId:"",goodbyeMessage:""};
function botControlData(){
 const source=state.data?.botControl||{};
 const logging=source.logging||{};
 const welcome=source.welcome||{};
 return {
  logging:{...LOGGING_DEFAULTS,...logging,categories:{...LOGGING_DEFAULTS.categories,...(logging.categories||{})},events:{...LOGGING_DEFAULTS.events,...(logging.events||{})}},
  welcome:{...WELCOME_DEFAULTS,...welcome}
 };
}
function channelControl(name,current,channels,placeholder){
 const available=(channels||[]).filter(channel=>[0,5].includes(Number(channel.type)));
 if(available.length){
  return '<select name="'+name+'"><option value="">'+t("استخدم الروم الافتراضي","Use default channel")+'</option>'+
   available.map(channel=>'<option value="'+esc(channel.id)+'"'+(String(current||"")===String(channel.id)?" selected":"")+'># '+esc(channel.name)+'</option>').join("")+'</select>';
 }
 return '<input name="'+name+'" inputmode="numeric" pattern="[0-9]{15,22}" value="'+esc(current||"")+'" placeholder="'+esc(placeholder||"Discord Channel ID")+'">';
}
function renderLogs(data){
 const control=botControlData(),logging=control.logging,channels=data.channels||[];
 const eventFields=LOG_CATEGORY_UI.map(category=>{
  const current=logging.categories[category.id]||{enabled:true,channelId:""};
  const events=category.events.map(eventKey=>{
   const label=LOG_EVENT_LABELS[eventKey]||[eventKey,eventKey];
   return '<label class="log-event"><input type="checkbox" data-log-event="'+eventKey+'"'+(logging.events[eventKey]!==false?" checked":"")+'><span>'+t(label[0],label[1])+'</span></label>';
  }).join("");
  return '<section class="panel"><div class="panel-head"><div><h2>'+t(category.title[0],category.title[1])+'</h2><div class="muted">'+t(category.description[0],category.description[1])+'</div></div>'+
   '<label class="checkline"><input class="switch" type="checkbox" data-log-category="'+category.id+'"'+(current.enabled!==false?" checked":"")+'><span>'+t("القسم مفعّل","Category enabled")+'</span></label></div>'+
   '<div class="panel-body"><div class="log-category"><div class="log-event-grid">'+events+'</div><div class="field"><label>'+t("روم استقبال هذا القسم","Destination channel for this category")+'</label>'+channelControl("channel_"+category.id,current.channelId,channels,"أدخل ID الروم أو اتركه فارغًا")+'<div class="muted">'+t("اتركه فارغًا لاستخدام الروم الافتراضي.","Leave blank to use the default log channel.")+'</div></div></div></div></section>';
 }).join("");
 $("#mainView").innerHTML=
  head(t("إدارة اللوجات","Log management"),t("تحكم في تسجيل كل حدث داخل Discord، وحدد قناة مستقلة لكل مجموعة. التغييرات تُحفظ وتصل إلى البوت تلقائيًا.","Control each Discord event and route categories to separate channels. Changes are saved and picked up by the running bot."))+
  '<form id="logSettingsForm">'+
   '<section class="panel"><div class="panel-head"><div><h2>'+t("التحكم الرئيسي","Master logging control")+'</h2><div class="muted">'+t("إيقاف هذا المفتاح يوقف كل اللوجات فورًا، مع الاحتفاظ بباقي اختياراتك.","Turning this off pauses all log delivery while keeping your saved selections.")+'</div></div>'+
    '<label class="checkline"><input class="switch" name="globalEnabled" type="checkbox"'+(logging.enabled!==false?" checked":"")+'><span>'+t("تشغيل نظام اللوجات بالكامل","Enable all server logs")+'</span></label></div>'+
    '<div class="panel-body"><div class="field"><label>'+t("الروم الافتراضي","Default log channel")+'</label>'+channelControl("defaultChannelId",logging.defaultChannelId,channels,"1561771014977753268")+'<div class="muted">'+t("أي قسم ليس له روم خاص سيستخدم هذا الروم. لو قائمة الرومات فارغة، أدخل Discord Channel ID يدويًا.","Categories without a dedicated channel use this one. If channels are unavailable, enter the Discord Channel ID manually.")+'</div></div>'+
    '<div class="settings-actions"><button class="btn primary" type="submit">'+t("حفظ إعدادات اللوجات","Save log settings")+'</button><button class="btn" type="button" id="testLogButton">'+t("إرسال Log تجريبي","Send test log")+'</button><span class="status-note" id="logSettingsStatus">'+t("آخر مزامنة عند حفظ الإعدادات. البوت يلتقط التغييرات خلال 15 ثانية.","On save, the bot picks up changes within 15 seconds.")+'</span></div></div></section>'+
   '<div class="view-head"><div><h1>'+t("إعدادات كل نوع","Per-category controls")+'</h1><p>'+t("أوقف حدثًا منفردًا أو عطّل المجموعة بالكامل، واختر رومًا مختلفًا لها.","Disable an individual event or an entire category, and choose a different destination channel.")+'</p></div></div>'+
   eventFields+
  '</form>'+
  '<div class="notice">'+t("حالة تشغيل اللوجات لا توقف أو تحذف أي رسائل في Discord؛ هي تتحكم فقط في الأحداث التي يسجلها بوت S.W.A.T. REDLINE من الآن فصاعدًا.","Logging controls do not delete Discord messages. They only enable or pause future event reporting by the S.W.A.T. REDLINE bot.")+'</div>';
 $("#logSettingsForm").addEventListener("submit",async event=>{
  event.preventDefault();
  const form=event.currentTarget;
  const loggingPayload={enabled:form.elements.globalEnabled.checked,defaultChannelId:String(new FormData(form).get("defaultChannelId")||"").trim(),categories:{},events:{}};
  for(const category of LOG_CATEGORY_UI){
   const categoryToggle=$('[data-log-category="'+category.id+'"]',form);
   loggingPayload.categories[category.id]={enabled:Boolean(categoryToggle?.checked),channelId:String(new FormData(form).get("channel_"+category.id)||"").trim()};
   for(const eventKey of category.events)loggingPayload.events[eventKey]=Boolean($('[data-log-event="'+eventKey+'"]',form)?.checked);
  }
  const payload={logging:loggingPayload,welcome:control.welcome};
  const status=$("#logSettingsStatus");
  status.textContent=t("جاري حفظ الإعدادات...","Saving settings...");
  try{
   const response=await post({action:"save_bot_settings",settings:payload});
   state.data.botControl=response.botControl;
   status.textContent=t("تم الحفظ. البوت سيطبق التغييرات خلال 15 ثانية.","Saved. The bot will apply changes within 15 seconds.");
   toast(t("تم حفظ إعدادات اللوجات.","Log settings saved."));
   render();
  }catch(error){status.textContent=t("فشل الحفظ: ","Save failed: ")+error.message;toast(error.message);}
 });
 $("#testLogButton").addEventListener("click",async()=>{
  const form=$("#logSettingsForm");
  const channelId=String(new FormData(form).get("defaultChannelId")||"").trim();
  const status=$("#logSettingsStatus");
  if(!channelId){toast(t("أدخل الروم الافتراضي أولًا.","Enter the default channel first."));return;}
  if(!confirm(t("إرسال رسالة اختبار إلى روم اللوجات؟","Send a test message to the log channel?")))return;
  status.textContent=t("جاري إرسال الاختبار...","Sending test...");
  try{
   const response=await post({action:"test_log",channelId});
   status.textContent=t("وصل اختبار إلى #"+response.channelName,"Test delivered to #"+response.channelName);
   toast(t("تم إرسال اللوج التجريبي.","Test log sent."));
  }catch(error){status.textContent=t("فشل الاختبار: ","Test failed: ")+error.message;toast(error.message);}
 });
}
function renderWelcome(data){
 const control=botControlData(),welcome=control.welcome,channels=(data.channels||[]).filter(channel=>[0,5].includes(Number(channel.type)));
 const templateUrl=new URL("/redline-operator-template.png",location.origin).href;
 const image={enabled:true,template:"redline-operator",backgroundImageUrl:"",backgroundColor:"#101010",overlayColor:"#000000",overlayOpacity:0,font:"condensed",avatarX:82.8,avatarY:40.9,avatarSize:17.2,nameX:51.1,nameY:58,nameSize:4.8,nameWidth:36,nameColor:"#f1f3f4",...(welcome.image||{})};
 image.backgroundImageUrl=image.backgroundImageUrl||welcome.imageUrl||"";
 const rangeField=(name,label,value,min,max,step="0.1")=>'<div class="field welcome-range-field"><label for="welcomeRange_'+name+'"><span>'+label+'</span><output id="welcomeRangeValue_'+name+'">'+Number(value)+'%</output></label><input id="welcomeRange_'+name+'" name="'+name+'" data-welcome-image-control type="range" min="'+min+'" max="'+max+'" step="'+step+'" value="'+Number(value)+'"></div>';
 const previewFonts={condensed:'"Noto Sans Condensed","Arial Narrow","Noto Kufi Arabic",Arial,sans-serif',discord:'Inter,"Noto Kufi Arabic",Arial,sans-serif',inter:'Inter,"Noto Kufi Arabic",Arial,sans-serif',arabic:'"Noto Sans Arabic","Noto Kufi Arabic",Arial,sans-serif',serif:'Georgia,"Noto Naskh Arabic",serif'};
 $("#mainView").innerHTML=
  head(t("الترحيب والمغادرة","Welcome & goodbye"),t("استخدم بانر S.W.A.T. نفسه، وحرّك صورة العضو واسمه إلى المكان الذي تريده.","Use the S.W.A.T. banner and place the member's avatar and name exactly where you want them."))+
  '<div class="notice">'+t("اسحب صورة العضو أو اسمه داخل المعاينة لتحريكهما. أو اضبط الموضع والحجم من أشرطة التحكم. سيُرسل البوت منشن للعضو تلقائيًا مع الصورة.","Drag the avatar or name on the preview, or adjust their positions and sizes below. The bot will mention the member automatically with the image.")+'</div>'+
  '<form id="welcomeSettingsForm"><section class="panel"><div class="panel-head"><div><h2>'+t("رسالة الترحيب","Welcome message")+'</h2><div class="muted">'+t("تظهر عند انضمام عضو جديد إلى السيرفر.","Sent when a member joins your server.")+'</div></div>'+
   '<label class="checkline"><input class="switch" name="enabled" type="checkbox"'+(welcome.enabled?" checked":"")+'><span>'+t("مفعّل","Enabled")+'</span></label></div>'+
   '<div class="panel-body"><div class="field"><label>'+t("روم الترحيب","Welcome channel")+'</label>'+channelControl("channelId",welcome.channelId,channels,"Discord Channel ID")+'</div>'+
   '<div class="field"><label>'+t("رسالة إضافية مع الصورة (اختياري)","Extra message with the image (optional)")+'</label><textarea name="message" maxlength="1800" placeholder="'+t("اتركها فارغة لإرسال المنشن فقط","Leave blank to send only the mention")+'">'+esc(welcome.message)+'</textarea></div>'+
   '<div class="muted">'+t("المنشن يُضاف تلقائيًا. إذا كتبت {{user}} في الرسالة فلن يتكرر المنشن.","The mention is automatic. If you include {{user}} in the message, it will not be duplicated.")+'</div></div></section>'+
  '<section class="panel"><div class="panel-head"><div><h2>'+t("بانر ترحيب S.W.A.T.","S.W.A.T. welcome banner")+'</h2><div class="muted">'+t("بانر 1200 × 675 بنفس الصورة التي أرسلتها، مع صورة واسم العضو فوق التصميم.","A 1200 × 675 banner using your image, with the member's avatar and name placed over it.")+'</div></div>'+
   '<label class="checkline"><input class="switch" name="imageEnabled" type="checkbox"'+(image.enabled?" checked":"")+'><span>'+t("إرسال صورة","Send image")+'</span></label></div>'+
   '<div class="panel-body"><div class="welcome-builder-grid"><div class="welcome-builder-controls">'+
    '<div class="field full"><label>'+t("القالب","Template")+'</label><select name="imageTemplate" data-welcome-image-control><option value="redline-operator"'+(image.template==="redline-operator"?" selected":"")+'>'+t("بانر Redline SWAT New Operator","Redline SWAT New Operator banner")+'</option><option value="custom"'+(image.template==="custom"?" selected":"")+'>'+t("خلفية من رابط مخصص","Custom background URL")+'</option></select></div>'+
    '<div class="field full" id="welcomeCustomBackgroundField"><label>'+t("رابط الخلفية المخصصة","Custom background URL")+'</label><input name="backgroundImageUrl" data-welcome-image-control type="url" maxlength="2048" value="'+esc(image.backgroundImageUrl)+'" placeholder="https://..."></div>'+
    '<div class="field full welcome-control-heading"><h3>'+t("صورة العضو","Member avatar")+'</h3><p>'+t("حرّك الدائرة فوق الإطار الأحمر في المعاينة.","Position the circle over the red frame in the preview.")+'</p></div>'+
    rangeField("avatarX",t("الموضع الأفقي للصورة","Avatar horizontal position"),image.avatarX,0,100)+
    rangeField("avatarY",t("الموضع الرأسي للصورة","Avatar vertical position"),image.avatarY,0,100)+
    rangeField("avatarSize",t("حجم الصورة","Avatar size"),image.avatarSize,8,35,"0.5")+
    '<div class="field full welcome-control-heading"><h3>'+t("اسم العضو على الزي","Member name on the uniform")+'</h3><p>'+t("حرّك الاسم إلى مكانه على الصدر، واضبط حجمه وعرضه.","Place the name over the uniform and adjust its size and width.")+'</p></div>'+
    rangeField("nameX",t("الموضع الأفقي للاسم","Name horizontal position"),image.nameX,0,100)+
    rangeField("nameY",t("الموضع الرأسي للاسم","Name vertical position"),image.nameY,0,100)+
    rangeField("nameSize",t("حجم الاسم","Name size"),image.nameSize,2,10,"0.1")+
    rangeField("nameWidth",t("أقصى عرض للاسم","Maximum name width"),image.nameWidth,10,65,"0.5")+
    '<div class="field"><label>'+t("لون الاسم","Name color")+'</label><div class="welcome-color-control"><input type="color" name="nameColor" data-welcome-image-control value="'+esc(image.nameColor)+'"><span id="welcomeColor_nameColor">'+esc(image.nameColor.toUpperCase())+'</span></div></div>'+
    '<div class="field"><label>'+t("خط الاسم","Name font")+'</label><select name="imageFont" data-welcome-image-control><option value="condensed"'+(image.font==="condensed"?" selected":"")+'>'+t("مكثّف / عسكري","Condensed / tactical")+'</option><option value="discord"'+(image.font==="discord"?" selected":"")+'>'+t("Discord","Discord")+'</option><option value="arabic"'+(image.font==="arabic"?" selected":"")+'>'+t("Noto Arabic","Noto Arabic")+'</option><option value="serif"'+(image.font==="serif"?" selected":"")+'>'+t("Serif","Serif")+'</option></select></div>'+
    '<div class="field full"><label>'+t("شفافية طبقة التعتيم","Overlay opacity")+'</label><div class="welcome-range-row"><input name="overlayOpacity" data-welcome-image-control type="range" min="0" max="70" step="1" value="'+Number(image.overlayOpacity)+'"><output id="welcomeOverlayOpacityLabel">'+Number(image.overlayOpacity)+'%</output></div></div>'+
    '</div><div class="welcome-preview-frame"><div class="welcome-preview-caption"><b>@YASSIN04897</b><span id="welcomePreviewMessage"></span></div><div class="welcome-preview-card" id="welcomePreviewCard"><div class="welcome-preview-shade" id="welcomePreviewShade"></div><img class="welcome-preview-avatar welcome-draggable" id="welcomePreviewAvatar" data-drag-overlay="avatar" src="https://cdn.discordapp.com/embed/avatars/0.png" alt="'+t("معاينة صورة العضو","Member avatar preview")+'"><strong class="welcome-preview-name welcome-draggable" id="welcomePreviewName" data-drag-overlay="name">YASSIN04897</strong></div><div class="welcome-preview-note">'+t("اسحب الصورة أو الاسم داخل البانر. المعاينة تتحدث مع كل تغيير.","Drag the avatar or name on the banner. The preview updates as you edit.")+'</div></div></div></div></section>'+
  '<section class="panel"><div class="panel-head"><div><h2>'+t("رسالة المغادرة","Goodbye message")+'</h2><div class="muted">'+t("تظهر عند مغادرة عضو للسيرفر.","Sent when a member leaves your server.")+'</div></div>'+
   '<label class="checkline"><input class="switch" name="goodbyeEnabled" type="checkbox"'+(welcome.goodbyeEnabled?" checked":"")+'><span>'+t("مفعّل","Enabled")+'</span></label></div>'+
   '<div class="panel-body"><div class="field"><label>'+t("روم المغادرة","Goodbye channel")+'</label>'+channelControl("goodbyeChannelId",welcome.goodbyeChannelId,channels,"Discord Channel ID")+'</div>'+
   '<div class="field"><label>'+t("نص المغادرة","Goodbye text")+'</label><textarea name="goodbyeMessage" maxlength="1800" placeholder="'+t("اكتب رسالة المغادرة...","Add your goodbye message...")+'">'+esc(welcome.goodbyeMessage)+'</textarea></div></div></section>'+
   '<div class="settings-actions"><button class="btn primary" type="submit">'+t("حفظ إعدادات الترحيب","Save welcome settings")+'</button><span class="status-note" id="welcomeSettingsStatus">'+t("الإعدادات ستُستخدم عند تفعيل الترحيب.","Settings will be used when welcome messages are enabled.")+'</span></div></form>'+
  '<section class="panel" id="swatUnitBannerEditorPanel" style="margin-top:16px"><div class="panel-head"><div><h2>'+t("بانر هويات SWAT UNITS","SWAT UNITS member identity banner")+'</h2><div class="muted">'+t("محرر مستقل لبطاقة كل عضو: الاسم وCity Rank وCall Sign وصورة Discord، مع معاينة وسحب مباشر للعناصر.","A separate per-member card editor for name, City Rank, Call Sign and Discord avatar, with live preview and drag positioning.")+'</div></div><span class="tag" id="swatUnitBannerStateTag">'+t("تحميل البيانات...","Loading data...")+'</span></div><div class="panel-body" id="swatUnitBannerEditorContent"><div class="muted">'+t("جاري تحميل أعضاء SWAT UNITS...","Loading SWAT UNITS members...")+'</div></div></section>';

 const form=$("#welcomeSettingsForm");
 const updatePreview=()=>{
  const values=new FormData(form),card=$("#welcomePreviewCard");
  const template=String(values.get("imageTemplate")||"redline-operator"),backgroundColor=String(values.get("backgroundColor")||"#101010");
  const imageUrl=template==="redline-operator"?templateUrl:String(values.get("backgroundImageUrl")||"").trim();
  const overlayColor=String(values.get("overlayColor")||"#000000"),opacity=Math.max(0,Math.min(70,Number(values.get("overlayOpacity"))||0));
  const safeNumber=(name,fallback)=>{const value=Number(values.get(name));return Number.isFinite(value)?value:fallback;};
  const safeNameColor=String(values.get("nameColor")||"#f1f3f4"),font=String(values.get("imageFont")||"condensed");
  let safeImage="";
  try{const parsed=new URL(imageUrl,location.href);if(parsed.protocol==="https:"||parsed.origin===location.origin)safeImage='url("'+parsed.href.replace(/"/g,"%22")+'")';}catch{}
  card.dataset.imageEnabled=String(form.elements.imageEnabled.checked);card.style.backgroundColor=backgroundColor;card.style.backgroundImage=safeImage||"none";
  const avatarSize=safeNumber("avatarSize",17.2),nameWidth=safeNumber("nameWidth",36),nameSize=safeNumber("nameSize",4.8);
  card.style.setProperty("--avatar-x",safeNumber("avatarX",82.8)+"%");card.style.setProperty("--avatar-y",safeNumber("avatarY",40.9)+"%");card.style.setProperty("--avatar-size",avatarSize+"%");
  card.style.setProperty("--name-x",safeNumber("nameX",51.1)+"%");card.style.setProperty("--name-y",safeNumber("nameY",58)+"%");card.style.setProperty("--name-width",nameWidth+"%");
  const previewName=$("#welcomePreviewName").textContent,previewWidth=card.getBoundingClientRect().width,maxNamePx=previewWidth*nameWidth/100;
  const previewFontPx=Math.max(previewWidth*18/1200,Math.min(previewWidth*nameSize/100,maxNamePx/(Math.max(1,Array.from(previewName).length)*.72))));
  card.style.setProperty("--name-font-size",previewFontPx+"px");
  $("#welcomePreviewAvatar").style.display=String(values.get("imageEnabled"))==="on"?"block":"none";
  $("#welcomePreviewName").style.display=String(values.get("imageEnabled"))==="on"?"block":"none";
  $("#welcomePreviewName").style.color=safeNameColor;$("#welcomePreviewName").style.fontFamily=previewFonts[font]||previewFonts.condensed;
  $("#welcomePreviewShade").style.backgroundColor=overlayColor;$("#welcomePreviewShade").style.opacity=String(opacity/100);
  const guildName=String(data.guild?.name||"S.W.A.T. REDLINE"),previewMessage=String(values.get("message")||"").trim().replace(/\{\{user\}\}/gi,"YASSIN04897").replace(/\{\{username\}\}/gi,"YASSIN04897").replace(/\{\{server\}\}/gi,guildName).replace(/\{\{memberCount\}\}/gi,String(Number(data.guild?.approximateMemberCount||0)+1));
  $("#welcomePreviewMessage").textContent=previewMessage;$("#welcomePreviewMessage").hidden=!previewMessage;
  $("#welcomeCustomBackgroundField").hidden=template!=="custom";
  form.elements.backgroundImageUrl.required=template==="custom";
  $("#welcomeOverlayOpacityLabel").textContent=opacity+"%";
  for(const name of ["avatarX","avatarY","avatarSize","nameX","nameY","nameSize","nameWidth"]){const output=$("#welcomeRangeValue_"+name);if(output)output.textContent=Number(values.get(name)||0)+"%";}
  for(const name of ["nameColor"]){const output=$("#welcomeColor_"+name);if(output)output.textContent=String(values.get(name)||"").toUpperCase();}
 };
 const bindDrag=(element,xName,yName)=>{
  element.addEventListener("pointerdown",event=>{event.preventDefault();element.setPointerCapture(event.pointerId);});
  element.addEventListener("pointermove",event=>{if(!element.hasPointerCapture(event.pointerId))return;const rect=$("#welcomePreviewCard").getBoundingClientRect();if(!rect.width||!rect.height)return;form.elements[xName].value=Math.max(0,Math.min(100,Math.round(((event.clientX-rect.left)/rect.width*100)*10)/10));form.elements[yName].value=Math.max(0,Math.min(100,Math.round(((event.clientY-rect.top)/rect.height*100)*10)/10));updatePreview();});
 };
 bindDrag($("#welcomePreviewAvatar"),"avatarX","avatarY");bindDrag($("#welcomePreviewName"),"nameX","nameY");
 form.addEventListener("input",event=>{if(event.target.matches("[data-welcome-image-control], [name='imageEnabled']"))updatePreview();});
 updatePreview();
 form.addEventListener("submit",async event=>{
  event.preventDefault();const values=new FormData(form);
  const template=String(values.get("imageTemplate")||"redline-operator"),backgroundImageUrl=template==="redline-operator"?"":String(values.get("backgroundImageUrl")||"").trim();
  const payload={
   enabled:form.elements.enabled.checked,
   channelId:String(values.get("channelId")||"").trim(),
   message:String(values.get("message")||"").trim(),
   imageUrl:backgroundImageUrl,
   image:{
    enabled:form.elements.imageEnabled.checked,
    template,
    avatarX:Number(values.get("avatarX")),
    avatarY:Number(values.get("avatarY")),
    avatarSize:Number(values.get("avatarSize")),
    nameX:Number(values.get("nameX")),
    nameY:Number(values.get("nameY")),
    nameSize:Number(values.get("nameSize")),
    nameWidth:Number(values.get("nameWidth")),
    nameColor:String(values.get("nameColor")||"#f1f3f4"),
    backgroundImageUrl,
    backgroundColor:String(values.get("backgroundColor")||"#101010"),
    overlayColor:String(values.get("overlayColor")||"#000000"),
    overlayOpacity:Number(values.get("overlayOpacity")||0),
    font:String(values.get("imageFont")||"discord"),
    accentColor:"#ed3545"
   },
   goodbyeEnabled:form.elements.goodbyeEnabled.checked,
   goodbyeChannelId:String(values.get("goodbyeChannelId")||"").trim(),
   goodbyeMessage:String(values.get("goodbyeMessage")||"").trim()
  };
  const status=$("#welcomeSettingsStatus");status.textContent=t("جاري حفظ الإعدادات...","Saving settings...");
  try{
   const response=await post({action:"save_bot_settings",settings:{logging:control.logging,welcome:payload}});
   state.data.botControl=response.botControl;
   status.textContent=t("تم الحفظ. تظهر الصورة تلقائيًا عند دخول عضو جديد.","Saved. The image will be generated automatically when a member joins.");
   toast(t("تم حفظ إعدادات الترحيب والمغادرة.","Welcome and goodbye settings saved."));
   render();
  }catch(error){status.textContent=t("فشل الحفظ: ","Save failed: ")+error.message;toast(error.message);}
 });
 loadSwatUnitBannerEditor(data);
}

const SWAT_UNIT_BANNER_DEFAULTS={
 font:"condensed",overlayColor:"#000000",overlayOpacity:0,
 name:{x:365,y:135,size:44,width:450,rotation:0,color:"#f4f5f7"},
 rank:{x:330,y:325,size:25,width:400,rotation:0,color:"#f4f5f7"},
 callsign:{x:735,y:325,size:27,width:260,rotation:0,color:"#f4f5f7"},
 avatar:{x:935,y:210,size:210,zoom:1,cropX:0,cropY:0}
};
const swatUnitBannerState={
 data:null,members:[],selectedId:"",design:JSON.parse(JSON.stringify(SWAT_UNIT_BANNER_DEFAULTS)),
 templateUrl:"",templateImage:null,memberImage:null,dragging:false,dragField:""
};
const swatUnitBannerFonts={
 condensed:'"Noto Sans Condensed","Arial Narrow","Noto Kufi Arabic",Arial,sans-serif',
 discord:'Inter,"Noto Kufi Arabic",Arial,sans-serif',
 inter:'Inter,"Noto Kufi Arabic",Arial,sans-serif',
 arabic:'"Noto Sans Arabic","Noto Kufi Arabic",Arial,sans-serif',
 serif:'Georgia,"Noto Naskh Arabic",serif'
};
function swatUnitBannerDesignFrom(value){
 const result=JSON.parse(JSON.stringify(SWAT_UNIT_BANNER_DEFAULTS));
 if(!value||typeof value!=="object")return result;
 for(const key of ["name","rank","callsign","avatar"])if(value[key]&&typeof value[key]==="object")result[key]={...result[key],...value[key]};
 for(const key of ["font","overlayColor","overlayOpacity"])if(value[key]!==undefined)result[key]=value[key];
 return result;
}
function swatUnitBannerStatus(message,type=""){
 const tag=$("#swatUnitBannerStateTag"),note=$("#swatUnitBannerActionStatus");
 if(tag){tag.textContent=message||"";tag.className="tag "+(type==="success"?"success":type==="error"?"warn":"");}
 if(note){note.textContent=message||"";note.style.color=type==="error"?"#ff8892":type==="success"?"#7fe5ba":"#aab4c2";}
}
async function swatUnitBannerApi(path,body){
 const response=await fetch(path,{method:body?"POST":"GET",credentials:"same-origin",cache:"no-store",headers:body?{"Content-Type":"application/json"}:{},body:body?JSON.stringify(body):undefined});
 const result=await response.json().catch(()=>({}));
 if(!response.ok||result.ok===false)throw new Error(result.error||"تعذّر تنفيذ العملية.");
 return result;
}
function swatUnitBannerMember(){return swatUnitBannerState.members.find(member=>String(member.discord_user_id)===String(swatUnitBannerState.selectedId))||null;}
function swatUnitBannerAssignment(member){const item=member?.departments?.swat;return item?.status==="assigned"?item:null;}
function swatUnitBannerRankLabel(member){
 const assignment=swatUnitBannerAssignment(member);if(!assignment)return "غير محدد";
 const rank=swatUnitBannerState.data?.cityRanksByDepartment?.swat?.find(item=>String(item.key)===String(assignment.city_rank_key));
 return rank?.label||assignment.city_rank_label||assignment.city_rank_key||"غير محدد";
}
function swatUnitBannerCallSign(member){const value=swatUnitBannerAssignment(member)?.callsign||"";return value?value.replace(/^Alpha\\s+(\\d+)$/i,"Alpha-$1"):"غير محدد";}
function swatUnitBannerTextFor(member,key){
 if(!member)return "";
 if(key==="name")return member.display_name||member.username||"SWAT MEMBER";
 if(key==="rank")return swatUnitBannerRankLabel(member);
 if(key==="callsign")return swatUnitBannerCallSign(member);
 return "";
}
function swatUnitBannerImage(src){
 return new Promise((resolve,reject)=>{
  if(!src){reject(new Error("No image source"));return;}
  const img=new Image();if(!String(src).startsWith("data:"))img.crossOrigin="anonymous";
  img.onload=()=>resolve(img);img.onerror=()=>reject(new Error("تعذّر تحميل الصورة."));img.src=src;
 });
}
function renderSwatUnitBannerLoading(message){
 const root=$("#swatUnitBannerEditorContent");if(root)root.innerHTML='<div class="notice">'+esc(message)+'</div>';
}
async function loadSwatUnitBannerEditor(){
 const root=$("#swatUnitBannerEditorContent");if(!root)return;
 renderSwatUnitBannerLoading(t("جاري تحميل أعضاء SWAT UNITS وإعدادات البطاقة...","Loading SWAT UNITS members and card settings..."));
 try{
  const result=await swatUnitBannerApi("/api/admin/members?departmentAssignments=1");
  swatUnitBannerState.data=result;
  swatUnitBannerState.members=(result.members||[]).filter(member=>member.is_active!==false&&!member.is_banned&&swatUnitBannerAssignment(member));
  swatUnitBannerState.design=swatUnitBannerDesignFrom(result.swatUnitBanner?.design);
  swatUnitBannerState.templateUrl=String(result.swatUnitBanner?.templateUrl||"");
  swatUnitBannerState.templateImage=null;swatUnitBannerState.memberImage=null;
  if(swatUnitBannerState.templateUrl){try{swatUnitBannerState.templateImage=await swatUnitBannerImage(swatUnitBannerState.templateUrl);}catch(error){console.warn("SWAT unit card template failed to load:",error.message);}}
  if(!swatUnitBannerState.members.length){
   renderSwatUnitBannerLoading(t("لا يوجد أعضاء نشطون لديهم تعيين S.W.A.T حاليًا. أضف تعيينًا من صفحة التعيينات أولًا.","No active members currently have a S.W.A.T assignment. Add a S.W.A.T. appointment in the assignments page first."));
   swatUnitBannerStatus(t("لا توجد بيانات","No members"),"error");return;
  }
  if(!swatUnitBannerState.members.some(member=>String(member.discord_user_id)===String(swatUnitBannerState.selectedId)))swatUnitBannerState.selectedId=String(swatUnitBannerState.members[0].discord_user_id);
  root.innerHTML=
   '<div class="welcome-builder-grid swat-unit-banner-grid">'+
    '<div class="welcome-preview-frame swat-unit-banner-preview-frame"><canvas id="swatUnitBannerCanvas" width="1100" height="420" aria-label="'+t("معاينة بطاقة عضو SWAT UNITS","SWAT UNITS member card preview")+'"></canvas><div class="welcome-preview-note">'+t("اسحب العنصر المحدد داخل البطاقة لتغيير مكانه. المعاينة تُظهر بيانات العضو المختار مباشرة.","Drag the selected element on the card to reposition it. The preview shows the selected member's assignment data.")+'</div></div>'+
    '<div class="welcome-builder-controls swat-unit-banner-controls">'+
     '<div class="field full"><label>'+t("عضو SWAT UNITS","SWAT UNITS member")+'</label><select id="swatUnitBannerMember">'+swatUnitBannerState.members.map(member=>'<option value="'+esc(member.discord_user_id)+'" '+(String(member.discord_user_id)===swatUnitBannerState.selectedId?"selected":"")+'>'+esc(member.display_name||member.username||member.discord_user_id)+' • '+esc(swatUnitBannerCallSign(member))+'</option>').join("")+'</select></div>'+
     '<div class="field full"><label>'+t("قالب بطاقة SWAT UNITS","SWAT UNITS card template")+'</label><input id="swatUnitBannerTemplateFile" type="file" accept="image/png,image/webp"><div class="muted">'+t("ارفع خلفية البطاقة بدون بيانات العضو؛ الاسم والرتبة والكود والصورة ستُضاف تلقائيًا فوقها. PNG أو WEBP حتى 1.9MB.","Upload a blank card background. Name, rank, call sign and avatar are added automatically. PNG or WEBP up to 1.9MB.")+'</div><div class="row"><button class="btn" type="button" id="swatUnitBannerUploadButton">'+t("رفع وحفظ القالب","Upload and save template")+'</button><span class="muted" id="swatUnitBannerTemplateStatus">'+(swatUnitBannerState.templateUrl?t("القالب محفوظ","Template saved"):t("لم يتم رفع قالب بعد","No template uploaded yet"))+'</span></div></div>'+
     '<div class="field full"><label>'+t("العنصر الذي تريد تحريكه","Element to position")+'</label><select id="swatUnitBannerElement"><option value="avatar">'+t("صورة العضو","Member avatar")+'</option><option value="name">'+t("اسم العضو","Member name")+'</option><option value="rank">City Rank</option><option value="callsign">Call Sign</option></select></div>'+
     '<div class="field full" id="swatUnitBannerRanges"></div>'+
     '<div class="field"><label>'+t("خط النصوص","Text font")+'</label><select id="swatUnitBannerFont"><option value="condensed">'+t("مكثّف / عسكري","Condensed / tactical")+'</option><option value="discord">Discord</option><option value="inter">Inter</option><option value="arabic">Noto Arabic</option><option value="serif">Serif</option></select></div>'+
     '<div class="field"><label>'+t("شفافية التعتيم","Overlay opacity")+'</label><input id="swatUnitBannerOpacity" type="range" min="0" max="70" step="1" value="'+esc(swatUnitBannerState.design.overlayOpacity)+'"><output id="swatUnitBannerOpacityValue">'+esc(swatUnitBannerState.design.overlayOpacity)+'%</output></div>'+
     '<div class="field"><label>'+t("لون طبقة التعتيم","Overlay color")+'</label><input id="swatUnitBannerOverlayColor" type="color" value="'+esc(swatUnitBannerState.design.overlayColor)+'"></div>'+
     '<div class="field"><label>'+t("لون العنصر النصي","Selected text color")+'</label><input id="swatUnitBannerTextColor" type="color" value="'+esc(swatUnitBannerState.design.name.color)+'"></div>'+
     '<div class="field full"><div class="settings-actions"><button class="btn" type="button" id="swatUnitBannerSaveButton">'+t("حفظ أماكن العناصر","Save element positions")+'</button><button class="btn primary" type="button" id="swatUnitBannerPublishButton">'+t("نشر / تحديث بطاقة العضو","Publish / update member card")+'</button></div><span class="status-note" id="swatUnitBannerActionStatus">'+t("اختر قالبًا، واضبط أماكن العناصر، ثم احفظ التصميم.","Choose a template, position the elements, then save the design.")+'</span></div>'+
    '</div>'+
   '</div>';
  $("#swatUnitBannerMember").addEventListener("change",async event=>{
   swatUnitBannerState.selectedId=event.target.value;swatUnitBannerState.memberImage=null;
   await swatUnitBannerLoadSelectedAvatar();await redrawSwatUnitBanner();
  });
  $("#swatUnitBannerElement").addEventListener("change",updateSwatUnitBannerControls);
  $("#swatUnitBannerFont").value=swatUnitBannerState.design.font;
  $("#swatUnitBannerFont").addEventListener("change",event=>{swatUnitBannerState.design.font=event.target.value;redrawSwatUnitBanner();});
  $("#swatUnitBannerOpacity").addEventListener("input",event=>{swatUnitBannerState.design.overlayOpacity=Number(event.target.value);$("#swatUnitBannerOpacityValue").textContent=event.target.value+"%";redrawSwatUnitBanner();});
  $("#swatUnitBannerOverlayColor").addEventListener("input",event=>{swatUnitBannerState.design.overlayColor=event.target.value;redrawSwatUnitBanner();});
  $("#swatUnitBannerTextColor").addEventListener("input",event=>{
   const key=$("#swatUnitBannerElement").value;if(key!=="avatar")swatUnitBannerState.design[key].color=event.target.value;redrawSwatUnitBanner();
  });
  $("#swatUnitBannerUploadButton").addEventListener("click",uploadSwatUnitBannerTemplate);
  $("#swatUnitBannerSaveButton").addEventListener("click",saveSwatUnitBannerDesign);
  $("#swatUnitBannerPublishButton").addEventListener("click",publishSwatUnitBannerMember);
  bindSwatUnitBannerDrag();await swatUnitBannerLoadSelectedAvatar();updateSwatUnitBannerControls();await redrawSwatUnitBanner();
  swatUnitBannerStatus(t("المحرر مستقل عن بانر الترحيب","This editor is independent from the welcome banner"));
 }catch(error){
  renderSwatUnitBannerLoading(t("تعذّر تحميل محرر هويات SWAT UNITS: ","Could not load SWAT UNITS identity editor: ")+error.message);
  swatUnitBannerStatus(t("تعذّر التحميل","Load failed"),"error");
 }
}
async function swatUnitBannerLoadSelectedAvatar(){
 const member=swatUnitBannerMember();swatUnitBannerState.memberImage=null;if(!member?.avatar_url)return;
 try{swatUnitBannerState.memberImage=await swatUnitBannerImage(member.avatar_url);}catch(error){console.warn("SWAT member avatar unavailable:",error.message);}
}
function drawSwatUnitBannerFallback(ctx){
 const gradient=ctx.createLinearGradient(0,0,1100,420);gradient.addColorStop(0,"#090b10");gradient.addColorStop(.5,"#171016");gradient.addColorStop(1,"#080a0e");
 ctx.fillStyle=gradient;ctx.fillRect(0,0,1100,420);ctx.strokeStyle="#d92735";ctx.lineWidth=5;ctx.strokeRect(10,10,1080,400);
 ctx.strokeStyle="rgba(237,53,69,.55)";ctx.lineWidth=2;ctx.strokeRect(24,24,1052,372);
 ctx.fillStyle="#ed3545";ctx.font="900 26px Arial";ctx.textAlign="left";ctx.fillText("REDLINE S.W.A.T",52,62);
 ctx.fillStyle="#9ea4ad";ctx.font="bold 14px Arial";ctx.fillText("SPECIAL WEAPONS AND TACTICS",54,86);
 ctx.fillStyle="#d4d8df";ctx.font="900 17px Arial";ctx.textAlign="center";ctx.fillText("CITY RANK",315,275);ctx.fillText("CALL SIGN",735,275);
 ctx.strokeStyle="rgba(237,53,69,.9)";ctx.lineWidth=2;ctx.strokeRect(812,88,238,246);ctx.beginPath();ctx.moveTo(44,238);ctx.lineTo(785,238);ctx.stroke();
 ctx.fillStyle="#fff";ctx.font="bold 18px Arial";ctx.fillText("SWAT UNITS MEMBER CARD",550,386);
}
async function redrawSwatUnitBanner(){
 const canvas=$("#swatUnitBannerCanvas");if(!canvas)return;
 const ctx=canvas.getContext("2d"),design=swatUnitBannerState.design,member=swatUnitBannerMember();ctx.clearRect(0,0,1100,420);
 if(swatUnitBannerState.templateImage)ctx.drawImage(swatUnitBannerState.templateImage,0,0,1100,420);else drawSwatUnitBannerFallback(ctx);
 if(design.overlayOpacity>0){ctx.save();ctx.globalAlpha=Number(design.overlayOpacity)/100;ctx.fillStyle=design.overlayColor;ctx.fillRect(0,0,1100,420);ctx.restore();}
 const avatar=design.avatar,photo=swatUnitBannerState.memberImage,area={x:avatar.x-avatar.size/2,y:avatar.y-avatar.size/2,w:avatar.size,h:avatar.size};
 if(photo){
  const scale=Math.max(area.w/photo.width,area.h/photo.height)*Number(avatar.zoom||1),w=photo.width*scale,h=photo.height*scale;
  const x=area.x+(area.w-w)/2+Number(avatar.cropX||0)*2.1,y=area.y+(area.h-h)/2+Number(avatar.cropY||0)*2.1;
  ctx.save();ctx.beginPath();ctx.rect(area.x,area.y,area.w,area.h);ctx.clip();ctx.drawImage(photo,x,y,w,h);ctx.restore();
 }else{
  ctx.fillStyle="#202632";ctx.fillRect(area.x,area.y,area.w,area.h);ctx.fillStyle="#f4f5f7";ctx.font="bold 18px Arial";ctx.textAlign="center";ctx.fillText("MEMBER PHOTO",avatar.x,avatar.y);
 }
 ctx.save();ctx.strokeStyle="#ed3545";ctx.lineWidth=5;ctx.strokeRect(area.x,area.y,area.w,area.h);ctx.restore();
 const font=swatUnitBannerFonts[design.font]||swatUnitBannerFonts.condensed;
 for(const key of ["name","rank","callsign"]){
  const p=design[key],value=swatUnitBannerTextFor(member,key);if(!p||!value)continue;
  ctx.save();ctx.translate(Number(p.x),Number(p.y));ctx.rotate(Number(p.rotation||0)*Math.PI/180);ctx.textAlign="center";ctx.textBaseline="middle";
  ctx.font="900 "+Number(p.size)+"px "+font;ctx.shadowColor="rgba(0,0,0,.96)";ctx.shadowBlur=4;ctx.shadowOffsetX=1;ctx.shadowOffsetY=2;
  ctx.lineWidth=Math.max(1,Number(p.size)*.045);ctx.strokeStyle="rgba(0,0,0,.55)";ctx.strokeText(value,0,0,Number(p.width));ctx.fillStyle=p.color||"#f4f5f7";ctx.fillText(value,0,0,Number(p.width));ctx.restore();
 }
 updateSwatUnitBannerControlValues();
}
function swatUnitBannerRange(property,label,min,max,step,value){
 return '<div class="field welcome-range-field"><label for="swatUnitBannerRange_'+property+'"><span>'+label+'</span><output id="swatUnitBannerRangeValue_'+property+'">'+esc(value)+'</output></label><input id="swatUnitBannerRange_'+property+'" data-swat-unit-banner-range="'+property+'" type="range" min="'+min+'" max="'+max+'" step="'+step+'" value="'+esc(value)+'"></div>';
}
function updateSwatUnitBannerControls(){
 const field=$("#swatUnitBannerElement")?.value||"avatar",p=swatUnitBannerState.design[field],root=$("#swatUnitBannerRanges");if(!p||!root)return;
 const specs=field==="avatar"
  ?[["x",t("الموضع الأفقي للصورة","Avatar horizontal position"),0,1100,1],["y",t("الموضع الرأسي للصورة","Avatar vertical position"),0,420,1],["size",t("حجم الصورة","Avatar size"),80,500,1],["zoom",t("تقريب الصورة","Avatar zoom"),1,3,.05]]
  :[["x",t("الموضع الأفقي","Horizontal position"),0,1100,1],["y",t("الموضع الرأسي","Vertical position"),0,420,1],["size",t("حجم الخط","Font size"),10,90,1],["width",t("عرض النص","Text width"),50,1000,5],["rotation",t("زاوية الدوران","Rotation"),-45,45,1]];
 root.innerHTML=specs.map(([key,label,min,max,step])=>swatUnitBannerRange(key,label,min,max,step,p[key])).join("");
 root.querySelectorAll("[data-swat-unit-banner-range]").forEach(input=>input.addEventListener("input",()=>{
  const property=input.dataset.swatUnitBannerRange;p[property]=Number(input.value);const output=$("#swatUnitBannerRangeValue_"+property);if(output)output.textContent=input.value;redrawSwatUnitBanner();
 }));
 const color=$("#swatUnitBannerTextColor");if(color){color.disabled=field==="avatar";if(field!=="avatar")color.value=p.color||"#f4f5f7";}
 updateSwatUnitBannerControlValues();
}
function updateSwatUnitBannerControlValues(){
 const field=$("#swatUnitBannerElement")?.value||"avatar",p=swatUnitBannerState.design[field];if(!p)return;
 for(const property of ["x","y","size","width","rotation","zoom"]){
  const input=$("#swatUnitBannerRange_"+property),output=$("#swatUnitBannerRangeValue_"+property);
  if(input&&input.value!==String(p[property]))input.value=p[property];
  if(output)output.textContent=String(p[property]);
 }
}
function bindSwatUnitBannerDrag(){
 const canvas=$("#swatUnitBannerCanvas");if(!canvas||canvas.dataset.bound)return;canvas.dataset.bound="1";
 canvas.addEventListener("pointerdown",event=>{swatUnitBannerState.dragging=true;swatUnitBannerState.dragField=$("#swatUnitBannerElement")?.value||"avatar";canvas.setPointerCapture(event.pointerId);});
 canvas.addEventListener("pointermove",event=>{
  if(!swatUnitBannerState.dragging)return;const rect=canvas.getBoundingClientRect();if(!rect.width||!rect.height)return;
  const item=swatUnitBannerState.design[swatUnitBannerState.dragField];
  item.x=Math.max(0,Math.min(1100,(event.clientX-rect.left)*1100/rect.width));item.y=Math.max(0,Math.min(420,(event.clientY-rect.top)*420/rect.height));
  updateSwatUnitBannerControlValues();redrawSwatUnitBanner();
 });
 ["pointerup","pointercancel","lostpointercapture"].forEach(type=>canvas.addEventListener(type,()=>{swatUnitBannerState.dragging=false;}));
}
async function uploadSwatUnitBannerTemplate(){
 const file=$("#swatUnitBannerTemplateFile")?.files?.[0];if(!file){swatUnitBannerStatus(t("اختر صورة القالب أولًا.","Choose the card template first."),"error");return;}
 if(!["image/png","image/webp"].includes(file.type)||file.size>1900000){swatUnitBannerStatus(t("القالب يجب أن يكون PNG أو WEBP وأقل من 1.9MB.","Template must be PNG or WEBP and smaller than 1.9MB."),"error");return;}
 const button=$("#swatUnitBannerUploadButton");if(button)button.disabled=true;
 try{
  const data=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=reject;reader.readAsDataURL(file);});
  const result=await swatUnitBannerApi("/api/admin/members",{action:"save_swat_unit_banner_template",image_data:data});
  swatUnitBannerState.templateUrl=result.url;swatUnitBannerState.templateImage=await swatUnitBannerImage(result.url);
  $("#swatUnitBannerTemplateStatus").textContent=t("تم رفع القالب وحفظه","Template uploaded and saved");
  await redrawSwatUnitBanner();swatUnitBannerStatus(t("تم حفظ قالب SWAT UNITS بنجاح.","SWAT UNITS template saved successfully."),"success");
 }catch(error){swatUnitBannerStatus(t("فشل رفع القالب: ","Template upload failed: ")+error.message,"error");}
 finally{if(button)button.disabled=false;}
}
async function saveSwatUnitBannerDesign(){
 const button=$("#swatUnitBannerSaveButton");if(button)button.disabled=true;
 try{
  const result=await swatUnitBannerApi("/api/admin/members",{action:"save_swat_unit_banner_design",design:swatUnitBannerState.design});
  swatUnitBannerState.design=swatUnitBannerDesignFrom(result.design);swatUnitBannerStatus(t("تم حفظ أماكن العناصر والألوان والخط.","Positions, colors and font saved."),"success");
  updateSwatUnitBannerControls();await redrawSwatUnitBanner();
 }catch(error){swatUnitBannerStatus(t("فشل حفظ التصميم: ","Design save failed: ")+error.message,"error");}
 finally{if(button)button.disabled=false;}
}
async function publishSwatUnitBannerMember(){
 const member=swatUnitBannerMember(),id=String(member?.discord_user_id||"");
 if(!id||!swatUnitBannerAssignment(member)){swatUnitBannerStatus(t("اختر عضوًا لديه تعيين S.W.A.T.","Choose a member with an active S.W.A.T. appointment."),"error");return;}
 if(!swatUnitBannerState.templateImage){swatUnitBannerStatus(t("ارفع قالب بطاقة SWAT UNITS أولًا.","Upload the SWAT UNITS card template first."),"error");return;}
 const button=$("#swatUnitBannerPublishButton");if(button)button.disabled=true;
 try{
  await redrawSwatUnitBanner();const imageData=$("#swatUnitBannerCanvas").toDataURL("image/png");
  const result=await swatUnitBannerApi("/api/admin/members",{action:"publish_department_member_card",discord_user_id:id,image_data:imageData});
  swatUnitBannerStatus(result.updated?t("تم تحديث بطاقة العضو الموجودة.","Existing member card updated."):t("تم نشر بطاقة العضو.","Member card published."),"success");
 }catch(error){swatUnitBannerStatus(t("تعذّر نشر البطاقة: ","Could not publish the member card: ")+error.message,"error");}
 finally{if(button)button.disabled=false;}
}

function renderIntegrations(){
 const list=[
 ["YouTube",t("تنبيهات الفيديوهات والبث المباشر","Video and livestream alerts"),t("يتطلب إضافة مصدر القنوات ومراقب مستمر","Requires channel subscriptions and a persistent poller")],
 ["Twitch",t("تنبيهات بداية ونهاية البث","Stream start and end alerts"),t("يتطلب OAuth / EventSub","Requires OAuth / EventSub")],
 ["Kick",t("تنبيهات البث","Stream alerts"),t("يتطلب مصدر بيانات مستقر","Requires a reliable data source")],
 ["RSS",t("متابعة خلاصات المواقع","Website feed monitoring"),t("يتطلب Poller مستمر","Requires a persistent poller")],
 ["Reddit",t("تنبيهات Subreddit","Subreddit alerts"),t("يتطلب تكامل API","Requires API integration")],
 ["Bluesky",t("متابعة منشورات الحسابات","Account post monitoring"),t("يتطلب Poller وتخزين الاشتراكات","Requires a poller and subscription storage")]
 ];
 $("#mainView").innerHTML=head(t("التكاملات الخارجية","External integrations"),t("تكاملات مفيدة نضيفها إلى بوت S.W.A.T. بدل الاعتماد على Koya.","Useful integrations to bring into the S.W.A.T. bot, replacing Koya."))+
 '<div class="notice">'+t("دي قائمة العمل المطلوبة، وليست تكاملات مفعّلة الآن. لن تظهر كأنها تعمل قبل بناء خدمة المراقبة وربطها واختبارها.","This is the integration roadmap, not a list of active integrations. Each service will only be marked live after its listener is built and tested.")+'</div>'+
 '<div class="grid two">'+list.map(x=>'<div class="card"><div class="row" style="justify-content:space-between"><b>'+x[0]+'</b>'+badge(t("قيد التطوير","Planned"),"warn")+'</div><p class="muted">'+x[1]+'</p><div class="caption">'+x[2]+'</div></div>').join("")+'</div>';
}
function renderModules(data){
 const caps=data.capabilities||[];
 const labels={existing:t("موجود بالفعل","Existing"),available_now:t("متاح الآن","Available now"),needs_gateway:t("يتطلب تطوير البوت","Requires bot development"),needs_integrations:t("يتطلب تكامل خارجي","Requires integration"),needs_permission:t("صلاحية Discord مطلوبة","Discord permission required")};
 $("#mainView").innerHTML=head(t("حالة الأنظمة","System modules"),t("حالة واقعية للوظائف الموجودة والوظائف التي ما زالت تحتاج تطويرًا.","A transparent status view of existing and pending functions."))+
 '<section class="panel"><div class="panel-body"><div class="list">'+caps.map(x=>'<div class="item"><span>'+esc(x.label)+'</span>'+badge(labels[x.status]||esc(x.status),x.status==="existing"||x.status==="available_now"?"":"warn")+'</div>').join("")+'</div></div></section>';
}
async function load(){
 if(state.busy)return;state.busy=true;$("#refreshButton").disabled=true;
 $("#mainView").innerHTML='<div class="loading"><div><div class="spinner"></div>'+t("جاري الاتصال بـ Discord...","Connecting to Discord...")+'</div></div>';
 try{state.data=await request(API);render();}
 catch(error){$("#mainView").innerHTML='<div class="empty"><b>'+t("تعذر تحميل مركز التحكم","Command center could not load")+'</b><p>'+esc(error.message)+'</p><button class="btn primary" id="retryButton">'+t("إعادة المحاولة","Retry")+'</button></div>';$("#retryButton").addEventListener("click",load);$("#connectionBadge").textContent=t("الاتصال غير متاح","Connection unavailable");}
 finally{state.busy=false;$("#refreshButton").disabled=false;}
}
function init(){
 $$("[data-view]").forEach(button=>button.addEventListener("click",()=>{state.view=button.dataset.view;render();}));
 $("#refreshButton").addEventListener("click",load);
 $("#languageButton").addEventListener("click",()=>{state.lang=ar()?"en":"ar";document.documentElement.lang=state.lang;document.documentElement.dir=ar()?"rtl":"ltr";$("#languageButton").textContent=ar()?"EN":"عربي";$$("[data-view]").forEach(button=>{const labels={overview:["نظرة عامة","Overview"],server:["السيرفر والرتب","Server & roles"],messages:["الرسائل والإعلانات","Messages & announcements"],moderation:["الإشراف والعقوبات","Moderation"],integrations:["التكاملات الخارجية","Integrations"],logs:["إدارة اللوجات","Log management"],welcome:["الترحيب والمغادرة","Welcome & goodbye"],modules:["حالة الأنظمة","System modules"]};const item=labels[button.dataset.view];button.lastChild.textContent=ar()?item[0]:item[1];});render();});
 $("#backButton").addEventListener("click",()=>window.parent.postMessage({type:"swat-bot-command-center-close"},location.origin));
 load();
}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",init,{once:true});else init();
})();
