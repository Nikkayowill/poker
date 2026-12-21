-- Tells open screens that a farm moved. Every completed action bumps the farm's revision
-- (homestead_action_revisions); this publishes that number on `stackacres:<farm profile id>` and
-- nothing else. Same contract as the poker table's `table:<gameId>` (lib/game/table-channel.ts):
-- an invalidation ping, not a state feed. The receiver refetches its own view from the API, which is
-- the only place the farm is read for its owner.
--
-- The channel is public for the same reason the table's is: a guest has no Supabase JWT, so a private
-- channel would lock out the default player. The name carries a profile UUID and the payload is a
-- counter, so guessing a UUID reveals only how many actions that farm has taken.
create or replace function public.broadcast_stackacres_revision()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform realtime.send(
    jsonb_build_object('v', 1, 'revision', new.rev),
    'STACKACRES_FARM_CHANGED',
    'stackacres:' || new.profile_id::text,
    false
  );
  return null;
end;
$$;

revoke all on function public.broadcast_stackacres_revision() from public, anon, authenticated;

drop trigger if exists homestead_action_revisions_broadcast on public.homestead_action_revisions;
create trigger homestead_action_revisions_broadcast
  after insert or update of rev on public.homestead_action_revisions
  for each row execute function public.broadcast_stackacres_revision();
