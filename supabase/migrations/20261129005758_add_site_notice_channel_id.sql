-- Remember the Discord destination for each official site notice publication.
-- Historical rows remain NULL and continue to use the legacy DISCORD_SITE_NOTICES_CHANNEL_ID fallback.
ALTER TABLE public.discord_notification_batches
  ADD COLUMN IF NOT EXISTS channel_id text;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conrelid = 'public.discord_notification_batches'::regclass
      AND conname = 'discord_notification_batches_channel_id_format'
  ) THEN
    ALTER TABLE public.discord_notification_batches
      ADD CONSTRAINT discord_notification_batches_channel_id_format
      CHECK (channel_id IS NULL OR channel_id ~ '^[0-9]{15,22}$');
  END IF;
END
$$;
