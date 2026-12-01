alter table public.discord_announcement_forwards
  add column if not exists skip_auto_forward boolean not null default false;

comment on column public.discord_announcement_forwards.skip_auto_forward is
  'When true, this Discord source message was handled through an explicit website DM action and must not be forwarded again by the room poller.';

create table if not exists public.discord_saved_message_channel_sends (
  discord_message_id text primary key,
  saved_message_id uuid not null references public.discord_saved_messages(id) on delete cascade,
  channel_id text not null,
  actor_discord_id text not null,
  actor_name text not null,
  created_at timestamptz not null default now(),
  dm_handled_at timestamptz,
  dm_started_at timestamptz,
  dm_expected boolean not null default false
);

create index if not exists discord_saved_message_channel_sends_lookup_idx
  on public.discord_saved_message_channel_sends (saved_message_id, actor_discord_id, created_at desc)
  where dm_handled_at is null;

grant all on table public.discord_saved_message_channel_sends to service_role;

alter table public.discord_saved_message_channel_sends
  add column if not exists dm_started_at timestamptz;

alter table public.discord_saved_message_channel_sends
  add column if not exists dm_expected boolean not null default false;
