import crypto from "node:crypto";
import { isWebsiteAdmin, requireActivePortalStaff } from "../lib/portal-admin.js";
import { requireSameOrigin } from "../lib/request-security.js";
import { defaultOpsAiSettings, deleteOpsAiSession, generateOpsAiReply, getOpsAiSettings, readOpsAiSession, saveOpsAiSettings, writeOpsAiSession } from "../lib/ops-ai.mjs";

const rateBuckets = new Map();
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function parseCookies(header = "") {
  const output = {};
  for (const part of String(header).split(";")) {
    const index = part.indexOf("=");
    if (index < 0) continue;
    try { output[part.slice(0,index).trim()] = decodeURIComponent(part.slice(index+1).trim()); } catch {}
  }
  return output;
}
function readSession(req) {
  const secret=process.env.SESSION_SECRET, raw=parseCookies(req.headers.cookie||"").swat_session;
  if(!secret||!raw||!raw.includes("."))return null;
  const split=raw.lastIndexOf("."),payload=raw.slice(0,split),signature=raw.slice(split+1);
  const expected=crypto.createHmac("sha256",secret).update(payload).digest();
  let received;try{received=Buffer.from(signature,"base64url");}catch{return null;}
  if(received.length!==expected.length||!crypto.timingSafeEqual(expected,received))return null;
  let data;try{data=JSON.parse(Buffer.from(payload,"base64url").toString("utf8"));}catch{return null;}
  const isOwner=Boolean(process.env.DISCORD_OWNER_ID&&data.id===process.env.DISCORD_OWNER_ID);
  if(!data.id||!data.username||!data.issuedAt||Date.now()-data.issuedAt>8*60*60*1000||data.issuedAt>Date.now()+60_000||(!isOwner&&data.roleId!==process.env.DISCORD_ROLE_ID))return null;
  return {id:String(data.id),username:data.username,displayName:data.displayName||data.username,isOwner};
}
function bodyOf(req){if(req.body&&typeof req.body==="object"&&!Array.isArray(req.body))return req.body;if(typeof req.body==="string"){try{return JSON.parse(req.body)||{};}catch{}}return{};}
async function authorize(req) {
  const user=readSession(req);
  if(!user)throw Object.assign(new Error("سجّل الدخول إلى الموقع أولًا."),{status:401});
  if(!user.isOwner){
    let allowed=false;
    try{allowed=await isWebsiteAdmin(user);if(allowed)await requireActivePortalStaff(user);}
    catch(error){throw Object.assign(new Error(error?.message||"تعذر التحقق من صلاحية Website Admin."),{status:error?.status||503});}
    if(allowed)return {...user,isWebsiteAdmin:true};
    const base=String(process.env.SUPABASE_URL||"").replace(/\/+$/,""),key=process.env.SUPABASE_SERVICE_ROLE_KEY;
    if(!base||!key)throw Object.assign(new Error("تعذر التحقق من حساب العضو."),{status:503});
    const query=new URLSearchParams({discord_user_id:"eq."+user.id,select:"is_active,is_banned",limit:"1"});
    const check=await fetch(base+"/rest/v1/staff_profiles?"+query,{headers:{apikey:key,Authorization:"Bearer "+key}});
    if(!check.ok)throw Object.assign(new Error("تعذر التحقق من حالة العضوية."),{status:503});
    const rows=await check.json();
    if(!rows[0]||rows[0].is_active===false||rows[0].is_banned)throw Object.assign(new Error("الحساب غير نشط."),{status:403});
    return {...user,isWebsiteAdmin:false};
  }
  return user;
}
function limit(userId){
  const now=Date.now(),entry=rateBuckets.get(userId);
  if(!entry||now-entry.start>60_000){rateBuckets.set(userId,{start:now,count:1});return;}
  entry.count++;if(entry.count>12)throw Object.assign(new Error("وصلت للحد المؤقت للمحادثات. انتظر دقيقة وحاول تاني."),{status:429});
}
async function audit(user,action,details){
  const base=String(process.env.SUPABASE_URL||"").replace(/\/+$/,""),key=process.env.SUPABASE_SERVICE_ROLE_KEY;
  const result=await fetch(base+"/rest/v1/audit_logs",{method:"POST",headers:{apikey:key,Authorization:"Bearer "+key,"Content-Type":"application/json",Prefer:"return=minimal"},body:JSON.stringify({actor_discord_id:user.id,actor_name:user.displayName,action,entity_type:"ops_ai",details})});
  if(!result.ok)console.error("ops_ai_audit_write_failed",result.status);
}
export default async function handler(req,res){
  res.setHeader("Cache-Control","no-store");
  try{
    if(!["GET","POST"].includes(req.method))return res.status(405).json({error:"Method not allowed"});
    if(req.method==="POST"&&!requireSameOrigin(req,res))return;
    const user=await authorize(req);
    const canManage=user.isOwner||user.isWebsiteAdmin===true;
    if(req.method==="GET"){
      const settings=await getOpsAiSettings();
      return res.status(200).json({ok:true,settings:{enabled:settings.enabled,model:settings.model,systemPrompt:canManage?settings.systemPrompt:undefined,siteUrl:canManage?settings.siteUrl:undefined,maxHistoryMessages:settings.maxHistoryMessages,sessionTtlMinutes:settings.sessionTtlMinutes,allowedDiscordChannelId:settings.allowedDiscordChannelId},canManage,providerReady:Boolean(process.env.OPS_AI_API_KEY&&(settings.model||process.env.OPS_AI_MODEL))});
    }
    const body=bodyOf(req);
    if(body.action==="settings"){
      if(!canManage)return res.status(403).json({error:"إعدادات AI متاحة لمالك الموقع وAdmin Website فقط."});
      const settings=await saveOpsAiSettings(user.id,body.settings||{});
      await audit(user,"تحديث إعدادات OPS AI",{enabled:settings.enabled,model:settings.model,channelId:settings.allowedDiscordChannelId});
      return res.status(200).json({ok:true,settings});
    }
    if(body.action==="clear"){
      if(!UUID.test(String(body.sessionId||"")))return res.status(400).json({error:"معرّف المحادثة غير صالح."});
      await deleteOpsAiSession(user.id,body.sessionId);
      return res.status(200).json({ok:true,cleared:true});
    }
    if(body.action!=="chat")return res.status(400).json({error:"إجراء غير معروف."});
    limit(user.id);
    const sessionId=String(body.sessionId||"");
    const question=String(body.message||"").trim();
    if(!UUID.test(sessionId))return res.status(400).json({error:"ابدأ محادثة جديدة أولًا."});
    if(question.length<1||question.length>2000)return res.status(400).json({error:"اكتب رسالة من 1 إلى 2000 حرف."});
    const settings=await getOpsAiSettings();
    if(!settings.enabled)return res.status(503).json({error:"محادثة OPS AI متوقفة مؤقتًا."});
    const history=await readOpsAiSession(user.id,sessionId);
    const messages=[...history,{role:"user",content:question}];
    const answer=await generateOpsAiReply({messages,user,settings});
    const updated=[...messages,{role:"assistant",content:answer}].slice(-settings.maxHistoryMessages);
    await writeOpsAiSession(user.id,sessionId,updated,settings.sessionTtlMinutes);
    return res.status(200).json({ok:true,answer,sessionId,expiresInMinutes:settings.sessionTtlMinutes});
  }catch(error){
    const status=Number(error?.status)||500;
    return res.status(status).json({error:error?.message||"تعذر تنفيذ طلب OPS AI."});
  }
}
