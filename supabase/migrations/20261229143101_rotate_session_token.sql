-- A player's session token never changed, so a copied cookie kept working after its owner reset their password.
-- This gives the player a new token and carries their open tables over to it. The old one then opens nothing.
create function public.rotate_session_token(p_user_id uuid)
returns uuid language plpgsql security invoker set search_path = '' as $$
declare
  v_old uuid;
  v_new uuid := gen_random_uuid();
  v_game uuid;
begin
  select session_token into v_old from public.profiles where user_id = p_user_id for update;
  if not found then return null; end if;

  -- Holds off anyone sitting down with the old token until this is done. Their seat then points at a session that is
  -- gone and is refused, instead of landing at a table this function has already passed.
  perform 1 from public.player_sessions where token = v_old for update;

  insert into public.player_sessions (token, display_name, created_at, last_seen_at)
  select v_new, s.display_name, s.created_at, s.last_seen_at from public.player_sessions as s where s.token = v_old;

  -- The saved table names its players by token. Raising the version makes a move already in flight lose the race
  -- instead of writing the old token back.
  for v_game in
    select g.id from public.games as g
    where g.status <> 'archived'
      and (g.owner_token = v_old
        or exists (select 1 from public.game_seats as s where s.game_id = g.id and s.owner_token = v_old))
    order by g.id
  loop
    update public.game_state_private
    set state = jsonb_set(replace(state::text, v_old::text, v_new::text)::jsonb, '{version}', to_jsonb(version + 1)),
        version = version + 1
    where game_id = v_game;

    update public.game_signals as sig
    set version = p.version, updated_at = now()
    from public.game_state_private as p
    where sig.game_id = v_game and p.game_id = v_game;
  end loop;

  update public.games set owner_token = v_new where owner_token = v_old;
  update public.game_seats set owner_token = v_new where owner_token = v_old;
  update public.cash_game_sessions set session_token = v_new where session_token = v_old;
  update public.sit_and_go_table_players set token = v_new where token = v_old;
  update public.heads_up_table_players set token = v_new::text where token = v_old::text;
  update public.profiles set session_token = v_new where user_id = p_user_id;

  delete from public.player_sessions where token = v_old;
  return v_new;
end;
$$;

-- Saves a new table in one step. The app used to write each row on its own, so a failure halfway left a table that
-- held chips and whose buy-in had also been refunded.
create function public.create_stored_game(p_state jsonb)
returns void language plpgsql security invoker set search_path = '' as $$
declare
  v_id uuid := (p_state ->> 'id')::uuid;
  v_seat jsonb;
begin
  -- Profiles before sessions, the order rotate_session_token takes them in, or the two could deadlock.
  perform 1 from public.profiles as p
  where p.session_token in (select (seat ->> 'ownerToken')::uuid from jsonb_array_elements(p_state -> 'seats') as seat)
  order by p.id for key share;

  -- A player whose session changed since they paid must not have the seat given to whoever holds the old one.
  for v_seat in select value from jsonb_array_elements(p_state -> 'seats') loop
    if v_seat ->> 'profileId' is not null and not exists (
      select 1 from public.profiles
      where id = (v_seat ->> 'profileId')::uuid and session_token = (v_seat ->> 'ownerToken')::uuid
    ) then
      raise exception 'Your session changed' using errcode = '40001';
    end if;
  end loop;

  update public.player_sessions set last_seen_at = now() where token = (p_state ->> 'hostToken')::uuid;

  insert into public.games (id, owner_token, status, is_private, room_code, small_blind, big_blind, current_hand_number)
  values (v_id, (p_state ->> 'hostToken')::uuid, (p_state ->> 'status')::public.game_status,
    (p_state ->> 'isPrivate')::boolean, p_state ->> 'roomCode', (p_state ->> 'smallBlind')::integer,
    (p_state ->> 'bigBlind')::integer, (p_state ->> 'handNumber')::integer);

  insert into public.game_state_private (game_id, version, state)
  values (v_id, (p_state ->> 'version')::bigint, p_state);

  insert into public.game_seats (id, game_id, profile_id, owner_token, personality, seat_number, display_name, initials,
    avatar_preset, avatar_url, accent, is_bot, stack, status)
  select (seat ->> 'id')::uuid, v_id,
    (select p.id from public.profiles as p where p.session_token = (seat ->> 'ownerToken')::uuid),
    (seat ->> 'ownerToken')::uuid, seat ->> 'personality', (seat ->> 'position')::smallint, seat ->> 'name',
    seat ->> 'initials', (seat ->> 'avatarPreset')::public.avatar_preset, seat ->> 'avatarUrl', seat ->> 'accent',
    not (seat ->> 'isHuman')::boolean, (seat ->> 'stack')::integer, (seat ->> 'status')::public.seat_status
  from jsonb_array_elements(p_state -> 'seats') as seat;

  insert into public.game_signals (game_id, version) values (v_id, (p_state ->> 'version')::bigint);
end;
$$;

revoke execute on function public.create_stored_game(jsonb) from public, anon, authenticated;
grant execute on function public.create_stored_game(jsonb) to service_role;

revoke execute on function public.rotate_session_token(uuid) from public, anon, authenticated;
grant execute on function public.rotate_session_token(uuid) to service_role;

-- Nothing in the browser reads these tables. Only the missing row policies were keeping them private.
revoke select on table
  public.game_leaderboard_stats, public.player_stats, public.profile_badges,
  public.season_results, public.season_stats, public.seasons
from anon, authenticated;
