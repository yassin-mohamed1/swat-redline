import { isDiscordDeliveryOutcomeAmbiguous } from "./discord-rest.js";

const channelId = "1575685852082741248";
const fail = (message, status = 502) => Object.assign(new Error(message), { status });
export const resignationIdPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function decodeResignationCard(value) {
  if (typeof value !== "string" || value.length > 950000) throw fail("جهّز صورة بطاقة الاستقالة من التصميم المحفوظ أولًا.", 400);
  const match = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/]+={0,2})$/.exec(value);
  if (!match) throw fail("صيغة بطاقة الاستقالة غير صالحة.", 400);
  const bytes = Buffer.from(match[2], "base64");
  const type = match[1];
  const valid = type === "jpeg" ? bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255
    : type === "png" ? bytes.subarray(0, 8).toString("hex") === "89504e470d0a1a0a"
    : bytes.toString("ascii", 0, 4) === "RIFF" && bytes.toString("ascii", 8, 12) === "WEBP";
  if (!valid || bytes.length > 700000) throw fail("تعذّر قراءة صورة البطاقة أو تجاوزت الحجم المسموح.", 400);
  return { bytes, type };
}

async function findEarlierPost(discord, request) {
  const me = await discord("/users/@me");
  const prefix = "resignation-" + request.id + ".";
  let before = "";
  for (let page = 0; page < 5; page++) {
    const messages = await discord("/channels/" + channelId + "/messages?limit=100" + before);
    if (!Array.isArray(messages)) break;
    const found = messages.find(m => m.author?.id === me.id && m.attachments?.some(a => a.filename?.startsWith(prefix)));
    if (found) return found;
    const last = messages.at(-1);
    if (messages.length < 100 || Date.parse(last.timestamp) < Date.parse(request.reviewed_at)) return null;
    before = "&before=" + last.id;
  }
  throw fail("تعذّر التأكد من سجل نشر هذه البطاقة في الروم. حدّث السجل قبل إعادة المحاولة.", 409);
}

export async function publishResignationCard({ db, discord, guildId }, id, card) {
  if (!resignationIdPattern.test(id)) throw fail("معرّف الاستقالة غير صالح.", 400);
  const path = "resignation_requests?id=eq." + id;
  const current = await db(path + "&select=id,discord_user_id,status,reviewed_at,publish_error,publication_message_id");
  if (!current.ok) throw fail("تعذّر تحميل طلب الاستقالة.");
  const [row] = await current.json();
  if (!row || row.status !== "approved") throw fail("لا يمكن نشر البطاقة قبل اكتمال الاعتماد.", 409);
  const receipt = (messageId, reused) => ({ requestId: id, published: true, reused, channelId, messageId,
    messageUrl: "https://discord.com/channels/" + guildId + "/" + channelId + "/" + messageId });
  if (row.publication_message_id) return receipt(row.publication_message_id, true);
  const claim = await db("rpc/claim_resignation_card_publication", { method: "POST", body: JSON.stringify({ p_request_id: id }) });
  if (!claim.ok) throw fail("تعذّر حجز نشر بطاقة الاستقالة.");
  const [lock] = await claim.json();
  if (lock?.already_published && lock.existing_message_id) return receipt(lock.existing_message_id, true);
  if (!lock?.claimed) throw fail("البطاقة قيد النشر. حدّث القائمة بعد قليل.", 409);
  const ledger = patch => db(path + "&publish_error=eq.publishing", {
    method: "PATCH", headers: { Prefer: "return=representation", "Content-Type":"application/json" },
    body: JSON.stringify({ ...patch, updated_at: new Date().toISOString() })
  });
  let sent = false, reused = false, uncertain = ["publishing","delivery_unconfirmed"].includes(row.publish_error);
  try {
    let message = uncertain ? await findEarlierPost(discord, row) : null;
    reused = Boolean(message);
    uncertain = false;
    if (!message) {
      const form = new FormData();
      form.append("payload_json", JSON.stringify({
        content: "<@" + row.discord_user_id + "> 📄 **تم اعتماد الاستقالة**",
        allowed_mentions: { parse: [], users: [row.discord_user_id] },
        nonce: id.replaceAll("-", "").slice(0, 25), enforce_nonce: true
      }));
      form.append("files[0]", new Blob([card.bytes], { type: "image/" + card.type }),
        "resignation-" + id + "." + (card.type === "jpeg" ? "jpg" : card.type));
      try { message = await discord("/channels/" + channelId + "/messages", { method: "POST", body: form }); }
      catch (error) { uncertain = isDiscordDeliveryOutcomeAmbiguous(error); throw error; }
    }
    sent = true;
    if (!message?.id) throw fail("لم يؤكد Discord نشر البطاقة.");
    const saved = await ledger({ publish_status: "published", publish_error: null,
      publication_channel_id: channelId, publication_message_id: message.id, published_at: message.timestamp || new Date().toISOString() });
    if (!saved.ok || !(await saved.json())?.[0]?.publication_message_id) throw fail("تعذّر تثبيت رابط البطاقة في السجل.");
    return receipt(message.id, reused);
  } catch (error) {
    const marker = sent || uncertain ? "delivery_unconfirmed" : "discord_publish_failed";
    await ledger({ publish_status: "failed", publish_error: marker }).catch(() => {});
    throw fail(marker === "delivery_unconfirmed" ? "تعذّر تأكيد النشر. إعادة المحاولة تتحقق من الروم أولًا."
      : "تعذّر نشر البطاقة في روم الاستقالات. تحقق من صلاحيات البوت ثم أعد محاولة إرسال البطاقة.", error.status || 502);
  }
}
