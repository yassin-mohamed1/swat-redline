-- Keep the existing minute-level warning and attendance worker on the live
-- Cloudflare Worker endpoint instead of the retired Vercel endpoint.
DO $$
DECLARE
  v_job_id bigint;
BEGIN
  SELECT jobid INTO v_job_id
    FROM cron.job
   WHERE jobname = 'swat-warning-role-expiry'
     AND active = true;

  IF v_job_id IS NULL THEN
    RAISE EXCEPTION 'active_swat_warning_role_expiry_job_not_found';
  END IF;

  PERFORM cron.unschedule(v_job_id);

  PERFORM cron.schedule(
    'swat-warning-role-expiry',
    '* * * * *',
    $job$
      SELECT net.http_post(
        url := 'https://swat-redline.swat-redline.workers.dev/api/warnings?task=expire',
        headers := jsonb_build_object(
          'Content-Type', 'application/json',
          'Authorization', 'Bearer ' || (
            SELECT decrypted_secret
              FROM vault.decrypted_secrets
             WHERE name = 'swat_warning_expiry_cron_secret'
          )
        ),
        body := '{}'::jsonb,
        timeout_milliseconds := 15000
      ) AS request_id;
    $job$
  );
END;
$$;
