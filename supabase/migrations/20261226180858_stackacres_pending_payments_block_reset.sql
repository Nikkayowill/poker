-- Apply before the application update. Keep unpaid obligations through all farm resets.
create or replace function public.delete_stackacres_save(p_owner_profile_id uuid, p_slot_number smallint,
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
  -- This slot lock also guards record_stackacres_sale/payout. A preflight
  -- recovery request alone cannot protect against a concurrent receipt.
  if exists (select 1 from public.stackacres_sale_receipts where profile_id = farm and paid_at is null)
     or exists (select 1 from public.stackacres_payout_receipts where profile_id = farm and paid_at is null) then
    raise exception 'Farm payments are still waiting. Try again after they have been paid.'
      using errcode = 'P0001';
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


revoke all on function public.delete_stackacres_save(uuid, smallint, uuid, bigint) from public, anon, authenticated;
grant execute on function public.delete_stackacres_save(uuid, smallint, uuid, bigint) to service_role;
