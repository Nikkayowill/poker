-- Clearing land, landing a fish and feeding an animal were each several writes. A server that died between them
-- took the energy, bait, straw or feed and gave nothing for it, and an answer lost on the way back could hand out
-- a second fish. Each is one transaction here, keyed like a harvest, so a retry changes nothing and answers what
-- the first try did. A call that settles nothing keeps no key, so the caller may read again and reuse it.
-- Service-role only; no Gold lives here.

create or replace function public.swing_homestead_land(
  p_profile_id uuid,
  p_obstacle_id text,
  p_version bigint,
  p_next_hits integer,
  p_next_cleared_at timestamptz,
  p_item text,
  p_quantity integer,
  p_energy_version bigint,
  p_energy_level integer,
  p_energy_updated_at timestamptz,
  p_xp integer,
  p_key text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_energy_version bigint;
  v_revision bigint;
  v_result jsonb;
begin
  if p_energy_level < 0 or p_energy_level > 100 or p_xp < 0 or p_xp > 1000
     or p_quantity < 0 or p_quantity > 1000 or (p_quantity > 0 and p_item is null) then
    raise exception 'Invalid swing' using errcode = '22023';
  end if;

  perform public.lock_homestead_revision(p_profile_id);

  select k.result into v_result
  from public.homestead_credit_keys as k
  where k.profile_id = p_profile_id and k.key = p_key;
  if found then
    return v_result;
  end if;

  select e.version into v_energy_version
  from public.homestead_energy as e
  where e.profile_id = p_profile_id
  for update;
  if coalesce(v_energy_version, 0) <> p_energy_version then
    return jsonb_build_object('status', 'energy-stale');
  end if;

  update public.homestead_land_obstacles
     set hits_remaining = p_next_hits, cleared_at = p_next_cleared_at, version = version + 1
   where profile_id = p_profile_id and obstacle_id = p_obstacle_id and version = p_version;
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
  if p_quantity > 0 then
    perform public.adjust_homestead_processing_inventory(p_profile_id, p_item, p_quantity);
  end if;
  if p_xp >= 1 then
    perform public.add_homestead_skill_xp(p_profile_id, 'forestry', p_xp);
  end if;

  v_revision := public.bump_homestead_action_revision(p_profile_id);
  v_result := jsonb_build_object('status', 'landed', 'revision', v_revision);
  insert into public.homestead_credit_keys (profile_id, key, revision, result)
  values (p_profile_id, p_key, v_revision, v_result);
  delete from public.homestead_credit_keys
  where profile_id = p_profile_id and created_at < now() - interval '1 day';
  return v_result;
end;
$$;

-- `p_catch` is what the player is told about the fish. It is kept and answered again: the fish depends on Fishing
-- XP, which this moves, so working it out a second time could name a different one.
create or replace function public.land_homestead_fish(
  p_profile_id uuid,
  p_species text,
  p_bait text,
  p_catch jsonb,
  p_xp integer,
  p_key text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_revision bigint;
  v_result jsonb;
begin
  if p_species is null or p_xp < 0 or p_xp > 1000 then
    raise exception 'Invalid catch' using errcode = '22023';
  end if;

  perform public.lock_homestead_revision(p_profile_id);

  select k.result into v_result
  from public.homestead_credit_keys as k
  where k.profile_id = p_profile_id and k.key = p_key;
  if found then
    return v_result;
  end if;

  if p_bait is not null then
    perform 1
    from public.homestead_processing_inventory as i
    where i.profile_id = p_profile_id and i.item = p_bait and i.quantity >= 1
    for update;
    if not found then
      return jsonb_build_object('status', 'no-bait');
    end if;
    perform public.adjust_homestead_processing_inventory(p_profile_id, p_bait, -1);
  end if;
  perform public.adjust_homestead_processing_inventory(p_profile_id, p_species, 1);
  if p_xp >= 1 then
    perform public.add_homestead_skill_xp(p_profile_id, 'fishing', p_xp);
  end if;

  v_revision := public.bump_homestead_action_revision(p_profile_id);
  v_result := jsonb_build_object('status', 'landed', 'catch', p_catch, 'revision', v_revision);
  insert into public.homestead_credit_keys (profile_id, key, revision, result)
  values (p_profile_id, p_key, v_revision, v_result);
  delete from public.homestead_credit_keys
  where profile_id = p_profile_id and created_at < now() - interval '1 day';
  return v_result;
end;
$$;

-- `p_meals` lists the meals that would do, best first: {fed_at, feed_bonus, straw, take: [{source, quantity}]}, where
-- source is an item or 'feed'. The first one the stores can cover whole is eaten.
create or replace function public.feed_homestead_unit(
  p_profile_id uuid,
  p_unit_id uuid,
  p_version bigint,
  p_ready_at timestamptz,
  p_started_at timestamptz,
  p_meals jsonb,
  p_key text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_meal record;
  v_take record;
  v_straw integer;
  v_held integer;
  v_enough boolean;
  v_bedding boolean := false;
  v_revision bigint;
  v_result jsonb;
begin
  if jsonb_typeof(p_meals) is distinct from 'array' or jsonb_array_length(p_meals) not between 1 and 200 then
    raise exception 'Invalid meals' using errcode = '22023';
  end if;

  perform public.lock_homestead_revision(p_profile_id);

  select k.result into v_result
  from public.homestead_credit_keys as k
  where k.profile_id = p_profile_id and k.key = p_key;
  if found then
    return v_result;
  end if;

  perform 1
  from public.homestead_units as u
  where u.id = p_unit_id and u.profile_id = p_profile_id and u.version = p_version and u.status = 'working'
  for update;
  if not found then
    return jsonb_build_object('status', 'moved-on');
  end if;

  for v_meal in
    select m.value as meal, m.ordinality - 1 as at
    from jsonb_array_elements(p_meals) with ordinality as m(value, ordinality)
    order by m.ordinality
  loop
    v_straw := coalesce((v_meal.meal ->> 'straw')::integer, 0);
    if v_straw < 0 or jsonb_typeof(v_meal.meal -> 'take') is distinct from 'array'
       or jsonb_array_length(v_meal.meal -> 'take') = 0 or (v_meal.meal ->> 'fed_at') is null then
      raise exception 'Invalid meal' using errcode = '22023';
    end if;

    if v_straw > 0 then
      select i.quantity into v_held
      from public.homestead_processing_inventory as i
      where i.profile_id = p_profile_id and i.item = 'straw'
      for update;
      continue when coalesce(v_held, 0) < v_straw;
    end if;
    v_bedding := true;

    v_enough := true;
    for v_take in
      select t ->> 'source' as source, (t ->> 'quantity')::integer as quantity
      from jsonb_array_elements(v_meal.meal -> 'take') as t
      order by 1
    loop
      if v_take.source is null or v_take.source = 'straw' or v_take.quantity is null or v_take.quantity < 1 then
        raise exception 'Invalid serving' using errcode = '22023';
      end if;
      if v_take.source = 'feed' then
        select f.servings into v_held from public.homestead_feed as f where f.profile_id = p_profile_id for update;
      else
        select i.quantity into v_held
        from public.homestead_processing_inventory as i
        where i.profile_id = p_profile_id and i.item = v_take.source
        for update;
      end if;
      v_enough := v_enough and coalesce(v_held, 0) >= v_take.quantity;
    end loop;
    continue when not v_enough;

    if v_straw > 0 then
      perform public.adjust_homestead_processing_inventory(p_profile_id, 'straw', -v_straw);
    end if;
    for v_take in
      select t ->> 'source' as source, (t ->> 'quantity')::integer as quantity
      from jsonb_array_elements(v_meal.meal -> 'take') as t
    loop
      if v_take.source = 'feed' then
        perform public.adjust_homestead_feed(p_profile_id, -v_take.quantity);
      else
        perform public.adjust_homestead_processing_inventory(p_profile_id, v_take.source, -v_take.quantity);
      end if;
    end loop;

    update public.homestead_units
       set started_at = coalesce(p_started_at, started_at),
           last_fed_at = (v_meal.meal ->> 'fed_at')::timestamptz,
           ready_at = p_ready_at,
           feed_bonus = (v_meal.meal ->> 'feed_bonus')::integer,
           version = version + 1
     where id = p_unit_id;

    v_revision := public.bump_homestead_action_revision(p_profile_id);
    v_result := jsonb_build_object('status', 'fed', 'meal', v_meal.at, 'revision', v_revision);
    insert into public.homestead_credit_keys (profile_id, key, revision, result)
    values (p_profile_id, p_key, v_revision, v_result);
    delete from public.homestead_credit_keys
    where profile_id = p_profile_id and created_at < now() - interval '1 day';
    return v_result;
  end loop;

  return jsonb_build_object('status', case when v_bedding then 'no-feed' else 'no-bedding' end);
end;
$$;

revoke all on function public.swing_homestead_land(uuid, text, bigint, integer, timestamptz, text, integer, bigint, integer, timestamptz, integer, text) from public, anon, authenticated;
revoke all on function public.land_homestead_fish(uuid, text, text, jsonb, integer, text) from public, anon, authenticated;
revoke all on function public.feed_homestead_unit(uuid, uuid, bigint, timestamptz, timestamptz, jsonb, text) from public, anon, authenticated;
grant execute on function public.swing_homestead_land(uuid, text, bigint, integer, timestamptz, text, integer, bigint, integer, timestamptz, integer, text) to service_role;
grant execute on function public.land_homestead_fish(uuid, text, text, jsonb, integer, text) to service_role;
grant execute on function public.feed_homestead_unit(uuid, uuid, bigint, timestamptz, timestamptz, jsonb, text) to service_role;
