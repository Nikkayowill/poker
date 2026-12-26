-- Loading the supply bus took goods from the barn and then wrote the bus in a second call, so a failed
-- write lost them. Both now happen in one transaction.
-- Adds a function only, so apply it before deploying the code.

create function public.load_stackacres_supply_bus(p_farm uuid, p_generation uuid, p_cycle integer,
  p_item text, p_quantity integer, p_expected_version integer)
returns text language plpgsql security definer set search_path = public
as $$
declare
  bus public.homestead_supply_bus;
begin
  if p_quantity is null or p_quantity <= 0 then
    raise exception 'Invalid load' using errcode = '22023';
  end if;

  -- Same lock order as a payout and a farm reset: the save slot, then the farm's revision.
  perform 1 from public.stackacres_save_slots
    where farm_profile_id = p_farm and generation = p_generation and not farm_cleared
    for share;
  if not found then return 'stale'; end if;
  perform public.lock_homestead_revision(p_farm);

  select * into bus from public.homestead_supply_bus
   where profile_id = p_farm and cycle = p_cycle and version = p_expected_version and status = 'open'
   for update;
  if not found then return 'moved'; end if;

  update public.homestead_processing_inventory
     set quantity = quantity - p_quantity, updated_at = now()
   where profile_id = p_farm and item = p_item and quantity >= p_quantity;
  if not found then return 'short'; end if;

  update public.homestead_supply_bus
     set loaded = bus.loaded || jsonb_build_object(p_item, coalesce((bus.loaded ->> p_item)::integer, 0) + p_quantity),
         version = version + 1, updated_at = now()
   where profile_id = p_farm and cycle = p_cycle;
  update public.homestead_action_revisions set rev = rev + 1 where profile_id = p_farm;
  return 'loaded';
end;
$$;
revoke all on function public.load_stackacres_supply_bus(uuid, uuid, integer, text, integer, integer)
  from public, anon, authenticated;
grant execute on function public.load_stackacres_supply_bus(uuid, uuid, integer, text, integer, integer)
  to service_role;
