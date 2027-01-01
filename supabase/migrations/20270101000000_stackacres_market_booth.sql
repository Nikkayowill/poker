-- A booth is permanent for its save. Charge its materials exactly once.
create function public.build_homestead_market_booth(p_profile_id uuid, p_wood integer)
returns text
language plpgsql security definer set search_path = public
as $$
begin
  perform public.lock_homestead_revision(p_profile_id);
  if not exists (
    select 1 from public.homestead_secret_ledger
    where profile_id = p_profile_id and item_id = 'selling-license' and quantity > 0
  ) then
    return 'unlicensed';
  end if;
  if exists (
    select 1 from public.homestead_secret_ledger
    where profile_id = p_profile_id and item_id = 'market-booth' and quantity > 0
  ) then
    return 'built';
  end if;
  if public.take_homestead_goods(
    p_profile_id, jsonb_build_array(jsonb_build_object('item', 'wood', 'quantity', p_wood))
  ) is not null then
    return 'short';
  end if;
  insert into public.homestead_secret_ledger(profile_id, item_id, quantity)
    values (p_profile_id, 'market-booth', 1);
  return 'built';
end;
$$;

revoke all on function public.build_homestead_market_booth(uuid, integer) from public, anon, authenticated;
grant execute on function public.build_homestead_market_booth(uuid, integer) to service_role;
