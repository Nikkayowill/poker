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

  -- Fails, and undoes all of the above, if the old token was given a seat meanwhile. The caller tries again.
  delete from public.player_sessions where token = v_old;
  return v_new;
end;
$$;

revoke execute on function public.rotate_session_token(uuid) from public, anon, authenticated;
grant execute on function public.rotate_session_token(uuid) to service_role;

-- Nothing in the browser reads these tables. Only the missing row policies were keeping them private.
revoke select on table
  public.game_leaderboard_stats, public.player_stats, public.profile_badges,
  public.season_results, public.season_stats, public.seasons
from anon, authenticated;
