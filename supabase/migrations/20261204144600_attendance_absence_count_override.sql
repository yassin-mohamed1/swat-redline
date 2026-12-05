-- Owner-only correction for the continuous absence counter. This is separate
-- from real attendance records and advances on Riyadh calendar-day boundaries.
CREATE TABLE IF NOT EXISTS public.attendance_absence_count_overrides (
  discord_user_id text PRIMARY KEY REFERENCES public.staff_profiles(discord_user_id) ON DELETE CASCADE,
  absence_days integer NOT NULL CHECK (absence_days BETWEEN 0 AND 90),
  effective_date date NOT NULL,
  bypass_disciplinary_cooldown boolean NOT NULL DEFAULT false,
  actor_discord_id text NOT NULL CHECK (actor_discord_id ~ '^[0-9]{15,22}$'),
  actor_name text NOT NULL CHECK (length(trim(actor_name)) BETWEEN 1 AND 100),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (discord_user_id ~ '^[0-9]{15,22}$')
);

ALTER TABLE public.attendance_absence_count_overrides ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.attendance_absence_count_overrides FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.attendance_absence_count_overrides TO service_role;

CREATE OR REPLACE FUNCTION public.save_swat_attendance_absence_count_override(
  p_discord_user_id text,
  p_absence_days integer,
  p_effective_date date,
  p_bypass_disciplinary_cooldown boolean,
  p_actor_discord_id text,
  p_actor_name text
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE
  v_today date := (now() AT TIME ZONE 'Asia/Riyadh')::date;
  v_updated_at timestamptz := now();
BEGIN
  IF p_discord_user_id !~ '^[0-9]{15,22}$'
     OR p_actor_discord_id !~ '^[0-9]{15,22}$'
     OR length(trim(coalesce(p_actor_name, ''))) NOT BETWEEN 1 AND 100
     OR p_absence_days NOT BETWEEN 0 AND 90
     OR p_effective_date <> v_today THEN
    RAISE EXCEPTION 'invalid_attendance_absence_count_override_request' USING ERRCODE = '22023';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.staff_profiles
    WHERE discord_user_id = p_discord_user_id AND is_active = true AND is_banned = false
  ) THEN
    RAISE EXCEPTION 'attendance_absence_override_requires_active_profile' USING ERRCODE = '22023';
  END IF;

  INSERT INTO public.attendance_absence_count_overrides (
    discord_user_id, absence_days, effective_date, bypass_disciplinary_cooldown,
    actor_discord_id, actor_name, updated_at
  ) VALUES (
    p_discord_user_id, p_absence_days, p_effective_date,
    coalesce(p_bypass_disciplinary_cooldown, false), p_actor_discord_id,
    trim(p_actor_name), v_updated_at
  )
  ON CONFLICT (discord_user_id) DO UPDATE SET
    absence_days = EXCLUDED.absence_days,
    effective_date = EXCLUDED.effective_date,
    bypass_disciplinary_cooldown = EXCLUDED.bypass_disciplinary_cooldown,
    actor_discord_id = EXCLUDED.actor_discord_id,
    actor_name = EXCLUDED.actor_name,
    updated_at = EXCLUDED.updated_at;

  -- Record today's correction without creating a fake attendance stamp.
  INSERT INTO public.attendance_day_overrides (
    discord_user_id, attendance_date, status, actor_discord_id, actor_name, updated_at
  ) VALUES (
    p_discord_user_id, v_today, 'absent', p_actor_discord_id, trim(p_actor_name), v_updated_at
  )
  ON CONFLICT (discord_user_id, attendance_date) DO UPDATE SET
    status = 'absent',
    actor_discord_id = EXCLUDED.actor_discord_id,
    actor_name = EXCLUDED.actor_name,
    updated_at = EXCLUDED.updated_at;

  RETURN jsonb_build_object(
    'ok', true,
    'absence_days', p_absence_days,
    'effective_date', p_effective_date,
    'bypass_disciplinary_cooldown', coalesce(p_bypass_disciplinary_cooldown, false),
    'updated_at', v_updated_at
  );
END;
$$;

REVOKE ALL ON FUNCTION public.save_swat_attendance_absence_count_override(text, integer, date, boolean, text, text)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.save_swat_attendance_absence_count_override(text, integer, date, boolean, text, text)
  TO service_role;

NOTIFY pgrst, 'reload schema';
