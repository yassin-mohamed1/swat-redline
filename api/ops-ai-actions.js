import crypto from "node:crypto";
import warningsHandler from "./warnings.js";

function json(res,status,body){return res.status(status).json(body);}
function readBody(body){if(body&&typeof body==="object")return body;if(typeof body==="string"){try{return JSON.parse(body)}catch{}}return{};}

export default async function opsAiActions(req,res){
  res.setHeader("Cache-Control","no-store");
  if(req.method!=="POST"){res.setHeader("Allow","POST");return json(res,405,{error:"POST required"});}
  const token=String(process.env.DISCORD_BOT_TOKEN||"");
  const timestamp=String(req.headers["x-ops-ai-timestamp"]||"");
  const signature=String(req.headers["x-ops-ai-signature"]||"");
  const body=readBody(req.body);
  const serialized=JSON.stringify(body);
  const sentAt=Number(timestamp);
  if(!token||!/^\d{10,16}$/.test(timestamp)||!Number.isFinite(sentAt)||Math.abs(Date.now()-sentAt)>5*60*1000||!/^([a-f0-9]{64})$/i.test(signature)){
    return json(res,401,{error:"تعذر التحقق من طلب OPS AI."});
  }
  const expected=crypto.createHmac("sha256",token).update(timestamp+"."+serialized).digest();
  const received=Buffer.from(signature,"hex");
  if(received.length!==expected.length||!crypto.timingSafeEqual(received,expected))return json(res,401,{error:"توقيع طلب OPS AI غير صالح."});

  const actorId=String(body.actor_id||"");
  const actorName=String(body.actor_name||"").trim().slice(0,100);
  const actorRoleId=String(body.actor_role_id||"");
  const ownerId=String(process.env.DISCORD_OWNER_ID||"");
  const websiteRole=String(process.env.DISCORD_ROLE_ID||"");
  if(!/^\d{15,22}$/.test(actorId)||!actorName||!(actorId===ownerId||(websiteRole&&actorRoleId===websiteRole))){
    return json(res,403,{error:"هذا الإجراء متاح لمالك السيرفر أو مسؤول الموقع فقط."});
  }
  const sessionSecret=String(process.env.SESSION_SECRET||"");
  if(!sessionSecret)return json(res,503,{error:"إعداد الجلسة الآمنة غير متاح."});
  const user={id:actorId,username:actorName,displayName:actorName,roleId:actorRoleId,issuedAt:Date.now()};
  const sessionPayload=Buffer.from(JSON.stringify(user)).toString("base64url");
  const sessionSignature=crypto.createHmac("sha256",sessionSecret).update(sessionPayload).digest("base64url");
  const host=String(req.headers.host||req.headers["x-forwarded-host"]||"");
  const proto=String(req.headers["x-forwarded-proto"]||"https").split(",")[0].trim()==="http"?"http":"https";
  if(!host)return json(res,400,{error:"تعذر تحديد نطاق الموقع."});

  let statusCode=200, responseBody=null;
  const out={
    setHeader(){return this;},
    status(code){statusCode=Number(code)||200;return this;},
    json(value){responseBody=JSON.stringify(value);return this;},
    send(value){responseBody=typeof value==="string"?value:JSON.stringify(value);return this;},
    redirect(code,url){statusCode=typeof url==="undefined"?302:Number(code)||302;responseBody=null;return this;},
    end(value){responseBody=value??null;return this;}
  };
  const forwarded={...req.headers,cookie:"swat_session="+sessionPayload+"."+sessionSignature,origin:proto+"://"+host,host,"x-forwarded-host":host,"x-forwarded-proto":proto};
  const internalReq={...req,url:"/api/warnings",headers:forwarded,socket:{encrypted:proto==="https"}};
  try{
    await warningsHandler(internalReq,out);
    const parsed=typeof responseBody==="string"?(()=>{try{return JSON.parse(responseBody)}catch{return{error:responseBody}}})():responseBody;
    return json(res,statusCode,parsed??{ok:statusCode<400});
  }catch(error){
    console.error("OPS AI disciplinary action failed:",error?.message||"unknown");
    return json(res,502,{error:"تعذر تنفيذ الإجراء التأديبي من الموقع."});
  }
}
