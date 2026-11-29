-- S.W.A.T. daily fingerprint verification ends at Riyadh midnight, not 24 hours after the stamp.
-- A voice join only validates a fingerprint created on the same Riyadh calendar date and
-- only when the member enters voice after stamping and before the next local midnight.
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
     AND attendance_date = NEW.attendance_date
     AND first_seen_at <= NEW.joined_at
     AND NEW.joined_at < ((NEW.attendance_date + 1)::timestamp AT TIME ZONE 'Asia/Riyadh')
     AND voice_verification_status = 'pending'
     AND voice_joined_at IS NULL;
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
    SELECT *
      INTO v_join
      FROM public.attendance_voice_join_events
     WHERE discord_user_id = NEW.discord_user_id
       AND attendance_date = NEW.attendance_date
       AND joined_at >= NEW.first_seen_at
       AND joined_at < ((NEW.attendance_date + 1)::timestamp AT TIME ZONE 'Asia/Riyadh')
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

-- When SWAT access is removed, take the member out of the active portal cycle:
-- preserve historical attendance and discipline actions, but clear active assignments,
-- identity cards, exemptions, and the visible current warning subject.
CREATE OR REPLACE FUNCTION public.clear_staff_cycle_on_swat_retirement()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
BEGIN
  IF OLD.is_active IS TRUE AND NEW.is_active IS FALSE THEN
    UPDATE public.staff_assignments
       SET status = 'unassigned',
           rank_role_id = NULL,
           rank_role_name = NULL,
           rank_role_ids = ARRAY[]::text[],
           rank_role_names = ARRAY[]::text[],
           callsign = NULL,
           updated_at = now()
     WHERE discord_user_id = NEW.discord_user_id;

    UPDATE public.attendance_exemptions
       SET enabled = false,
           updated_at = now()
     WHERE discord_user_id = NEW.discord_user_id
       AND enabled IS TRUE;

    UPDATE public.disciplinary_subjects
       SET is_archived = true,
           archived_at = coalesce(archived_at, now()),
           archive_reason = coalesce(archive_reason, 'تم إيقاف عضوية S.W.A.T. وإغلاق دورة العضو الحالية.'),
           updated_at = now()
     WHERE discord_user_id = NEW.discord_user_id;

    DELETE FROM public.staff_member_identities
     WHERE discord_user_id = NEW.discord_user_id;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS clear_staff_cycle_on_swat_retirement ON public.staff_profiles;
CREATE TRIGGER clear_staff_cycle_on_swat_retirement
AFTER UPDATE OF is_active ON public.staff_profiles
FOR EACH ROW
WHEN (OLD.is_active IS TRUE AND NEW.is_active IS FALSE)
EXECUTE FUNCTION public.clear_staff_cycle_on_swat_retirement();

-- Re-adding the required SWAT access role starts a clean cycle even when a previous
-- warning or dismissal record exists. Historical rows remain available for audit,
-- while the dashboard and warning engine use attendance_restarted_at as the cycle boundary.
CREATE OR REPLACE FUNCTION public.reset_disciplinary_state_on_swat_reactivation()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
BEGIN
  IF NEW.is_active IS TRUE
     AND NEW.is_banned IS FALSE
     AND coalesce(NEW.discord_roles, ARRAY[]::text[]) @> ARRAY['1561561038263029900']::text[]
     AND (
       OLD.is_active IS DISTINCT FROM TRUE
       OR NOT (coalesce(OLD.discord_roles, ARRAY[]::text[]) @> ARRAY['1561561038263029900']::text[])
     ) THEN
    NEW.attendance_restarted_at := now();

    UPDATE public.disciplinary_subjects
       SET warning_level = 0,
           status = 'active',
           last_reason = NULL,
           last_action_at = NULL,
           warning_expires_at = NULL,
           expiry_claimed_at = NULL,
           expiry_retry_at = NULL,
           expiry_error = NULL,
           is_archived = false,
           archived_at = NULL,
           archived_by_discord_id = NULL,
           archived_by_name = NULL,
           archive_reason = NULL,
           updated_at = now()
     WHERE discord_user_id = NEW.discord_user_id;

    UPDATE public.attendance_exemptions
       SET enabled = false,
           updated_at = now()
     WHERE discord_user_id = NEW.discord_user_id
       AND enabled IS TRUE;

    UPDATE public.staff_assignments
       SET status = 'unassigned',
           rank_role_id = NULL,
           rank_role_name = NULL,
           rank_role_ids = ARRAY[]::text[],
           rank_role_names = ARRAY[]::text[],
           callsign = NULL,
           updated_at = now()
     WHERE discord_user_id = NEW.discord_user_id;

    DELETE FROM public.staff_member_identities
     WHERE discord_user_id = NEW.discord_user_id;
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.clear_staff_cycle_on_swat_retirement()
  FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.reset_disciplinary_state_on_swat_reactivation()
  FROM PUBLIC, anon, authenticated;

NOTIFY pgrst, 'reload schema';
