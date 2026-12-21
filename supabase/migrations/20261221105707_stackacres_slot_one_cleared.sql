-- Slot 1 is the player's own profile, so deleting it can never null the farm id the way
-- slots 2 and 3 do, and the list kept showing a wiped farm as a real one. A delete of
-- slot 1 now sets farm_cleared. It ends when the player starts a farm again, because
-- activate_stackacres_save_slot stamps last_played_at.
alter table public.stackacres_save_slots
  add column farm_cleared boolean not null default false;

drop function public.list_stackacres_save_slots_v2(uuid);

create function public.list_stackacres_save_slots_v2(p_owner_profile_id uuid)
returns table (
  slot_number smallint,
  farm_profile_id uuid,
  farm_name varchar,
  last_played_at timestamptz,
  farm_revision bigint,
  farm_cleared boolean
)
language plpgsql
security definer
set search_path = public
as $$
#variable_conflict use_column
begin
  perform public.list_stackacres_save_slots(p_owner_profile_id);

  return query
  select s.slot_number, s.farm_profile_id, s.farm_name, s.last_played_at,
         coalesce(r.rev, 0)::bigint, s.farm_cleared
  from public.stackacres_save_slots as s
  left join public.homestead_action_revisions as r on r.profile_id = s.farm_profile_id
  where s.owner_profile_id = p_owner_profile_id
  order by s.slot_number;
end;
$$;

create or replace function public.reset_stackacres_save_slot_if_unchanged(
  p_owner_profile_id uuid,
  p_slot_number smallint,
  p_expected_farm_revision bigint
) returns table (ok boolean, farm_revision bigint, was_reset boolean)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_farm uuid;
  v_rev bigint;
  v_reset boolean;
begin
  if p_slot_number < 1 or p_slot_number > 3 then
    raise exception 'Invalid save slot' using errcode = '22023';
  end if;

  select s.farm_profile_id into v_farm
  from public.stackacres_save_slots as s
  where s.owner_profile_id = p_owner_profile_id and s.slot_number = p_slot_number
  for update;

  if not found or v_farm is null then
    return query select true, 0::bigint, false;
    return;
  end if;

  -- Lock the counter so an action finishing right now waits for this reset
  -- instead of slipping in between the check and the wipe. A farm that has
  -- never acted has no counter row, so the helper makes one first.
  perform public.lock_homestead_revision(v_farm);

  select r.rev into v_rev
  from public.homestead_action_revisions as r
  where r.profile_id = v_farm
  for update;
  v_rev := coalesce(v_rev, 0);

  if v_rev <> p_expected_farm_revision then
    return query select false, v_rev, false;
    return;
  end if;

  v_reset := public.reset_stackacres_save_slot(p_owner_profile_id, p_slot_number);

  if v_reset and p_slot_number = 1 then
    update public.stackacres_save_slots as s
    set farm_cleared = true
    where s.owner_profile_id = p_owner_profile_id and s.slot_number = 1;
  end if;

  return query select true, v_rev, v_reset;
end;
$$;

revoke all on function public.list_stackacres_save_slots_v2(uuid) from public, anon, authenticated;
revoke all on function public.reset_stackacres_save_slot_if_unchanged(uuid, smallint, bigint) from public, anon, authenticated;
grant execute on function public.list_stackacres_save_slots_v2(uuid) to service_role;
grant execute on function public.reset_stackacres_save_slot_if_unchanged(uuid, smallint, bigint) to service_role;
