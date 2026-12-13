-- profiles.session_token is a uuid, so the first version of this function
-- (text token) failed on the comparison. Nothing had called it yet. Replaces it.
drop function if exists public.add_stackacres_playtime(text, integer);

create or replace function public.add_stackacres_playtime(
  p_session_token uuid,
  p_max_gap_seconds integer default 150
) returns integer
language plpgsql
security invoker
set search_path = public
as $$
declare
  total integer;
begin
  update public.profiles
  set homestead_play_seconds = homestead_play_seconds + case
        when homestead_last_ping_at is not null
          and now() - homestead_last_ping_at <= make_interval(secs => p_max_gap_seconds)
        then floor(extract(epoch from now() - homestead_last_ping_at))::integer
        else 0
      end,
      homestead_last_ping_at = now()
  where session_token = p_session_token
    and homestead_access
  returning homestead_play_seconds into total;
  return total;
end;
$$;

revoke all on function public.add_stackacres_playtime(uuid, integer)
  from public, anon, authenticated;
grant execute on function public.add_stackacres_playtime(uuid, integer)
  to service_role;
