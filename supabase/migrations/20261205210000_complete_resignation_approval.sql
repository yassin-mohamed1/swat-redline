-- Complete the portal retirement and the approval in the same transaction.
create or replace function public.complete_resignation_approval(
  p_request_id uuid, p_claim timestamptz, p_actor_id text, p_actor_name text, p_remaining_roles text[]
) returns jsonb
language plpgsql security invoker set search_path = pg_catalog, public
as $function$
declare
  request public.resignation_requests%rowtype;
begin
  select * into strict request from public.resignation_requests
    where id = p_request_id and status = 'pending' and reviewed_at = p_claim
    for update;
  perform public.retire_staff_member(request.discord_user_id,
    'استقالة معتمدة: ' || left(request.reason, 850), p_actor_id, p_actor_name, p_remaining_roles);
  update public.resignation_requests
    set status = 'approved', reviewed_by_discord_id = p_actor_id, reviewed_by_name = p_actor_name,
        review_note = null, reviewed_at = now(), updated_at = now()
    where id = p_request_id returning * into request;
  return to_jsonb(request);
end;
$function$;
revoke all on function public.complete_resignation_approval(uuid,timestamptz,text,text,text[]) from public, anon, authenticated;
grant execute on function public.complete_resignation_approval(uuid,timestamptz,text,text,text[]) to service_role;
