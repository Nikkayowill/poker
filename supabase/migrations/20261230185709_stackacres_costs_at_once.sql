-- Starting a machine, picking a bush, watering, stocking a shop and taking a shot each took what they cost in one
-- write and gave what it bought in another. A server that died between them kept the cost and gave nothing. Each is
-- one transaction here, keyed like a harvest: a retry changes nothing and answers what the first try did, and a
-- call that settles nothing keeps no key. Service-role only; no Gold lives here.

-- Every function below opens with this: one at a time per farm, and the answer already given under this key, if any.
create function public.homestead_kept_answer(p_profile_id uuid, p_key text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_result jsonb;
begin
  perform public.lock_homestead_revision(p_profile_id);
  select k.result into v_result
  from public.homestead_credit_keys as k
  where k.profile_id = p_profile_id and k.key = p_key;
  return v_result;
end;
$$;

-- And closes with this once it has settled something. Answers `p_result` with the new revision in it.
create function public.keep_homestead_answer(p_profile_id uuid, p_key text, p_result jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_revision bigint := public.bump_homestead_action_revision(p_profile_id);
  v_result jsonb := p_result || jsonb_build_object('revision', v_revision);
begin
  insert into public.homestead_credit_keys (profile_id, key, revision, result)
  values (p_profile_id, p_key, v_revision, v_result);
  delete from public.homestead_credit_keys
  where profile_id = p_profile_id and created_at < now() - interval '1 day';
  return v_result;
end;
$$;

-- Takes all of [{item, quantity}] or none of it. Null when taken, or the first item there is too little of.
create function public.take_homestead_goods(p_profile_id uuid, p_goods jsonb)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_line record;
  v_held integer;
begin
  if jsonb_typeof(p_goods) is distinct from 'array' then
    raise exception 'Invalid goods' using errcode = '22023';
  end if;
  for v_line in
    select g ->> 'item' as item, min((g ->> 'quantity')::integer) as least_asked, sum((g ->> 'quantity')::integer)::integer as quantity
    from jsonb_array_elements(p_goods) as g
    group by 1 order by 1
  loop
    if v_line.item is null or v_line.least_asked is null or v_line.least_asked < 1 then
      raise exception 'Invalid goods' using errcode = '22023';
    end if;
    select i.quantity into v_held
    from public.homestead_processing_inventory as i
    where i.profile_id = p_profile_id and i.item = v_line.item
    for update;
    if coalesce(v_held, 0) < v_line.quantity then
      return v_line.item;
    end if;
  end loop;
  perform public.adjust_homestead_processing_inventory(p_profile_id, g ->> 'item', -(g ->> 'quantity')::integer)
  from jsonb_array_elements(p_goods) as g;
  return null;
end;
$$;

create function public.start_homestead_machine(
  p_profile_id uuid,
  p_machine_id uuid,
  p_version bigint,
  p_started_at timestamptz,
  p_ready_at timestamptz,
  p_recipe_id text,
  p_units integer,
  p_inputs jsonb,
  p_key text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_result jsonb := public.homestead_kept_answer(p_profile_id, p_key);
begin
  if v_result is not null then
    return v_result;
  end if;
  if p_recipe_id is null or p_units is null or p_units < 1 or p_units > 10000 or p_ready_at < p_started_at then
    raise exception 'Invalid machine run' using errcode = '22023';
  end if;

  perform 1
  from public.homestead_machines as m
  where m.id = p_machine_id and m.profile_id = p_profile_id and m.version = p_version and m.status = 'idle'
  for update;
  if not found then
    return jsonb_build_object('status', 'lost');
  end if;
  if public.take_homestead_goods(p_profile_id, p_inputs) is not null then
    return jsonb_build_object('status', 'short');
  end if;

  update public.homestead_machines
     set status = 'working', started_at = p_started_at, ready_at = p_ready_at, recipe_id = p_recipe_id,
         units_processing = p_units, version = version + 1
   where id = p_machine_id;
  return public.keep_homestead_answer(p_profile_id, p_key, jsonb_build_object('status', 'started'));
end;
$$;

create function public.pick_homestead_forage(
  p_profile_id uuid,
  p_node_id text,
  p_version bigint,
  p_picks integer,
  p_picked_at timestamptz,
  p_energy_version bigint,
  p_energy_level integer,
  p_energy_updated_at timestamptz,
  p_key text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_result jsonb := public.homestead_kept_answer(p_profile_id, p_key);
  v_energy_version bigint;
begin
  if v_result is not null then
    return v_result;
  end if;
  if p_energy_level is null or p_energy_level < 0 or p_energy_level > 100 then
    raise exception 'Invalid pick' using errcode = '22023';
  end if;

  select e.version into v_energy_version
  from public.homestead_energy as e
  where e.profile_id = p_profile_id
  for update;
  if coalesce(v_energy_version, 0) <> p_energy_version then
    return jsonb_build_object('status', 'energy-stale');
  end if;

  update public.homestead_forage_nodes
     set picks = p_picks, picked_at = p_picked_at, version = version + 1
   where profile_id = p_profile_id and node_id = p_node_id and version = p_version;
  if not found then
    return jsonb_build_object('status', 'stale');
  end if;
  if v_energy_version is null then
    insert into public.homestead_energy (profile_id, level, updated_at, version)
    values (p_profile_id, p_energy_level, p_energy_updated_at, 1);
  else
    update public.homestead_energy
       set level = p_energy_level, updated_at = p_energy_updated_at, version = v_energy_version + 1
     where profile_id = p_profile_id;
  end if;
  return public.keep_homestead_answer(p_profile_id, p_key, jsonb_build_object('status', 'landed'));
end;
$$;

-- Waters the beds that are still as they were read, in the order given, until the can is empty. Each bed is one of
-- {id, version, grow_days, days_grown, settled_day, watered_day, care_bonus}. `p_xp` is Farming XP for each.
create function public.water_homestead_units(
  p_profile_id uuid,
  p_capacity integer,
  p_now timestamptz,
  p_units jsonb,
  p_xp integer,
  p_key text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_result jsonb := public.homestead_kept_answer(p_profile_id, p_key);
  v_level integer;
  v_unit record;
  v_watered jsonb := '[]'::jsonb;
  v_count integer := 0;
begin
  if v_result is not null then
    return v_result;
  end if;
  if jsonb_typeof(p_units) is distinct from 'array' or jsonb_array_length(p_units) not between 1 and 2000
     or p_capacity is null or p_capacity < 1 or p_xp is null or p_xp < 0 or p_xp > 100 then
    raise exception 'Invalid watering' using errcode = '22023';
  end if;

  -- No row is a full can.
  select w.level into v_level from public.homestead_water as w where w.profile_id = p_profile_id for update;
  v_level := least(p_capacity, coalesce(v_level, p_capacity));
  if v_level < 1 then
    return jsonb_build_object('status', 'empty');
  end if;

  for v_unit in
    select u.*
    from jsonb_array_elements(p_units) with ordinality as e(value, at)
    cross join lateral jsonb_to_record(e.value) as u(
      id uuid, version bigint, grow_days integer, days_grown integer, settled_day integer, watered_day integer, care_bonus integer)
    order by e.at
  loop
    exit when v_count >= v_level;
    update public.homestead_units
       set last_watered_at = p_now, grow_days = v_unit.grow_days, days_grown = v_unit.days_grown,
           settled_day = v_unit.settled_day, watered_day = v_unit.watered_day, care_bonus = v_unit.care_bonus,
           version = version + 1
     where id = v_unit.id and profile_id = p_profile_id and version = v_unit.version and status = 'working';
    if found then
      v_count := v_count + 1;
      v_watered := v_watered || to_jsonb(v_unit.id);
    end if;
  end loop;
  if v_count = 0 then
    return jsonb_build_object('status', 'moved-on');
  end if;

  perform public.adjust_homestead_water(p_profile_id, -v_count, p_capacity);
  if p_xp >= 1 then
    perform public.add_homestead_skill_xp(p_profile_id, 'farming', p_xp * v_count);
  end if;
  return public.keep_homestead_answer(p_profile_id, p_key, jsonb_build_object('status', 'watered', 'watered', v_watered));
end;
$$;

-- Moves goods from the pack into a shop: the goods, and the shop's row with them on its shelf. The same columns as
-- `record_stackacres_payout` writes for each shop.
create function public.stock_homestead_venue(
  p_profile_id uuid,
  p_venue text,
  p_version bigint,
  p_row jsonb,
  p_goods jsonb,
  p_key text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_result jsonb := public.homestead_kept_answer(p_profile_id, p_key);
  v_held bigint;
begin
  if v_result is not null then
    return v_result;
  end if;
  if jsonb_typeof(p_row) is distinct from 'object' or (p_row ->> 'version')::bigint is distinct from p_version + 1 then
    raise exception 'Invalid shop' using errcode = '22023';
  end if;

  case p_venue
  when 'lounge' then
    select t.version into v_held from public.homestead_lounge t where t.profile_id = p_profile_id for update;
  when 'grocery' then
    select t.version into v_held from public.empire_grocery t where t.profile_id = p_profile_id for update;
  when 'restaurant' then
    select t.version into v_held from public.homestead_restaurant t where t.profile_id = p_profile_id for update;
  when 'bakery' then
    select t.version into v_held from public.homestead_bakery t where t.profile_id = p_profile_id for update;
  else
    raise exception 'Invalid shop' using errcode = '22023';
  end case;
  if v_held is distinct from p_version then
    return jsonb_build_object('status', 'moved');
  end if;
  if public.take_homestead_goods(p_profile_id, p_goods) is not null then
    return jsonb_build_object('status', 'short');
  end if;

  case p_venue
  when 'lounge' then
    update public.homestead_lounge t
       set (stock, till_takings, till_since, till_opened_at, collected, version, updated_at) =
           (select r.stock, r.till_takings, r.till_since, r.till_opened_at, r.collected, r.version, now()
              from jsonb_populate_record(t, p_row) r)
     where t.profile_id = p_profile_id;
  when 'grocery' then
    update public.empire_grocery t
       set (staff, layout, stock, till_takings, till_wages, till_since, till_opened_at, collected, loan_owed, version, updated_at) =
           (select r.staff, r.layout, r.stock, r.till_takings, r.till_wages, r.till_since, r.till_opened_at,
                   r.collected, r.loan_owed, r.version, now()
              from jsonb_populate_record(t, p_row) r)
     where t.profile_id = p_profile_id;
  when 'restaurant' then
    update public.homestead_restaurant t
       set (seed, layout, staff, menu, fridge, shift, till_takings, till_wages, till_opened_at, collected, version, updated_at) =
           (select r.seed, r.layout, r.staff, r.menu, r.fridge, r.shift, r.till_takings, r.till_wages,
                   r.till_opened_at, r.collected, r.version, now()
              from jsonb_populate_record(t, p_row) r)
     where t.profile_id = p_profile_id;
  when 'bakery' then
    update public.homestead_bakery t
       set (seed, layout, staff, menu, fridge, shift, till_takings, till_wages, till_opened_at, collected, version, updated_at) =
           (select r.seed, r.layout, r.staff, r.menu, r.fridge, r.shift, r.till_takings, r.till_wages,
                   r.till_opened_at, r.collected, r.version, now()
              from jsonb_populate_record(t, p_row) r)
     where t.profile_id = p_profile_id;
  end case;
  return public.keep_homestead_answer(p_profile_id, p_key, jsonb_build_object('status', 'stocked'));
end;
$$;

-- Closes the open trail, with what the shot cost and brought home. `p_tag` asks for a Hunting Tag; without one to
-- take, the trail still closes and nothing is brought home. `tag` in the answer says whether one was taken.
create function public.settle_homestead_hunt(
  p_profile_id uuid,
  p_version bigint,
  p_quiet_until timestamptz,
  p_tag boolean,
  p_goods jsonb,
  p_xp integer,
  p_key text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_result jsonb := public.homestead_kept_answer(p_profile_id, p_key);
  v_tag boolean := false;
  v_line record;
begin
  if v_result is not null then
    return v_result;
  end if;
  if jsonb_typeof(p_goods) is distinct from 'array' or p_tag is null or p_xp is null or p_xp < 0 or p_xp > 1000 then
    raise exception 'Invalid shot' using errcode = '22023';
  end if;

  update public.homestead_hunt
     set attempt = null, quiet_until = p_quiet_until, version = version + 1, updated_at = now()
   where profile_id = p_profile_id and version = p_version and attempt is not null;
  if not found then
    return jsonb_build_object('status', 'moved');
  end if;

  if p_tag then
    v_tag := public.take_homestead_goods(p_profile_id, '[{"item":"hunting_tag","quantity":1}]') is null;
  end if;
  if v_tag or not p_tag then
    for v_line in select g ->> 'item' as item, (g ->> 'quantity')::integer as quantity from jsonb_array_elements(p_goods) as g loop
      if v_line.item is null or v_line.quantity is null or v_line.quantity < 1 or v_line.quantity > 1000 then
        raise exception 'Invalid shot' using errcode = '22023';
      end if;
      perform public.adjust_homestead_processing_inventory(p_profile_id, v_line.item, v_line.quantity);
    end loop;
    if p_xp >= 1 then
      perform public.add_homestead_skill_xp(p_profile_id, 'hunting', p_xp);
    end if;
  end if;
  return public.keep_homestead_answer(p_profile_id, p_key, jsonb_build_object('status', 'settled', 'tag', v_tag));
end;
$$;

revoke all on function public.homestead_kept_answer(uuid, text) from public, anon, authenticated;
revoke all on function public.keep_homestead_answer(uuid, text, jsonb) from public, anon, authenticated;
revoke all on function public.take_homestead_goods(uuid, jsonb) from public, anon, authenticated;
revoke all on function public.start_homestead_machine(uuid, uuid, bigint, timestamptz, timestamptz, text, integer, jsonb, text) from public, anon, authenticated;
revoke all on function public.pick_homestead_forage(uuid, text, bigint, integer, timestamptz, bigint, integer, timestamptz, text) from public, anon, authenticated;
revoke all on function public.water_homestead_units(uuid, integer, timestamptz, jsonb, integer, text) from public, anon, authenticated;
revoke all on function public.stock_homestead_venue(uuid, text, bigint, jsonb, jsonb, text) from public, anon, authenticated;
revoke all on function public.settle_homestead_hunt(uuid, bigint, timestamptz, boolean, jsonb, integer, text) from public, anon, authenticated;
grant execute on function public.start_homestead_machine(uuid, uuid, bigint, timestamptz, timestamptz, text, integer, jsonb, text) to service_role;
grant execute on function public.pick_homestead_forage(uuid, text, bigint, integer, timestamptz, bigint, integer, timestamptz, text) to service_role;
grant execute on function public.water_homestead_units(uuid, integer, timestamptz, jsonb, integer, text) to service_role;
grant execute on function public.stock_homestead_venue(uuid, text, bigint, jsonb, jsonb, text) to service_role;
grant execute on function public.settle_homestead_hunt(uuid, bigint, timestamptz, boolean, jsonb, integer, text) to service_role;
