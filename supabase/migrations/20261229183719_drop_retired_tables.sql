-- Tables left behind by features that are gone: the Vat and Cellar, wheat plots, the Lucky Poker Dice, the travelers'
-- quest, boxed soil, the first farm's plots, and cash-table sessions. No code reads or writes them, and all seven were
-- empty in production on 29 December 2026. This stops if any of them holds a row.
--
-- Apply after the code that stopped selecting standing_recipe and kitchen_since is live.

do $$
declare
  t text;
  held boolean;
begin
  foreach t in array array[
    'homestead_vat_manifests',
    'homestead_wheat_plots',
    'homestead_museum_donations',
    'homestead_story',
    'homestead_soil_stock',
    'homestead_plots',
    'cash_game_sessions'
  ] loop
    execute format('select exists (select 1 from public.%I)', t) into held;
    if held then
      raise exception '% is not empty', t;
    end if;
  end loop;
  if exists (select 1 from public.homestead_machines where standing_recipe is not null or kitchen_since is not null) then
    raise exception 'A machine still has a standing recipe';
  end if;
end $$;

-- The live functions that named those tables, unchanged apart from the lines that did.

create or replace function public.stackacres_read_batch(p_profile_id uuid, p_day date)
returns jsonb
language sql
stable
security definer
set search_path to 'public'
as $function$
  select jsonb_build_object(
    'units', coalesce(
      (select jsonb_agg(t order by t.created_at) from public.homestead_units t where t.profile_id = p_profile_id),
      '[]'::jsonb
    ),
    'feed', (select to_jsonb(t) from public.homestead_feed t where t.profile_id = p_profile_id),
    'water', (select to_jsonb(t) from public.homestead_water t where t.profile_id = p_profile_id),
    'capacity', coalesce(
      (select jsonb_agg(t) from public.homestead_capacity t where t.profile_id = p_profile_id),
      '[]'::jsonb
    ),
    'sectors', coalesce(
      (select jsonb_agg(t) from public.homestead_sectors t where t.profile_id = p_profile_id),
      '[]'::jsonb
    ),
    'upkeep', (
      select to_jsonb(t) from public.homestead_upkeep t
      where t.profile_id = p_profile_id and t.day = p_day
    ),
    'tool', (select to_jsonb(t) from public.homestead_tool t where t.profile_id = p_profile_id),
    'machines', coalesce(
      (select jsonb_agg(t order by t.created_at) from public.homestead_machines t where t.profile_id = p_profile_id),
      '[]'::jsonb
    ),
    'inventory', coalesce(
      (select jsonb_agg(t) from public.homestead_processing_inventory t where t.profile_id = p_profile_id),
      '[]'::jsonb
    ),
    'contract', (
      select to_jsonb(t) from public.homestead_contracts t
      where t.profile_id = p_profile_id and t.status = 'open'
    ),
    'influence', (select to_jsonb(t) from public.homestead_town_influence t where t.profile_id = p_profile_id),
    'secret_ledger', coalesce(
      (select jsonb_agg(t) from public.homestead_secret_ledger t where t.profile_id = p_profile_id),
      '[]'::jsonb
    ),
    'greenhouse', (select to_jsonb(t) from public.homestead_greenhouse t where t.profile_id = p_profile_id),
    'crop_fields', (select to_jsonb(t) from public.homestead_crop_fields t where t.profile_id = p_profile_id),
    'soil_tiles', coalesce(
      (select jsonb_agg(t) from public.homestead_soil_tiles t where t.profile_id = p_profile_id),
      '[]'::jsonb
    ),
    'seed_stock', coalesce(
      (select jsonb_agg(t) from public.homestead_seed_stock t where t.profile_id = p_profile_id),
      '[]'::jsonb
    ),
    'friendship', coalesce(
      (select jsonb_agg(t) from public.homestead_friendship t where t.profile_id = p_profile_id),
      '[]'::jsonb
    ),
    'cutters', coalesce(
      (select jsonb_agg(t) from public.homestead_cutter t where t.profile_id = p_profile_id),
      '[]'::jsonb
    ),
    'energy', (select to_jsonb(t) from public.homestead_energy t where t.profile_id = p_profile_id),
    'clock', (select to_jsonb(t) from public.homestead_clock t where t.profile_id = p_profile_id),
    'wood_nodes', coalesce(
      (select jsonb_agg(t) from public.homestead_wood_nodes t where t.profile_id = p_profile_id),
      '[]'::jsonb
    ),
    'land_obstacles', coalesce(
      (select jsonb_agg(t) from public.homestead_land_obstacles t where t.profile_id = p_profile_id),
      '[]'::jsonb
    ),
    'forage_nodes', coalesce(
      (select jsonb_agg(t) from public.homestead_forage_nodes t where t.profile_id = p_profile_id),
      '[]'::jsonb
    ),
    'axe', (select to_jsonb(t) from public.homestead_axe t where t.profile_id = p_profile_id),
    'fences', coalesce(
      (select jsonb_agg(t) from public.homestead_fences t where t.profile_id = p_profile_id),
      '[]'::jsonb
    ),
    -- The guard dogs on this player's Homestead (lib/stackacres/guard-dog.ts).
    -- Carried forward from 20261001195736_stackacres_guard_dogs.sql, which
    -- added this key; this body replaces that one, so it has to keep it.
    'guard_dogs', coalesce(
      (select jsonb_agg(t order by t.created_at) from public.homestead_guard_dogs t where t.profile_id = p_profile_id),
      '[]'::jsonb
    ),
    -- The buildings this player owns on the Far Field.
    'empire_buildings', coalesce(
      (select jsonb_agg(t order by t.created_at) from public.empire_buildings t where t.profile_id = p_profile_id),
      '[]'::jsonb
    ),
    -- The city grocery, one row, where owning it is open. Always read here regardless
    -- of the groceryOwnershipEnabled() app flag -- one small per-profile row costs
    -- nothing extra riding along with everything else, and the app decides whether to
    -- look at it.
    'grocery', (select to_jsonb(t) from public.empire_grocery t where t.profile_id = p_profile_id),
    -- The wild acres this player owns (lib/stackacres/acres.ts).
    'acres', coalesce(
      (select jsonb_agg(t order by t.acre_id) from public.homestead_acres t where t.profile_id = p_profile_id),
      '[]'::jsonb
    ),
    -- Today's Farm Board, and this week's. Absent until the player's first
    -- read of that period draws one; view() treats a missing row as "not
    -- drawn yet" and claims it.
    'farm_board_daily', (
      select to_jsonb(t) from public.homestead_farm_board t
      where t.profile_id = p_profile_id and t.period_kind = 'daily' and t.period_start = p_day
    ),
    'farm_board_weekly', (
      select to_jsonb(t) from public.homestead_farm_board t
      where t.profile_id = p_profile_id
        and t.period_kind = 'weekly'
        and t.period_start = p_day - (extract(isodow from p_day)::integer - 1)
    )
  );
$function$;

create or replace function public.record_stackacres_payout(p_farm uuid, p_generation uuid, p_kind text,
  p_source jsonb, p_gross integer, p_day date, p_fee integer)
returns jsonb language plpgsql security definer set search_path = public
as $$
declare
  receipt public.stackacres_payout_receipts;
  contract public.homestead_contracts;
  upkeep integer := 0;
  wanted integer;
  found_units integer;
  expected bigint := (p_source ->> 'version')::bigint;
begin
  -- Same lock order as a farm reset: the save slot, then the farm's revision.
  perform 1 from public.stackacres_save_slots
    where farm_profile_id = p_farm and generation = p_generation and not farm_cleared
    for share;
  if not found then return jsonb_build_object('kind', 'stale'); end if;
  perform public.lock_homestead_revision(p_farm);
  perform 1 from public.homestead_action_revisions where profile_id = p_farm for update;

  case p_source ->> 'type'
  when 'lounge' then
    update public.homestead_lounge t
       set (stock, till_takings, till_since, till_opened_at, collected, version, updated_at) =
           (select r.stock, r.till_takings, r.till_since, r.till_opened_at, r.collected, r.version, now()
              from jsonb_populate_record(t, p_source -> 'row') r)
     where t.profile_id = p_farm and t.version = expected;
    if not found then return jsonb_build_object('kind', 'moved'); end if;
  when 'grocery' then
    update public.empire_grocery t
       set (staff, layout, stock, till_takings, till_wages, till_since, till_opened_at, collected, loan_owed, version, updated_at) =
           (select r.staff, r.layout, r.stock, r.till_takings, r.till_wages, r.till_since, r.till_opened_at,
                   r.collected, r.loan_owed, r.version, now()
              from jsonb_populate_record(t, p_source -> 'row') r)
     where t.profile_id = p_farm and t.version = expected;
    if not found then return jsonb_build_object('kind', 'moved'); end if;
  when 'restaurant' then
    update public.homestead_restaurant t
       set (seed, layout, staff, menu, fridge, shift, till_takings, till_wages, till_opened_at, collected, version, updated_at) =
           (select r.seed, r.layout, r.staff, r.menu, r.fridge, r.shift, r.till_takings, r.till_wages,
                   r.till_opened_at, r.collected, r.version, now()
              from jsonb_populate_record(t, p_source -> 'row') r)
     where t.profile_id = p_farm and t.version = expected;
    if not found then return jsonb_build_object('kind', 'moved'); end if;
  when 'bakery' then
    update public.homestead_bakery t
       set (seed, layout, staff, menu, fridge, shift, till_takings, till_wages, till_opened_at, collected, version, updated_at) =
           (select r.seed, r.layout, r.staff, r.menu, r.fridge, r.shift, r.till_takings, r.till_wages,
                   r.till_opened_at, r.collected, r.version, now()
              from jsonb_populate_record(t, p_source -> 'row') r)
     where t.profile_id = p_farm and t.version = expected;
    if not found then return jsonb_build_object('kind', 'moved'); end if;
  when 'livestock' then
    -- The whole load or none of it, so the Gold on the receipt always matches what left.
    wanted := jsonb_array_length(p_source -> 'units');
    perform 1 from public.homestead_units u
      join jsonb_to_recordset(p_source -> 'units') as w(id uuid, version bigint)
        on u.id = w.id and u.version = w.version
     where u.profile_id = p_farm and u.status = 'working' and u.ready_at <= (p_source ->> 'now')::timestamptz
     for update of u;
    get diagnostics found_units = row_count;
    if wanted = 0 or found_units <> wanted then return jsonb_build_object('kind', 'moved'); end if;
    delete from public.homestead_units
     where profile_id = p_farm
       and id in (select w.id from jsonb_to_recordset(p_source -> 'units') as w(id uuid));
  when 'contract' then
    select * into contract from public.homestead_contracts
     where profile_id = p_farm and id = (p_source ->> 'id')::uuid and status = 'open' for update;
    if not found then return jsonb_build_object('kind', 'moved'); end if;
    update public.homestead_processing_inventory
       set quantity = quantity - contract.quantity, updated_at = now()
     where profile_id = p_farm and item = contract.item and quantity >= contract.quantity;
    if not found then return jsonb_build_object('kind', 'short'); end if;
    update public.homestead_contracts set status = 'fulfilled', resolved_at = now() where id = contract.id;
    if contract.influence_reward > 0 then
      perform public.adjust_homestead_influence(p_farm, contract.influence_reward);
    end if;
  when 'bus' then
    update public.homestead_supply_bus
       set status = p_source ->> 'status', paid = p_gross, version = version + 1, updated_at = now()
     where profile_id = p_farm and cycle = (p_source ->> 'cycle')::integer and version = expected
       and status = 'open';
    if not found then return jsonb_build_object('kind', 'moved'); end if;
    if (p_source ->> 'influence')::integer > 0 then
      perform public.adjust_homestead_influence(p_farm, (p_source ->> 'influence')::integer);
    end if;
  when 'board' then
    update public.homestead_farm_board
       set board = p_source -> 'board', version = version + 1, updated_at = now()
     where profile_id = p_farm and period_kind = p_source ->> 'period_kind'
       and period_start = (p_source ->> 'period_start')::date and version = expected;
    if not found then return jsonb_build_object('kind', 'moved'); end if;
    -- A line already in the grants ledger was claimed before receipts, so it is not owed again.
    insert into public.homestead_farm_board_grants
      (idempotency_key, profile_id, code, period_start, gold_amount, influence_amount)
    values (
      'farm_board:' || (p_source ->> 'code') || ':' || p_farm::text || ':' || (p_source ->> 'period_start'),
      p_farm, p_source ->> 'code', (p_source ->> 'period_start')::date, p_gross, (p_source ->> 'influence')::integer
    )
    on conflict (idempotency_key) do nothing;
    if not found then return jsonb_build_object('kind', 'moved'); end if;
    if (p_source ->> 'influence')::integer > 0 then
      perform public.adjust_homestead_influence(p_farm, (p_source ->> 'influence')::integer);
    end if;
  else
    raise exception 'Unknown payout source' using errcode = '22023';
  end case;

  if p_fee > 0 and p_gross > 0 then
    upkeep := public.take_homestead_upkeep(p_farm, p_day, p_fee, p_gross);
  end if;
  insert into public.stackacres_payout_receipts (profile_id, kind, gross, net)
  values (p_farm, p_kind, p_gross, p_gross - upkeep)
  returning * into receipt;
  update public.homestead_action_revisions set rev = rev + 1 where profile_id = p_farm;
  return jsonb_build_object('kind', 'recorded', 'receipt', to_jsonb(receipt));
end;
$$;

create or replace function public.rotate_session_token(p_user_id uuid)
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
  update public.sit_and_go_table_players set token = v_new where token = v_old;
  update public.heads_up_table_players set token = v_new::text where token = v_old::text;
  update public.profiles set session_token = v_new where user_id = p_user_id;

  delete from public.player_sessions where token = v_old;
  return v_new;
end;
$$;

drop table public.homestead_vat_manifests;
drop table public.homestead_wheat_plots;
drop table public.homestead_museum_donations;
drop table public.homestead_story;
drop table public.homestead_soil_stock;
drop table public.homestead_plots;
drop table public.cash_game_sessions;
drop function public.homestead_wheat_plots_enforce_cap();
drop function public.homestead_plots_enforce_stock_shape();

alter table public.homestead_machines drop column standing_recipe, drop column kitchen_since;
