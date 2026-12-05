-- Owner-only, auditable corrections for the rolling seven-day attendance view.
CREATE TABLE IF NOT EXISTS public.attendance_day_overrides (
  discord_user_id text NOT NULL CHECK (discord_user_id ~ '^[0-9]{15,22}$'),
  attendance_date date NOT NULL,
  status text NOT NULL CHECK (status IN ('present', 'absent')),
  actor_discord_id text NOT NULL CHECK (actor_discord_id ~ '^[0-9]{15,22}$'),
  actor_name text NOT NULL CHECK (length(trim(actor_name)) BETWEEN 1 AND 100),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (discord_user_id, attendance_date)
);

CREATE INDEX IF NOT EXISTS attendance_day_overrides_updated_idx
  ON public.attendance_day_overrides (discord_user_id, updated_at DESC);

ALTER TABLE public.attendance_day_overrides ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.attendance_day_overrides FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.attendance_day_overrides TO service_role;

CREATE OR REPLACE FUNCTION public.save_swat_attendance_day_overrides(
  p_discord_user_id text,
  p_actor_discord_id text,
  p_actor_name text,
  p_rows jsonb
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE
  v_today date := (now() AT TIME ZONE 'Asia/Riyadh')::date;
  v_row jsonb;
  v_date date;
  v_status text;
  v_count integer := 0;
  v_distinct integer := 0;
  v_changed integer := 0;
  v_removed integer := 0;
BEGIN
  IF p_discord_user_id !~ '^[0-9]{15,22}$'
     OR p_actor_discord_id !~ '^[0-9]{15,22}$'
     OR length(trim(coalesce(p_actor_name, ''))) NOT BETWEEN 1 AND 100
     OR jsonb_typeof(p_rows) <> 'array' THEN
    RAISE EXCEPTION 'invalid_attendance_day_override_request' USING ERRCODE = '22023';
  END IF;

  SELECT count(*), count(DISTINCT value->>'attendance_date')
    INTO v_count, v_distinct
    FROM jsonb_array_elements(p_rows);
  IF v_count <> 7 OR v_distinct <> 7 THEN
    RAISE EXCEPTION 'attendance_day_override_requires_seven_unique_dates' USING ERRCODE = '22023';
  END IF;

  FOR v_row IN SELECT value FROM jsonb_array_elements(p_rows) LOOP
    IF coalesce(v_row->>'attendance_date', '') !~ '^\d{4}-\d{2}-\d{2}$' THEN
      RAISE EXCEPTION 'invalid_attendance_day_override_date' USING ERRCODE = '22023';
    END IF;
    v_date := (v_row->>'attendance_date')::date;
    v_status := v_row->>'status';
    IF v_date < v_today - 6 OR v_date > v_today OR
       v_status NOT IN ('actual', 'present', 'absent') THEN
      RAISE EXCEPTION 'attendance_day_override_outside_seven_day_window' USING ERRCODE = '22023';
    END IF;
  END LOOP;

  IF (SELECT min((value->>'attendance_date')::date) FROM jsonb_array_elements(p_rows)) <> v_today - 6
     OR (SELECT max((value->>'attendance_date')::date) FROM jsonb_array_elements(p_rows)) <> v_today THEN
    RAISE EXCEPTION 'attendance_day_override_window_incomplete' USING ERRCODE = '22023';
  END IF;

  FOR v_row IN SELECT value FROM jsonb_array_elements(p_rows) LOOP
    v_date := (v_row->>'attendance_date')::date;
    v_status := v_row->>'status';
    IF v_status = 'actual' THEN
      DELETE FROM public.attendance_day_overrides
       WHERE discord_user_id = p_discord_user_id AND attendance_date = v_date;
      GET DIAGNOSTICS v_count = ROW_COUNT;
      v_removed := v_removed + v_count;
    ELSE
      INSERT INTO public.attendance_day_overrides (
        discord_user_id, attendance_date, status, actor_discord_id, actor_name, updated_at
      ) VALUES (
        p_discord_user_id, v_date, v_status, p_actor_discord_id, trim(p_actor_name), now()
      )
      ON CONFLICT (discord_user_id, attendance_date) DO UPDATE SET
        status = EXCLUDED.status,
        actor_discord_id = EXCLUDED.actor_discord_id,
        actor_name = EXCLUDED.actor_name,
        updated_at = EXCLUDED.updated_at;
      v_changed := v_changed + 1;
    END IF;
  END LOOP;

  RETURN jsonb_build_object('ok', true, 'saved', v_changed, 'reset_to_actual', v_removed);
END;
$$;

REVOKE ALL ON FUNCTION public.save_swat_attendance_day_overrides(text, text, text, jsonb)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.save_swat_attendance_day_overrides(text, text, text, jsonb)
  TO service_role;

NOTIFY pgrst, 'reload schema';
