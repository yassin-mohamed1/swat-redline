-- Reinstating a former staff member after the required S.W.A.T. role is restored
-- starts a new attendance/disciplinary cycle while retaining all historical actions and stamps.
ALTER TABLE public.staff_profiles
  ADD COLUMN IF NOT EXISTS attendance_restarted_at timestamptz;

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
     WHERE discord_user_id = NEW.discord_user_id
       AND status = 'dismissed';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS reset_disciplinary_state_on_swat_reactivation
  ON public.staff_profiles;

CREATE TRIGGER reset_disciplinary_state_on_swat_reactivation
BEFORE UPDATE OF is_active, is_banned, discord_roles
ON public.staff_profiles
FOR EACH ROW
EXECUTE FUNCTION public.reset_disciplinary_state_on_swat_reactivation();

REVOKE ALL ON FUNCTION public.reset_disciplinary_state_on_swat_reactivation()
  FROM PUBLIC, anon, authenticated;

COMMENT ON COLUMN public.staff_profiles.attendance_restarted_at IS
  'Latest date the staff member rejoined S.W.A.T.; starts a fresh attendance absence baseline without deleting historical attendance records.';
  
NOTIFY pgrst, 'reload schema';
