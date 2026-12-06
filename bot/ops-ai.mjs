import { ActionRowBuilder, ButtonBuilder, ButtonStyle, EmbedBuilder, MessageFlags, ModalBuilder, TextInputBuilder, TextInputStyle, PermissionFlagsBits } from "discord.js";
import { generateOpsAiReply, getOpsAiSettings } from "./ops-ai-provider.mjs";

const PANEL_BUTTON = "ops_ai_open_private";
const sessions = new Map();
const MAX_TURNS = 12;
const MAX_AGE_MS = 30 * 60 * 1000;

function validSnowflake(value) { return /^\d{15,22}$/.test(String(value || "")); }
function cleanText(value, max = 1800) { return String(value || "").replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "").slice(0, max); }
function hasWebsiteAdmin(interaction, roleId) {
  if (interaction.memberPermissions?.has(PermissionFlagsBits.Administrator)) return true;
  const roles = interaction.member?.roles;
  const roleIds = Array.isArray(roles) ? roles.map(String) : roles?.cache ? [...roles.cache.keys()].map(String) : [];
  return Boolean(roleId && roleIds.includes(String(roleId)));
}
function newSession(userId) {
  const id = crypto.randomUUID();
  sessions.set(id, { userId: String(userId), messages: [], createdAt: Date.now(), expiresAt: Date.now() + MAX_AGE_MS });
  return id;
}
function getSession(id, userId) {
  const entry = sessions.get(String(id));
  if (!entry || entry.userId !== String(userId) || entry.expiresAt <= Date.now()) {
    sessions.delete(String(id));
    return null;
  }
  entry.expiresAt = Date.now() + MAX_AGE_MS;
  return entry;
}
function collectExpiredSessions() {
  for (const [id, entry] of sessions) if (entry.expiresAt <= Date.now()) sessions.delete(id);
}
function replyButtons(sessionId) {
  return [new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId("ops_ai_ask:" + sessionId).setLabel("اكتب رسالة أخرى").setStyle(ButtonStyle.Primary),
    new ButtonBuilder().setCustomId("ops_ai_end:" + sessionId).setLabel("إنهاء المحادثة").setStyle(ButtonStyle.Secondary)
  )];
}
function createQuestionModal(sessionId) {
  const prompt = new TextInputBuilder().setCustomId("question").setLabel("اكتب رسالتك إلى OPS AI").setStyle(TextInputStyle.Paragraph).setRequired(true).setMaxLength(2000).setPlaceholder("اكتب سؤالك أو طلبك هنا...");
  return new ModalBuilder().setCustomId("ops_ai_submit:" + sessionId).setTitle("محادثة خاصة مؤقتة").addComponents(new ActionRowBuilder().addComponents(prompt));
}
async function savePanelMessage(config, messageId) {
  const base=config.supabaseUrl,key=config.supabaseServiceRoleKey;
  if(!base||!key)return;
  await fetch(base+"/rest/v1/app_state?on_conflict=id",{method:"POST",headers:{apikey:key,Authorization:"Bearer "+key,"Content-Type":"application/json",Prefer:"resolution=merge-duplicates,return=minimal"},body:JSON.stringify({id:"ops-ai-discord-panel",data:{channelId:config.opsAiChannelId,messageId},updated_at:new Date().toISOString(),updated_by:"system"})});
}
async function getPanelMessage(config) {
  const response=await fetch(config.supabaseUrl+"/rest/v1/app_state?id=eq.ops-ai-discord-panel&select=data&limit=1",{headers:{apikey:config.supabaseServiceRoleKey,Authorization:"Bearer "+config.supabaseServiceRoleKey}});
  if(!response.ok)return null;const rows=await response.json();return rows[0]?.data||null;
}
export async function ensureOpsAiPanel(client, config, log = () => {}) {
  const channelId=String(config.opsAiChannelId||"1579041553656057928");
  if(!validSnowflake(channelId))throw new Error("OPS_AI_CHANNEL_ID is invalid");
  const channel=await client.channels.fetch(channelId).catch(()=>null);
  if(!channel?.isTextBased?.()||typeof channel.send!=="function")throw new Error("OPS AI channel is unavailable to the bot");
  const permissions=channel.permissionsFor(client.user);
  if(!permissions?.has(PermissionFlagsBits.ViewChannel)||!permissions?.has(PermissionFlagsBits.SendMessages)||!permissions?.has(PermissionFlagsBits.EmbedLinks))throw new Error("Bot needs View Channel, Send Messages and Embed Links in OPS AI");
  const stored=await getPanelMessage(config).catch(()=>null);
  let message=stored?.channelId===channelId&&stored?.messageId?await channel.messages.fetch(stored.messageId).catch(()=>null):null;
  const embed=new EmbedBuilder().setColor(0xef334e).setTitle("✦ OPS AI | مساعد REDLINE").setDescription("ابدأ محادثة كتابية خاصة ومؤقتة مع المساعد. ردوده تظهر لك وحدك باستخدام رسالة Discord تفاعلية خاصة.").addFields({name:"الخصوصية",value:"لن تظهر رسائلك أو ردود المساعد لبقية أعضاء الروم.",inline:true},{name:"مدة الجلسة",value:"تنتهي تلقائيًا بعد 30 دقيقة من عدم النشاط.",inline:true}).setFooter({text:"اضغط الزر لفتح محادثة خاصة"});
  const row=new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId(PANEL_BUTTON).setLabel("فتح محادثة خاصة").setStyle(ButtonStyle.Danger));
  const payload={embeds:[embed],components:[row],allowedMentions:{parse:[]}};
  if(message)await message.edit(payload);else{message=await channel.send(payload);await savePanelMessage(config,message.id);}
  log("ops_ai_panel_ready",{channelId});
}
export async function handleOpsAiInteraction(interaction,{config,roleId,log=()=>{}}) {
  if(!interaction.isButton()&&!interaction.isModalSubmit())return false;
  if(!interaction.inGuild?.()||String(interaction.guildId)!==String(config.guildId)||String(interaction.channelId)!==String(config.opsAiChannelId||"1579041553656057928"))return false;
  collectExpiredSessions();
  if(interaction.isButton()&&interaction.customId===PANEL_BUTTON){
    const sessionId=newSession(interaction.user.id);
    try{await interaction.showModal(createQuestionModal(sessionId));}catch(error){sessions.delete(sessionId);log("ops_ai_modal_open_failed",{status:error?.code||error?.status||null});}
    return true;
  }
  const match=/^ops_ai_(ask|end|submit):([0-9a-f-]{36})$/i.exec(interaction.customId||"");
  if(!match)return false;
  const [,action,sessionId]=match,session=getSession(sessionId,interaction.user.id);
  if(action==="end"){
    sessions.delete(sessionId);
    await interaction.reply({content:"انتهت المحادثة الخاصة وتم مسح سياقها المؤقت.",flags:MessageFlags.Ephemeral}).catch(()=>{});
    return true;
  }
  if(!session){
    await interaction.reply({content:"انتهت الجلسة المؤقتة. اضغط زر فتح محادثة خاصة وابدأ من جديد.",flags:MessageFlags.Ephemeral}).catch(()=>{});
    return true;
  }
  if(action==="ask"&&interaction.isButton()){
    await interaction.showModal(createQuestionModal(sessionId)).catch(()=>{});
    return true;
  }
  if(action==="submit"&&interaction.isModalSubmit()){
    await interaction.deferReply({flags:MessageFlags.Ephemeral}).catch(()=>null);
    try{
      const question=cleanText(interaction.fields.getTextInputValue("question"),2000).trim();
      if(!question)throw new Error("اكتب رسالتك أولًا.");
      const settings=await getOpsAiSettings();
      const isAdmin=hasWebsiteAdmin(interaction,roleId);
      const user={id:String(interaction.user.id),username:interaction.user.username,displayName:interaction.member?.displayName||interaction.user.globalName||interaction.user.username,isWebsiteAdmin:isAdmin};
      session.messages.push({role:"user",content:question});
      const answer=await generateOpsAiReply({messages:session.messages,user,settings});
      session.messages.push({role:"assistant",content:answer});
      if(session.messages.length>settings.maxHistoryMessages)session.messages=session.messages.slice(-settings.maxHistoryMessages);
      await interaction.editReply({content:answer.slice(0,1900),components:replyButtons(sessionId),allowedMentions:{parse:[]}}).catch(()=>{});
    }catch(error){
      log("ops_ai_turn_failed",{userId:interaction.user.id,status:error?.status||error?.code||null});
      const msg=cleanText(error?.message||"تعذر إكمال الطلب.",1800);
      await interaction.editReply({content:msg,components:replyButtons(sessionId),allowedMentions:{parse:[]}}).catch(()=>{});
    }
    return true;
  }
  return false;
}
