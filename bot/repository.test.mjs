import test from "node:test";
import assert from "node:assert/strict";
import { AttentionAlertRepository } from "./repository.mjs";

test("uses the service role only for server-side attention alert data and worker lease RPCs", async () => {
  const calls = [];
  const repository = new AttentionAlertRepository({
    baseUrl: "https://database.test",
    serviceRoleKey: "test-only-service-key",
    fetchImpl: async (url, init) => {
      calls.push({ url: String(url), init });
      return new Response("true", { status: 200, headers: { "Content-Type": "application/json" } });
    }
  });

  assert.equal(await repository.claimWorker("a0ab6600-3bea-4b7a-8a51-11b416f32ef9"), true);
  assert.match(calls[0].url, /rpc\/claim_attention_alert_worker$/);
  assert.equal(calls[0].init.headers.apikey, "test-only-service-key");
  assert.equal(calls[0].init.headers.Authorization, "Bearer test-only-service-key");
  assert.deepEqual(JSON.parse(calls[0].init.body), { p_instance_id: "a0ab6600-3bea-4b7a-8a51-11b416f32ef9" });
});

test("reads an active staff profile and creates a durable Discord leave request", async () => {
  const calls = [];
  const repository = new AttentionAlertRepository({
    baseUrl: "https://database.test",
    serviceRoleKey: "test-only-service-key",
    fetchImpl: async (url, init) => {
      calls.push({ url: String(url), init });
      if (String(url).includes("staff_profiles?")) {
        return new Response(JSON.stringify([{ discord_user_id: "22345678901234567", is_active: true }]), { status: 200 });
      }
      if (String(url).includes("attendance_leave_requests?") && init.method === "POST") {
        return new Response(JSON.stringify([{ id: "leave-1", status: "pending" }]), { status: 201 });
      }
      return new Response("[]", { status: 200 });
    }
  });

  const profile = await repository.getActiveStaffProfile("22345678901234567");
  assert.equal(profile.is_active, true);
  assert.match(calls[0].url, /is_active=eq\.true/);
  assert.match(calls[0].url, /is_banned=eq\.false/);

  const record = {
    discord_user_id: "22345678901234567",
    military_name: "Alpha 17",
    reason: "ظروف عائلية",
    requested_duration_days: 7,
    status: "pending",
    source: "discord",
    discord_interaction_id: "12345678901234567"
  };
  const created = await repository.createLeaveRequest(record);
  assert.equal(created.id, "leave-1");
  assert.equal(calls[1].init.headers.apikey, "test-only-service-key");
  assert.equal(calls[1].init.headers.Authorization, "Bearer test-only-service-key");
  assert.deepEqual(JSON.parse(calls[1].init.body), record);
});

test("finds one existing pending leave request before allowing another submission", async () => {
  const repository = new AttentionAlertRepository({
    baseUrl: "https://database.test",
    serviceRoleKey: "test-only-service-key",
    fetchImpl: async () => new Response(JSON.stringify([{ id: "leave-pending" }]), { status: 200 })
  });
  const pending = await repository.findPendingLeaveRequest("22345678901234567");
  assert.equal(pending.id, "leave-pending");
});
test("lists only pending voice checks whose 24-hour window is still open", async () => {
  const calls = [];
  const repository = new AttentionAlertRepository({
    baseUrl: "https://database.test",
    serviceRoleKey: "test-only-service-key",
    fetchImpl: async (url, init) => {
      calls.push({ url: String(url), init });
      return new Response(JSON.stringify([{ discord_user_id: "22345678901234567" }]), { status: 200 });
    }
  });

  const rows = await repository.listPendingVoiceAttendance(new Date("2026-12-03T00:00:00.000Z"));
  assert.equal(rows.length, 1);
  assert.match(calls[0].url, /voice_check_deadline_at=gt\.2026-12-03T00%3A00%3A00\.000Z/);
  assert.match(calls[0].url, /voice_verification_status=eq\.pending/);
  assert.match(calls[0].url, /voice_check_status=eq\.pending/);
  assert.match(calls[0].url, /voice_joined_at=is\.null/);
});

test("deduplicates five-minute voice-presence snapshots while preserving the observed time", async () => {
  const bodies = [];
  const repository = new AttentionAlertRepository({
    baseUrl: "https://database.test",
    serviceRoleKey: "test-only-service-key",
    fetchImpl: async (url, init) => {
      bodies.push(JSON.parse(init.body));
      return new Response(JSON.stringify({ recorded: true }), { status: 200 });
    }
  });

  await repository.recordAttendanceVoicePresenceSnapshot(
    "22345678901234567",
    "32345678901234567",
    new Date("2026-12-03T00:01:00.000Z")
  );
  await repository.recordAttendanceVoicePresenceSnapshot(
    "22345678901234567",
    "32345678901234567",
    new Date("2026-12-03T00:04:59.000Z")
  );

  assert.equal(bodies[0].p_event_key, bodies[1].p_event_key);
  assert.equal(bodies[0].p_joined_at, "2026-12-03T00:01:00.000Z");
  assert.match(bodies[0].p_event_key, /presence:/);
});

test("loads sent voice-missing alerts and recent verification records for reconciliation", async () => {
  const calls = [];
  const repository = new AttentionAlertRepository({
    baseUrl: "https://database.test",
    serviceRoleKey: "test-only-service-key",
    fetchImpl: async (url, init) => {
      calls.push({url:String(url),init});
      if (String(url).includes("attendance_admin_alerts?")) {
        return new Response(JSON.stringify([{alert_key:"voice-missing:22345678901234567:2026-11-28",discord_message_id:"42345678901234567"}]),{status:200});
      }
      return new Response(JSON.stringify([{discord_user_id:"22345678901234567",attendance_date:"2026-11-28",voice_verification_status:"verified",voice_check_status:"confirmed"}]),{status:200});
    }
  });

  const alerts = await repository.listSentVoiceMissingAlerts();
  const records = await repository.listRecentVoiceAttendanceRecords();
  assert.equal(alerts[0].discord_message_id,"42345678901234567");
  assert.equal(records[0].voice_verification_status,"verified");
  assert.match(calls[0].url,/alert_type=eq\.voice_missing/);
  assert.match(calls[0].url,/status=eq\.sent/);
  assert.match(calls[1].url,/attendance_date=gte\./);
});
