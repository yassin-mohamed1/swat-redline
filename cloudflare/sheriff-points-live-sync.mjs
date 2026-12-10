import { discordApiRequest } from "../lib/discord-rest.js";
import { syncPointsBoard } from "./sheriff-points-discord.mjs";
// Refresh the published board using stored Sheriff assignments and ledger entries.
export async function refreshSheriffPointsBoard() {
  const base = process.env.SUPABASE_URL?.replace(/\/+$/, "");
  const secret = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const bot = process.env.DISCORD_BOT_TOKEN;
  if (!base || !secret || !bot) throw new Error("Points sync configuration missing");
  const headers = {apikey:secret, Authorization:"Bearer "+secret, "Content-Type":"application/json"};
  async function query(path, options = {}) {
    const result = await fetch(base + "/rest/v1/" + path, {
      ...options, headers:{...headers,...options.headers}, signal:AbortSignal.timeout(15000)
    });
    if (!result.ok) throw new Error("Points sync database error " + result.status);
    const body = await result.text();
    return body ? JSON.parse(body) : [];
  }
  async function all(table, queryString) {
    const result = [];
    for (let offset = 0;; offset += 500) {
      const page = await query(table + "?" + queryString + "&limit=500&offset=" + offset);
      result.push(...page);
      if (page.length < 500) return result;
    }
  }
  const [assignments, profiles, ledger, saved] = await Promise.all([
    all("staff_department_assignments","department=eq.sheriff&status=eq.assigned&select=discord_user_id,display_name,username,callsign&order=discord_user_id.asc"),
    all("staff_profiles","select=discord_user_id,display_name,username,is_active,is_banned&order=discord_user_id.asc"),
    all("site_settings","key=like.sheriffLedger.*&select=key,value&order=key.asc"),
    query("site_settings?key=eq.sheriffLivePointsState&select=value")
  ]);
  const people = new Map(profiles.map(profile => [String(profile.discord_user_id),profile]));
  const members = assignments.map(assignment => ({
    ...assignment,...people.get(String(assignment.discord_user_id))
  })).filter(member => member.is_active !== false && !member.is_banned);
  const voided = new Set(ledger.filter(row => row.value.kind === "void").map(row => row.value.target));
  const events = ledger.filter(row => row.value.kind === "award").map(row => ({
    ...row.value,voided:voided.has(row.value.id)
  }));
  async function saveProgress(value) {
    await query("site_settings?on_conflict=key",{
      method:"POST",
      headers:{Prefer:"resolution=merge-duplicates,return=minimal"},
      body:JSON.stringify({key:"sheriffLivePointsState",value,updated_at:new Date().toISOString()})
    });
  }
  const discord = (path, options) => discordApiRequest(bot,path,options);
  await syncPointsBoard({discord,members,events,previous:saved[0]?.value,saveProgress,now:new Date()});
}
