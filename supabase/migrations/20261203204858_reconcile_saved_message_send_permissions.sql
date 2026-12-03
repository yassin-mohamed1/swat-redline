-- Keep the internal delivery-tracking tables private to the server-side role.
-- The notification worker accesses these tables through Supabase's REST API.
alter table public.discord_saved_message_channel_sends
  enable row level security;

revoke all on table public.discord_saved_message_channel_sends
  from public, anon, authenticated;
grant select, insert, update, delete on table public.discord_saved_message_channel_sends
  to service_role;

alter table public.discord_announcement_forwards
  enable row level security;

revoke all on table public.discord_announcement_forwards
  from public, anon, authenticated;
grant select, insert, update, delete on table public.discord_announcement_forwards
  to service_role;

-- These tables were created outside the recorded migration history. Refresh
-- PostgREST's cache so the production Data API sees their current definitions.
notify pgrst, 'reload schema';
