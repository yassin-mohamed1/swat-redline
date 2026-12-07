import crypto3 from "node:crypto";
import { requireSameOrigin } from "../lib/request-security.js";
import { isWebsiteAdmin, requireActivePortalStaff } from "../lib/portal-admin.js";
import { refreshSheriffPointsBoard } from "../cloudflare/sheriff-points-live-sync.mjs";

const SHERIFF_POINTS_CATALOG = [
  {
    "id": "r1",
    "category": "activity",
    "label": "التواجد لمدة ساعة",
    "points": 5,
    "severe": false
  },
  {
    "id": "r2",
    "category": "activity",
    "label": "التواجد في اجتماع رسمي",
    "points": 10,
    "severe": false
  },
  {
    "id": "r3",
    "category": "activity",
    "label": "المشاركة في دورية",
    "points": 10,
    "severe": false
  },
  {
    "id": "r4",
    "category": "activity",
    "label": "قيادة دورية",
    "points": 15,
    "severe": false
  },
  {
    "id": "r5",
    "category": "activity",
    "label": "المشاركة في تفتيش أمني",
    "points": 10,
    "severe": false
  },
  {
    "id": "r6",
    "category": "activity",
    "label": "إقامة نقطة تفتيش",
    "points": 15,
    "severe": false
  },
  {
    "id": "r7",
    "category": "activity",
    "label": "المشاركة في مداهمة",
    "points": 25,
    "severe": false
  },
  {
    "id": "r8",
    "category": "activity",
    "label": "قيادة عملية مداهمة",
    "points": 35,
    "severe": false
  },
  {
    "id": "r9",
    "category": "activity",
    "label": "المشاركة في مطاردة",
    "points": 15,
    "severe": false
  },
  {
    "id": "r10",
    "category": "activity",
    "label": "القبض على مطلوب",
    "points": 15,
    "severe": false
  },
  {
    "id": "r11",
    "category": "activity",
    "label": "تسليم مشتبه به مع الأدلة",
    "points": 15,
    "severe": false
  },
  {
    "id": "r12",
    "category": "activity",
    "label": "جمع الأدلة الجنائية",
    "points": 15,
    "severe": false
  },
  {
    "id": "r13",
    "category": "activity",
    "label": "التحقيق مع مشتبه به",
    "points": 15,
    "severe": false
  },
  {
    "id": "r14",
    "category": "activity",
    "label": "عملية ترصد ومراقبة",
    "points": 20,
    "severe": false
  },
  {
    "id": "r15",
    "category": "activity",
    "label": "إعداد تقرير استخباراتي",
    "points": 20,
    "severe": false
  },
  {
    "id": "r16",
    "category": "activity",
    "label": "كشف موقع عصابة أو نشاط إجرامي",
    "points": 25,
    "severe": false
  },
  {
    "id": "r17",
    "category": "activity",
    "label": "المشاركة في حماية شخصية مهمة",
    "points": 15,
    "severe": false
  },
  {
    "id": "r18",
    "category": "activity",
    "label": "المشاركة في عملية إنقاذ",
    "points": 20,
    "severe": false
  },
  {
    "id": "r19",
    "category": "activity",
    "label": "تدريب عسكري",
    "points": 15,
    "severe": false
  },
  {
    "id": "r20",
    "category": "activity",
    "label": "تدريب أفراد جدد",
    "points": 20,
    "severe": false
  },
  {
    "id": "r21",
    "category": "discipline",
    "label": "الالتزام بالزي الرسمي",
    "points": 5,
    "severe": false
  },
  {
    "id": "r22",
    "category": "discipline",
    "label": "الالتزام بأوامر القيادة",
    "points": 10,
    "severe": false
  },
  {
    "id": "r23",
    "category": "discipline",
    "label": "احترام الرتب العسكرية",
    "points": 10,
    "severe": false
  },
  {
    "id": "r24",
    "category": "discipline",
    "label": "استخدام اللاسلكي بشكل احترافي",
    "points": 10,
    "severe": false
  },
  {
    "id": "r25",
    "category": "discipline",
    "label": "التعامل المحترف مع المواطنين",
    "points": 10,
    "severe": false
  },
  {
    "id": "r26",
    "category": "discipline",
    "label": "الالتزام بقوانين القسم لمدة أسبوع",
    "points": 20,
    "severe": false
  },
  {
    "id": "r27",
    "category": "discipline",
    "label": "تقديم تقرير يومي كامل",
    "points": 10,
    "severe": false
  },
  {
    "id": "r28",
    "category": "discipline",
    "label": "تحمل المسؤولية أثناء العمليات",
    "points": 15,
    "severe": false
  },
  {
    "id": "r29",
    "category": "discipline",
    "label": "مساعدة زملاء القسم",
    "points": 10,
    "severe": false
  },
  {
    "id": "r30",
    "category": "discipline",
    "label": "الانضباط والالتزام طوال الشهر",
    "points": 30,
    "severe": false
  },
  {
    "id": "r31",
    "category": "violation",
    "label": "الغياب دون عذر",
    "points": -15,
    "severe": false
  },
  {
    "id": "r32",
    "category": "violation",
    "label": "عدم الالتزام بالزي الرسمي",
    "points": -10,
    "severe": false
  },
  {
    "id": "r33",
    "category": "violation",
    "label": "مخالفة أوامر القيادة",
    "points": -20,
    "severe": false
  },
  {
    "id": "r34",
    "category": "violation",
    "label": "إساءة استخدام الصلاحيات",
    "points": -25,
    "severe": true
  },
  {
    "id": "r35",
    "category": "violation",
    "label": "إطلاق نار دون مبرر RP",
    "points": -30,
    "severe": true
  },
  {
    "id": "r36",
    "category": "violation",
    "label": "عدم احترام الرتب",
    "points": -15,
    "severe": false
  },
  {
    "id": "r37",
    "category": "violation",
    "label": "إساءة استخدام اللاسلكي",
    "points": -10,
    "severe": false
  },
  {
    "id": "r38",
    "category": "violation",
    "label": "ترك العملية دون إذن",
    "points": -25,
    "severe": false
  },
  {
    "id": "r39",
    "category": "violation",
    "label": "استغلال المنصب",
    "points": -40,
    "severe": true
  },
  {
    "id": "r40",
    "category": "violation",
    "label": "مخالفة جسيمة لقوانين القسم",
    "points": -50,
    "severe": true
  }
];
function session3(req) {
  const secret=process.env.SESSION_SECRET, raw=Object.fromEntries((req.headers.cookie||"").split(";").map(part=>{const i=part.indexOf("=");return i<0?["",""]:[part.slice(0,i).trim(),decodeURIComponent(part.slice(i+1).trim())];})).swat_session;
  if(!secret||!raw||!raw.includes("."))return null;
  const i=raw.lastIndexOf("."),payload=raw.slice(0,i),sig=raw.slice(i+1);
  const expected=crypto3.createHmac("sha256",secret).update(payload).digest();
  let received;try{received=Buffer.from(sig,"base64url");}catch{return null;}
  if(received.length!==expected.length||!crypto3.timingSafeEqual(received,expected))return null;
  let user;try{user=JSON.parse(Buffer.from(payload,"base64url").toString("utf8"));}catch{return null;}
  const isOwner=Boolean(process.env.DISCORD_OWNER_ID&&user.id===process.env.DISCORD_OWNER_ID);
  if(!user.id||!user.username||!user.issuedAt||Date.now()-user.issuedAt>8*60*60*1000||user.issuedAt>Date.now()+60000||(!isOwner&&user.roleId!==process.env.DISCORD_ROLE_ID))return null;
  return {...user,isOwner,displayName:user.displayName||user.username};
}
// Included in worker bundle; uses the portal's existing auth and database helpers.
async function sheriffPointsHandler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  const user = session3(req);
  if (!user) return res.status(401).json({error:"سجّل الدخول أولًا."});
  try {
    if (!user.isOwner) {
      if (!await isWebsiteAdmin(user)) return res.status(403).json({error:"إدارة النقاط متاحة لقيادة الموقع المخوّلة فقط."});
      await requireActivePortalStaff(user);
    }
    if (!["GET","POST"].includes(req.method)) return res.status(405).json({error:"Method not allowed"});
    if (req.method === "POST" && !requireSameOrigin(req,res)) return;
    const base=process.env.SUPABASE_URL?.replace(/\/+$/,""), token=process.env.SUPABASE_SERVICE_ROLE_KEY;
    if(!base||!token) return res.status(503).json({error:"تعذر الاتصال بسجل النقاط."});
    const db=async(path,options={})=>{
      const r=await fetch(base+"/rest/v1/"+path,{...options,headers:{apikey:token,Authorization:"Bearer "+token,"Content-Type":"application/json",...options.headers},signal:AbortSignal.timeout(15000)});
      if(!r.ok){const e=Error(r.status===409?"هذه العملية مسجّلة بالفعل؛ لم تُحتسب النقاط مرة ثانية.":"تعذّر حفظ أو قراءة سجل النقاط.");e.status=r.status===409?409:502;throw e;}
      return r.status===204?[]:await r.json();
    };
    const all=async(table,query)=>{const rows=[];for(let offset=0;;offset+=500){const page=await db(table+"?"+query+"&limit=500&offset="+offset);rows.push(...page);if(page.length<500)return rows;}};
    if(req.method==="POST"&&req.body?.action==="publish_board"){
      await refreshSheriffPointsBoard();
      return res.status(200).json({ok:true});
    }
    if(req.method==="POST"&&req.body?.action==="verify_storage"){
      if(!user.isOwner)return res.status(403).json({error:"Owner only"});
      const key="sheriffLedger.test."+crypto3.randomUUID();
      const value={kind:"test",createdAt:new Date().toISOString()};
      try{
        await db("site_settings",{method:"POST",headers:{Prefer:"return=representation"},body:JSON.stringify({key,value,updated_by:user.id,updated_at:value.createdAt})});
        const read=await db("site_settings?key=eq."+key+"&select=value");
        if(read[0]?.value.kind!=="test")throw Error("Storage readback failed");
        let duplicateBlocked=false;
        try{await db("site_settings",{method:"POST",headers:{Prefer:"return=representation"},body:JSON.stringify({key,value,updated_by:user.id,updated_at:value.createdAt})});}catch(e){if(e.status===409)duplicateBlocked=true;else throw e;}
        if(!duplicateBlocked)throw Error("Duplicate protection failed");
      }finally{await db("site_settings?key=eq."+key,{method:"DELETE",headers:{Prefer:"return=minimal"}});}
      return res.status(200).json({ok:true,readback:true,duplicateBlocked:true,cleaned:true});
    }
    const [assignments,profiles,ranks]=await Promise.all([
      all("staff_department_assignments","department=eq.sheriff&status=eq.assigned&select=discord_user_id,display_name,username,rank_role_names,city_rank_key,callsign&order=discord_user_id.asc"),
      all("staff_profiles","select=discord_user_id,display_name,username,avatar_url,is_active,is_banned&order=discord_user_id.asc"),
      all("staff_department_city_ranks","department=eq.sheriff&select=rank_key,label&order=rank_key.asc")
    ]);
    const members=assignments.map(a=>({...a,...profiles.find(p=>String(p.discord_user_id)===String(a.discord_user_id)),rank_role_names:a.rank_role_names?.length?a.rank_role_names:[ranks.find(r=>r.rank_key===a.city_rank_key)?.label].filter(Boolean)})).filter(m=>m.is_active!==false&&!m.is_banned);
    if(req.method==="GET"){
      const rows=await all("site_settings","key=like.sheriffLedger.*&select=key,value&order=key.asc");
      const voids=new Map(rows.filter(r=>r.value.kind==="void").map(r=>[r.value.target,r.value]));
      const events=rows.filter(r=>r.value.kind==="award").map(r=>({...r.value,voided:voids.get(r.value.id)||null})).sort((a,b)=>b.createdAt.localeCompare(a.createdAt));
      return res.status(200).json({members,events,catalog:SHERIFF_POINTS_CATALOG,actor:user.displayName||user.username,version:2});
    }
    const body=req.body||{};
    if(body.action==="void"){
      if(!/^[a-f0-9]{64}$/.test(body.id||"")||typeof body.note!=="string"||body.note.trim().length<3||body.note.length>1000)return res.status(400).json({error:"اكتب سبب إلغاء النقاط."});
      const original=await db("site_settings?key=eq.sheriffLedger.event."+body.id+"&select=value");
      if(!original.length)return res.status(404).json({error:"السجل غير موجود."});
      const value={kind:"void",target:body.id,note:body.note.trim(),actorId:user.id,actor:user.displayName||user.username,createdAt:new Date().toISOString()};
      await db("site_settings",{method:"POST",headers:{Prefer:"return=representation"},body:JSON.stringify({key:"sheriffLedger.void."+body.id,value,updated_by:user.id,updated_at:value.createdAt})});
      return res.status(200).json({ok:true});
    }
    if(body.action!=="award")return res.status(400).json({error:"إجراء غير صالح."});
    const member=members.find(m=>String(m.discord_user_id)===String(body.memberId));
    if(!member)return res.status(400).json({error:"اختر عسكريًا نشطًا ومُعيّنًا في قطاع الشريف."});
    if(!Array.isArray(body.reasonIds)||!body.reasonIds.length||body.reasonIds.length>40||new Set(body.reasonIds).size!==body.reasonIds.length)return res.status(400).json({error:"اختر الأنشطة المطلوبة دون تكرار."});
    const reasons=body.reasonIds.map(id=>SHERIFF_POINTS_CATALOG.find(r=>r.id===id));
    if(reasons.some(r=>!r))return res.status(400).json({error:"سبب النقاط غير صالح."});
    if(body.reference == null) body.reference="";
    if(typeof body.reference!=="string"||body.reference.length>160)return res.status(400).json({error:"مرجع النشاط يجب ألا يزيد عن 160 حرفًا."});
    if(typeof body.note!=="string"||body.note.length>1000||typeof body.evidence!=="string"||body.evidence.trim().length<3||body.evidence.length>1000)return res.status(400).json({error:"أضف وصف التوثيق أو رابط الدليل، وملاحظات لا تتجاوز 1000 حرف."});
    if(body.confirmed!==true)return res.status(400).json({error:"يجب تأكيد التوثيق والمشاركة الفعلية وعدم احتساب AFK."});
    const now=new Date().toISOString(), ref=body.reference.normalize("NFKC").trim().toLowerCase().replace(/\s+/g," ");
    const rows=reasons.map(r=>{
      const id=crypto3.createHash("sha256").update(JSON.stringify([String(body.memberId),r.id,ref||crypto3.randomUUID()])).digest("hex");
      return {key:"sheriffLedger.event."+id,value:{kind:"award",id,memberId:String(body.memberId),memberName:member.display_name||member.username,rank:(member.rank_role_names||[]).join(" • "),reasonId:r.id,reason:r.label,points:r.points,category:r.category,severe:r.severe,reference:body.reference.trim(),evidence:body.evidence.trim(),note:body.note.trim(),createdAt:now,actorId:user.id,actor:user.displayName||user.username}};
    });
    // Plain INSERT is atomic for a batch; the existing primary key prevents duplicate awards.
    await db("site_settings",{method:"POST",headers:{Prefer:"return=representation"},body:JSON.stringify(rows.map(row=>({...row,updated_by:user.id,updated_at:now})))});
    return res.status(200).json({ok:true,total:reasons.reduce((s,r)=>s+r.points,0),count:rows.length});
  } catch(error){return res.status(error.status||502).json({error:error.message||"تعذّر تنفيذ الطلب."});}
}

export default sheriffPointsHandler;
