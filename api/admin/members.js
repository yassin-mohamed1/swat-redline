import crypto from "node:crypto";
import { discordApiRequest } from "../../lib/discord-rest.js";
import { requireSameOrigin } from "../../lib/request-security.js";
import { forwardAuditToDiscord } from "../../lib/audit-log.js";
import { handleDiscordRoleSync } from "../../lib/discord-role-sync.js";
import { isWebsiteAdmin, requireActivePortalStaff } from "../../lib/portal-admin.js";
import { newlyGrantedRoles } from "../../lib/assignment-notifications.js";

const ASSIGNMENT_RANKS = [
  { key: "swatcommander", aliases: ["swatcommender"], label: "S.W.A.T COMMANDER" },
  { key: "deputyswatcommander", aliases: ["swatdeputycommander"], label: "DEPUTY S.W.A.T COMMANDER" },
  { key: "swatteamleader", label: "S.W.A.T TEAM LEADER" },
  { key: "swatsupervisor", label: "S.W.A.T SUPERVISOR" },
  { key: "swatoperator", label: "S.W.A.T OPERATOR" }
];

const CITY_RANKS = [
  { key: "swat_commander", label: "S.W.A.T COMMANDER" },
  { key: "deputy_swat_commander", label: "DEPUTY S.W.A.T COMMANDER" },
  { key: "swat_team_leader", label: "S.W.A.T TEAM LEADER" },
  { key: "swat_supervisor", label: "S.W.A.T SUPERVISOR" },
  { key: "swat_operator", label: "S.W.A.T OPERATOR" }
];
const MEMBER_IDENTITIES_CHANNEL_ID = "1561490450953670817";

function parseCookies(header = "") {
  const out = {};
  for (const part of header.split(";")) {
    const i = part.indexOf("=");
    if (i < 0) continue;
    try { out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim()); } catch {}
  }
  return out;
}
function session(req) {
  const secret = process.env.SESSION_SECRET;
  const raw = parseCookies(req.headers.cookie || "").swat_session;
  if (!secret || !raw || !raw.includes(".")) return null;
  const i = raw.lastIndexOf("."), payload = raw.slice(0, i), sig = raw.slice(i + 1);
  const expected = crypto.createHmac("sha256", secret).update(payload).digest();
  const received = Buffer.from(sig, "base64url");
  if (received.length !== expected.length || !crypto.timingSafeEqual(received, expected)) return null;
  let user;
  try { user = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")); } catch { return null; }
  const owner = Boolean(process.env.DISCORD_OWNER_ID && user.id === process.env.DISCORD_OWNER_ID);
  if (!user.id || !user.issuedAt || Date.now() - user.issuedAt > 8 * 60 * 60 * 1000 ||
      user.issuedAt > Date.now() + 60000 || (!owner && user.roleId !== process.env.DISCORD_ROLE_ID)) return null;
  return { ...user, isOwner: owner };
}
function send(res, status, body) { return res.status(status).json(body); }
async function mergeLoginEvents(url, key, members) {
  const q = new URLSearchParams({ select: "discord_user_id,display_name,event_type,occurred_at", order: "occurred_at.desc", limit: "500" });
  try {
    const response = await supabase(url, key, "staff_login_events?" + q);
    if (!response.ok) return members;
    const events = await response.json();
    const byId = new Map(members.map((m) => [String(m.discord_user_id), m]));
    for (const event of events) {
      const id = String(event.discord_user_id || "");
      if (!id) continue;
      if (!byId.has(id)) byId.set(id, { discord_user_id: id, display_name: event.display_name || "Discord user", username: "", avatar_url: null, is_active: true, is_banned: false, last_seen: event.occurred_at || null, last_login: event.event_type === "login" ? event.occurred_at : null, login_count: 0, _eventOnly: true });
      else {
        const m = byId.get(id);
        if (event.occurred_at && (!m.last_seen || new Date(event.occurred_at) > new Date(m.last_seen))) m.last_seen = event.occurred_at;
        if (event.event_type === "login" && event.occurred_at && (!m.last_login || new Date(event.occurred_at) > new Date(m.last_login))) m.last_login = event.occurred_at;
      }
    }
    return [...byId.values()].sort((a,b)=>new Date(b.last_seen||b.last_login||0)-new Date(a.last_seen||a.last_login||0));
  } catch { return members; }
}
async function supabase(url, key, path, init = {}) {
  return fetch(url + "/rest/v1/" + path, { ...init, headers: {
    apikey: key, Authorization: "Bearer " + key, "Content-Type": "application/json",
    ...(init.headers || {})
  }});
}
async function requireAssignmentManager(url,key,token,guildId,user) {
  if(user?.isOwner)return;
  const profileResponse=await supabase(url,key,"staff_profiles?discord_user_id=eq."+encodeURIComponent(user.id)+"&select=is_active,is_banned&limit=1");
  if(!profileResponse.ok)throw Object.assign(new Error("تعذّر التحقق من صلاحية حساب المدير."),{status:503});
  const profile=(await profileResponse.json())[0];
  if(!profile||profile.is_active===false||profile.is_banned)
    throw Object.assign(new Error("حسابك غير نشط أو غير مصرح له بإدارة التعيينات."),{status:403});
  if(user?.isWebsiteAdmin)return;
  const managerRoleId=String(process.env.DISCORD_WARNING_MANAGER_ROLE_ID||"");
  if(!/^\d{15,22}$/.test(managerRoleId))
    throw Object.assign(new Error("لم يتم إعداد رتبة إدارة التحذيرات والتعيينات في إعدادات الخادم."),{status:503});
  if(!token||!/^\d{15,22}$/.test(String(guildId||"")))
    throw Object.assign(new Error("لم يتم إعداد اتصال بوت Discord والسيرفر."),{status:503});
  const member=await assignmentDiscord(token,"/guilds/"+guildId+"/members/"+user.id);
  if(!Array.isArray(member.roles)||!member.roles.includes(managerRoleId))
    throw Object.assign(new Error("ليس لديك رتبة إدارة التحذيرات المصرح لها بإدارة التعيينات والنداءات."),{status:403});
}
async function assignmentDiscord(token, path, init = {}) {
  try {
    return await discordApiRequest(token, path, init, {
      maxRetries: 3,
      maxRetryWaitMs: 8000
    });
  } catch (error) {
    const status = Number(error?.status || 502);
    const code = String(error?.code || status);
    const retryAfterSeconds = Number(error?.retryAfterSeconds);
    const message = status === 429
      ? "Discord تجاوز حد الطلبات المؤقت. " + (Number.isFinite(retryAfterSeconds) && retryAfterSeconds > 0
        ? "يرجى الانتظار " + Math.ceil(retryAfterSeconds) + " ثانية ثم تحديث القائمة."
        : "يرجى الانتظار قليلًا ثم تحديث القائمة.")
      : "فشل طلب Discord (رمز الخطأ: " + code + ").";
    throw Object.assign(new Error(message), { status, code, path:error?.path||null, retryAfterSeconds: Number.isFinite(retryAfterSeconds) ? retryAfterSeconds : null });
  }
}
function assignmentRankKey(name) {
  const normalized = String(name || "").normalize("NFKC").toLowerCase().replace(/[^a-z0-9]/g,"").replace(/^\d+/,"");
  const rank = ASSIGNMENT_RANKS.find(item => item.key === normalized || (item.aliases || []).includes(normalized));
  return rank?.key || null;
}
function assignmentRankList(roles, botPosition, guildId, canManageRoles, protectedRoleIds = []) {
  const protectedIds = new Set(protectedRoleIds.map(String).filter(Boolean));
  return roles.map(role => {
    const key = assignmentRankKey(role.name);
    const def = ASSIGNMENT_RANKS.find(item => item.key === key);
    const position = Number(role.position || 0);
    const managed = Boolean(role.managed);
    const unavailableReason = protectedIds.has(String(role.id)) ? "protected"
      : String(role.id) === String(guildId) ? "everyone"
      : managed ? "managed"
      : !canManageRoles ? "permission"
      : position >= Number(botPosition) ? "hierarchy"
      : null;
    return {
      id: role.id,
      name: role.name,
      label: def?.label || role.name,
      key,
      position,
      managed,
      assignable: !unavailableReason,
      unavailable_reason: unavailableReason
    };
  }).sort((a,b)=>b.position-a.position || String(a.name).localeCompare(String(b.name)));
}
function assignmentMemberName(member, fallback = "Discord user") {
  return member?.nick || member?.user?.global_name || member?.user?.username || fallback;
}
function assignmentAvatar(member, guildId) {
  const user = member?.user || {}, id = String(user.id || "");
  const valid = value => typeof value === "string" && /^[a-zA-Z0-9_]+$/.test(value);
  if (valid(member?.avatar) && /^\d{15,22}$/.test(id)) return "https://cdn.discordapp.com/guilds/"+guildId+"/users/"+id+"/avatars/"+member.avatar+"."+(member.avatar.startsWith("a_")?"gif":"png")+"?size=128";
  if (valid(user.avatar) && /^\d{15,22}$/.test(id)) return "https://cdn.discordapp.com/avatars/"+id+"/"+user.avatar+"."+(user.avatar.startsWith("a_")?"gif":"png")+"?size=128";
  if (/^\d{15,22}$/.test(id)) return "https://cdn.discordapp.com/embed/avatars/"+Number((BigInt(id)>>22n)%6n)+".png";
  return null;
}
async function assignmentMapLimit(items, limit, worker) {
  const output = new Array(items.length); let cursor = 0;
  await Promise.all(Array.from({length:Math.min(limit,items.length)},async()=>{
    while(true){const index=cursor++;if(index>=items.length)return;output[index]=await worker(items[index],index);}
  }));
  return output;
}
function assignmentPortalComponents() {
  const url="https://swat-redline.swat-redline.workers.dev";
  return [{type:1,components:[{type:2,style:5,label:"فتح بوابة S.W.A.T. REDLINE",url}]}];
}
function assignmentEmbed({assigned,name,discordId,avatar,rankName,callsign,actor,reference}) {
  return {
    color:assigned?0xD92735:0x737B87,
    author:{name:"S.W.A.T. REDLINE • PERSONNEL COMMAND"},
    title:assigned?"🎖️ OFFICIAL APPOINTMENT":"📋 APPOINTMENT ENDED",
    description:assigned
      ?"تم اعتماد تعيينك الجديد في S.W.A.T. REDLINE من خلال بوابة القيادة."
      :"تم إنهاء تعيينك الحالي في S.W.A.T. REDLINE وإزالة رتبة التعيين من حسابك.",
    ...(avatar?{thumbnail:{url:avatar}}:{}),
    fields:[
      {name:"العضو",value:String(name||"Discord member").slice(0,180),inline:true},
      {name:"Discord ID",value:discordId,inline:true},
      {name:assigned?"الرتب الجديدة":"الرتبة",value:assigned?(String(rankName||"").trim().slice(0,100)||"لم تتم إضافة رتب جديدة في هذا التحديث."):"تم إنهاء التعيين",inline:true},
      {name:"كود النداء",value:assigned?(callsign||"لم يتم تعيين كود نداء"):"تم إلغاء كود النداء السابق",inline:true},
      {name:"صدر بواسطة",value:String(actor||"S.W.A.T. REDLINE Command").slice(0,120),inline:true},
      {name:"الرقم المرجعي",value:reference,inline:false}
    ],
    footer:{text:"S.W.A.T. REDLINE • PERSONNEL & APPOINTMENTS"},
    timestamp:new Date().toISOString()
  };
}

function memberIdentityEmbed({name,avatar,cityRank,callsign}) {
  const safeName=String(name||"S.W.A.T. Member")
    .replace(/[\\_*~|>]/g,"\\__API__")
    .slice(0,180);
  return {
    color:0xD92735,
    description:"**"+safeName+"**",
    ...(avatar?{thumbnail:{url:avatar}}:{}),
    fields:[
      {name:"🏅 CITY RANK",value:String(cityRank||"غير محدد").slice(0,100),inline:true},
      {name:"📡 CALL SIGN",value:String(callsign||"غير محدد").slice(0,80),inline:true}
    ]
  };
}

async function assignmentSendDm(token,targetId,embed) {
  let dm;
  try {
    dm=await assignmentDiscord(token,"/users/@me/channels",{method:"POST",body:JSON.stringify({recipient_id:targetId})});
  } catch(error) {
    error.dmStage="open_dm";
    throw error;
  }
  if(!dm?.id)throw Object.assign(new Error("تعذّر فتح محادثة خاصة مع العضو."),{dmStage:"open_dm"});
  let message;
  try {
    message=await assignmentDiscord(token,"/channels/"+dm.id+"/messages",{
      method:"POST",body:JSON.stringify({embeds:[embed],components:assignmentPortalComponents(),allowed_mentions:{parse:[]}})
    });
  } catch(error) {
    error.dmStage="send_message";
    throw error;
  }
  if(!message?.id)throw Object.assign(new Error("لم يؤكد Discord إرسال رسالة التعيين."),{dmStage:"send_message"});
  return {channelId:dm.id,messageId:message.id};
}
async function assignmentSendCardDm(token,targetId,imageBytes) {
  let dm;
  try {
    dm=await assignmentDiscord(token,"/users/@me/channels",{
      method:"POST",body:JSON.stringify({recipient_id:String(targetId)})
    });
  } catch(error) {
    error.dmStage="open_dm";
    throw error;
  }
  if(!dm?.id)throw Object.assign(new Error("Discord لم يؤكد فتح المحادثة الخاصة بالعضو."),{dmStage:"open_dm"});
  const form=new FormData();
  form.append("payload_json",JSON.stringify({
    content:"بطاقة تعيين REDLINE الخاصة بك.",
    embeds:[],
    attachments:[{id:0,filename:"redline-personnel-card.png",description:"Your combined REDLINE S.W.A.T., SHERIFF and FBI personnel card"}],
    allowed_mentions:{parse:[]}
  }));
  form.append("files[0]",new Blob([imageBytes],{type:"image/png"}),"redline-personnel-card.png");
  let message;
  try {
    message=await assignmentDiscord(token,"/channels/"+dm.id+"/messages",{method:"POST",body:form});
  } catch(error) {
    error.dmStage="send_message";
    throw error;
  }
  if(!message?.id)throw Object.assign(new Error("Discord لم يؤكد إرسال صورة البطاقة في الخاص."),{dmStage:"send_message"});
  return {channelId:String(dm.id),messageId:String(message.id)};
}
function assignmentCardDmFailure(error) {
  const code=String(error?.code||error?.status||"unknown");
  let message="تعذّر إرسال البطاقة في الخاص من Discord (رمز الخطأ: "+code+").";
  if(code==="50007")message="العضو لا يسمح باستقبال رسائل خاصة من البوت (50007).";
  else if(code==="50278")message="Discord رفض فتح الخاص مع العضو (50278). تأكد من إعدادات خصوصيته وعضويته في السيرفر.";
  else if(Number(error?.status)===429)message="Discord فرض حدًا مؤقتًا على إرسال الرسائل الخاصة.";
  return {code,message,stage:error?.dmStage||"send_message"};
}
function assignmentDmFailureMessage(error) {
  const code=String(error?.code||"");
  if(code==="50278")return {
    ar:"تم حفظ التعيين وتحديث رتب Discord، لكن Discord رفض الرسالة الخاصة (50278) لأنه لا يرى سيرفرًا مشتركًا يسمح بمراسلة هذا العضو. راجع عضوية العضو وإعدادات الخصوصية في Discord.",
    en:"The appointment and Discord roles were saved, but Discord rejected the DM (50278) because it does not see a mutual server that allows messaging this member. Check the member's server membership and Discord privacy settings."
  };
  if(code==="50007")return {
    ar:"تم حفظ التعيين وتحديث رتب Discord، لكن Discord منع الرسالة الخاصة (50007). قد يكون العضو حاظرًا التطبيق أو لا يسمح باستقبال رسائله.",
    en:"The appointment and Discord roles were saved, but Discord blocked the DM (50007). The member may have blocked the app or disabled messages from it."
  };
  if(Number(error?.status)===429)return {
    ar:"تم حفظ التعيين وتحديث رتب Discord، لكن Discord حدّ إرسال الرسالة الخاصة مؤقتًا. يمكن إعادة المحاولة لاحقًا.",
    en:"The appointment and Discord roles were saved, but Discord temporarily rate-limited the DM. Retry the message later."
  };
  const value=code||"غير معروف";
  return {
    ar:"تم حفظ التعيين وتحديث رتب Discord، لكن تعذّر إرسال الرسالة الخاصة من Discord (رمز الخطأ: "+value+").",
    en:"The appointment and Discord roles were saved, but Discord could not deliver the DM (error code: "+(code||"unknown")+")."
  };
}
async function assignmentDeleteDm(token,dm) {
  if(dm?.channelId&&dm?.messageId)await assignmentDiscord(token,"/channels/"+dm.channelId+"/messages/"+dm.messageId,{method:"DELETE"});
}
function assignmentCallsign(value) {
  if(value==null||value==="")return null;
  const match=String(value).trim().match(/^(?:Alpha\s*)?(0|[1-9][0-9]*)$/i);
  if(!match)throw Object.assign(new Error("كود النداء يجب أن يكون Alpha متبوعًا برقم صحيح يبدأ من 0."),{status:400});
  return "Alpha "+match[1];
}
let assignmentGuildContextCache = { key: "", expiresAt: 0, value: null, pending: null };
async function assignmentGuildContext(token,guildId) {
  const cacheKey=String(guildId);
  if(assignmentGuildContextCache.key===cacheKey&&assignmentGuildContextCache.value&&assignmentGuildContextCache.expiresAt>Date.now())
    return assignmentGuildContextCache.value;
  if(assignmentGuildContextCache.key===cacheKey&&assignmentGuildContextCache.pending)
    return assignmentGuildContextCache.pending;
  const pending=(async()=>{
    const [roles,botUser]=await Promise.all([
      assignmentDiscord(token,"/guilds/"+guildId+"/roles"),
      assignmentDiscord(token,"/users/@me")
    ]);
    const botMember=await assignmentDiscord(token,"/guilds/"+guildId+"/members/"+botUser.id);
    const byId=new Map(roles.map(role=>[role.id,role]));
    const botTop=(botMember.roles||[]).map(id=>byId.get(id)).filter(Boolean)
      .reduce((top,role)=>!top||Number(role.position)>Number(top.position)?role:top,null);
    if(!botTop)throw Object.assign(new Error("تعذّر تحديد أعلى رتبة للبوت في السيرفر."),{status:503});
    const permissions=(botMember.roles||[]).map(id=>byId.get(id)).filter(Boolean)
      .reduce((value,role)=>value|BigInt(role.permissions||"0"),0n);
    return {roles,byId,botTop,canManageRoles:(permissions&(1n<<28n))!==0n||(permissions&(1n<<3n))!==0n};
  })();
  assignmentGuildContextCache={key:cacheKey,expiresAt:0,value:null,pending};
  try {
    const value=await pending;
    assignmentGuildContextCache={key:cacheKey,expiresAt:Date.now()+30000,value,pending:null};
    return value;
  } catch(error) {
    assignmentGuildContextCache={key:"",expiresAt:0,value:null,pending:null};
    throw error;
  }
}
async function assignmentGuildMembers(token,guildId,profiles) {
  const targetIds=new Set(profiles.map(profile=>String(profile.discord_user_id)).filter(id=>/^\d{15,22}$/.test(id)));
  const found=new Map();
  if(!targetIds.size)return {found,complete:true,scannedThrough:null};
  const pending=new Set(targetIds);
  let after=null,scannedThrough=null,complete=false,pages=0;
  while(pages<50&&pending.size) {
    const query=new URLSearchParams({limit:"1000"});
    if(after)query.set("after",after);
    const batch=await assignmentDiscord(token,"/guilds/"+guildId+"/members?"+query.toString());
    if(!Array.isArray(batch))throw Object.assign(new Error("أعاد Discord قائمة أعضاء غير صالحة."),{status:502});
    if(!batch.length){complete=true;break;}
    for(const member of batch) {
      const id=String(member?.user?.id||"");
      if(pending.has(id)){found.set(id,member);pending.delete(id);}
    }
    scannedThrough=String(batch[batch.length-1]?.user?.id||"");
    if(batch.length<1000){complete=true;break;}
    if(!/^\d{15,22}$/.test(scannedThrough))break;
    const pendingAboveCursor=Array.from(pending).some(id=>BigInt(id)>BigInt(scannedThrough));
    if(!pendingAboveCursor)break;
    after=scannedThrough;
    pages++;
  }
  return {found,complete,scannedThrough};
}
let personnelRoleCache={key:"",expiresAt:0,value:null,pending:null};
async function cachedPersonnelDiscordRoles(token,guildId,profiles) {
  const ids=profiles.map(profile=>String(profile.discord_user_id||"")).filter(id=>/^\d{15,22}$/.test(id)).sort();
  if(!ids.length)return {found:new Map(),complete:true,scannedThrough:null};
  const cacheKey=String(guildId)+":"+ids.join(",");
  if(personnelRoleCache.key===cacheKey&&personnelRoleCache.value&&personnelRoleCache.expiresAt>Date.now())
    return personnelRoleCache.value;
  if(personnelRoleCache.key===cacheKey&&personnelRoleCache.pending)
    return personnelRoleCache.pending;
  const pending=assignmentGuildMembers(token,guildId,profiles);
  personnelRoleCache={key:cacheKey,expiresAt:0,value:null,pending};
  try{
    const value=await pending;
    personnelRoleCache={key:cacheKey,expiresAt:Date.now()+15000,value,pending:null};
    return value;
  }catch(error){
    personnelRoleCache={key:"",expiresAt:0,value:null,pending:null};
    throw error;
  }
}
async function refreshPersonnelDiscordRoles(token,guildId,members) {
  if(!Array.isArray(members)||!members.length)return {members:Array.isArray(members)?members:[],synced:true};
  if(!token||!/^\d{15,22}$/.test(String(guildId||"")))return {members,synced:false};
  try{
    const scan=await cachedPersonnelDiscordRoles(token,guildId,members);
    const membersWithLiveRoles=members.map(member=>{
      const id=String(member.discord_user_id||"");
      if(!/^\d{15,22}$/.test(id))return {...member,discord_roles_live:false};
      const live=scan.found.get(id);
      if(live)return {...member,discord_roles:Array.isArray(live.roles)?live.roles:[],discord_roles_live:true};
      const covered=scan.complete||(scan.scannedThrough&&/^\d{15,22}$/.test(String(scan.scannedThrough))&&BigInt(id)<=BigInt(scan.scannedThrough));
      return covered?{...member,discord_roles:[],discord_roles_live:true}:{...member,discord_roles_live:false};
    });
    return {members:membersWithLiveRoles,synced:true};
  }catch(error){
    console.warn("Personnel live Discord role refresh unavailable:",JSON.stringify({status:error?.status,code:error?.code}));
    return {members,synced:false};
  }
}
async function assignmentMember(token,guildId,id) {
  try {
    const member=await assignmentDiscord(token,"/guilds/"+guildId+"/members/"+id);
    return {inGuild:true,roles:member.roles||[],name:assignmentMemberName(member),avatar:assignmentAvatar(member,guildId)};
  } catch(error) {
    if(error.status===404)return {inGuild:false,roles:[],name:null,avatar:null};
    throw error;
  }
}
async function listAssignments(url,key,token,guildId,allowWebsiteAdminRole=false) {
  if(!token||!/^\d{15,22}$/.test(String(guildId||"")))throw new Error("لم يتم إعداد اتصال بوت Discord والسيرفر.");
  const [profileResponse,assignmentResponse,callsignResponse,identityResponse]=await Promise.all([
    supabase(url,key,"staff_profiles?select=discord_user_id,display_name,username,avatar_url,discord_roles,discord_roles_synced_at,is_active,is_banned,is_manual,registration_source,last_login,login_count,created_at&order=display_name.asc"),
    supabase(url,key,"staff_assignments?select=discord_user_id,rank_role_id,rank_role_name,rank_role_ids,rank_role_names,callsign,status,assigned_by_name,updated_at"),
    supabase(url,key,"staff_callsigns?select=callsign&is_active=eq.true&order=callsign.asc"),
    supabase(url,key,"staff_member_identities?select=discord_user_id,city_rank,channel_id,message_id,published_at,unit_sort_order")
  ]);
  if(!profileResponse.ok)throw new Error("تعذّر تحميل أعضاء الموقع المسجلين.");
  if(!assignmentResponse.ok)throw new Error("تعذّر تحميل سجل التعيينات.");
  if(!callsignResponse.ok)throw new Error("تعذّر تحميل قائمة أكواد النداء.");
  if(!identityResponse.ok)throw new Error("تعذّر تحميل هويات الأعضاء. تأكد من تطبيق تحديث قاعدة البيانات.");
  const profiles=await profileResponse.json(),assignments=await assignmentResponse.json(),callsignRows=await callsignResponse.json(),identities=await identityResponse.json();
  const byAssignment=new Map(assignments.map(item=>[String(item.discord_user_id),item]));
  const byIdentity=new Map(identities.map(item=>[String(item.discord_user_id),item]));
  let guild=null,guildWarning="";
  try { guild=await assignmentGuildContext(token,guildId); }
  catch(error) {
    guildWarning=error?.status===429
      ?"تعذر تحديث رتب Discord اللحظية مؤقتًا بسبب حد الطلبات. تظهر بيانات آخر تسجيل دخول، وسيتم التحقق المباشر عند تنفيذ التعيين."
      :"تعذر تحديث اتصال Discord اللحظي. تظهر بيانات آخر تسجيل دخول، وسيتم التحقق المباشر عند تنفيذ التعيين.";
    console.error("Assignment guild context unavailable:",JSON.stringify({status:error?.status,code:error?.code,path:error?.path||null}));
  }
  let liveScan=null;
  if(guild) {
    try { liveScan=await assignmentGuildMembers(token,guildId,profiles); }
    catch(error) {
      guildWarning=error?.status===429
        ?"Discord حدّ مؤقتًا من تحديث قائمة الأعضاء. تظهر بيانات آخر تسجيل دخول، وسيتم التحقق المباشر عند تنفيذ التعيين."
        :error?.status===403
          ?"صلاحية قراءة قائمة أعضاء Discord غير مفعّلة للبوت. بيانات الأعضاء المسجلة ظاهرة، وسيتم التحقق المباشر عند تنفيذ التعيين."
          :"تعذر تحديث قائمة أعضاء Discord. تظهر بيانات آخر تسجيل دخول، وسيتم التحقق المباشر عند تنفيذ التعيين.";
      console.warn("Assignment bulk member sync unavailable:",JSON.stringify({status:error?.status,code:error?.code,path:error?.path||null}));
    }
  }
  const protectedRoleIds=allowWebsiteAdminRole?[]:[process.env.DISCORD_WEBSITE_ADMIN_ROLE_ID];
  const roles=guild?assignmentRankList(guild.roles,Number(guild.botTop.position),guildId,guild.canManageRoles,protectedRoleIds):[];
  const members=profiles.map(profile=>{
    const id=String(profile.discord_user_id);
    const live=liveScan?.found.get(id)||null;
    const hasSnapshot=Array.isArray(profile.discord_roles)&&Boolean(profile.discord_roles_synced_at);
    let inGuild=null,roleIds=hasSnapshot?profile.discord_roles:[],liveName=null,liveAvatar=null,roleDataSource=hasSnapshot?(profile.is_manual?"manual_snapshot":"last_login"):"unknown";
    if(live) {
      inGuild=true;roleIds=Array.isArray(live.roles)?live.roles:[];liveName=assignmentMemberName(live);liveAvatar=assignmentAvatar(live,guildId);roleDataSource="live";
    } else if(liveScan&&(liveScan.complete||(liveScan.scannedThrough&&BigInt(id)<=BigInt(liveScan.scannedThrough)))) {
      inGuild=false;roleDataSource="live";
    }
    const currentRoles=Array.isArray(roleIds)?roleIds:[];
    const currentRankRoles=roles.filter(role=>currentRoles.includes(role.id));
    const rawAssignment=byAssignment.get(id)||null;
    const assignment=rawAssignment?{...rawAssignment,rank_role_ids:Array.isArray(rawAssignment.rank_role_ids)&&rawAssignment.rank_role_ids.length?rawAssignment.rank_role_ids:(rawAssignment.rank_role_id?[rawAssignment.rank_role_id]:[]),rank_role_names:Array.isArray(rawAssignment.rank_role_names)&&rawAssignment.rank_role_names.length?rawAssignment.rank_role_names:(rawAssignment.rank_role_name?[rawAssignment.rank_role_name]:[])}:null;
    const identity=byIdentity.get(id)||null;
    const cityRank=CITY_RANKS.find(item=>item.key===identity?.city_rank)||null;
    return {...profile,assignment,identity:identity?{...identity,unit_sort_order:Number.isInteger(identity.unit_sort_order)?identity.unit_sort_order:null,city_rank_label:cityRank?.label||""}:null,live_name:liveName,avatar_url:liveAvatar||profile.avatar_url||null,
      in_guild:inGuild,current_roles:currentRoles,current_rank_roles:currentRankRoles,role_data_source:roleDataSource,
      account_status:profile.is_banned?"banned":profile.is_active===false?"inactive":"active"};
  });
  const callsigns=[...new Set(callsignRows.filter(row=>row?.is_active!==false).map(row=>String(row.callsign||"")).filter(value=>/^Alpha (0|[1-9][0-9]*)$/.test(value)))].sort((a,b)=>Number(a.slice(6))-Number(b.slice(6)));
  for(const item of assignments)if(item.status==="assigned"&&item.callsign&&!callsigns.includes(item.callsign))callsigns.push(item.callsign);
  callsigns.sort((a,b)=>Number(a.slice(6))-Number(b.slice(6)));
  return {members,roles,callsigns,bot:{can_manage_roles:Boolean(guild?.canManageRoles),top_role:guild?.botTop?.name||"",top_role_position:Number(guild?.botTop?.position||0)},
    member_sync_warning:guildWarning};
}
async function handleAddManualMember(url,key,token,guildId,user,body,res) {
  if (!token || !/^\d{15,22}$/.test(String(guildId || "")))
    return send(res,503,{error:"لم يتم إعداد اتصال بوت Discord والسيرفر."});
  const targetId=String(body.discord_user_id||"").trim();
  if(!/^\d{15,22}$/.test(targetId))
    return send(res,400,{error:"أدخل Discord ID صحيحًا مكوّنًا من 15 إلى 22 رقمًا."});

  const lookup=await supabase(url,key,"staff_profiles?discord_user_id=eq."+encodeURIComponent(targetId)+"&select=discord_user_id,is_manual,display_name&limit=1");
  if(!lookup.ok)return send(res,503,{error:"تعذّر التحقق من سجل الأفراد."});
  const existing=(await lookup.json())[0];
  if(existing)return send(res,409,{error:existing.is_manual
    ?"هذا العضو مضاف بالفعل إلى دليل الأفراد."
    :"هذا العضو مسجل بالفعل في الموقع، ولا يحتاج إلى إضافة يدوية."});

  let member;
  try {
    member=await assignmentDiscord(token,"/guilds/"+guildId+"/members/"+targetId);
  } catch(error) {
    if(error.status===404)return send(res,404,{error:"لم يتم العثور على هذا العضو داخل سيرفر Discord. يجب أن يكون موجودًا في السيرفر أولًا."});
    if(error.status===429)return send(res,429,{error:"Discord يحدّ الطلبات مؤقتًا. انتظر قليلًا ثم أعد إضافة العضو."});
    if(error.status===403)return send(res,403,{error:"البوت لا يستطيع قراءة بيانات هذا العضو من السيرفر."});
    return send(res,error.status||502,{error:error.message||"تعذّر جلب بيانات العضو من Discord."});
  }

  const now=new Date().toISOString();
  const displayName=String(body.display_name||"").trim().slice(0,100)||assignmentMemberName(member,"Discord member");
  const avatar=assignmentAvatar(member,guildId);
  const profile={
    discord_user_id:targetId,
    display_name:displayName,
    username:String(member.user?.username||"").slice(0,100),
    avatar_url:avatar,
    is_active:true,
    is_banned:false,
    login_count:0,
    last_seen:null,
    last_login:null,
    notifications_enabled:true,
    discord_roles:Array.isArray(member.roles)?member.roles:[],
    discord_roles_synced_at:now,
    is_manual:true,
    manual_created_by_discord_id:user.id,
    registration_source:"manual_id",
    created_at:now,
    updated_at:now
  };
  const created=await supabase(url,key,"staff_profiles",{method:"POST",headers:{Prefer:"return=representation"},body:JSON.stringify(profile)});
  if(!created.ok) {
    const detail=(await created.text()).slice(0,300);
    console.error("Manual staff profile creation failed:",created.status,detail);
    if(created.status===409)return send(res,409,{error:"هذا العضو موجود بالفعل في دليل الأفراد."});
    return send(res,502,{error:"تعذّرت إضافة العضو إلى قاعدة البيانات."});
  }
  const rows=await created.json();
  if(!rows.length)return send(res,502,{error:"لم يتم تأكيد حفظ العضو في دليل الأفراد."});
  const manualAuditEvent={actor_discord_id:user.id,actor_name:user.displayName||user.username,action:"create",
    entity_type:"staff_profile",entity_id:targetId,
    details:{type:"إضافة عضو يدويًا دون تسجيل دخول للموقع",detail:"تمت إضافة "+displayName+" إلى دليل الأفراد دون تسجيل دخول.",target_name:displayName,target_discord_id:targetId}};
  try{
    const auditResponse=await supabase(url,key,"audit_logs",{method:"POST",headers:{Prefer:"return=minimal"},body:JSON.stringify(manualAuditEvent)});
    if(auditResponse.ok)await forwardAuditToDiscord(user,manualAuditEvent);
    else console.error("Manual member audit write failed:",auditResponse.status,(await auditResponse.text()).slice(0,250));
  }catch(error){console.error("Manual member audit failed:",error?.message||"unknown");}
  return send(res,201,{ok:true,member:rows[0],message:"تمت إضافة العضو إلى الدليل دون الحاجة إلى تسجيل دخوله للموقع."});
}
async function handleAssignmentPost(url,key,token,guildId,user,body,res) {
  if (!token || !/^\d{15,22}$/.test(String(guildId || ""))) return send(res,503,{error:"لم يتم إعداد اتصال بوت Discord والسيرفر."});
  const targetId=String(body.discord_user_id||"");
  const action=body.action==="remove"?"remove":body.action==="assign"?"assign":"";
  if(!action||!/^\d{15,22}$/.test(targetId))return send(res,400,{error:"اختر عضوًا وإجراءً صحيحًا."});
  const profileResponse=await supabase(url,key,"staff_profiles?discord_user_id=eq."+encodeURIComponent(targetId)+"&select=discord_user_id,display_name,username,avatar_url,is_active,is_banned,notifications_enabled&limit=1");
  if(!profileResponse.ok)return send(res,503,{error:"تعذّر التحقق من وجود العضو في دليل الأفراد."});
  const profile=(await profileResponse.json())[0];
  if(!profile)return send(res,404,{error:"هذا العضو غير موجود في دليل الأفراد. أضفه أولًا من صفحة الأفراد."});
  if(profile.is_active===false||profile.is_banned)return send(res,409,{error:"لا يمكن تعيين حساب موقوف أو محظور من الموقع."});
  const guild=await assignmentGuildContext(token,guildId);
  if(!guild.canManageRoles)return send(res,409,{error:"البوت لا يمتلك صلاحية Manage Roles في سيرفر Discord."});
  const protectedRoleIds=user?.isOwner?[]:[process.env.DISCORD_WEBSITE_ADMIN_ROLE_ID];
  const rankRoles=assignmentRankList(guild.roles,Number(guild.botTop.position),guildId,guild.canManageRoles,protectedRoleIds);
  const requestedRoleIds=action==="assign"?(Array.isArray(body.rank_role_ids)?body.rank_role_ids.map(String):body.rank_role_id?[String(body.rank_role_id)]:[]):[];
  const websiteAdminRoleId=String(process.env.DISCORD_WEBSITE_ADMIN_ROLE_ID||"");
  if(action==="assign"&&!user?.isOwner&&websiteAdminRoleId&&requestedRoleIds.includes(websiteAdminRoleId))
    return send(res,403,{error:"Only the portal owner can grant or revoke Website Admin."});
  if(action==="assign"&&(!requestedRoleIds.length||requestedRoleIds.length>20||new Set(requestedRoleIds).size!==requestedRoleIds.length))
    return send(res,400,{error:"اختر رتبة واحدة على الأقل، وبحد أقصى 20 رتبة مختلفة."});
  const targetRoles=requestedRoleIds.map(id=>rankRoles.find(role=>role.id===id));
  if(action==="assign"&&targetRoles.some(role=>!role||!role.assignable))
    return send(res,409,{error:"إحدى الرتب المختارة غير قابلة للتعيين. راجع ترتيب رتبة البوت أو صلاحياتها."});
  const rankNames=targetRoles.map(role=>role.name);
  const cityRank=action==="assign"?CITY_RANKS.find(item=>item.key===String(body.city_rank||""))||null:null;
  if(action==="assign"&&!cityRank)
    return send(res,400,{error:"اختر الرتبة الرسمية للعضو في المدينة (City Rank)."});
  const callsign=action==="assign"?assignmentCallsign(body.callsign):null;
  if(action==="assign"&&callsign){
    const catalog=await supabase(url,key,"staff_callsigns?callsign=eq."+encodeURIComponent(callsign)+"&is_active=eq.true&select=callsign&limit=1");
    if(!catalog.ok)return send(res,503,{error:"تعذّر التحقق من قائمة أكواد النداء."});
    if(!(await catalog.json()).length)return send(res,409,{error:"كود النداء غير موجود في القائمة. أضفه من زر إضافة كود نداء جديد أولًا."});
    const conflictQuery=new URLSearchParams({
      select:"discord_user_id",
      callsign:"eq."+callsign,
      status:"eq.assigned",
      discord_user_id:"neq."+targetId,
      limit:"1"
    });
    const conflictResponse=await supabase(url,key,"staff_assignments?"+conflictQuery.toString());
    if(!conflictResponse.ok)return send(res,503,{error:"تعذّر التحقق من أن كود النداء غير مستخدم حاليًا. لم يتم تغيير التعيين."});
    if((await conflictResponse.json()).length)
      return send(res,409,{
        error:"كود النداء "+callsign+" مستخدم بالفعل مع عضو آخر. اختر كودًا متاحًا أو حرّر الكود من التعيين الحالي أولًا.",
        code:"CALLSIGN_ALREADY_ASSIGNED",
        callsign
      });
  }
  const member=await assignmentDiscord(token,"/guilds/"+guildId+"/members/"+targetId);
  const displayName=assignmentMemberName(member,profile.display_name||"Discord member");
  const avatar=assignmentAvatar(member,guildId)||profile.avatar_url||null;
  const originalRoles=(member.roles||[]).map(String);
  // The DM must list only roles newly granted by this save, not every role
  // already present on the member or re-selected in the appointment editor.
  const newlyAssignedRoles=action==="assign"
    ?newlyGrantedRoles(targetRoles,originalRoles)
    :[];
  const reference=crypto.randomUUID();
  const embed=assignmentEmbed({
    assigned:action==="assign",
    name:displayName,
    discordId:targetId,
    avatar,
    rankName:newlyAssignedRoles.map(role=>role.name).join("، "),
    callsign,
    actor:user.displayName||user.username||"Portal manager",
    reference
  });
  const previousResponse=await supabase(url,key,"staff_assignments?discord_user_id=eq."+encodeURIComponent(targetId)+"&select=rank_role_id,rank_role_ids,status&limit=1");
  if(!previousResponse.ok)return send(res,503,{error:"تعذّر قراءة التعيين السابق قبل تحديث الرتب."});
  const previousAssignment=(await previousResponse.json())[0]||null;
  const previousRoleIds=Array.isArray(previousAssignment?.rank_role_ids)&&previousAssignment.rank_role_ids.length?previousAssignment.rank_role_ids.map(String):(previousAssignment?.rank_role_id?[String(previousAssignment.rank_role_id)]:[]);
  const replaceableRoleIds=new Set(guild.roles.filter(role=>assignmentRankKey(role.name)).map(role=>String(role.id)));
  for(const id of previousRoleIds)replaceableRoleIds.add(id);
  const rolesToReplace=guild.roles.filter(role=>replaceableRoleIds.has(String(role.id))&&originalRoles.includes(String(role.id)));
  const blocking=rolesToReplace.find(role=>!rankRoles.find(item=>item.id===role.id)?.assignable);
  if(blocking)return send(res,409,{error:"لا يستطيع البوت إزالة رتبة التعيين الحالية «"+blocking.name+"». ارفع رتبة البوت فوقها أولًا أو أزلها يدويًا."});
  const next=new Set(originalRoles);
  for(const role of rolesToReplace)next.delete(String(role.id));
  for(const role of targetRoles)next.add(role.id);
  const desiredRoles=[...next],roleChanged=originalRoles.join(",")!==desiredRoles.join(",");
  if(roleChanged)await assignmentDiscord(token,"/guilds/"+guildId+"/members/"+targetId,{method:"PATCH",body:JSON.stringify({roles:desiredRoles})});

  // Persist the appointment before attempting a DM. A recipient's privacy settings
  // must never undo a valid role change or leave Discord and the portal out of sync.
  let savedResult;
  try{
    let saved;
    try{
      saved=await supabase(url,key,"rpc/save_staff_assignment_v2",{method:"POST",body:JSON.stringify({
        p_discord_user_id:targetId,p_display_name:displayName,p_username:member.user?.username||profile.username||"",
        p_avatar_url:avatar||"", 
        p_rank_role_ids:action==="assign"?requestedRoleIds:[],p_rank_role_names:action==="assign"?rankNames:[],
        p_callsign:callsign,p_status:action==="assign"?"assigned":"unassigned",
        p_actor_discord_id:user.id,p_actor_name:user.displayName||user.username||"Portal manager"
      })});
    }catch(fetchError){
      throw Object.assign(new Error("تعذّر الاتصال بطلب حفظ التعيين في Supabase: "+String(fetchError?.message||fetchError)),{
        code:"assignment_rpc_network_error",stage:"rpc_request"
      });
    }
    if(!saved.ok){
      const raw=await saved.text();
      let detail={};
      try{detail=raw?JSON.parse(raw):{};}catch{detail={message:raw};}
      const diagnostic={
        status:Number(saved.status||0),
        code:String(detail.code||detail.error||"supabase_http_"+saved.status),
        message:String(detail.message||detail.details||detail.hint||"Supabase rejected the assignment save.").slice(0,240)
      };
      console.error("Assignment database RPC rejected:",JSON.stringify(diagnostic));
      throw Object.assign(new Error(diagnostic.message),{
        code:diagnostic.code,status:diagnostic.status,stage:"rpc_response",diagnostic
      });
    }
    let payload;
    try{payload=await saved.json();}catch(parseError){
      throw Object.assign(new Error("استلم الموقع ردًا غير مفهوم من قاعدة البيانات."),{
        code:"assignment_rpc_invalid_json",stage:"rpc_parse"
      });
    }
    const rpcResult=Array.isArray(payload)?(payload[0]?.save_staff_assignment_v2||payload[0]):(payload?.save_staff_assignment_v2||payload);
    savedResult=rpcResult?.after||null;
    if(!savedResult){
      // Confirm persistence in case the RPC response was wrapped by the REST gateway.
      const verify=await supabase(url,key,"staff_assignments?discord_user_id=eq."+encodeURIComponent(targetId)+
        "&select=discord_user_id,display_name,rank_role_id,rank_role_name,rank_role_ids,rank_role_names,callsign,status&limit=1");
      if(verify.ok){
        const rows=await verify.json();
        const row=Array.isArray(rows)?rows[0]:null;
        const expectedStatus=action==="assign"?"assigned":"unassigned";
        const sameStatus=row?.status===expectedStatus;
        const sameRoles=action==="remove"||
          (Array.isArray(row?.rank_role_ids)&&row.rank_role_ids.length===requestedRoleIds.length&&
           requestedRoleIds.every(id=>row.rank_role_ids.includes(id)));
        const sameCallsign=action==="remove"||row?.callsign===(callsign||null);
        if(row&&sameStatus&&sameRoles&&sameCallsign)savedResult=row;
      }
    }
    if(!savedResult)throw Object.assign(new Error("قاعدة البيانات لم تؤكد حفظ التعيين. راجع كود التشخيص قبل إعادة المحاولة."),{
      code:"assignment_database_confirmation_missing",stage:"rpc_confirmation"
    });
  }catch(error){
    let rollbackFailed=false;
    if(roleChanged)try{await assignmentDiscord(token,"/guilds/"+guildId+"/members/"+targetId,{method:"PATCH",body:JSON.stringify({roles:originalRoles})});}
    catch(rollback){rollbackFailed=true;console.error("Assignment rollback after database failure:",rollback.code||rollback.message);}
    const diagnostic={
      code:String(error?.code||"assignment_database_write_failed"),
      status:Number(error?.status||0)||null,
      stage:String(error?.stage||"rpc_unknown"),
      message:String(error?.message||"Unknown database error").slice(0,240)
    };
    console.error("Assignment database save failed:",JSON.stringify({...diagnostic,rollback_failed:rollbackFailed}));
    const callsignConflict=diagnostic.code==="23505"&&diagnostic.message.includes("staff_assignments_callsign_unique_idx");
    const errorText=callsignConflict
      ?"كود النداء "+(callsign||"المحدد")+" تم حجزه لعضو آخر أثناء الحفظ. تم التراجع عن تغيير رتب Discord؛ اختر كودًا متاحًا ثم أعد المحاولة."
      :rollbackFailed
        ?"فشل حفظ التعيين وفشل التراجع عن رتب Discord. يلزم مراجعة العضو يدويًا."
        :"تعذّر حفظ سجل التعيين؛ تم التراجع عن تغيير رتب Discord.";
    return send(res,callsignConflict?409:502,{
      error:errorText,
      ...(callsignConflict?{code:"CALLSIGN_ALREADY_ASSIGNED",callsign}:{}),
      rollback_failed:rollbackFailed,
      database_diagnostic:diagnostic
    });
  }

  try{
    await forwardAuditToDiscord(user,{action:action==="remove"?"delete":previousAssignment?"update":"create",
      entity_type:"staff_assignment",entity_id:targetId,
      details:{type:action==="remove"?"إنهاء تعيين فرد":previousAssignment?"تعديل تعيين فرد":"تعيين فرد",
        detail:action==="remove"?"تم إنهاء تعيين "+displayName:"تم تعيين "+displayName+" بالرتب "+rankNames.join("، ")+(callsign?" • "+callsign:"")+(cityRank?" • رتبة المدينة: "+cityRank.label:""),
        target_discord_id:targetId}});
  }catch(auditError){
    console.error("Assignment audit forward failed:",auditError?.code||auditError?.message||"unknown");
  }

  let cityRankSaved=false;
  if(action==="assign"){
    const identitySave=await supabase(url,key,"staff_member_identities?on_conflict=discord_user_id",{
      method:"POST",
      headers:{Prefer:"resolution=merge-duplicates,return=representation"},
      body:JSON.stringify({discord_user_id:targetId,city_rank:cityRank.key,updated_at:new Date().toISOString()})
    });
    if(!identitySave.ok){
      const detail=(await identitySave.text()).slice(0,300);
      console.error("City rank persistence failed after assignment:",identitySave.status,detail);
      return send(res,502,{ok:false,assignment_saved:true,city_rank_saved:false,
        error:"تم حفظ تعيين Discord، لكن تعذّر حفظ City Rank. حدّث الصفحة وأعد حفظ الرتبة الرسمية."});
    }
    cityRankSaved=true;
  }

  const dmAllowed=profile.notifications_enabled!==false;
  let dmStatus=dmAllowed?"sent":"skipped",dmFailure=null;
  if(dmAllowed){
    try{
      await assignmentSendDm(token,targetId,embed);
    }catch(error){
      dmStatus="failed";
      const messages=assignmentDmFailureMessage(error);
      dmFailure={
        code:String(error?.code||error?.status||"unknown"),
        stage:error?.dmStage||"unknown",
        message:messages.ar,
        message_en:messages.en
      };
      console.warn("Assignment DM delivery failed:",JSON.stringify({code:dmFailure.code,stage:dmFailure.stage,status:Number(error?.status||0)}));
    }
  }else{
    console.info("Assignment DM skipped because the member disabled private notifications.");
  }
  return send(res,200,{
    ok:true,action,assignment:savedResult,city_rank:cityRank?.key||null,city_rank_saved:action==="assign"?cityRankSaved:true,dm_status:dmStatus,
    ...(dmStatus==="skipped"?{dm_skipped_reason:"recipient_opted_out"}:{}),
    ...(dmFailure?{dm_error_code:dmFailure.code,dm_error_stage:dmFailure.stage,dm_message:dmFailure.message,dm_message_en:dmFailure.message_en}:{}),
    reference
  });
}


function departmentRoleName(value) {
  return String(value || "").normalize("NFKC").normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
}
const DEPARTMENT_DEFINITIONS = {
  swat: { label: "S.W.A.T", color: 0xD92735, test: role => Boolean(assignmentRankKey(role.name)) },
  sheriff: { label: "SHERIFF", color: 0xD7A52C, test: role => /sheriff|شريف|الشريف/i.test(departmentRoleName(role.name)) },
  fbi: { label: "FBI", color: 0x3267C8, test: role => /f\s*\.?\s*b\s*\.?\s*i/i.test(departmentRoleName(role.name)) }
};
const DEPARTMENT_ORDER = ["swat","sheriff","fbi"];

function departmentRoles(guild, department, user, guildId) {
  const protectedIds = user?.isOwner ? [] : [process.env.DISCORD_WEBSITE_ADMIN_ROLE_ID];
  const all = assignmentRankList(
    guild.roles,
    Number(guild.botTop.position),
    guildId,
    guild.canManageRoles,
    protectedIds
  );
  const test = DEPARTMENT_DEFINITIONS[department]?.test;
  return all.filter(role => test?.({name:role.name,key:role.key}) && String(role.id)!==String(guild.id));
}
function departmentAssignmentNormalize(row) {
  if (!row) return null;
  return {
    ...row,
    rank_role_ids: Array.isArray(row.rank_role_ids) ? row.rank_role_ids.map(String) : [],
    rank_role_names: Array.isArray(row.rank_role_names) ? row.rank_role_names.map(String) : []
  };
}
async function listDepartmentAssignments(url,key,token,guildId,user) {
  const [profileRes,assignmentRes,callRes,callSettingRes,cityRankRes,adminRoleRes,identityRes] = await Promise.all([
    supabase(url,key,"staff_profiles?select=discord_user_id,display_name,username,avatar_url,is_active,is_banned,notifications_enabled&order=display_name.asc"),
    supabase(url,key,"staff_department_assignments?select=discord_user_id,department,display_name,username,avatar_url,rank_role_ids,rank_role_names,callsign,city_rank_key,status,assigned_by_name,updated_at"),
    supabase(url,key,"staff_department_callsigns?select=department,callsign,sequence_number,is_active&order=sequence_number.asc.nullslast,callsign.asc"),
    supabase(url,key,"staff_department_call_settings?select=department,prefix,next_number"),
    supabase(url,key,"staff_department_city_ranks?select=department,rank_key,label,sort_order,is_active&is_active=eq.true&order=sort_order.asc,label.asc"),
    supabase(url,key,"staff_admin_role_assignments?select=discord_user_id,role_ids,role_names,assigned_by_name,updated_at"),
    supabase(url,key,"staff_member_identities?select=discord_user_id,channel_id,message_id,published_at,unit_sort_order")
  ]);
  for (const [response,label] of [[profileRes,"الأعضاء"],[assignmentRes,"تعيينات القطاعات"],[callRes,"أكواد النداء"],[callSettingRes,"إعدادات أكواد النداء"],[cityRankRes,"رتب المدينة"],[adminRoleRes,"تعيينات Discord الإدارية"],[identityRes,"بطاقات الأعضاء"]]) {
    if (!response.ok) {
      const detail=(await response.text()).slice(0,320);
      console.error("Department list query failed:",label,response.status,detail);
      throw Object.assign(new Error("تعذّر تحميل "+label+" من قاعدة البيانات (HTTP "+response.status+")."),{status:503});
    }
  }
  const [profiles,assignments,callsigns,callSettings,cityRanks,adminAssignments,identities] = await Promise.all([
    profileRes.json(),assignmentRes.json(),callRes.json(),callSettingRes.json(),cityRankRes.json(),adminRoleRes.json(),identityRes.json()
  ]);
  const guild=await assignmentGuildContext(token,guildId);
  const roleProtection=user?.isOwner?[]:[process.env.DISCORD_WEBSITE_ADMIN_ROLE_ID];
  const allRoles=assignmentRankList(guild.roles,Number(guild.botTop.position),guildId,guild.canManageRoles,roleProtection);
  const rolesByDepartment={};
  for (const department of DEPARTMENT_ORDER) rolesByDepartment[department]=departmentRoles(guild,department,user,guildId);
  const byProfile=new Map(profiles.map(item=>[String(item.discord_user_id),item]));
  const byDepartment=new Map();
  for (const row of assignments) {
    const id=String(row.discord_user_id);
    if(!byDepartment.has(id))byDepartment.set(id,{});
    byDepartment.get(id)[row.department]=departmentAssignmentNormalize(row);
  }
  const adminRoleIds=allRoles.filter(role=>!/(?:s\.?w\.?a\.?t|sheriff|شريف|f\.?b\.?i)/i.test(String(role.name||''))&&String(role.id)!==String(guildId));
  const adminById=new Map(adminAssignments.map(item=>[String(item.discord_user_id),{
    ...item,role_ids:Array.isArray(item.role_ids)?item.role_ids.map(String):[],role_names:Array.isArray(item.role_names)?item.role_names.map(String):[]
  }]));
  const identityById=new Map(identities.map(item=>[String(item.discord_user_id),item]));
  const members=profiles.map(profile=>{
    const id=String(profile.discord_user_id);
    return {
      ...profile,
      departments:byDepartment.get(id)||{},
      admin_assignment:adminById.get(id)||null,
      identity:identityById.get(id)||null
    };
  });
  const callsignUsage={swat:{},sheriff:{},fbi:{}};
  for(const row of assignments) if(row.status==="assigned"&&row.callsign) callsignUsage[row.department][row.callsign]=String(row.discord_user_id);
  const callsignsByDepartment={swat:[],sheriff:[],fbi:[]};
  for(const row of callsigns) if(row.is_active!==false&&callsignsByDepartment[row.department]) callsignsByDepartment[row.department].push({
    callsign:row.callsign,sequence_number:row.sequence_number===null?null:Number(row.sequence_number),
    used_by:callsignUsage[row.department][row.callsign]||null
  });
  const prefixes={swat:{prefix:"Alpha ",next_number:0},sheriff:{prefix:"",next_number:1},fbi:{prefix:"FBI",next_number:1}};
  for(const row of callSettings) if(Object.prototype.hasOwnProperty.call(prefixes,row.department)) prefixes[row.department]={prefix:String(row.prefix||""),next_number:Number(row.next_number||0)};
  const cityRanksByDepartment={swat:[],sheriff:[],fbi:[]};
  for(const row of cityRanks) if(cityRanksByDepartment[row.department]) cityRanksByDepartment[row.department].push({
    key:row.rank_key,label:row.label,sort_order:Number(row.sort_order||0)
  });
  const memberWarnings=[];
  if(!guild.canManageRoles) memberWarnings.push("البوت لا يمتلك صلاحية Manage Roles.");
  return {
    departments:DEPARTMENT_ORDER.map(key=>({key,label:DEPARTMENT_DEFINITIONS[key].label})),
    members,rolesByDepartment,discordRoles:allRoles,adminRoles:adminRoleIds,callsignsByDepartment,prefixes,cityRanksByDepartment,
    bot:{can_manage_roles:Boolean(guild.canManageRoles),top_role:guild.botTop?.name||"",top_role_position:Number(guild.botTop?.position||0)},
    warnings:memberWarnings
  };
}

function departmentAssignmentEmbed({assigned,department,name,cityRank,callsign,actor,reference}) {
  const definition=DEPARTMENT_DEFINITIONS[department]||DEPARTMENT_DEFINITIONS.swat;
  return {
    color:assigned?definition.color:0x737B87,
    author:{name:"REDLINE • PERSONNEL COMMAND"},
    title:assigned?"🎖️ "+definition.label+" APPOINTMENT":"📋 "+definition.label+" APPOINTMENT ENDED",
    description:assigned
      ?"تم اعتماد تعيينك في قطاع "+definition.label+" من خلال بوابة REDLINE."
      :"تم إنهاء تعيينك في قطاع "+definition.label+".",
    fields:[
      {name:"العضو",value:String(name||"Discord member").slice(0,180),inline:true},
      {name:"القطاع",value:definition.label,inline:true},
      {name:assigned?"City Rank":"الحالة",value:assigned?(String(cityRank||"لا توجد رتبة مدينة").slice(0,100)):"تم إنهاء التعيين",inline:true},
      {name:"كود النداء",value:assigned?(callsign||"لا يوجد"):"تم إلغاء الكود",inline:true},
      {name:"صدر بواسطة",value:String(actor||"REDLINE Command").slice(0,120),inline:true},
      {name:"الرقم المرجعي",value:reference,inline:false}
    ],
    footer:{text:"REDLINE • PERSONNEL & APPOINTMENTS"},
    timestamp:new Date().toISOString()
  };
}
async function handleSaveDepartmentAssignment(url,key,token,guildId,user,body,res) {
  const targetId=String(body.discord_user_id||"");
  const department=String(body.department||"");
  const action=body.action==="remove"?"remove":body.action==="save_department_assignment"?"assign":"";
  if(!action||!/^\d{15,22}$/.test(targetId)||!DEPARTMENT_DEFINITIONS[department])
    return send(res,400,{error:"اختر عضوًا وقطاعًا وإجراءً صحيحًا."});
  const profileResponse=await supabase(url,key,"staff_profiles?discord_user_id=eq."+encodeURIComponent(targetId)+"&select=discord_user_id,display_name,username,avatar_url,is_active,is_banned,notifications_enabled&limit=1");
  if(!profileResponse.ok)return send(res,503,{error:"تعذّر التحقق من العضو."});
  const profile=(await profileResponse.json())[0]||null;
  if(!profile)return send(res,404,{error:"هذا العضو غير موجود في دليل الأفراد."});
  if(profile.is_active===false||profile.is_banned)return send(res,409,{error:"لا يمكن تعيين حساب موقوف أو محظور."});
  const requestedRoleIds=action==="assign"?(Array.isArray(body.rank_role_ids)?body.rank_role_ids.map(String):[]):[];
  if(requestedRoleIds.length>20||new Set(requestedRoleIds).size!==requestedRoleIds.length)
    return send(res,400,{error:"اختر حتى 20 رتبة Discord مختلفة لهذا القطاع."});
  const cityRankKey=action==="assign"?String(body.city_rank_key||""):"";
  let cityRank=null;
  if(action==="assign"){
    const cityResponse=await supabase(url,key,"staff_department_city_ranks?department=eq."+department+"&rank_key=eq."+encodeURIComponent(cityRankKey)+"&is_active=eq.true&select=rank_key,label&limit=1");
    if(!cityResponse.ok)return send(res,503,{error:"تعذّر التحقق من City Rank."});
    cityRank=(await cityResponse.json())[0]||null;
    if(!cityRank)return send(res,400,{error:"اختر City Rank من قائمة القطاع الحالي."});
  }
  const callsign=action==="assign"?(String(body.callsign||"").trim()||null):null;
  if(action==="assign"&&callsign){
    const catalog=await supabase(url,key,"staff_department_callsigns?department=eq."+department+"&callsign=eq."+encodeURIComponent(callsign)+"&is_active=eq.true&select=callsign&limit=1");
    if(!catalog.ok)return send(res,503,{error:"تعذّر التحقق من قائمة أكواد النداء."});
    if(!(await catalog.json()).length)return send(res,409,{error:"كود النداء غير موجود في قائمة هذا القطاع."});
    const conflict=await supabase(url,key,"staff_department_assignments?department=eq."+department+"&callsign=eq."+encodeURIComponent(callsign)+"&status=eq.assigned&discord_user_id=neq."+targetId+"&select=discord_user_id&limit=1");
    if(!conflict.ok)return send(res,503,{error:"تعذّر التحقق من حجز كود النداء."});
    if((await conflict.json()).length)return send(res,409,{error:"كود النداء "+callsign+" محجوز لعضو آخر داخل هذا القطاع.",code:"CALLSIGN_ALREADY_ASSIGNED"});
  }
  const previousResponse=await supabase(url,key,"staff_department_assignments?discord_user_id=eq."+targetId+"&department=eq."+department+"&select=discord_user_id,status,rank_role_ids,rank_role_names&limit=1");
  if(!previousResponse.ok)return send(res,503,{error:"تعذّرت قراءة تعيين القطاع السابق."});
  const previous=departmentAssignmentNormalize((await previousResponse.json())[0]||null);
  let member;
  try{member=await assignmentDiscord(token,"/guilds/"+guildId+"/members/"+targetId);}
  catch(error){return send(res,error.status||502,{error:error.status===404?"العضو غير موجود حاليًا في سيرفر Discord.":error.message||"تعذّر جلب بيانات العضو من Discord."});}
  const guild=await assignmentGuildContext(token,guildId);
  const protectedRoleIds=user?.isOwner?[]:[process.env.DISCORD_WEBSITE_ADMIN_ROLE_ID];
  const departmentRoleOptions=departmentRoles(guild,department,user,guildId);
  const previousRoleIds=previous?.status==="assigned"?previous.rank_role_ids.map(String):[];
  const originalRoleIds=(member.roles||[]).map(String);
  const requestedRoles=requestedRoleIds.map(id=>departmentRoleOptions.find(role=>String(role.id)===id));
  const invalidRequestedRole=requestedRoles.some((role,index)=>
    !role||(!role.assignable&&!(previousRoleIds.includes(requestedRoleIds[index])&&originalRoleIds.includes(requestedRoleIds[index])))
  );
  if(invalidRequestedRole)
    return send(res,403,{error:"إحدى الرتب المختارة لا تنتمي إلى هذا القطاع أو أن البوت لا يستطيع تعيينها. حدّث البيانات وتحقق من ترتيب رتبة البوت."});
  const [otherDepartmentRolesResponse,adminRolesResponse]=await Promise.all([
    supabase(url,key,"staff_department_assignments?discord_user_id=eq."+targetId+"&status=eq.assigned&department=neq."+department+"&select=rank_role_ids"),
    supabase(url,key,"staff_admin_role_assignments?discord_user_id=eq."+targetId+"&select=role_ids&limit=1")
  ]);
  if(!otherDepartmentRolesResponse.ok||!adminRolesResponse.ok)
    return send(res,503,{error:"تعذّر التحقق من الرتب التي يجب الحفاظ عليها من القطاعات الأخرى."});
  const otherDepartmentRows=await otherDepartmentRolesResponse.json();
  const adminRoleRows=await adminRolesResponse.json();
  const retainedRoleIds=new Set([
    ...otherDepartmentRows.flatMap(row=>Array.isArray(row.rank_role_ids)?row.rank_role_ids.map(String):[]),
    ...(Array.isArray(adminRoleRows[0]?.role_ids)?adminRoleRows[0].role_ids.map(String):[])
  ]);
  const manageableRoles=assignmentRankList(guild.roles,Number(guild.botTop.position),guildId,guild.canManageRoles,protectedRoleIds);
  const roleIdsToRemove=previousRoleIds.filter(id=>
    !requestedRoleIds.includes(id)&&!retainedRoleIds.has(id)&&originalRoleIds.includes(id)
  );
  const blockedRole=roleIdsToRemove.find(id=>!manageableRoles.find(role=>String(role.id)===id)?.assignable);
  if(blockedRole)
    return send(res,409,{error:"لا يستطيع البوت إزالة رتبة القطاع الحالية. ارفع رتبة البوت فوقها أولًا أو أزلها يدويًا."});
  const desiredRoleSet=new Set(originalRoleIds.filter(id=>!roleIdsToRemove.includes(id)));
  requestedRoleIds.forEach(id=>desiredRoleSet.add(id));
  const desiredRoleIds=[...desiredRoleSet];
  const rolesChanged=originalRoleIds.length!==desiredRoleIds.length||originalRoleIds.some((id,index)=>id!==desiredRoleIds[index]);
  if(department==="swat"&&action==="assign"&&previous?.status!=="assigned"){
    const eligibilityAt=new Date().toISOString();
    const eligibilityReset=await supabase(url,key,"staff_profiles?discord_user_id=eq."+targetId,{
      method:"PATCH",headers:{Prefer:"return=minimal"},body:JSON.stringify({attendance_restarted_at:eligibilityAt})
    });
    if(!eligibilityReset.ok)return send(res,503,{error:"تعذّر تسجيل بداية متابعة البصمة للعضو؛ لم يتم تنفيذ التعيين."});
  }
  if(rolesChanged){
    try{await assignmentDiscord(token,"/guilds/"+guildId+"/members/"+targetId,{method:"PATCH",body:JSON.stringify({roles:desiredRoleIds})});}
    catch(error){return send(res,error.status||502,{error:"تعذّرت مزامنة رتب Discord: "+(error.message||"unknown")});}
  }
  const displayName=assignmentMemberName(member,profile.display_name||"Discord member");
  const avatar=assignmentAvatar(member,guildId)||profile.avatar_url||null;
  const reference=crypto.randomUUID();
  const assignmentRow={
    discord_user_id:targetId,department,display_name:displayName,
    username:member.user?.username||profile.username||"",avatar_url:avatar||"",
    rank_role_ids:requestedRoleIds,
    rank_role_names:requestedRoles.map(role=>role.name),
    callsign,city_rank_key:action==="assign"?cityRankKey:null,
    status:action==="assign"?"assigned":"unassigned",
    assigned_by_discord_id:user.id,assigned_by_name:user.displayName||user.username||"Portal manager",
    updated_at:new Date().toISOString()
  };
  try{
    const saved=await supabase(url,key,"staff_department_assignments?on_conflict=discord_user_id,department",{
      method:"POST",headers:{Prefer:"resolution=merge-duplicates,return=representation"},body:JSON.stringify(assignmentRow)
    });
    if(!saved.ok)throw Object.assign(new Error((await saved.text()).slice(0,260)),{status:saved.status});
    const rows=await saved.json().catch(()=>[]);
    if(!Array.isArray(rows)||!rows.length)throw new Error("لم تؤكد قاعدة البيانات حفظ تعيين القطاع.");
  }catch(error){
    if(rolesChanged)try{await assignmentDiscord(token,"/guilds/"+guildId+"/members/"+targetId,{method:"PATCH",body:JSON.stringify({roles:originalRoleIds})});}
    catch(rollbackError){console.error("Department role rollback failed:",rollbackError?.code||rollbackError?.status||"unknown");}
    const duplicate=Number(error.status)===409||String(error.message||"").includes("staff_department_callsign_unique_idx");
    return send(res,duplicate?409:502,{error:duplicate?"كود النداء تم حجزه أثناء الحفظ. حدّث القائمة وحاول مرة أخرى.":"تعذّر حفظ التعيين؛ "+(error.message||"خطأ غير معروف")});
  }
  const auditEvent={actor_discord_id:user.id,actor_name:user.displayName||user.username,action:action==="remove"?"delete":previous?.status==="assigned"?"update":"create",
    entity_type:"staff_department_assignment",entity_id:targetId,
    details:{type:action==="remove"?"إنهاء تعيين قطاع":"تعيين قطاع",department,
      detail:action==="remove"?"تم إنهاء تعيين "+DEPARTMENT_DEFINITIONS[department].label+" للعضو "+displayName:
        "تم تعيين "+displayName+" في "+DEPARTMENT_DEFINITIONS[department].label+(cityRank?.label?" • "+cityRank.label:"")+(callsign?" • "+callsign:""),
      target_discord_id:targetId,callsign,city_rank:cityRank?.label||null,reference}};
  try{
    const audit=await supabase(url,key,"audit_logs",{method:"POST",headers:{Prefer:"return=minimal"},body:JSON.stringify(auditEvent)});
    if(audit.ok)await forwardAuditToDiscord(user,auditEvent);
  }catch(error){console.warn("Department assignment audit failed:",error?.message||"unknown");}
  let dmStatus=profile.notifications_enabled===false?"skipped":"sent";
  if(dmStatus==="sent"){
    try{await assignmentSendDm(token,targetId,departmentAssignmentEmbed({assigned:action==="assign",department,name:displayName,
      cityRank:action==="assign"?cityRank?.label:null,callsign,actor:user.displayName||user.username,reference}));}
    catch(error){dmStatus="failed";console.warn("Department appointment DM failed:",error?.code||error?.status||error?.message||"unknown");}
  }
  return send(res,200,{ok:true,department,action,callsign,city_rank:cityRank?.key||null,dm_status:dmStatus,reference});
}

async function handleDepartmentCityRank(url,key,user,body,res) {
  const department=String(body.department||"");
  if(!DEPARTMENT_DEFINITIONS[department])return send(res,400,{error:"القطاع غير صحيح."});
  if(body.action==="add_department_city_rank"){
    const label=String(body.label||"").trim();
    if(!label||label.length>80)return send(res,400,{error:"اكتب اسم City Rank من 1 إلى 80 حرفًا."});
    const rankKey=department+"_"+crypto.randomUUID().replace(/-/g,"").slice(0,12);
    const existing=await supabase(url,key,"staff_department_city_ranks?department=eq."+department+"&select=sort_order&order=sort_order.desc&limit=1");
    if(!existing.ok)return send(res,503,{error:"تعذّر قراءة ترتيب City Rank."});
    const nextOrder=Number((await existing.json())[0]?.sort_order||0)+1;
    const saved=await supabase(url,key,"staff_department_city_ranks",{
      method:"POST",headers:{Prefer:"return=representation"},
      body:JSON.stringify({department,rank_key:rankKey,label,sort_order:nextOrder,created_by_discord_id:user.id})
    });
    if(!saved.ok)return send(res,saved.status===409?409:502,{error:saved.status===409?"اسم City Rank موجود بالفعل في هذا القطاع.":"تعذّر حفظ City Rank."});
    return send(res,201,{ok:true,rank:(await saved.json())[0]});
  }
  if(body.action==="delete_department_city_rank"){
    const rankKey=String(body.rank_key||"");
    if(!/^[a-z][a-z0-9_]{0,63}$/.test(rankKey))return send(res,400,{error:"City Rank غير صحيح."});
    const cleared=await supabase(url,key,"staff_department_assignments?department=eq."+department+"&city_rank_key=eq."+rankKey,{
      method:"PATCH",headers:{Prefer:"return=minimal"},body:JSON.stringify({city_rank_key:null,updated_at:new Date().toISOString()})
    });
    if(!cleared.ok)return send(res,502,{error:"تعذّر إزالة City Rank من التعيينات الحالية."});
    const removed=await supabase(url,key,"staff_department_city_ranks?department=eq."+department+"&rank_key=eq."+rankKey,{
      method:"DELETE",headers:{Prefer:"return=representation"}
    });
    if(!removed.ok)return send(res,502,{error:"تعذّر حذف City Rank."});
    return send(res,200,{ok:true});
  }
  return send(res,400,{error:"إجراء City Rank غير معروف."});
}

async function handleDepartmentCallsign(url,key,user,body,res) {
  const department=String(body.department||"");
  if(!DEPARTMENT_DEFINITIONS[department])return send(res,400,{error:"القطاع غير صحيح."});
  if(department==="sheriff"&&(body.action==="set_department_call_prefix"||body.action==="add_department_callsign"))
    return send(res,400,{error:"قطاع SHERIFF يستخدم Badge / Call Sign يدويًا فقط، بدون بادئة أو ترقيم تلقائي."});
  if(body.action==="set_department_call_prefix"){
    let prefix=String(body.prefix||"").trim();
    if(!prefix||prefix.length>20)return send(res,400,{error:"اكتب بادئة كود نداء من 1 إلى 20 حرفًا."});
    if(prefix.toLowerCase()==="alpha")prefix="Alpha ";
    else if(department==="swat"&&!prefix.endsWith("-"))prefix+=" ";
    const old=await supabase(url,key,"staff_department_call_settings?department=eq."+department+"&select=prefix,next_number&limit=1");
    if(!old.ok)return send(res,503,{error:"تعذّرت قراءة إعدادات كود النداء."});
    const previous=(await old.json())[0];
    const nextNumber=department==="swat"?Number(previous?.next_number||1):(changed?1:Number(previous?.next_number||1));
    const saved=await supabase(url,key,"staff_department_call_settings?on_conflict=department",{
      method:"POST",headers:{Prefer:"resolution=merge-duplicates,return=representation"},
      body:JSON.stringify({department,prefix,next_number:nextNumber,updated_by_discord_id:user.id,updated_at:new Date().toISOString()})
    });
    if(!saved.ok)return send(res,502,{error:"تعذّر حفظ بادئة كود النداء."});
    return send(res,200,{ok:true,prefix,next_number:nextNumber});
  }
  if(body.action==="add_department_custom_callsign"){
    const callsign=String(body.callsign||"").normalize("NFKC").trim();
    if(!callsign||callsign.length>40||/[\u0000-\u001f\u007f]/.test(callsign))
      return send(res,400,{error:"اكتب Badge / Call Sign من 1 إلى 40 حرفًا، بدون أسطر أو رموز تحكم."});
    const existing=await supabase(url,key,"staff_department_callsigns?department=eq."+department+"&callsign=eq."+encodeURIComponent(callsign)+"&is_active=eq.true&select=callsign&limit=1");
    if(!existing.ok)return send(res,503,{error:"تعذّر التحقق من كتالوج Badge / Call Sign."});
    if((await existing.json()).length)return send(res,409,{error:"Badge / Call Sign موجود بالفعل داخل هذا القطاع."});
    const used=await supabase(url,key,"staff_department_assignments?department=eq."+department+"&callsign=eq."+encodeURIComponent(callsign)+"&status=eq.assigned&select=discord_user_id&limit=1");
    if(!used.ok)return send(res,503,{error:"تعذّر التحقق من استخدام Badge / Call Sign."});
    if((await used.json()).length)return send(res,409,{error:"Badge / Call Sign مستخدم حاليًا داخل هذا القطاع."});
    const created=await supabase(url,key,"staff_department_callsigns",{
      method:"POST",headers:{Prefer:"return=representation"},
      body:JSON.stringify({department,callsign,created_by_discord_id:user.id})
    });
    if(!created.ok){
      const detail=await created.text();
      return send(res,created.status===409||detail.includes("23505")?409:502,{
        error:created.status===409||detail.includes("23505")?"Badge / Call Sign موجود بالفعل.":"تعذّرت إضافة Badge / Call Sign إلى الكتالوج."
      });
    }
    const auditEvent={actor_discord_id:user.id,actor_name:user.displayName||user.username,action:"create",entity_type:"staff_department_callsign",entity_id:callsign,
      details:{type:"إضافة Badge / Call Sign يدوي",detail:"تمت إضافة "+callsign+" إلى كتالوج قطاع "+DEPARTMENT_DEFINITIONS[department].label,department,callsign}};
    try{
      const audit=await supabase(url,key,"audit_logs",{method:"POST",headers:{Prefer:"return=minimal"},body:JSON.stringify(auditEvent)});
      if(audit.ok)await forwardAuditToDiscord(user,auditEvent);
    }catch(error){console.warn("Department custom callsign audit failed:",error?.message||"unknown");}
    return send(res,201,{ok:true,callsign,department,mode:"manual"});
  }
  if(body.action==="delete_department_callsign"){
    const callsign=String(body.callsign||"").normalize("NFKC").trim();
    if(!callsign||callsign.length>40||/[\u0000-\u001f\u007f]/.test(callsign))
      return send(res,400,{error:"Badge / Call Sign غير صحيح."});
    const used=await supabase(url,key,"staff_department_assignments?department=eq."+department+"&callsign=eq."+encodeURIComponent(callsign)+"&status=eq.assigned&select=discord_user_id&limit=1");
    if(!used.ok)return send(res,503,{error:"تعذّر التحقق من استخدام Badge / Call Sign."});
    if((await used.json()).length)return send(res,409,{error:"لا يمكن حذف Badge / Call Sign لأنه مستخدم في تعيين حالي. أنهِ التعيين أو غيّر كوده أولًا."});
    const removed=await supabase(url,key,"staff_department_callsigns?department=eq."+department+"&callsign=eq."+encodeURIComponent(callsign)+"&is_active=eq.true",{
      method:"PATCH",headers:{Prefer:"return=representation"},body:JSON.stringify({is_active:false})
    });
    if(!removed.ok)return send(res,502,{error:"تعذّر حذف Badge / Call Sign من الكتالوج."});
    const removedRows=await removed.json().catch(()=>[]);
    if(!Array.isArray(removedRows)||!removedRows.length)return send(res,404,{error:"Badge / Call Sign غير موجود في الكتالوج الحالي."});
    const auditEvent={actor_discord_id:user.id,actor_name:user.displayName||user.username,action:"delete",entity_type:"staff_department_callsign",entity_id:callsign,
      details:{type:"حذف Badge / Call Sign",detail:"تم حذف "+callsign+" من كتالوج قطاع "+DEPARTMENT_DEFINITIONS[department].label,department,callsign}};
    try{
      const audit=await supabase(url,key,"audit_logs",{method:"POST",headers:{Prefer:"return=minimal"},body:JSON.stringify(auditEvent)});
      if(audit.ok)await forwardAuditToDiscord(user,auditEvent);
    }catch(error){console.warn("Department callsign deletion audit failed:",error?.message||"unknown");}
    return send(res,200,{ok:true,callsign,department});
  }
  if(body.action==="add_department_callsign"){
    let prefix=String(body.prefix||"").trim();
    if(!prefix||prefix.length>20)return send(res,400,{error:"اكتب بادئة كود النداء أولًا."});
    if(prefix.toLowerCase()==="alpha")prefix="Alpha ";
    else if(department==="swat"&&!prefix.endsWith("-"))prefix+=" ";
    const settingsRes=await supabase(url,key,"staff_department_call_settings?department=eq."+department+"&select=prefix,next_number&limit=1");
    if(!settingsRes.ok)return send(res,503,{error:"تعذّر قراءة إعدادات كود النداء."});
    const existingSettings=(await settingsRes.json())[0];
    let nextNumber=department==="swat"?Number(existingSettings?.next_number||1):(String(existingSettings?.prefix||"")===prefix?Number(existingSettings?.next_number||1):1);
    for(let attempt=0;attempt<100;attempt++){
      const callsign=prefix+String(nextNumber);
      const used=await supabase(url,key,"staff_department_assignments?department=eq."+department+"&status=eq.assigned&callsign=eq."+encodeURIComponent(callsign)+"&select=discord_user_id&limit=1");
      if(!used.ok)return send(res,503,{error:"تعذّر التحقق من حجز كود النداء."});
      if((await used.json()).length){nextNumber++;continue;}
      const created=await supabase(url,key,"staff_department_callsigns",{
        method:"POST",headers:{Prefer:"return=representation"},
        body:JSON.stringify({department,callsign,sequence_number:nextNumber,created_by_discord_id:user.id})
      });
      if(created.ok){
        await supabase(url,key,"staff_department_call_settings?department=eq."+department,{
          method:"PATCH",headers:{Prefer:"return=minimal"},
          body:JSON.stringify({prefix,next_number:nextNumber+1,updated_by_discord_id:user.id,updated_at:new Date().toISOString()})
        });
        const auditEvent={actor_discord_id:user.id,actor_name:user.displayName||user.username,action:"create",entity_type:"staff_department_callsign",entity_id:callsign,
          details:{type:"إضافة كود نداء",detail:"تمت إضافة "+callsign+" إلى قطاع "+DEPARTMENT_DEFINITIONS[department].label,department,callsign}};
        const audit=await supabase(url,key,"audit_logs",{method:"POST",headers:{Prefer:"return=minimal"},body:JSON.stringify(auditEvent)});
        if(audit.ok)await forwardAuditToDiscord(user,auditEvent);
        return send(res,201,{ok:true,callsign,department,next_number:nextNumber+1});
      }
      const errorText=await created.text();
      if(created.status===409||errorText.includes("23505")){nextNumber++;continue;}
      return send(res,502,{error:"تعذّر حفظ كود النداء الجديد."});
    }
    return send(res,409,{error:"تعذّر العثور على كود نداء متاح بعد 100 محاولة."});
  }
  return send(res,400,{error:"إجراء كود النداء غير معروف."});
}

async function handleSaveAdminRoles(url,key,token,guildId,user,body,res) {
  const targetId=String(body.discord_user_id||"");
  const action=body.action==="remove_admin_roles"?"remove":"save";
  if(!/^\d{15,22}$/.test(targetId))return send(res,400,{error:"اختر عضوًا صحيحًا."});
  const profileRes=await supabase(url,key,"staff_profiles?discord_user_id=eq."+targetId+"&select=discord_user_id,is_active,is_banned&limit=1");
  if(!profileRes.ok)return send(res,503,{error:"تعذّر قراءة العضو."});
  const profile=(await profileRes.json())[0];
  if(!profile)return send(res,404,{error:"العضو غير موجود في دليل الأفراد."});
  if(profile.is_active===false||profile.is_banned)return send(res,409,{error:"لا يمكن إدارة رتب حساب موقوف أو محظور."});
  const guild=await assignmentGuildContext(token,guildId);
  if(!guild.canManageRoles)return send(res,409,{error:"البوت لا يمتلك صلاحية Manage Roles."});
  const requested=action==="save"?(Array.isArray(body.role_ids)?body.role_ids.map(String):[]):[];
  if(requested.length>20||new Set(requested).size!==requested.length)return send(res,400,{error:"اختر حتى 20 رتبة مختلفة."});
  const protectedIds=user?.isOwner?[]:[process.env.DISCORD_WEBSITE_ADMIN_ROLE_ID];
  const available=assignmentRankList(guild.roles,Number(guild.botTop.position),guildId,guild.canManageRoles,protectedIds);
  const adminRoleNamePattern=/(?:s\.?w\.?a\.?t|sheriff|شريف|f\.?b\.?i)/i;
  const allowedAdminRoles=available.filter(role=>!adminRoleNamePattern.test(String(role.name||""))&&String(role.id)!==String(guildId));
  const roles=requested.map(id=>allowedAdminRoles.find(role=>String(role.id)===id));
  if(roles.some(role=>!role||!role.assignable))return send(res,403,{error:"إحدى الرتب المختارة ليست رتبة إدارية قابلة للتعيين، أو أنها محمية أو أعلى من رتبة البوت."});
  const previousRes=await supabase(url,key,"staff_admin_role_assignments?discord_user_id=eq."+targetId+"&select=role_ids,role_names&limit=1");
  if(!previousRes.ok)return send(res,503,{error:"تعذّرت قراءة رتب Discord الإدارية الحالية."});
  const previous=(await previousRes.json())[0]||null;
  const previousIds=Array.isArray(previous?.role_ids)?previous.role_ids.map(String):[];
  const previousNames=Array.isArray(previous?.role_names)?previous.role_names.map(String):[];
  const departmentAssignmentsResponse=await supabase(url,key,"staff_department_assignments?discord_user_id=eq."+targetId+"&status=eq.assigned&select=rank_role_ids");
  if(!departmentAssignmentsResponse.ok)return send(res,503,{error:"تعذّر التحقق من رتب القطاعات الحالية."});
  const activeDepartmentRows=await departmentAssignmentsResponse.json();
  const retainedDepartmentRoleIds=new Set(activeDepartmentRows.flatMap(row=>Array.isArray(row.rank_role_ids)?row.rank_role_ids.map(String):[]));
  const protectedAdminRoleIds=new Set(protectedIds.map(String).filter(Boolean));
  const allowedAdminRoleById=new Map(allowedAdminRoles.map(role=>[String(role.id),role]));
  let member;
  try{member=await assignmentDiscord(token,"/guilds/"+guildId+"/members/"+targetId);}
  catch(error){return send(res,error.status||502,{error:"تعذّر قراءة رتب العضو من Discord."});}
  const original=(member.roles||[]).map(String);
  // Only remove old administrative roles that are still explicitly manageable.
  // Department roles, protected Website Admin roles and roles now above the bot
  // hierarchy are retained even when the current actor cannot manage them.
  const removablePreviousAdminRoleIds=previousIds.filter(id=>
    original.includes(id)&&
    !retainedDepartmentRoleIds.has(id)&&
    !protectedAdminRoleIds.has(id)&&
    allowedAdminRoleById.get(id)?.assignable===true
  );
  const retainedPreviousAdminRoleIds=previousIds.filter(id=>
    original.includes(id)&&
    !retainedDepartmentRoleIds.has(id)&&
    !removablePreviousAdminRoleIds.includes(id)
  );
  const next=new Set(original.filter(id=>!removablePreviousAdminRoleIds.includes(id)));
  for(const role of roles)next.add(String(role.id));
  const desired=[...next];
  const changed=desired.join(",")!==original.join(",");
  if(changed)try{await assignmentDiscord(token,"/guilds/"+guildId+"/members/"+targetId,{method:"PATCH",body:JSON.stringify({roles:desired})});}
  catch(error){return send(res,error.status||502,{error:"تعذّرت مزامنة رتب Discord."});}
  const persistedAdminRoleIds=[...new Set([...requested,...retainedPreviousAdminRoleIds])];
  const guildRoleById=new Map((Array.isArray(guild.roles)?guild.roles:[]).map(role=>[String(role.id),role]));
  const previousNameById=new Map(previousIds.map((id,index)=>[id,previousNames[index]||""]));
  const persistedAdminRoleNames=persistedAdminRoleIds.map(id=>
    allowedAdminRoleById.get(id)?.name||guildRoleById.get(id)?.name||previousNameById.get(id)||id
  );
  const row={discord_user_id:targetId,role_ids:persistedAdminRoleIds,role_names:persistedAdminRoleNames,
    assigned_by_discord_id:user.id,assigned_by_name:user.displayName||user.username||"Portal manager",updated_at:new Date().toISOString()};
  try{
    const saved=await supabase(url,key,"staff_admin_role_assignments?on_conflict=discord_user_id",{
      method:"POST",headers:{Prefer:"resolution=merge-duplicates,return=representation"},body:JSON.stringify(row)
    });
    if(!saved.ok)throw new Error((await saved.text()).slice(0,250));
  }catch(error){
    let rollbackFailed=false;
    if(changed)try{await assignmentDiscord(token,"/guilds/"+guildId+"/members/"+targetId,{method:"PATCH",body:JSON.stringify({roles:original})});}catch{rollbackFailed=true;}
    return send(res,502,{error:rollbackFailed?"فشل الحفظ وفشل التراجع عن رتب Discord. يلزم فحص العضو يدويًا.":"تعذّر حفظ رتب Discord الإدارية؛ تم التراجع عن التغيير."});
  }
  return send(res,200,{ok:true,role_names:persistedAdminRoleNames,retained_role_names:retainedPreviousAdminRoleIds.map(id=>guildRoleById.get(id)?.name||previousNameById.get(id)||id)});
}

async function handlePublishDepartmentCard(url,key,token,guildId,user,body,res,forceNew=false,sendDm=true) {
  const targetId=String(body.discord_user_id||""),imageData=String(body.image_data||"");
  if(!/^\d{15,22}$/.test(targetId))return send(res,400,{error:"اختر عضوًا صحيحًا."});
  const match=imageData.match(/^data:image\/png;base64,([A-Za-z0-9+/=]+)$/);
  if(!match||match[1].length>8*1024*1024)return send(res,413,{error:"صورة البطاقة غير صالحة أو أكبر من الحد المسموح."});
  const [profileRes,departmentRes,identityRes]=await Promise.all([
    supabase(url,key,"staff_profiles?discord_user_id=eq."+targetId+"&select=discord_user_id,display_name,avatar_url,is_active,is_banned&limit=1"),
    supabase(url,key,"staff_department_assignments?discord_user_id=eq."+targetId+"&status=eq.assigned&select=department,callsign,city_rank_key,rank_role_names"),
    supabase(url,key,"staff_member_identities?discord_user_id=eq."+targetId+"&select=channel_id,message_id&limit=1")
  ]);
  if(!profileRes.ok||!departmentRes.ok||!identityRes.ok)return send(res,503,{error:"تعذّر تحميل بيانات البطاقة."});
  const profile=(await profileRes.json())[0]||null;
  if(!profile)return send(res,404,{error:"العضو غير موجود."});
  if(profile.is_active===false||profile.is_banned)return send(res,409,{error:"لا يمكن نشر بطاقة حساب موقوف أو محظور."});
  const assignments=await departmentRes.json();
  if(!assignments.length)return send(res,409,{error:"لا يمكن نشر بطاقة عضو ليس لديه أي تعيين في القطاعات الثلاثة."});
  const [identity]=await identityRes.json();
  try{await assignmentDiscord(token,"/guilds/"+guildId+"/members/"+targetId);}
  catch(error){return send(res,Number(error?.status)===404?409:502,{error:Number(error?.status)===404?"هذا العضو غير موجود حاليًا في سيرفر Discord.":"تعذّر التحقق من عضو Discord قبل نشر البطاقة."});}
  const bytes=Uint8Array.from(atob(match[1]),ch=>ch.charCodeAt(0));
  const form=new FormData();
  form.append("payload_json",JSON.stringify({content:"<@"+targetId+">",embeds:[],attachments:[{id:0,filename:"redline-personnel-card.png",description:"REDLINE combined S.W.A.T., SHERIFF and FBI personnel card"}],allowed_mentions:{parse:[],users:[targetId]}}));
  form.append("files[0]",new Blob([bytes],{type:"image/png"}),"redline-personnel-card.png");
  let message=null,updated=false;
  if(!forceNew&&identity?.message_id&&identity?.channel_id===MEMBER_IDENTITIES_CHANNEL_ID){
    try{message=await assignmentDiscord(token,"/channels/"+MEMBER_IDENTITIES_CHANNEL_ID+"/messages/"+encodeURIComponent(identity.message_id),{method:"PATCH",body:form});updated=true;}
    catch(error){if(Number(error.status)!==404)return send(res,error.status||502,{error:"تعذّر تحديث بطاقة Discord الحالية: "+(error.message||"unknown")});}
  }
  if(!message?.id){
    try{message=await assignmentDiscord(token,"/channels/"+MEMBER_IDENTITIES_CHANNEL_ID+"/messages",{method:"POST",body:form});updated=false;}
    catch(error){return send(res,error.status||502,{error:"تعذّر نشر بطاقة العضو: "+(error.message||"unknown")});}
  }
  if(!message?.id)return send(res,502,{error:"Discord لم يؤكد نشر صورة البطاقة."});
  const identitySave=await supabase(url,key,"staff_member_identities?on_conflict=discord_user_id",{
    method:"POST",headers:{Prefer:"resolution=merge-duplicates,return=representation"},
    body:JSON.stringify({discord_user_id:targetId,channel_id:MEMBER_IDENTITIES_CHANNEL_ID,message_id:String(message.id),published_at:new Date().toISOString(),updated_at:new Date().toISOString()})
  });
  if(!identitySave.ok){
    if(forceNew)try{await assignmentDiscord(token,"/channels/"+MEMBER_IDENTITIES_CHANNEL_ID+"/messages/"+encodeURIComponent(String(message.id)),{method:"DELETE"});}catch(cleanupError){console.warn("New department card rollback failed:",cleanupError?.code||cleanupError?.status||"unknown");}
    return send(res,502,{ok:false,message_sent:true,error:"تم إرسال البطاقة لكن تعذّر حفظ مرجع الرسالة في قاعدة البيانات. راجع الاتصال قبل إعادة المحاولة."});
  }
  let dm=null,dmError=null;
  if(sendDm){
    try{dm=await assignmentSendCardDm(token,targetId,bytes);}
    catch(error){dmError=assignmentCardDmFailure(error);console.warn("Department card DM failed:",targetId,dmError.code,dmError.stage);}
  }
  return send(res,200,{ok:true,updated,created_new:!updated,message_id:String(message.id),channel_id:MEMBER_IDENTITIES_CHANNEL_ID,message_url:"https://discord.com/channels/"+guildId+"/"+MEMBER_IDENTITIES_CHANNEL_ID+"/"+message.id,dm_sent:Boolean(dm),dm_channel_id:dm?.channelId||null,dm_message_id:dm?.messageId||null,dm_error:dmError,departments:assignments.map(row=>row.department)});
}


async function handleSaveSwatUnitBannerTemplate(url,key,user,body,res) {
  const raw=String(body.image_data||"");
  const match=raw.match(/^data:image\/(png|webp);base64,([A-Za-z0-9+/=]+)$/);
  if(!match)return send(res,400,{error:"اختر قالب PNG أو WEBP صالحًا."});
  const mime=match[1]==="webp"?"image/webp":"image/png";
  const encoded=match[2];
  if(encoded.length>Math.ceil(1.9*1024*1024*4/3))return send(res,413,{error:"حجم القالب يجب أن يكون أقل من 1.9MB."});
  const bytes=Uint8Array.from(atob(encoded),ch=>ch.charCodeAt(0));
  const filename="swat-unit-banner-"+crypto.randomUUID()+"."+(mime==="image/webp"?"webp":"png");
  const upload=await fetch(url+"/storage/v1/object/site-media/"+filename,{
    method:"POST",
    headers:{apikey:key,Authorization:"Bearer "+key,"Content-Type":mime,"x-upsert":"true"},
    body:bytes
  });
  if(!upload.ok){
    const detail=(await upload.text()).slice(0,250);
    console.error("SWAT unit banner template upload failed:",upload.status,detail);
    return send(res,502,{error:"تعذّر حفظ قالب SWAT UNITS في التخزين المشترك. تأكد من مساحة site-media وحدّ 2MB."});
  }
  const publicUrl=url+"/storage/v1/object/public/site-media/"+filename;
  const saved=await supabase(url,key,"site_settings?on_conflict=key",{
    method:"POST",headers:{Prefer:"resolution=merge-duplicates,return=representation"},
    body:JSON.stringify({key:"swatUnitBannerTemplateUrl",value:publicUrl,updated_by:user.id,updated_at:new Date().toISOString()})
  });
  if(!saved.ok){
    await fetch(url+"/storage/v1/object/site-media/"+filename,{method:"DELETE",headers:{apikey:key,Authorization:"Bearer "+key}});
    return send(res,502,{error:"تم رفع القالب لكن تعذّر حفظ رابط قالب SWAT UNITS."});
  }
  return send(res,200,{ok:true,url:publicUrl});
}

async function handleSaveSwatUnitBannerDesign(url,key,user,body,res) {
  const design=body.design;
  if(!design||typeof design!=="object"||Array.isArray(design))return send(res,400,{error:"إعدادات تصميم SWAT UNITS غير صحيحة."});
  const output={};
  for(const field of ["name","rank","callsign"]){
    const value=design[field];
    if(!value||typeof value!=="object")return send(res,400,{error:"إعدادات موضع "+field+" غير مكتملة."});
    const x=Number(value.x),y=Number(value.y),size=Number(value.size),width=Number(value.width),rotation=Number(value.rotation||0),color=String(value.color||"#f4f5f7");
    if(![x,y,size,width,rotation].every(Number.isFinite)||x<0||x>1100||y<0||y>550||size<10||size>90||width<50||width>1000||rotation< -45||rotation>45||!/^#[0-9a-f]{6}$/i.test(color))
      return send(res,400,{error:"موضع أو حجم أو لون حقل "+field+" خارج النطاق."});
    output[field]={x,y,size,width,rotation,color};
  }
  const avatar=design.avatar||{};
  const avatarX=Number(avatar.x),avatarY=Number(avatar.y),avatarSize=Number(avatar.size),zoom=Number(avatar.zoom||1),cropX=Number(avatar.cropX||0),cropY=Number(avatar.cropY||0);
  if(![avatarX,avatarY,avatarSize,zoom,cropX,cropY].every(Number.isFinite)||avatarX<0||avatarX>1100||avatarY<0||avatarY>550||avatarSize<80||avatarSize>500||zoom<1||zoom>3||cropX< -100||cropX>100||cropY< -100||cropY>100)
    return send(res,400,{error:"إعدادات صورة العضو أو اقتصاصها غير صحيحة."});
  output.avatar={x:avatarX,y:avatarY,size:avatarSize,zoom,cropX,cropY};
  const font=String(design.font||"condensed");
  if(!["condensed","discord","inter","arabic","serif"].includes(font))return send(res,400,{error:"الخط المختار غير مدعوم."});
  const overlayColor=String(design.overlayColor||"#000000"),overlayOpacity=Number(design.overlayOpacity||0);
  if(!/^#[0-9a-f]{6}$/i.test(overlayColor)||!Number.isInteger(overlayOpacity)||overlayOpacity<0||overlayOpacity>70)
    return send(res,400,{error:"إعدادات طبقة التعتيم غير صحيحة."});
  output.font=font;
  output.overlayColor=overlayColor;
  output.overlayOpacity=overlayOpacity;
  const saved=await supabase(url,key,"site_settings?on_conflict=key",{
    method:"POST",headers:{Prefer:"resolution=merge-duplicates,return=representation"},
    body:JSON.stringify({key:"swatUnitBannerDesign",value:output,updated_by:user.id,updated_at:new Date().toISOString()})
  });
  if(!saved.ok)return send(res,502,{error:"تعذّر حفظ إعدادات تصميم بطاقة SWAT UNITS."});
  return send(res,200,{ok:true,design:output});
}

async function handleSaveDepartmentCardTemplate(url,key,user,body,res) {
  const raw=String(body.image_data||"");
  const match=raw.match(/^data:image\/(png|webp);base64,([A-Za-z0-9+/=]+)$/);
  if(!match)return send(res,400,{error:"اختر قالب PNG أو WEBP صالحًا."});
  const mime=match[1]==="webp"?"image/webp":"image/png";
  const encoded=match[2];
  if(encoded.length>Math.ceil(1.9*1024*1024*4/3))return send(res,413,{error:"حجم القالب يجب أن يكون أقل من 1.9MB."});
  const bytes=Uint8Array.from(atob(encoded),ch=>ch.charCodeAt(0));
  const filename="unit-card-template-"+crypto.randomUUID()+"."+(mime==="image/webp"?"webp":"png");
  const upload=await fetch(url+"/storage/v1/object/site-media/"+filename,{
    method:"POST",
    headers:{apikey:key,Authorization:"Bearer "+key,"Content-Type":mime,"x-upsert":"true"},
    body:bytes
  });
  if(!upload.ok){
    const detail=(await upload.text()).slice(0,250);
    console.error("Unit card template upload failed:",upload.status,detail);
    return send(res,502,{error:"تعذّر حفظ القالب في التخزين المشترك. تأكد من مساحة site-media وحدّ 2MB."});
  }
  const publicUrl=url+"/storage/v1/object/public/site-media/"+filename;
  const saved=await supabase(url,key,"site_settings?on_conflict=key",{
    method:"POST",headers:{Prefer:"resolution=merge-duplicates,return=representation"},
    body:JSON.stringify({key:"unitCardDepartmentTemplateUrl",value:publicUrl,updated_by:user.id,updated_at:new Date().toISOString()})
  });
  if(!saved.ok){
    await fetch(url+"/storage/v1/object/site-media/"+filename,{method:"DELETE",headers:{apikey:key,Authorization:"Bearer "+key}});
    return send(res,502,{error:"تم رفع القالب لكن تعذّر حفظ رابط القالب في الإعدادات."});
  }
  return send(res,200,{ok:true,url:publicUrl});
}

async function handleSaveDepartmentCardDesign(url,key,user,body,res) {
  const design=body.design;
  if(!design||typeof design!=="object"||Array.isArray(design))return send(res,400,{error:"إعدادات التصميم غير صحيحة."});
  const fieldKeys=["name","swat_callsign","swat_rank","sheriff_callsign","sheriff_rank","fbi_callsign","fbi_rank"];
  const allowedFonts=["Noto Sans Condensed","Noto Kufi Arabic","Arial","serif","Impact"];
  const output={};
  for(const field of fieldKeys){
    const value=design[field];
    if(!value||typeof value!=="object")return send(res,400,{error:"إعدادات موضع الحقل "+field+" غير مكتملة."});
    const x=Number(value.x),y=Number(value.y),size=Number(value.size),rotation=Number(value.rotation||0);
    const width=value.width===undefined?(field==="name"?680:220):Number(value.width);
    const color=String(value.color||"#f4f5f7");
    const align=String(value.align||"center");
    const opacity=value.opacity===undefined?1:Number(value.opacity);
    const font=String(value.font||"Noto Sans Condensed");
    if(![x,y,size,rotation,width,opacity].every(Number.isFinite)||x<0||x>1100||y<0||y>550||size<10||size>64||rotation< -45||rotation>45||width<40||width>1000||opacity<0||opacity>1||!/^#[0-9a-f]{6}$/i.test(color)||!["left","center","right"].includes(align)||!allowedFonts.includes(font))
      return send(res,400,{error:"قيم موضع أو حجم أو لون أو محاذاة الحقل "+field+" خارج النطاق."});
    output[field]={x,y,size,rotation,width,color,align,font,opacity};
  }
  const avatar=design.avatar||{};
  const avatarX=avatar.x===undefined?918:Number(avatar.x);
  const avatarY=avatar.y===undefined?267:Number(avatar.y);
  const avatarSize=avatar.size===undefined?220:Number(avatar.size);
  const zoom=Number(avatar.zoom||1),cropX=Number(avatar.cropX||0),cropY=Number(avatar.cropY||0);
  if(![avatarX,avatarY,avatarSize,zoom,cropX,cropY].every(Number.isFinite)||avatarX<0||avatarX>1100||avatarY<0||avatarY>550||avatarSize<80||avatarSize>500||zoom<1||zoom>3||cropX< -100||cropX>100||cropY< -100||cropY>100)
    return send(res,400,{error:"موضع أو حجم أو اقتصاص صورة العضو غير صحيح."});
  output.avatar={x:avatarX,y:avatarY,size:avatarSize,zoom,cropX,cropY};
  const saved=await supabase(url,key,"site_settings?on_conflict=key",{
    method:"POST",headers:{Prefer:"resolution=merge-duplicates,return=representation"},
    body:JSON.stringify({key:"unitCardDepartmentDesign",value:output,updated_by:user.id,updated_at:new Date().toISOString()})
  });
  if(!saved.ok)return send(res,502,{error:"تعذّر حفظ إعدادات تصميم البطاقة."});
  return send(res,200,{ok:true,design:output});
}

async function handleSaveCityRank(url,key,user,body,res){
  const targetId=String(body.discord_user_id||"");
  const cityRank=CITY_RANKS.find(item=>item.key===String(body.city_rank||""));
  if(!/^[0-9]{15,22}$/.test(targetId)||!cityRank)
    return send(res,400,{error:"اختر عضوًا ورتبة مدينة صحيحة."});
  const profileResponse=await supabase(url,key,"staff_profiles?discord_user_id=eq."+encodeURIComponent(targetId)+"&select=discord_user_id,is_active,is_banned&limit=1");
  if(!profileResponse.ok)return send(res,503,{error:"تعذّر التحقق من العضو قبل حفظ City Rank."});
  const profile=(await profileResponse.json())[0]||null;
  if(!profile)return send(res,404,{error:"هذا العضو غير موجود في دليل الأفراد."});
  if(profile.is_active===false||profile.is_banned)
    return send(res,409,{error:"لا يمكن تعيين City Rank لحساب موقوف أو محظور."});
  const saved=await supabase(url,key,"staff_member_identities?on_conflict=discord_user_id",{
    method:"POST",
    headers:{Prefer:"resolution=merge-duplicates,return=representation"},
    body:JSON.stringify({
      discord_user_id:targetId,
      city_rank:cityRank.key,
      updated_at:new Date().toISOString()
    })
  });
  if(!saved.ok){
    const detail=(await saved.text()).slice(0,250);
    console.error("Independent city rank save failed:",saved.status,detail);
    return send(res,502,{error:"تعذّر حفظ City Rank في قاعدة البيانات."});
  }
  const rows=await saved.json().catch(()=>[]);
  if(!Array.isArray(rows)||!rows.length)
    return send(res,502,{error:"لم تؤكد قاعدة البيانات حفظ City Rank."});
  const auditEvent={
    actor_discord_id:user.id,
    actor_name:user.displayName||user.username||"Portal manager",
    action:"update",
    entity_type:"staff_member_identity",
    entity_id:targetId,
    details:{
      type:"تحديث رتبة المدينة",
      detail:"تم حفظ رتبة المدينة "+cityRank.label+" للعضو.",
      target_discord_id:targetId,
      city_rank:cityRank.key
    }
  };
  try{await forwardAuditToDiscord(user,auditEvent);}
  catch(error){console.warn("City rank audit forwarding failed:",error?.code||error?.message||"unknown");}
  return send(res,200,{ok:true,city_rank:cityRank.key,city_rank_label:cityRank.label});
}

async function handlePublishMemberIdentity(url,key,token,guildId,user,body,res){
  if(!token||!/^[0-9]{15,22}$/.test(String(guildId||"")))
    return send(res,503,{error:"لم يتم إعداد اتصال بوت Discord والسيرفر."});
  const targetId=String(body.discord_user_id||"");
  if(!/^[0-9]{15,22}$/.test(targetId))
    return send(res,400,{error:"اختر عضوًا صحيحًا لإرسال الهوية."});
  const [profileResponse,identityResponse,assignmentResponse]=await Promise.all([
    supabase(url,key,"staff_profiles?discord_user_id=eq."+encodeURIComponent(targetId)+"&select=discord_user_id,display_name,username,avatar_url,is_active,is_banned&limit=1"),
    supabase(url,key,"staff_member_identities?discord_user_id=eq."+encodeURIComponent(targetId)+"&select=city_rank,channel_id,message_id&limit=1"),
    supabase(url,key,"staff_assignments?discord_user_id=eq."+encodeURIComponent(targetId)+"&select=callsign,status&limit=1")
  ]);
  if(!profileResponse.ok||!identityResponse.ok||!assignmentResponse.ok)
    return send(res,503,{error:"تعذّر قراءة بيانات العضو والهوية من قاعدة البيانات."});
  const profile=(await profileResponse.json())[0]||null;
  const identity=(await identityResponse.json())[0]||null;
  const assignment=(await assignmentResponse.json())[0]||null;
  if(!profile)return send(res,404,{error:"هذا العضو غير موجود في دليل الأفراد."});
  if(profile.is_active===false||profile.is_banned)
    return send(res,409,{error:"لا يمكن نشر هوية حساب موقوف أو محظور."});
  const cityRank=CITY_RANKS.find(item=>item.key===identity?.city_rank);
  if(!cityRank)return send(res,409,{error:"حدد City Rank واحفظ التعيين أولًا قبل إرسال الهوية."});
  let member;
  try{member=await assignmentDiscord(token,"/guilds/"+guildId+"/members/"+targetId);}
  catch(error){
    const status=Number(error?.status||0);
    return send(res,status===404?409:502,{error:status===404?"هذا العضو غير موجود حاليًا في سيرفر Discord.":"تعذّر جلب صورة واسم العضو من Discord."});
  }
  const name=assignmentMemberName(member,profile.display_name||"S.W.A.T. Member");
  const avatar=assignmentAvatar(member,guildId)||profile.avatar_url||null;
  const embed=memberIdentityEmbed({name,avatar,cityRank:cityRank.label,callsign:assignment?.callsign||null});
  const discordMessagePayload={
    content:"<@"+targetId+">",
    embeds:[embed],
    allowed_mentions:{parse:[],users:[targetId]}
  };
  let message=null,updated=false;
  if(identity?.message_id&&identity?.channel_id===MEMBER_IDENTITIES_CHANNEL_ID){
    try{
      message=await assignmentDiscord(token,"/channels/"+MEMBER_IDENTITIES_CHANNEL_ID+"/messages/"+encodeURIComponent(identity.message_id),{
        method:"PATCH",
        body:JSON.stringify(discordMessagePayload)
      });
      updated=true;
    }catch(error){
      if(Number(error?.status)!==404){
        const status=Number(error?.status||0);
        const description=status===403
          ?"البوت لا يملك صلاحية تعديل رسائل روم الهويات."
          :status===429
            ?"Discord فرض حدًا مؤقتًا على إرسال الهوية. حاول مرة أخرى بعد انتهاء المهلة."
            :"تعذّر تحديث رسالة الهوية الحالية في Discord.";
        return send(res,502,{error:description,discord_code:String(error?.code||status||"unknown")});
      }
    }
  }
  if(!message?.id){
    try{
      message=await assignmentDiscord(token,"/channels/"+MEMBER_IDENTITIES_CHANNEL_ID+"/messages",{
        method:"POST",
        body:JSON.stringify(discordMessagePayload)
      });
      updated=false;
    }catch(error){
      const status=Number(error?.status||0);
      const description=status===403
        ?"البوت لا يملك صلاحية إرسال الرسائل أو Embed Links في روم الهويات."
        :status===404
          ?"لم يتم العثور على روم الهويات أو أن البوت لا يستطيع الوصول إليه."
          :status===429
            ?"Discord فرض حدًا مؤقتًا على إرسال الهوية. حاول مرة أخرى بعد انتهاء المهلة."
            :"تعذّر إرسال هوية العضو إلى Discord.";
      return send(res,502,{error:description,discord_code:String(error?.code||status||"unknown")});
    }
  }
  if(!message?.id)return send(res,502,{error:"Discord لم يؤكد إنشاء أو تحديث رسالة الهوية."});
  const saved=await supabase(url,key,"staff_member_identities?discord_user_id=eq."+encodeURIComponent(targetId),{
    method:"PATCH",
    headers:{Prefer:"return=representation"},
    body:JSON.stringify({
      channel_id:MEMBER_IDENTITIES_CHANNEL_ID,
      message_id:String(message.id),
      published_at:new Date().toISOString(),
      updated_at:new Date().toISOString()
    })
  });
  if(!saved.ok){
    const detail=(await saved.text()).slice(0,250);
    console.error("Member identity message ID could not be saved:",saved.status,detail);
    if(!updated){
      try{await assignmentDiscord(token,"/channels/"+MEMBER_IDENTITIES_CHANNEL_ID+"/messages/"+encodeURIComponent(String(message.id)),{method:"DELETE"});}
      catch(deleteError){console.warn("Orphaned member identity cleanup failed:",deleteError?.code||deleteError?.status||"unknown");}
    }
    return send(res,502,{error:"تم إرسال الهوية، لكن تعذّر حفظ معرّف الرسالة. لم يتم تأكيد النشر في الموقع؛ راجع صلاحية قاعدة البيانات قبل إعادة المحاولة."});
  }
  const auditEvent={
    actor_discord_id:user.id,
    actor_name:user.displayName||user.username||"Portal manager",
    action:updated?"update":"create",
    entity_type:"staff_member_identity",
    entity_id:targetId,
    details:{
      type:updated?"تحديث هوية عضو":"نشر هوية عضو",
      detail:(updated?"تم تحديث":"تم نشر")+" هوية "+name+" • "+cityRank.label+" • "+(assignment?.callsign||"بدون كود نداء"),
      target_discord_id:targetId,
      channel_id:MEMBER_IDENTITIES_CHANNEL_ID,
      message_id:String(message.id)
    }
  };
  try{await forwardAuditToDiscord(user,auditEvent);}
  catch(error){console.warn("Member identity audit forwarding failed:",error?.code||error?.message||"unknown");}
  return send(res,200,{
    ok:true,
    updated,
    message_id:String(message.id),
    channel_id:MEMBER_IDENTITIES_CHANNEL_ID,
    message_url:"https://discord.com/channels/"+guildId+"/"+MEMBER_IDENTITIES_CHANNEL_ID+"/"+message.id,
    city_rank:cityRank.key,
    city_rank_label:cityRank.label,
    callsign:assignment?.callsign||null
  });
}

async function handleAddNextCallsign(url,key,user,res){
  const [catalogResponse,assignmentResponse]=await Promise.all([
    supabase(url,key,"staff_callsigns?select=callsign,is_active"),
    supabase(url,key,"staff_assignments?select=callsign&status=eq.assigned&callsign=not.is.null")
  ]);
  if(!catalogResponse.ok||!assignmentResponse.ok)return send(res,503,{error:"تعذّر قراءة أكواد النداء الحالية."});
  const catalog=await catalogResponse.json(),assignments=await assignmentResponse.json(),used=new Set();
  for(const row of [...catalog,...assignments]){
    const match=String(row?.callsign||"").match(/^Alpha (0|[1-9][0-9]*)$/);
    if(match)used.add(Number(match[1]));
  }
  const number=used.size?Math.max(...used)+1:0,callsign="Alpha "+number;
  const response=await supabase(url,key,"staff_callsigns",{method:"POST",headers:{Prefer:"return=representation"},
    body:JSON.stringify({callsign,created_by_discord_id:user.id})});
  if(!response.ok){
    const detail=(await response.text()).slice(0,300);
    return send(res,response.status===409?409:502,{error:response.status===409?"تم إنشاء كود نداء آخر في نفس اللحظة. حدّث القائمة ثم حاول مرة أخرى.":"تعذّر حفظ كود النداء الجديد.",detail:response.status===409?undefined:detail});
  }
  const auditEvent={actor_discord_id:user.id,actor_name:user.displayName||user.username,action:"create",entity_type:"staff_callsign",entity_id:callsign,
    details:{type:"إضافة كود نداء جديد",detail:"تمت إضافة "+callsign+" إلى قائمة أكواد النداء.",callsign}};
  const audit=await supabase(url,key,"audit_logs",{method:"POST",headers:{Prefer:"return=minimal"},body:JSON.stringify(auditEvent)});
  if(audit.ok)await forwardAuditToDiscord(user,auditEvent);
  else console.error("Callsign audit write failed:",audit.status,(await audit.text()).slice(0,250));
  return send(res,201,{ok:true,callsign});
}

const UNIT_CARDS_CHANNEL_ID = "1561490450953670817";
const DISCORD_EPOCH_MS = 1420070400000n;
const DISCORD_BULK_DELETE_MAX_AGE_MS = 14n * 24n * 60n * 60n * 1000n;

async function listUnitChannelMessages(token, channelId, maxMessages = 5000) {
  const messages = [];
  let before = "";
  for (let page = 0; page < Math.ceil(maxMessages / 100) + 1; page++) {
    const query = new URLSearchParams({ limit: "100" });
    if (before) query.set("before", before);
    const rows = await assignmentDiscord(
      token,
      "/channels/" + encodeURIComponent(channelId) + "/messages?" + query.toString()
    );
    if (!Array.isArray(rows)) {
      throw Object.assign(new Error("Discord لم يُرجع سجل رسائل الروم بشكل صحيح."), { status: 502 });
    }
    if (!rows.length) return messages;
    messages.push(...rows);
    if (messages.length > maxMessages) {
      throw Object.assign(new Error("الروم يحتوي على أكثر من " + maxMessages + " رسالة. لم يبدأ المسح؛ قلّل العدد أو نفّذ المسح على دفعات."), { status: 413 });
    }
    before = String(rows[rows.length - 1]?.id || "");
    if (!before || rows.length < 100) return messages;
  }
  throw Object.assign(new Error("تعذّر قراءة كامل سجل الروم ضمن الحد الآمن. لم يبدأ المسح."), { status: 413 });
}

function isDiscordBulkDeleteEligible(messageId, now = Date.now()) {
  try {
    const createdAt = (BigInt(messageId) >> 22n) + DISCORD_EPOCH_MS;
    return createdAt > BigInt(now) - DISCORD_BULK_DELETE_MAX_AGE_MS;
  } catch {
    return false;
  }
}

async function deleteUnitChannelMessages(token, messages) {
  const recent = messages.filter(item => isDiscordBulkDeleteEligible(item.id));
  const old = messages.filter(item => !isDiscordBulkDeleteEligible(item.id));
  let deleted = 0;

  const deleteOne = async item => {
    await assignmentDiscord(
      token,
      "/channels/" + UNIT_CARDS_CHANNEL_ID + "/messages/" + encodeURIComponent(String(item.id)),
      { method: "DELETE" }
    );
    deleted++;
  };

  for (let offset = 0; offset < recent.length; offset += 100) {
    const batch = recent.slice(offset, offset + 100);
    if (batch.length >= 2) {
      try {
        await assignmentDiscord(
          token,
          "/channels/" + UNIT_CARDS_CHANNEL_ID + "/messages/bulk-delete",
          {
            method: "POST",
            body: JSON.stringify({ messages: batch.map(item => String(item.id)) })
          }
        );
        deleted += batch.length;
      } catch (error) {
        // If Discord rejects a bulk batch (for example due to a special
        // message type), retry its entries individually. Permission and
        // rate-limit errors still propagate so the caller can report them.
        if (Number(error?.status) !== 400) {
          error.deletedCount = deleted;
          throw error;
        }
        for (const item of batch) {
          try { await deleteOne(item); }
          catch (singleError) {
            singleError.deletedCount = deleted;
            throw singleError;
          }
        }
      }
    } else if (batch.length === 1) {
      try { await deleteOne(batch[0]); }
      catch (error) { error.deletedCount = deleted; throw error; }
    }
  }

  for (const item of old) {
    try { await deleteOne(item); }
    catch (error) { error.deletedCount = deleted; throw error; }
  }
  return deleted;
}

async function handleClearUnitCardChannel(url,key,token,user,res) {
  if (!user?.isOwner && !user?.isWebsiteAdmin) {
    return send(res,403,{error:"Website Admin permission required to clear the SWAT UNITS channel."});
  }
  if (!token) return send(res,503,{error:"بوت Discord غير متصل."});

  let messages;
  try {
    messages = await listUnitChannelMessages(token, UNIT_CARDS_CHANNEL_ID, 5000);
  } catch (error) {
    return send(res,error.status||502,{
      error:error.message||"تعذّر قراءة رسائل روم الوحدات. لم يتم حذف أي رسالة.",
      deleted_count:0
    });
  }

  let deletedCount = 0;
  try {
    deletedCount = await deleteUnitChannelMessages(token,messages);
  } catch (error) {
    console.error("SWAT UNITS channel clear partially failed:",error?.status||"",error?.code||"");
    return send(res,error.status||502,{
      error:"توقف المسح بعد حذف " + Number(error.deletedCount||0) + " من " + messages.length + " رسالة. راجع صلاحيات Manage Messages وحدّث الصفحة قبل إعادة المحاولة.",
      deleted_count:Number(error.deletedCount||0),
      total_count:messages.length,
      complete:false
    });
  }

  const clearRefs = await supabase(
    url,key,
    "staff_member_identities?channel_id=eq." + encodeURIComponent(UNIT_CARDS_CHANNEL_ID),
    {
      method:"PATCH",
      headers:{Prefer:"return=minimal"},
      body:JSON.stringify({channel_id:null,message_id:null,published_at:null})
    }
  );
  if (!clearRefs.ok) {
    console.error("SWAT UNITS identity references could not be cleared:",clearRefs.status,(await clearRefs.text()).slice(0,300));
    return send(res,502,{
      ok:false,
      complete:true,
      deleted_count:deletedCount,
      total_count:messages.length,
      warning:"تم مسح رسائل Discord، لكن تعذّر تحديث مراجع الرسائل في قاعدة البيانات. ترتيب البطاقات وبيانات الأعضاء محفوظة؛ يمكن متابعة النشر بعد تحديث القائمة."
    });
  }

  const auditEvent={
    actor_discord_id:user.id,
    actor_name:user.displayName||user.username||"Portal administrator",
    action:"delete",
    entity_type:"discord_channel_messages",
    entity_id:UNIT_CARDS_CHANNEL_ID,
    details:{
      type:"مسح روم بطاقات وحدات S.W.A.T.",
      detail:"تم مسح "+deletedCount+" رسالة من روم SWAT UNITS بطلب إداري. لم تُحذف سجلات الأعضاء أو التعيينات أو ترتيب البطاقات.",
      channel_id:UNIT_CARDS_CHANNEL_ID,
      deleted_count:deletedCount
    }
  };
  try {
    const audit=await supabase(url,key,"audit_logs",{
      method:"POST",headers:{Prefer:"return=minimal"},body:JSON.stringify(auditEvent)
    });
    if(audit.ok)await forwardAuditToDiscord(user,auditEvent);
  } catch(error) {
    console.warn("SWAT UNITS clear audit failed:",error?.code||error?.message||"unknown");
  }

  return send(res,200,{ok:true,complete:true,deleted_count:deletedCount,total_count:messages.length,channel_id:UNIT_CARDS_CHANNEL_ID});
}

async function handlePublishAllUnitCards(url,key,token,guildId,user,body,res) {
  if(!user?.isOwner&&!user?.isWebsiteAdmin)return send(res,403,{error:"Website Admin permission required to publish all unit cards."});
  if(!token||!/^\d{15,22}$/.test(String(guildId||"")))return send(res,503,{error:"إعدادات بوت Discord والسيرفر غير مكتملة."});
  const ids=Array.isArray(body.discord_user_ids)?body.discord_user_ids.map(value=>String(value||"").trim()):[];
  const cards=Array.isArray(body.cards)?body.cards:[];
  if(!ids.length||ids.length>100||ids.some(id=>!/^\d{15,22}$/.test(id))||new Set(ids).size!==ids.length||cards.length!==ids.length||cards.some((card,index)=>String(card?.discord_user_id||"")!==ids[index]))
    return send(res,400,{error:"قائمة بطاقات النشر غير مكتملة أو تحتوي على عضو مكرر. حدّث الصفحة وحاول مرة أخرى."});
  let totalEncodedLength=0;const images=[];
  for(const card of cards){
    const match=String(card?.image_data||"").match(/^data:image\/png;base64,([A-Za-z0-9+/=]+)$/);
    if(!match||match[1].length>8*1024*1024)return send(res,413,{error:"إحدى صور البطاقات غير صالحة أو تتجاوز الحد المسموح."});
    totalEncodedLength+=match[1].length;
    if(totalEncodedLength>45*1024*1024)return send(res,413,{error:"حجم دفعة صور البطاقات كبير جدًا. قلّل عدد البطاقات أو حجم قالب PNG."});
    images.push(Uint8Array.from(atob(match[1]),ch=>ch.charCodeAt(0)));
  }
  let channelMessages;
  try{channelMessages=await assignmentDiscord(token,"/channels/"+UNIT_CARDS_CHANNEL_ID+"/messages?limit=1");}
  catch(error){return send(res,error.status||502,{error:"تعذّر التحقق من أن روم الوحدات فارغ. لم يبدأ النشر."});}
  if(!Array.isArray(channelMessages))return send(res,502,{error:"Discord لم يُرجع حالة روم الوحدات بشكل صحيح."});
  if(channelMessages.length)return send(res,409,{error:"روم SWAT UNITS ليس فارغًا. استخدم زر «مسح كل رسائل الروم» أولًا لتجنب تكرار البطاقات.",existing_messages:true});
  const [profileRes,assignmentRes]=await Promise.all([
    supabase(url,key,"staff_profiles?select=discord_user_id,display_name,is_active,is_banned"),
    supabase(url,key,"staff_department_assignments?select=discord_user_id,department,status&department=in.(swat,sheriff,fbi)&status=eq.assigned")
  ]);
  if(!profileRes.ok||!assignmentRes.ok)return send(res,502,{error:"تعذّر تحميل أفراد الدليل وتعييناتهم الحالية. لم يبدأ النشر."});
  const [profiles,assignments]=await Promise.all([profileRes.json(),assignmentRes.json()]);
  const profileMap=new Map(profiles.map(item=>[String(item.discord_user_id),item]));
  const assignedIds=new Set(assignments.map(item=>String(item.discord_user_id)));
  const expected=profiles.filter(p=>p.is_active!==false&&!p.is_banned&&assignedIds.has(String(p.discord_user_id))).map(p=>String(p.discord_user_id));
  const wanted=new Set(ids);
  if(expected.length!==ids.length||expected.some(id=>!wanted.has(id)))return send(res,409,{error:"تغيّرت قائمة التعيينات منذ تحميل الصفحة. حدّث البيانات ثم أعد ترتيب الأعضاء قبل النشر."});
  for(const id of ids){const p=profileMap.get(id);if(!p||p.is_active===false||p.is_banned||!assignedIds.has(id))return send(res,409,{error:"توجد بطاقة لعضو غير نشط أو ليس لديه تعيين حالي. حدّث القائمة قبل النشر."});}
  const verified=await assignmentMapLimit(ids,4,async id=>{try{return await assignmentDiscord(token,"/guilds/"+guildId+"/members/"+encodeURIComponent(id));}catch(error){return {__error:true,status:error.status||0};}});
  const missing=verified.map((m,index)=>m?.__error?{discord_user_id:ids[index],status:m.status}:null).filter(Boolean);
  if(missing.length)return send(res,409,{error:"لم يبدأ النشر لأن "+missing.length+" عضوًا غير متاح حاليًا داخل سيرفر Discord.",unavailable:missing});
  let published=0,dmSent=0,dmFailed=0;const publishedCards=[],dmFailures=[];
  for(let index=0;index<ids.length;index++){
    const id=ids[index],form=new FormData();
    form.append("payload_json",JSON.stringify({content:"<@"+id+">",embeds:[],attachments:[{id:0,filename:"redline-personnel-card.png",description:"REDLINE combined S.W.A.T., SHERIFF and FBI personnel card"}],allowed_mentions:{parse:[],users:[id]}}));
    form.append("files[0]",new Blob([images[index]],{type:"image/png"}),"redline-personnel-card.png");
    let message;
    try{message=await assignmentDiscord(token,"/channels/"+UNIT_CARDS_CHANNEL_ID+"/messages",{method:"POST",body:form});if(!message?.id)throw Object.assign(new Error("Discord لم يؤكد إنشاء البطاقة."),{status:502});}
    catch(error){return send(res,error.status||502,{ok:false,complete:false,published_count:published,total_count:ids.length,error:"توقف النشر بعد "+published+" من "+ids.length+" بطاقة. البطاقات التي تم نشرها ما زالت محفوظة؛ امسح الروم ثم أعد المحاولة بعد معالجة الخطأ.",discord_code:String(error.code||error.status||"publish_failed")});}
    const saved=await supabase(url,key,"staff_member_identities?on_conflict=discord_user_id",{
      method:"POST",headers:{Prefer:"resolution=merge-duplicates,return=minimal"},
      body:JSON.stringify({discord_user_id:id,channel_id:UNIT_CARDS_CHANNEL_ID,message_id:String(message.id),published_at:new Date().toISOString(),unit_sort_order:index,updated_at:new Date().toISOString()})
    });
    if(!saved.ok){
      try{await assignmentDiscord(token,"/channels/"+UNIT_CARDS_CHANNEL_ID+"/messages/"+encodeURIComponent(String(message.id)),{method:"DELETE"});}catch(cleanupError){console.warn("Bulk unit-card rollback failed:",cleanupError?.code||cleanupError?.status||"unknown");}
      return send(res,502,{ok:false,complete:false,published_count:published,total_count:ids.length,error:"توقف النشر لأن تعذّر حفظ مرجع البطاقة التالية في قاعدة البيانات. تمت المحافظة على البطاقات السابقة."});
    }
    published++;
    let dm=null,dmError=null;
    try{dm=await assignmentSendCardDm(token,id,images[index]);dmSent++;}
    catch(error){dmFailed++;dmError=assignmentCardDmFailure(error);dmFailures.push({discord_user_id:id,code:dmError.code,stage:dmError.stage,message:dmError.message});console.warn("Bulk unit-card DM failed:",id,dmError.code,dmError.stage);}
    publishedCards.push({discord_user_id:id,message_id:String(message.id),message_url:"https://discord.com/channels/"+guildId+"/"+UNIT_CARDS_CHANNEL_ID+"/"+message.id,dm_sent:Boolean(dm),dm_channel_id:dm?.channelId||null,dm_message_id:dm?.messageId||null,dm_error:dmError});
  }
  const auditEvent={actor_discord_id:user.id,actor_name:user.displayName||user.username||"Portal administrator",action:"create",entity_type:"discord_unit_cards",entity_id:UNIT_CARDS_CHANNEL_ID,details:{type:"نشر بطاقات REDLINE الثلاثية",detail:"تم نشر "+published+" بطاقة صورة موحّدة حسب الترتيب المحفوظ. تم إرسال "+dmSent+" نسخة خاصة، وتعذر إرسال "+dmFailed+" رسالة خاصة.",channel_id:UNIT_CARDS_CHANNEL_ID,published_count:published,dm_sent_count:dmSent,dm_failed_count:dmFailed}};
  try{const audit=await supabase(url,key,"audit_logs",{method:"POST",headers:{Prefer:"return=minimal"},body:JSON.stringify(auditEvent)});if(audit.ok)await forwardAuditToDiscord(user,auditEvent);}catch(error){console.warn("Unit card publish audit failed:",error?.code||error?.message||"unknown");}
  return send(res,200,{ok:true,complete:true,published_count:published,total_count:ids.length,dm_sent_count:dmSent,dm_failed_count:dmFailed,dm_failures:dmFailures,channel_id:UNIT_CARDS_CHANNEL_ID,cards:publishedCards});
}

async function handleSaveUnitCardOrder(url,key,body,res) {
  const discordUserIds=Array.isArray(body.discord_user_ids)
    ?body.discord_user_ids.map(value=>String(value||"").trim())
    :[];
  if(!discordUserIds.length||discordUserIds.length>250||
     discordUserIds.some(id=>!/^\d{15,22}$/.test(id))||
     new Set(discordUserIds).size!==discordUserIds.length) {
    return send(res,400,{error:"قائمة ترتيب البطاقات غير صالحة. حدّث القائمة وحاول مرة أخرى."});
  }
  const saved=await supabase(url,key,"rpc/save_staff_unit_card_order",{
    method:"POST",
    body:JSON.stringify({p_discord_user_ids:discordUserIds})
  });
  if(!saved.ok) {
    const detail=await saved.text();
    console.error("Unit card order save failed:",saved.status,detail.slice(0,350));
    let code="";
    try{code=String(JSON.parse(detail)?.code||"");}catch{}
    return send(res,saved.status>=400&&saved.status<500?409:502,{
      error:code==="unit_card_identity_not_found"
        ?"تعذّر حفظ البطاقة لأن سجل الهوية أو الرتبة القديمة غير موجود. حدّث بيانات الهوية أولًا."
        :"تعذّر حفظ ترتيب البطاقات. لم يتم حذف أو تعديل أي رسالة في Discord.",
      code:code||"UNIT_CARD_ORDER_SAVE_FAILED"
    });
  }
  const payload=await saved.json().catch(()=>null);
  if(!payload?.ok||Number(payload.updated_count)!==discordUserIds.length)
    return send(res,502,{error:"لم تؤكد قاعدة البيانات حفظ ترتيب جميع البطاقات."});
  return send(res,200,{ok:true,updated_count:Number(payload.updated_count)});
}

export const config = { maxDuration: 60 };

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  const user = session(req);
  if (!user) return send(res, 401, { error: "Authentication required" });
  const url = process.env.SUPABASE_URL?.replace(/\/+$/, "");
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return send(res, 503, { error: "Database is not configured" });
  let websiteAdmin = false;
  try {
    websiteAdmin = await isWebsiteAdmin(user);
    if (websiteAdmin && !user.isOwner) await requireActivePortalStaff(user);
  } catch (error) {
    return send(res, error.status || 503, { error: error.message || "تعذر التحقق من صلاحيات إدارة الموقع." });
  }
  user.isWebsiteAdmin = websiteAdmin;
  const canManagePortal = Boolean(user.isOwner || websiteAdmin);
  if (!canManagePortal) return send(res,403,{error:"Website Admin permission required"});
  try {
    const searchParams = new URL(req.url, "https://portal.invalid").searchParams;
    const requestBody = req.body && typeof req.body === "object" ? req.body : {};
    if (req.method === "POST" && [
      "list_discord_role_candidates",
      "register_selected_discord_members"
    ].includes(String(requestBody.action || ""))) {
      if (!canManagePortal) return send(res,403,{error:"Website Admin permission required"});
      if (!requireSameOrigin(req,res)) return;
      return await handleDiscordRoleSync(req,res);
    }
    if(req.method==="PATCH"&&!canManagePortal)return send(res,403,{error:"Website Admin permission required"});
    if(req.method==="GET"&&searchParams.get("activity")==="1"&&!canManagePortal)return send(res,403,{error:"Website Admin permission required"});
    const needsAssignmentManager=req.method==="POST"||(req.method==="GET"&&searchParams.get("activity")!=="1");
    if(needsAssignmentManager){
      try{await requireAssignmentManager(url,key,process.env.DISCORD_BOT_TOKEN,process.env.DISCORD_GUILD_ID,user);}
      catch(error){return send(res,error.status||403,{error:error.message||"ليس لديك صلاحية إدارة الأفراد والتعيينات."});}
    }
    if (req.method === "GET" && searchParams.get("departmentAssignments") === "1") {
      const token=process.env.DISCORD_BOT_TOKEN,guildId=process.env.DISCORD_GUILD_ID;
      try{
        const result=await listDepartmentAssignments(url,key,token,guildId,user);
        const designResponse=await supabase(url,key,"site_settings?key=eq.unitCardDepartmentDesign&select=value&limit=1");
        if(designResponse.ok)result.cardDesign=(await designResponse.json())[0]?.value||null;
        const templateResponse=await supabase(url,key,"site_settings?key=eq.unitCardDepartmentTemplateUrl&select=value&limit=1");
        if(templateResponse.ok)result.cardTemplateUrl=(await templateResponse.json())[0]?.value||"";
        const [swatBannerDesignResponse,swatBannerTemplateResponse]=await Promise.all([
          supabase(url,key,"site_settings?key=eq.swatUnitBannerDesign&select=value&limit=1"),
          supabase(url,key,"site_settings?key=eq.swatUnitBannerTemplateUrl&select=value&limit=1")
        ]);
        result.swatUnitBanner={
          design:swatBannerDesignResponse.ok?(await swatBannerDesignResponse.json())[0]?.value||null:null,
          templateUrl:(swatBannerTemplateResponse.ok?((await swatBannerTemplateResponse.json())[0]?.value||""):"")||result.cardTemplateUrl||""
        };
        return send(res,200,result);
      }catch(error){console.error("Department assignment list failed:",error?.message||"unknown");return send(res,error.status||502,{error:error.message||"تعذّر تحميل تعيينات القطاعات."});}
    }
    if (req.method === "GET" && searchParams.get("assignments") === "1") {
      const token = process.env.DISCORD_BOT_TOKEN, guildId = process.env.DISCORD_GUILD_ID;
      try { return send(res, 200, await listAssignments(url,key,token,guildId,user.isOwner)); }
      catch (error) { console.error("Assignment list failed:",error?.message||"unknown"); return send(res,error.status||502,{error:error.message||"Could not load assignments."}); }
    }
    if (req.method === "GET" && new URL(req.url, "https://portal.invalid").searchParams.get("activity") === "1") {
      const query = new URLSearchParams({
        select: "id,discord_user_id,display_name,event_type,session_issued_at,occurred_at",
        order: "occurred_at.desc",
        limit: "100"
      });
      const response = await supabase(url, key, "staff_login_events?" + query.toString());
      if (!response.ok) {
        const detail = (await response.text()).slice(0, 500);
        console.error("Staff activity read failed:", response.status, detail);
        return send(res, 502, { error: "Could not load login activity.", diagnostics: {
          status: response.status, databaseError: detail,
          hint: "Verify public.staff_login_events exists in the same Supabase project as SUPABASE_URL."
        }});
      }
      return send(res, 200, { events: await response.json() });
    }
    if (req.method === "GET") {
      const q = new URLSearchParams({
        select: "discord_user_id,display_name,username,avatar_url,discord_roles,is_active,is_banned,is_manual,registration_source,last_seen,last_login,login_count,created_at,updated_at",
        order: "last_seen.desc.nullslast"
      });
      const response = await supabase(url, key, "staff_profiles?" + q);
      if (response.ok) {
        const members = await response.json();
        const normalized = members.map((m) => ({ ...m, is_active: m.is_active !== false, is_banned: Boolean(m.is_banned), last_seen: m.last_seen || null, last_login: m.last_login || null, login_count: Number(m.login_count || 0) }));
        const merged=await mergeLoginEvents(url,key,normalized);
        const liveRoles=await refreshPersonnelDiscordRoles(process.env.DISCORD_BOT_TOKEN,process.env.DISCORD_GUILD_ID,merged);
        return send(res, 200, { members: liveRoles.members, ownerId: process.env.DISCORD_OWNER_ID, websiteAdminRoleId: process.env.DISCORD_WEBSITE_ADMIN_ROLE_ID || "", memberRolesLive: liveRoles.synced, migrationRequired: false });
      }

      const detail = (await response.text()).slice(0, 500);
      console.error("Admin members read failed:", response.status, detail);

      // Backward-compatible fallback: allow the personnel directory to load
      // even before the activity-tracking migration has been applied.
      const fallbackQuery = new URLSearchParams({
        select: "discord_user_id,display_name,username,avatar_url,is_active,is_manual,created_at,updated_at",
        order: "updated_at.desc",
      });
      const fallback = await supabase(url, key, "staff_profiles?" + fallbackQuery);
      if (!fallback.ok) {
        const fallbackDetail = (await fallback.text()).slice(0, 500);
        console.error("Admin members fallback failed:", fallback.status, fallbackDetail);
        return send(res, 502, {
          error: "The personnel table could not be read.",
          code: "STAFF_PROFILES_UNAVAILABLE",
          diagnostics: {
            primaryStatus: response.status,
            primaryError: detail,
            fallbackStatus: fallback.status,
            fallbackError: fallbackDetail,
            hint: "Check the deployed SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY, then verify public.staff_profiles exists in the same Supabase project."
          }
        });
      }
      const members = (await fallback.json()).map((m) => ({
        ...m,
        is_banned: false,
        last_seen: null,
        last_login: null,
        login_count: 0,
      }));
      const liveRoles=await refreshPersonnelDiscordRoles(process.env.DISCORD_BOT_TOKEN,process.env.DISCORD_GUILD_ID,members);
      return send(res, 200, {
        members: liveRoles.members,
        ownerId: process.env.DISCORD_OWNER_ID,
        websiteAdminRoleId: process.env.DISCORD_WEBSITE_ADMIN_ROLE_ID || "",
        memberRolesLive: liveRoles.synced,
        migrationRequired: true,
        warning: "Directory loaded without activity tracking. Apply the admin controls migration to enable login counts, last activity, bans, and site settings.",
      });
    }
    if (req.method === "POST") {
      if (!requireSameOrigin(req,res)) return;
      const body = typeof req.body === "string" ? (() => { try { return JSON.parse(req.body); } catch { return {}; } })() : (req.body || {});
      if(body.action==="save_department_assignment"||body.action==="remove_department_assignment")
        return await handleSaveDepartmentAssignment(url,key,process.env.DISCORD_BOT_TOKEN,process.env.DISCORD_GUILD_ID,user,{...body,action:body.action==="remove_department_assignment"?"remove":"save_department_assignment"},res);
      if(body.action==="add_department_city_rank"||body.action==="delete_department_city_rank")
        return await handleDepartmentCityRank(url,key,user,body,res);
      if(body.action==="set_department_call_prefix"||body.action==="add_department_callsign"||body.action==="add_department_custom_callsign"||body.action==="delete_department_callsign")
        return await handleDepartmentCallsign(url,key,user,body,res);
      if(body.action==="save_admin_role_assignment"||body.action==="remove_admin_roles")
        return await handleSaveAdminRoles(url,key,process.env.DISCORD_BOT_TOKEN,process.env.DISCORD_GUILD_ID,user,body,res);
      if(body.action==="publish_department_member_card")
        return await handlePublishDepartmentCard(url,key,process.env.DISCORD_BOT_TOKEN,process.env.DISCORD_GUILD_ID,user,body,res,false);
      if(body.action==="send_new_department_member_card")
        return await handlePublishDepartmentCard(url,key,process.env.DISCORD_BOT_TOKEN,process.env.DISCORD_GUILD_ID,user,body,res,true);
      if(body.action==="publish_new_unit_card")
        return await handlePublishDepartmentCard(url,key,process.env.DISCORD_BOT_TOKEN,process.env.DISCORD_GUILD_ID,user,body,res,true,true);
      if(body.action==="save_department_card_design")
        return await handleSaveDepartmentCardDesign(url,key,user,body,res);
      if(body.action==="save_department_card_template")
        return await handleSaveDepartmentCardTemplate(url,key,user,body,res);
      if(body.action==="save_swat_unit_banner_template")
        return await handleSaveSwatUnitBannerTemplate(url,key,user,body,res);
      if(body.action==="save_swat_unit_banner_design")
        return await handleSaveSwatUnitBannerDesign(url,key,user,body,res);
      if(body.action==="clear_unit_channel_messages")
        return await handleClearUnitCardChannel(url,key,process.env.DISCORD_BOT_TOKEN,user,res);
      if(body.action==="publish_all_unit_cards")
        return await handlePublishAllUnitCards(url,key,process.env.DISCORD_BOT_TOKEN,process.env.DISCORD_GUILD_ID,user,body,res);
      if(body.action==="save_unit_card_order")
        return await handleSaveUnitCardOrder(url,key,body,res);
      if(body.action==="add_manual_member")
        return await handleAddManualMember(url,key,process.env.DISCORD_BOT_TOKEN,process.env.DISCORD_GUILD_ID,user,body,res);
      if(body.action==="add_next_callsign")
        return await handleAddNextCallsign(url,key,user,res);
      if(body.action==="save_city_rank")
        return await handleSaveCityRank(url,key,user,body,res);
      if(body.action==="publish_member_identity")
        return await handlePublishMemberIdentity(url,key,process.env.DISCORD_BOT_TOKEN,process.env.DISCORD_GUILD_ID,user,body,res);
      return await handleAssignmentPost(url,key,process.env.DISCORD_BOT_TOKEN,process.env.DISCORD_GUILD_ID,user,body,res);
    }
    if (req.method !== "PATCH") {
      res.setHeader("Allow", "GET, POST, PATCH");
      return send(res, 405, { error: "Method not allowed" });
    }
    if (!requireSameOrigin(req, res)) return;
    const body = typeof req.body === "string" ? (() => { try { return JSON.parse(req.body); } catch { return {}; } })() : (req.body || {});
    const targetId = String(body.discord_user_id || "");
    const action = String(body.action || "");
    if (!/^\d{15,22}$/.test(targetId) || !["ban", "unban", "deactivate", "activate", "delete"].includes(action))
      return send(res, 400, { error: "Invalid member action" });
    if (targetId === process.env.DISCORD_OWNER_ID)
      return send(res, 403, { error: "The protected owner cannot be modified." });

    if (action === "delete") {
      const actorName = user.displayName || user.username || "Portal owner";
      const deleted = await supabase(url,key,"rpc/forget_staff_member_data",{
        method:"POST",
        body:JSON.stringify({p_discord_user_id:targetId,p_actor_discord_id:user.id,p_actor_name:actorName})
      });
      if(!deleted.ok) {
        console.error("Permanent member deletion failed:",deleted.status,(await deleted.text()).slice(0,500));
        return send(res,502,{error:"تعذّر حذف بيانات العضو بالكامل. لم يتم تأكيد اكتمال العملية."});
      }
      const result=await deleted.json().catch(()=>null);
      if(!result?.ok||!result?.deleted)
        return send(res,502,{error:"لم تؤكد قاعدة البيانات اكتمال حذف العضو."});
      try {
        await forwardAuditToDiscord(user,{action:"delete",entity_type:"staff_profile",entity_id:null,
          details:{type:"حذف نهائي لبيانات عضو",detail:"تم حذف بيانات عضو نهائيًا من بوابة S.W.A.T. REDLINE."}});
      } catch(error) {
        console.error("Permanent member deletion audit forwarding failed:",error?.message||"unknown");
      }
      return send(res,200,{ok:true,deleted:true,counts:result.counts||{}});
    }
    const values = action === "ban" ? { is_banned: true, is_active: false }
      : action === "unban" ? { is_banned: false, is_active: true }
      : action === "deactivate" ? { is_active: false }
      : { is_active: true, is_banned: false };
    values.updated_at = new Date().toISOString();
    const q = new URLSearchParams({ discord_user_id: "eq." + targetId });
    const response = await supabase(url, key, "staff_profiles?" + q, {
      method: "PATCH", headers: { Prefer: "return=representation" }, body: JSON.stringify(values)
    });
    if (!response.ok) {
      console.error("Admin member update failed:", response.status, (await response.text()).slice(0, 500));
      return send(res, 502, { error: "Could not update this member." });
    }
    let rows = await response.json();
    if (!rows.length) {
      // A person may exist in the login-event stream before their profile row exists.
      const eventQuery = new URLSearchParams({ discord_user_id: "eq." + targetId, select: "display_name,occurred_at", order: "occurred_at.desc", limit: "1" });
      const eventResponse = await supabase(url, key, "staff_login_events?" + eventQuery);
      const events = eventResponse.ok ? await eventResponse.json() : [];
      if (!events.length) return send(res, 404, { error: "No login record found for this member." });
      const event = events[0], now = new Date().toISOString();
      const created = await supabase(url, key, "staff_profiles", {
        method: "POST", headers: { Prefer: "return=representation" },
        body: JSON.stringify({ discord_user_id: targetId, display_name: event.display_name || "Discord user", username: "", avatar_url: null, is_active: values.is_active ?? true, is_banned: values.is_banned ?? false, login_count: 0, last_seen: event.occurred_at || now, last_login: event.occurred_at || now, created_at: now, updated_at: now })
      });
      if (!created.ok) {
        console.error("Admin member profile creation failed:", created.status, (await created.text()).slice(0, 400));
        return send(res, 502, { error: "Could not create the staff profile for this member. Check the staff_profiles database schema." });
      }
      rows = await created.json();
      if (!rows.length) return send(res, 502, { error: "The staff profile was not returned after creation." });
    }
    const memberAuditEvent={actor_discord_id:user.id,actor_name:user.displayName||user.username,action:"permission_change",
      entity_type:"staff_profile",entity_id:targetId,
      details:{type:"تغيير صلاحية فرد",detail:"تم تنفيذ "+action+" على "+(rows[0].display_name||targetId),change:action,target_name:rows[0].display_name||targetId}};
    try{
      const auditResponse=await supabase(url,key,"audit_logs",{method:"POST",headers:{Prefer:"return=minimal"},body:JSON.stringify(memberAuditEvent)});
      if(auditResponse.ok)await forwardAuditToDiscord(user,memberAuditEvent);
      else console.error("Staff permission audit failed:",auditResponse.status,(await auditResponse.text()).slice(0,250));
    }catch(error){console.error("Staff permission audit failed:",error?.message||"unknown");}
    return send(res,200,{ok:true,member:rows[0]});
  } catch (e) {
    console.error("Admin members API failed:", e?.message || "unknown");
    return send(res, 500, { error: "Personnel service failed." });
  }
}
