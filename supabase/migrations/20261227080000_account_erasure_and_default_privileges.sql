-- Account erasure failed for a player who had won a table someone else hosted, and left the profiles
-- behind their second and third farm slots. This fixes both and closes two ambient grants.

alter table public.cribbage_tables
  drop constraint cribbage_tables_winner_id_fkey,
  add constraint cribbage_tables_winner_id_fkey
    foreign key (winner_id) references public.profiles(id) on delete set null;

alter table public.sit_and_go_tables
  drop constraint sit_and_go_tables_winner_id_fkey,
  add constraint sit_and_go_tables_winner_id_fkey
    foreign key (winner_id) references public.profiles(id) on delete set null,
  drop constraint sit_and_go_tables_winner_matches_status,
  add constraint sit_and_go_tables_winner_matches_status check (status = 'completed' or winner_id is null);

alter table public.heads_up_tables
  drop constraint heads_up_tables_winner_id_fkey,
  add constraint heads_up_tables_winner_id_fkey
    foreign key (winner_id) references public.profiles(id) on delete set null,
  drop constraint heads_up_tables_invitee_id_fkey,
  add constraint heads_up_tables_invitee_id_fkey
    foreign key (invitee_id) references public.profiles(id) on delete set null,
  drop constraint heads_up_tables_winner_matches_status,
  add constraint heads_up_tables_winner_matches_status check (status = 'completed' or winner_id is null);

create or replace function public.prepare_account_erasure(p_user_id uuid)
returns text language plpgsql security invoker set search_path = '' as $$
declare
  target public.profiles%rowtype;
  avatar text;
  doomed uuid[];
  tokens uuid[];
  v_token uuid;
begin
  select pending_avatar into avatar from public.account_deletion_requests
    where user_id = p_user_id for update;
  if not found then raise exception 'No pending deletion request'; end if;
  select * into target from public.profiles where user_id = p_user_id for update;
  if not found then return avatar; end if;
  if exists (select 1 from public.stripe_subscriptions where profile_id = target.id
             and livemode and status not in ('canceled','incomplete_expired')) then
    raise exception 'Resolve recurring billing before deleting this account';
  end if;

  -- Deleting a host deletes the table and the other players' stakes with it. Deleting an invitee would
  -- open a reserved table to anyone.
  if exists (
    select 1 from public.cribbage_tables t where t.status in ('waiting','active') and (t.host_id = target.id
      or exists (select 1 from public.cribbage_table_players p where p.table_id = t.id and p.player_id = target.id))
    union all
    select 1 from public.sit_and_go_tables t where t.status in ('waiting','active') and (t.host_id = target.id
      or exists (select 1 from public.sit_and_go_table_players p where p.table_id = t.id and p.player_id = target.id))
    union all
    select 1 from public.heads_up_tables t where t.status in ('waiting','active') and (t.host_id = target.id
      or t.invitee_id = target.id
      or exists (select 1 from public.heads_up_table_players p where p.table_id = t.id and p.player_id = target.id))
  ) then
    raise exception 'Finish or cancel this player''s open staked tables before deleting this account';
  end if;

  -- Farm slots 2 and 3 are profiles of their own, linked only by a row that cascades away below.
  select array_agg(p.id), array_agg(p.session_token) into doomed, tokens
  from public.profiles p
  where p.id = target.id or p.id in (
    select s.farm_profile_id from public.stackacres_save_slots s where s.owner_profile_id = target.id
  );

  update public.stripe_subscriptions set profile_id = null where profile_id = any(doomed);
  update public.stackacres_purchases set profile_id = null where profile_id = any(doomed);
  update public.account_deletion_requests set pending_avatar = target.avatar_path where user_id = p_user_id;
  perform public.delete_profiles(doomed);

  -- A session row that an old poker table still points at can't go, so its name does.
  foreach v_token in array tokens loop
    begin
      delete from public.player_sessions where token = v_token;
    exception when foreign_key_violation then
      update public.player_sessions set display_name = 'Deleted player' where token = v_token;
    end;
  end loop;
  return target.avatar_path;
end;
$$;

-- 20260809044511 revoked this per schema, which cannot undo Postgres's global default of EXECUTE to
-- PUBLIC, so functions created since were callable by anyone. No RPC is meant for the browser.
alter default privileges for role postgres revoke execute on functions from public;
revoke execute on all functions in schema public from public, anon, authenticated;

-- Browsers listen on broadcast, not on this table, which listed every table's id to anyone.
revoke select on table public.game_signals from anon, authenticated;
