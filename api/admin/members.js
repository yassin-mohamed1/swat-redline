[Reading 1000 lines from start (total: 2087 lines, 1087 remaining)]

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
    .replace(/[\\_*~|>]/g,"\\$&")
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


const DEPARTMENT_DEFINITIONS = {
  swat: { label: "S.W.A.T", color: 0xD92735, test: role => Boolean(assignmentRankKey(role.name)) },
  sheriff: { label: "SHERIFF", color: 0xD7A52C, test: role => /sheriff|شريف|الشريف/i.test(String(role.name||"")) },
  fbi: { label: "FBI", color: 0x3267C8, test: role => /\bfbi\b/i.test(String(role.name||"")) }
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
  const prefixes={swat:{prefix:"Alpha ",next_number:0},sheriff:{prefix:"C",next_number:1},fbi:{prefix:"FBI",next_number:1}};
  for(const row of callSettings) prefixes[row.department]={prefix:row.prefix,next_number:Number(row.next_number||0)};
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

function departmentAssignmentEmbed({assigned,department,name,rankNames,callsign,actor,reference}) {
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
      {name:assigned?"رتب القطاع":"الحالة",value:assigned?(rankNames.join("، ").slice(0,100)||"لم تتم إضافة رتبة Discord"):"تم إنهاء التعيين",inline:true},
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
  const guild=await assignmentGuildContext(token,guildId);
  if(!guild.canManageRoles)return send(res,409,{error:"البوت لا يمتلك صلاحية Manage Roles."});
  const permittedRoles=departmentRoles(guild,department,user,guildId);
  const requestedIds=action==="assign"?(Array.isArray(body.rank_role_ids)?body.rank_role_ids.map(String):[]):[];
  if(action==="assign"&&(!requestedIds.length||requestedIds.length>20||new Set(requestedIds).size!==requestedIds.length))
    return send(res,400,{error:"اختر رتبة واحدة على الأقل، وبحد أقصى 20 رتبة مختلفة لهذا القطاع."});
  const targetRoles=requestedIds.map(id=>permittedRoles.find(role=>String(role.id)===id));
  if(action==="assign"&&targetRoles.some(role=>!role||!role.assignable))
    return send(res,409,{error:"إحدى الرتب المختارة غير متاحة للقطاع أو أعلى من رتبة البوت."});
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
  const previousResponse=await supabase(url,key,"staff_department_assignments?discord_user_id=eq."+targetId+"&department=eq."+department+"&select=discord_user_id,rank_role_ids,rank_role_names,callsign,status&limit=1");
  if(!previousResponse.ok)return send(res,503,{error:"تعذّرت قراءة تعيين القطاع السابق."});
  const previous=departmentAssignmentNormalize((await previousResponse.json())[0]||null);
  let member;
  try{member=await assignmentDiscord(token,"/guilds/"+guildId+"/members/"+targetId);}
  catch(error){return send(res,error.status||502,{error:error.status===404?"العضو غير موجود حاليًا في سيرفر Discord.":error.message||"تعذّر جلب بيانات العضو من Discord."});}
  const displayName=assignmentMemberName(member,profile.display_name||"Discord member");
  const avatar=assignmentAvatar(member,guildId)||profile.avatar_url||null;
  const originalRoles=(member.roles||[]).map(String);
  const previousRoleIds=previous?.status==="assigned"?previous.rank_role_ids:[];
  const [otherDepartmentsResponse,adminAssignmentResponse]=await Promise.all([
    supabase(url,key,"staff_department_assignments?discord_user_id=eq."+targetId+"&department=neq."+department+"&status=eq.assigned&select=rank_role_ids"),
    supabase(url,key,"staff_admin_role_assignments?discord_user_id=eq."+targetId+"&select=role_ids&limit=1")
  ]);
  if(!otherDepartmentsResponse.ok||!adminAssignmentResponse.ok)return send(res,503,{error:"تعذّر التحقق من الرتب المستخدمة في التعيينات الأخرى."});
  const otherDepartments=await otherDepartmentsResponse.json();
  const adminAssignment=(await adminAssignmentResponse.json())[0]||null;
  const retainedRoleIds=new Set([
    ...otherDepartments.flatMap(row=>Array.isArray(row.rank_role_ids)?row.rank_role_ids.map(String):[]),
    ...(Array.isArray(adminAssignment?.role_ids)?adminAssignment.role_ids.map(String):[])
  ]);
  const removablePreviousRoleIds=previousRoleIds.filter(id=>!retainedRoleIds.has(String(id)));
  const nextRoles=new Set(originalRoles.filter(id=>!removablePreviousRoleIds.includes(id)));
  for(const role of targetRoles)nextRoles.add(String(role.id));
  const desiredRoles=[...nextRoles];
  const roleChanged=originalRoles.join(",")!==desiredRoles.join(",");
  if(roleChanged){
    try{await assignmentDiscord(token,"/guilds/"+guildId+"/members/"+targetId,{method:"PATCH",body:JSON.stringify({roles:desiredRoles})});}
    catch(error){return send(res,error.status||502,{error:"تعذّرت مزامنة رتب Discord لهذا القطاع: "+(error.message||"unknown")});}
  }
  const reference=crypto.randomUUID();
  const assignmentRow={
    discord_user_id:targetId,department,display_name:displayName,
    username:member.user?.username||profile.username||"",avatar_url:avatar||"",
    rank_role_ids:action==="assign"?requestedIds:[],
    rank_role_names:action==="assign"?targetRoles.map(role=>role.name):[],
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
    let rollbackFailed=false;
    if(roleChanged)try{await assignmentDiscord(token,"/guilds/"+guildId+"/members/"+targetId,{method:"PATCH",body:JSON.stringify({roles:originalRoles})});}catch{rollbackFailed=true;}
    const duplicate=Number(error.status)===409||String(error.message||"").includes("staff_department_callsign_unique_idx");
    return send(res,duplicate?409:502,{error:rollbackFailed?"فشل الحفظ وفشل التراجع عن رتب Discord. يلزم فحص العضو يدويًا.":duplicate?"كود النداء تم حجزه أثناء الحفظ. حدّث القائمة وحاول مرة أخرى.":"تعذّر حفظ التعيين؛ "+(rollbackFailed?"تعذّر التراجع عن رتب Discord.":"تم التراجع عن تغيير رتب Discord."),rollback_failed:rollbackFailed});
  }
  const auditEvent={actor_discord_id:user.id,actor_name:user.displayName||user.username,action:action==="remove"?"delete":previous?.status==="assigned"?"update":"create",
    entity_type:"staff_department_assignment",entity_id:targetId,
    details:{type:action==="remove"?"إنهاء تعيين قطاع":"تعيين قطاع",department,
      detail:action==="remove"?"تم إنهاء تعيين "+DEPARTMENT_DEFINITIONS[department].label+" للعضو "+displayName:
        "تم تعيين "+displayName+" في "+DEPARTMENT_DEFINITIONS[department].label+" برتب "+targetRoles.map(role=>role.name).join("، ")+(callsign?" • "+callsign:""),
      target_discord_id:targetId,callsign,city_rank:cityRank?.label||null,reference}};
  try{
    const audit=await supabase(url,key,"audit_logs",{method:"POST",headers:{Prefer:"return=minimal"},body:JSON.stringify(auditEvent)});
    if(audit.ok)await forwardAuditToDiscord(user,auditEvent);
  }catch(error){console.warn("Department assignment audit failed:",error?.message||"unknown");}
  let dmStatus=profile.notifications_enabled===false?"skipped":"sent";
  if(dmStatus==="sent"){
    try{await assignmentSendDm(token,targetId,departmentAssignmentEmbed({assigned:action==="assign",department,name:displayName,
      rankNames:action==="assign"?targetRoles.map(role=>role.name):[],callsign,actor:user.displayName||user.username,reference}));}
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
  if(body.action==="set_department_call_prefix"){
    let prefix=String(body.prefix||"").trim();
    if(!prefix||prefix.length>20)return send(res,400,{error:"اكتب بادئة كود نداء من 1 إلى 20 حرفًا."});
    if(prefix.toLowerCase()==="alpha")prefix="Alpha ";
    const old=await supabase(url,key,"staff_department_call_settings?department=eq."+department+"&select=prefix,next_number&limit=1");
    if(!old.ok)return send(res,503,{error:"تعذّرت قراءة إعدادات كود النداء."});
    const previous=(await old.json())[0];
    const changed=String(previous?.prefix||"")!==prefix;
    const saved=await supabase(url,key,"staff_department_call_settings?on_conflict=department",{
      method:"POST",headers:{Prefer:"resolution=merge-duplicates,return=representation"},
      body:JSON.stringify({department,prefix,next_number:changed?1:Number(previous?.next_number||1),updated_by_discord_id:user.id,updated_at:new Date().toISOString()})
    });
    if(!saved.ok)return send(res,502,{error:"تعذّر حفظ بادئة كود النداء."});
    return send(res,200,{ok:true,prefix,next_number:changed?1:Number(previous?.next_number||1)});
  }
  if(body.action==="add_department_callsign"){
    let prefix=String(body.prefix||"").trim();
    if(!prefix||prefix.length>20)return send(res,400,{error:"اكتب بادئة كود النداء أولًا."});
    if(prefix.toLowerCase()==="alpha")prefix="Alpha ";
    const settingsRes=await supabase(url,key,"staff_department_call_settings?department=eq."+department+"&select=prefix,next_number&limit=1");
    if(!settingsRes.ok)return send(res,503,{error:"تعذّر قراءة إعدادات كود النداء."});
    const existingSettings=(await settingsRes.json())[0];
    let nextNumber=String(existingSettings?.prefix||"")===prefix?Number(existingSettings?.next_number||1):1;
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
