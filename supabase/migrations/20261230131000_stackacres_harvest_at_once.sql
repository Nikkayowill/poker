-- A harvest used to settle each unit and then shelve the crop in separate writes. A server that died between them
-- left the beds cleared and the crop nowhere. This does the whole harvest in one transaction: each unit is settled
-- under the same guards as before, and what the settled ones yield is shelved with them or not at all.
-- A retry under the same key changes nothing and answers what the first try did.
alter table public.homestead_credit_keys add column if not exists result jsonb;

comment on column public.homestead_credit_keys.result is
  'What a keyed harvest answered, so a retry answers the same. Null for a plain credit.';

create or replace function public.harvest_homestead_units(
  p_profile_id uuid,
  p_now timestamptz,
  p_units jsonb,
  p_key text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_unit jsonb;
  v_line jsonb;
  v_crop jsonb;
  v_id uuid;
  v_version bigint;
  v_livestock boolean;
  v_done uuid;
  v_item text;
  v_quantity integer;
  v_settled jsonb := '[]'::jsonb;
  v_revision bigint;
  v_result jsonb;
begin
  if p_units is null or jsonb_typeof(p_units) <> 'array' then
    raise exception 'Units must be a list' using errcode = '22023';
  end if;

  -- One at a time per farm, so two tries of the same harvest cannot both miss the key.
  perform public.lock_homestead_revision(p_profile_id);

  select k.result into v_result
  from public.homestead_credit_keys as k
  where k.profile_id = p_profile_id and k.key = p_key;
  if found then
    return v_result;
  end if;

  for v_unit in select * from jsonb_array_elements(p_units) loop
    v_id := (v_unit ->> 'id')::uuid;
    v_version := (v_unit ->> 'version')::bigint;
    v_livestock := coalesce((v_unit ->> 'livestock')::boolean, false);
    v_crop := v_unit -> 'crop';
    v_done := null;

    -- An animal's timer is checked here too, so a fast-forwarded clock settles nothing. A crop's ripeness is counted
    -- in the farm's own days, which the caller judged from the exact row version it names.
    if v_unit ->> 'mode' = 'restart' then
      update public.homestead_units as u
         set status = 'working',
             started_at = p_now,
             ready_at = (v_unit ->> 'ready_at')::timestamptz,
             last_watered_at = (v_unit ->> 'last_watered_at')::timestamptz,
             grow_days = case when jsonb_typeof(v_crop) = 'object' then (v_crop ->> 'grow_days')::integer else u.grow_days end,
             days_grown = case when jsonb_typeof(v_crop) = 'object' then (v_crop ->> 'days_grown')::integer else u.days_grown end,
             settled_day = case when jsonb_typeof(v_crop) = 'object' then (v_crop ->> 'settled_day')::integer else u.settled_day end,
             watered_day = case when jsonb_typeof(v_crop) = 'object' then (v_crop ->> 'watered_day')::integer else u.watered_day end,
             muck_fee = null,
             feed_bonus = 0,
             care_bonus = 0,
             version = u.version + 1
       where u.id = v_id and u.profile_id = p_profile_id and u.version = v_version and u.status = 'working'
         and case when v_livestock then u.ready_at <= p_now else u.ready_at is not null end
      returning u.id into v_done;
    elsif v_unit ->> 'mode' = 'remove' then
      delete from public.homestead_units as u
       where u.id = v_id and u.profile_id = p_profile_id and u.version = v_version and u.status = 'working'
         and case when v_livestock then u.ready_at <= p_now else u.ready_at is not null end
      returning u.id into v_done;
    elsif v_unit ->> 'mode' = 'muck' then
      update public.homestead_units as u
         set status = 'mucked',
             muck_fee = (v_unit ->> 'muck_fee')::integer,
             version = u.version + 1
       where u.id = v_id and u.profile_id = p_profile_id and u.version = v_version and u.status = 'working'
         and case when v_livestock then u.ready_at <= p_now else u.ready_at is not null end
      returning u.id into v_done;
    else
      raise exception 'Unknown harvest mode' using errcode = '22023';
    end if;

    -- A lost race did not happen here: whoever won it was credited instead.
    continue when v_done is null;
    v_settled := v_settled || to_jsonb(v_done::text);

    for v_line in select * from jsonb_array_elements(coalesce(v_unit -> 'credits', '[]'::jsonb)) loop
      v_item := v_line ->> 'item';
      v_quantity := (v_line ->> 'quantity')::integer;
      if v_item is null or v_quantity is null or v_quantity <= 0 or v_quantity > 10000 then
        raise exception 'Invalid harvest credit' using errcode = '22023';
      end if;
      perform public.adjust_homestead_processing_inventory(p_profile_id, v_item, v_quantity);
    end loop;

    if v_unit ->> 'enrich_slot' is not null then
      update public.homestead_soil_tiles
         set enriched = true
       where profile_id = p_profile_id and tile_order = (v_unit ->> 'enrich_slot')::integer and enriched = false;
    end if;
  end loop;

  v_revision := public.bump_homestead_action_revision(p_profile_id);
  v_result := jsonb_build_object('settled', v_settled, 'revision', v_revision);
  insert into public.homestead_credit_keys (profile_id, key, revision, result)
  values (p_profile_id, p_key, v_revision, v_result);
  delete from public.homestead_credit_keys
  where profile_id = p_profile_id and created_at < now() - interval '1 day';
  return v_result;
end;
$$;

revoke all on function public.harvest_homestead_units(uuid, timestamptz, jsonb, text) from public, anon, authenticated;
grant execute on function public.harvest_homestead_units(uuid, timestamptz, jsonb, text) to service_role;
