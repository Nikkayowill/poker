-- Two things that were several steps each, now one transaction each: digging a bed and sowing a crop.
--
-- Sowing a crop was four separate steps: debit the seed, insert the unit, spend the bed's
-- enrichment, bump the revision. A failure after the debit ran a refund that swallowed its own
-- errors, so a failed refund lost a seed. This does all four in one transaction. A refused sow
-- (no seed, bed already taken, a cap trigger) rolls back whole, so nothing is spent and nothing
-- needs refunding.
--
-- Crops only: livestock pays Gold, which keeps its own ordering rules.
create or replace function public.sow_homestead_crop(
  p_profile_id uuid,
  p_stock text,
  p_unit jsonb,
  p_spend_enrichment_slot integer
)
returns table (unit_id uuid, revision bigint)
language plpgsql
security definer
set search_path = public
as $$
#variable_conflict use_column
declare
  r public.homestead_units;
  v_id uuid;
  v_rev bigint;
begin
  perform public.lock_homestead_revision(p_profile_id);

  -- A missing seed gets its own code (ST004). The unit trigger below also raises check_violation for
  -- a full pen or a wrong shape, and those must not read as "no seed".
  begin
    perform public.adjust_homestead_seed_stock(p_profile_id, p_stock, -1);
  exception when check_violation then
    raise exception 'No % seed on hand', p_stock using errcode = 'ST004';
  end;

  r := jsonb_populate_record(null::public.homestead_units, p_unit);

  insert into public.homestead_units (
    profile_id, stock, status, stake, yield_quantity, started_at, ready_at,
    last_fed_at, last_watered_at, grow_days, days_grown, settled_day, watered_day,
    permanent, version, housed_in, soil_slot
  ) values (
    p_profile_id, p_stock, 'working', r.stake, r.yield_quantity, r.started_at, r.ready_at,
    r.last_fed_at, r.last_watered_at, r.grow_days, r.days_grown, r.settled_day, r.watered_day,
    false, 1, r.housed_in, r.soil_slot
  )
  returning id into v_id;

  if p_spend_enrichment_slot is not null then
    update public.homestead_soil_tiles
       set enriched = false
     where profile_id = p_profile_id
       and tile_order = p_spend_enrichment_slot
       and enriched;
  end if;

  v_rev := public.bump_homestead_action_revision(p_profile_id);
  return query select v_id, v_rev;
end;
$$;

revoke all on function public.sow_homestead_crop(uuid, text, jsonb, integer) from public, anon, authenticated;
grant execute on function public.sow_homestead_crop(uuid, text, jsonb, integer) to service_role;

-- Digging a bed was the insert, then (on wild ground) the Crop Fields milestone, then the revision
-- bump, each its own call. This wraps the existing placement so the bed, the milestone and the bump
-- commit together. The bed is still refused by place_homestead_soil_tile (ST003 for one already
-- there), and a refused bed bumps nothing. `p_in_meadow` is decided by the server from the map, never
-- from the client.
create or replace function public.place_homestead_soil_tile_committed(
  p_profile_id uuid,
  p_tx integer,
  p_ty integer,
  p_tier text,
  p_in_meadow boolean,
  p_now timestamptz
)
returns table (tile jsonb, revision bigint)
language plpgsql
security definer
set search_path = public
as $$
declare
  t public.homestead_soil_tiles;
  v_rev bigint;
begin
  perform public.lock_homestead_revision(p_profile_id);

  t := public.place_homestead_soil_tile(p_profile_id, p_tx, p_ty, p_tier);

  -- Null: a concurrent insert won this exact bare cell. Nothing was placed, so nothing bumps.
  if t.tx is null then
    return query select null::jsonb, null::bigint;
    return;
  end if;

  if p_in_meadow then
    insert into public.homestead_crop_fields (profile_id, unlocked_at)
    values (p_profile_id, p_now)
    on conflict (profile_id) do nothing;
  end if;

  v_rev := public.bump_homestead_action_revision(p_profile_id);
  return query select to_jsonb(t), v_rev;
end;
$$;

revoke all on function public.place_homestead_soil_tile_committed(uuid, integer, integer, text, boolean, timestamptz) from public, anon, authenticated;
grant execute on function public.place_homestead_soil_tile_committed(uuid, integer, integer, text, boolean, timestamptz) to service_role;
