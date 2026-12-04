-- Match voice joins to the attendance stamp's full 24-hour verification window,
-- even when the join lands on the next Riyadh calendar day.

CREATE INDEX IF NOT EXISTS attendance_voice_join_events_user_time_idx
  ON public.attendance_voice_join_events (discord_user_id, joined_at);

CREATE OR REPLACE FUNCTION public.apply_swat_voice_join_to_existing_attendance()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
BEGIN
  UPDATE public.attendance_records
     SET voice_joined_at = NEW.joined_at,
         voice_channel_id = NEW.voice_channel_id,
         voice_verification_status = 'verified',
         voice_check_status = 'confirmed'
   WHERE discord_user_id = NEW.discord_user_id
     AND first_seen_at IS NOT NULL
     AND NEW.joined_at >= first_seen_at
     AND NEW.joined_at <= COALESCE(voice_check_deadline_at, first_seen_at + interval '24 hours')
     AND voice_joined_at IS NULL
     AND voice_verification_status IN ('pending', 'notified')
     AND voice_check_status IN ('pending', 'alerted');
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.match_swat_voice_join_before_attendance()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_join public.attendance_voice_join_events%rowtype;
BEGIN
  IF NEW.voice_verification_status = 'pending' AND NEW.voice_joined_at IS NULL THEN
    SELECT * INTO v_join
      FROM public.attendance_voice_join_events
     WHERE discord_user_id = NEW.discord_user_id
       AND NEW.first_seen_at IS NOT NULL
       AND joined_at >= NEW.first_seen_at
       AND joined_at <= COALESCE(NEW.voice_check_deadline_at, NEW.first_seen_at + interval '24 hours')
     ORDER BY joined_at ASC
     LIMIT 1;
    IF FOUND THEN
      NEW.voice_joined_at := v_join.joined_at;
      NEW.voice_channel_id := v_join.voice_channel_id;
      NEW.voice_verification_status := 'verified';
      NEW.voice_check_status := 'confirmed';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

-- Reconcile any qualifying voice events that were stored before this fix.
WITH matches AS (
  SELECT DISTINCT ON (attendance.id)
         attendance.id,
         voice.joined_at,
         voice.voice_channel_id
    FROM public.attendance_records AS attendance
    JOIN public.attendance_voice_join_events AS voice
      ON voice.discord_user_id = attendance.discord_user_id
     AND attendance.first_seen_at IS NOT NULL
     AND voice.joined_at >= attendance.first_seen_at
     AND voice.joined_at <= COALESCE(attendance.voice_check_deadline_at, attendance.first_seen_at + interval '24 hours')
   WHERE attendance.voice_joined_at IS NULL
     AND attendance.voice_verification_status IN ('pending', 'notified')
     AND attendance.voice_check_status IN ('pending', 'alerted')
   ORDER BY attendance.id, voice.joined_at ASC
)
UPDATE public.attendance_records AS attendance
   SET voice_joined_at = matches.joined_at,
       voice_channel_id = matches.voice_channel_id,
       voice_verification_status = 'verified',
       voice_check_status = 'confirmed'
  FROM matches
 WHERE attendance.id = matches.id;

NOTIFY pgrst, 'reload schema';
