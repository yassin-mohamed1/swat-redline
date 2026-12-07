-- A direct dismissal may replace a pending warning, while preserving the warning as an auditable voided action.
-- A pending dismissal is never superseded; the caller must resume or resolve it first.
CREATE OR REPLACE FUNCTION public.guard_single_pending_disciplinary_action()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'pg_catalog', 'public'
AS $function$
DECLARE
  v_pending public.disciplinary_actions%rowtype;
  v_void_reason text := 'تم إلغاء طلب الإنذار المعلّق بسبب إصدار قرار فصل مباشر.';
BEGIN
  IF NEW.status = 'pending' THEN
    PERFORM pg_advisory_xact_lock(hashtextextended(NEW.discord_user_id, 0));

    IF NEW.action_type = 'dismissal' THEN
      FOR v_pending IN
        SELECT *
          FROM public.disciplinary_actions a
         WHERE a.discord_user_id = NEW.discord_user_id
           AND a.status = 'pending'
           AND a.action_type = 'warning'
         FOR UPDATE
      LOOP
        UPDATE public.disciplinary_actions
           SET status = 'voided',
               voided_at = now(),
               void_reason = v_void_reason,
               voided_by_discord_id = NEW.actor_discord_id,
               voided_by_name = left(coalesce(NEW.actor_name, 'إدارة S.W.A.T.'), 100)
         WHERE id = v_pending.id;

        INSERT INTO public.audit_logs(
          actor_discord_id, actor_name, action, entity_type, entity_id, details
        ) VALUES (
          NEW.actor_discord_id,
          left(coalesce(NEW.actor_name, 'إدارة S.W.A.T.'), 100),
          'delete',
          'disciplinary_action',
          v_pending.id::text,
          jsonb_build_object(
            'type', 'إلغاء إنذار معلّق قبل الفصل',
            'detail', 'تم إلغاء طلب الإنذار المعلّق للعضو ' || v_pending.target_name || ' عند إصدار قرار فصل مباشر.',
            'target_discord_id', NEW.discord_user_id,
            'void_reason', v_void_reason,
            'record', jsonb_build_object(
              'target_name', v_pending.target_name,
              'action_type', v_pending.action_type,
              'warning_level', v_pending.warning_level,
              'reason', v_pending.reason,
              'details', v_pending.details,
              'actor_name', v_pending.actor_name,
              'created_at', v_pending.created_at,
              'role_sync_status', v_pending.role_sync_status,
              'dm_status', v_pending.dm_status,
              'channel_status', v_pending.channel_status,
              'error_code', v_pending.error_code
            )
          )
        );
      END LOOP;
    END IF;

    IF EXISTS (
      SELECT 1
        FROM public.disciplinary_actions a
       WHERE a.discord_user_id = NEW.discord_user_id
         AND a.status = 'pending'
         AND a.id IS DISTINCT FROM NEW.id
    ) THEN
      RAISE EXCEPTION 'disciplinary_action_already_pending'
        USING ERRCODE = '23514';
    END IF;
  END IF;

  RETURN NEW;
END;
$function$;


