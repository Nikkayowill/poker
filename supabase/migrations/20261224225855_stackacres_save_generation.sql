-- Each slot has its own incarnation. Slot 1 keeps the account's profile UUID
-- even after deletion, so neither that UUID nor the revision identifies a save.
alter table public.stackacres_save_slots
  add column generation uuid not null default gen_random_uuid();

-- The previous activation function only stamped last_played_at. Preserve
-- existing playable saves on upgrade. Future pings cannot change this flag.
update public.stackacres_save_slots set farm_cleared = false
where farm_cleared and last_played_at is not null;

grant select (owner_profile_id, slot_number, farm_profile_id, generation, farm_cleared),
      update (last_played_at) on public.stackacres_save_slots to service_role;

create function public.list_stackacres_save_slots_v3(p_owner_profile_id uuid)
returns table (slot_number smallint, farm_profile_id uuid, farm_name varchar,
  last_played_at timestamptz, farm_revision bigint, farm_cleared boolean, generation uuid)
language plpgsql security definer set search_path = ''
as $$
begin
  perform public.list_stackacres_save_slots(p_owner_profile_id);
  return query
    select s.slot_number, s.farm_profile_id, s.farm_name, s.last_played_at,
           coalesce(r.rev, 0)::bigint, s.farm_cleared, s.generation
    from public.stackacres_save_slots s
    left join public.homestead_action_revisions r on r.profile_id = s.farm_profile_id
    where s.owner_profile_id = p_owner_profile_id order by s.slot_number;
end;
$$;

-- Keep the old profile creation and cleanup routines internal. A service
-- caller must hold the slot lock and match the generation before either runs.
revoke execute on function public.activate_stackacres_save_slot(uuid, smallint, text),
  public.reset_stackacres_save_slot(uuid, smallint),
  public.reset_stackacres_save_slot_if_unchanged(uuid, smallint, bigint) from service_role;

create function public.open_stackacres_save(p_owner_profile_id uuid, p_slot_number smallint,
  p_generation uuid, p_farm_name text)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare
  empty_slot boolean;
  farm uuid;
begin
  select s.farm_cleared or s.farm_profile_id is null into empty_slot
  from public.stackacres_save_slots s
  where s.owner_profile_id = p_owner_profile_id and s.slot_number = p_slot_number
    and s.generation = p_generation for update;
  if not found or empty_slot <> (nullif(btrim(p_farm_name), '') is not null) then
    return null;
  end if;
  farm := public.activate_stackacres_save_slot(p_owner_profile_id, p_slot_number, p_farm_name);
  if empty_slot then
    update public.stackacres_save_slots set farm_cleared = false
    where owner_profile_id = p_owner_profile_id and slot_number = p_slot_number;
  end if;
  return farm;
end;
$$;

create function public.delete_stackacres_save(p_owner_profile_id uuid, p_slot_number smallint,
  p_generation uuid, p_expected_farm_revision bigint)
returns table (ok boolean, farm_revision bigint, was_reset boolean)
language plpgsql security definer set search_path = ''
as $$
declare
  result record;
  farm uuid;
begin
  select s.farm_profile_id into farm from public.stackacres_save_slots s
  where s.owner_profile_id = p_owner_profile_id and s.slot_number = p_slot_number
    and s.generation = p_generation and not s.farm_cleared and s.farm_profile_id is not null
  for update;
  if not found or p_expected_farm_revision is null then
    return query select false, 0::bigint, false;
    return;
  end if;
  -- A claim holds a shared slot lock through its insert. A reset either sees
  -- that claim or wins first and invalidates the caller's generation.
  if exists (select 1 from public.homestead_action_keys
      where profile_id = farm and not done and created_at > now() - interval '10 minutes') then
    return query select false, p_expected_farm_revision, false;
    return;
  end if;
  select * into result from public.reset_stackacres_save_slot_if_unchanged(
    p_owner_profile_id, p_slot_number, p_expected_farm_revision);
  if result.was_reset then
    -- Secondary farm profiles cascade on deletion. Slot 1 survives, and
    -- these two tables fall outside the original reset's prefix filter.
    if p_slot_number = 1 then
      delete from public.empire_buildings where profile_id = p_owner_profile_id;
      delete from public.empire_grocery where profile_id = p_owner_profile_id;
    end if;
    update public.stackacres_save_slots set generation = gen_random_uuid()
    where owner_profile_id = p_owner_profile_id and slot_number = p_slot_number;
  end if;
  return query select result.ok, result.farm_revision, result.was_reset;
end;
$$;

revoke all on function public.list_stackacres_save_slots_v3(uuid),
  public.open_stackacres_save(uuid, smallint, uuid, text),
  public.delete_stackacres_save(uuid, smallint, uuid, bigint) from public, anon, authenticated;
grant execute on function public.list_stackacres_save_slots_v3(uuid),
  public.open_stackacres_save(uuid, smallint, uuid, text),
  public.delete_stackacres_save(uuid, smallint, uuid, bigint) to service_role;

-- Use the existing intent lifetime for abandoned requests. Only a successful
-- insert may run an action, even when a sweep races an expired key.
create function public.claim_stackacres_save_action(p_farm uuid, p_generation uuid, p_key text, p_action text)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  prior record;
begin
  perform 1 from public.stackacres_save_slots
    where farm_profile_id = p_farm and generation = p_generation and not farm_cleared
    for share;
  if not found then return jsonb_build_object('kind', 'stale'); end if;
  insert into public.homestead_action_keys as k (profile_id, key, action)
    values (p_farm, p_key, p_action)
    on conflict (profile_id, key) do update
      set action = excluded.action, created_at = now(), done = false, result = null
      where k.created_at <= now() - interval '10 minutes';
  if found then return jsonb_build_object('kind', 'fresh'); end if;
  select done, result into prior from public.homestead_action_keys
    where profile_id = p_farm and key = p_key;
  if prior.done then return jsonb_build_object('kind', 'replay', 'result', prior.result); end if;
  return jsonb_build_object('kind', 'in-flight');
end;
$$;
revoke all on function public.claim_stackacres_save_action(uuid, uuid, text, text) from public, anon, authenticated;
grant execute on function public.claim_stackacres_save_action(uuid, uuid, text, text) to service_role;
