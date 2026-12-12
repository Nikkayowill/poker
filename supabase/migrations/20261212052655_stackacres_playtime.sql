-- Play time on the farm, for the StackAcres refund rule (14 days and under
-- 2 hours played, the same as Steam). The farm pings once a minute while it is
-- open and visible; each ping adds the seconds since the last one, so the
-- server does the counting and the browser only says it is still there.
--
-- A gap longer than p_max_gap_seconds means the farm was closed in between, so
-- that ping starts a new stretch and adds nothing.
alter table public.profiles
  add column if not exists homestead_play_seconds integer not null default 0,
  add column if not exists homestead_last_ping_at timestamptz;

create or replace function public.add_stackacres_playtime(
  p_session_token text,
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

revoke all on function public.add_stackacres_playtime(text, integer)
  from public, anon, authenticated;
grant execute on function public.add_stackacres_playtime(text, integer)
  to service_role;
