-- Preserve enough state to distinguish a definite failure from a request whose
-- result is unknown after a Worker or network interruption.
ALTER TABLE public.discord_notification_batches
  ADD COLUMN IF NOT EXISTS unknown_count integer NOT NULL DEFAULT 0;

ALTER TABLE public.discord_notification_batches
  ADD COLUMN IF NOT EXISTS channel_status_updated_at timestamptz;

UPDATE public.discord_notification_batches
SET channel_status_updated_at = created_at
WHERE channel_status_updated_at IS NULL;

ALTER TABLE public.discord_notification_batches
  ALTER COLUMN channel_status_updated_at SET DEFAULT now(),
  ALTER COLUMN channel_status_updated_at SET NOT NULL;

ALTER TABLE public.discord_notification_batches
  DROP CONSTRAINT IF EXISTS discord_notification_batches_channel_status_check;

ALTER TABLE public.discord_notification_batches
  ADD CONSTRAINT discord_notification_batches_channel_status_check
  CHECK (channel_status IN ('pending', 'sent', 'failed', 'disabled', 'deleted', 'unknown'));

ALTER TABLE public.discord_notification_deliveries
  DROP CONSTRAINT IF EXISTS discord_notification_deliveries_status_check;

ALTER TABLE public.discord_notification_deliveries
  ADD CONSTRAINT discord_notification_deliveries_status_check
  CHECK (status IN ('in_progress', 'sent', 'failed', 'unknown'));

GRANT SELECT, INSERT, UPDATE ON public.discord_notification_deliveries TO service_role;

COMMENT ON COLUMN public.discord_notification_batches.unknown_count IS
  'Recipient deliveries where Discord may have accepted some or all of the message but the outcome could not be confirmed.';
COMMENT ON COLUMN public.discord_notification_batches.channel_status_updated_at IS
  'Last time the channel delivery status changed; used to identify stale in-progress publications.';
COMMENT ON COLUMN public.discord_notification_deliveries.status IS
  'Per-recipient delivery state. in_progress and unknown must not be retried automatically.';

NOTIFY pgrst, 'reload schema';

-- Saved-message DM broadcasts have a separate attempt ledger so interrupted
-- fan-outs retain each recipient's last confirmed state.
CREATE TABLE IF NOT EXISTS public.discord_saved_message_dm_batches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  request_id uuid NOT NULL UNIQUE,
  saved_message_id text NOT NULL,
  actor_discord_id text NOT NULL,
  recipient_mode text NOT NULL CHECK (recipient_mode IN ('single', 'all')),
  total_recipients integer NOT NULL DEFAULT 0 CHECK (total_recipients >= 0),
  sent_count integer NOT NULL DEFAULT 0 CHECK (sent_count >= 0),
  failed_count integer NOT NULL DEFAULT 0 CHECK (failed_count >= 0),
  partial_count integer NOT NULL DEFAULT 0 CHECK (partial_count >= 0),
  unknown_count integer NOT NULL DEFAULT 0 CHECK (unknown_count >= 0),
  status text NOT NULL DEFAULT 'in_progress' CHECK (status IN ('in_progress', 'completed', 'unknown', 'failed')),
  created_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz
);

CREATE TABLE IF NOT EXISTS public.discord_saved_message_dm_deliveries (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  batch_id uuid NOT NULL REFERENCES public.discord_saved_message_dm_batches(id) ON DELETE CASCADE,
  recipient_discord_id text NOT NULL,
  display_name text NOT NULL,
  status text NOT NULL CHECK (status IN ('in_progress', 'sent', 'failed', 'partial', 'unknown')),
  messages_sent integer NOT NULL DEFAULT 0 CHECK (messages_sent >= 0),
  error_code text,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (batch_id, recipient_discord_id)
);

CREATE INDEX IF NOT EXISTS discord_saved_message_dm_batches_actor_idx
  ON public.discord_saved_message_dm_batches (actor_discord_id, created_at DESC);
CREATE INDEX IF NOT EXISTS discord_saved_message_dm_deliveries_batch_idx
  ON public.discord_saved_message_dm_deliveries (batch_id, status);

ALTER TABLE public.discord_saved_message_dm_batches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.discord_saved_message_dm_deliveries ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.discord_saved_message_dm_batches FROM public, anon, authenticated;
REVOKE ALL ON public.discord_saved_message_dm_deliveries FROM public, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON public.discord_saved_message_dm_batches TO service_role;
GRANT SELECT, INSERT, UPDATE ON public.discord_saved_message_dm_deliveries TO service_role;
GRANT USAGE, SELECT ON SEQUENCE public.discord_saved_message_dm_deliveries_id_seq TO service_role;

COMMENT ON TABLE public.discord_saved_message_dm_batches IS
  'Idempotent server-side attempts for saved-message DM fan-outs; repeated request IDs are never resent.';
COMMENT ON TABLE public.discord_saved_message_dm_deliveries IS
  'Per-recipient saved-message DM outcomes. in_progress and unknown recipients must not be retried automatically.';

NOTIFY pgrst, 'reload schema';
