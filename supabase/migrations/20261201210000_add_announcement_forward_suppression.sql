alter table public.discord_announcement_forwards
  add column if not exists skip_auto_forward boolean not null default false;

comment on column public.discord_announcement_forwards.skip_auto_forward is
  'When true, this Discord source message was handled through an explicit website DM action and must not be forwarded again by the room poller.';
