-- Ray brings one of his own hens. Her first meal, the bird and the receipt
-- must land together, even on simultaneous taps with different intent keys.
create function public.welcome_rays_hen(
  p_profile_id uuid, p_unit_id uuid, p_now timestamptz, p_ready timestamptz,
  p_stake integer, p_yield integer, p_capacity integer
) returns text language plpgsql security invoker set search_path = ''
as $$
begin
  perform public.lock_homestead_revision(p_profile_id);
  if exists (select from public.homestead_secret_ledger where profile_id = p_profile_id and item_id = 'ray-hen' and quantity > 0) then
    return 'given';
  end if;
  if not exists (select from public.homestead_secret_ledger where profile_id = p_profile_id and item_id = 'ray-supper' and quantity > 0) then
    return 'ask';
  end if;
  -- Recheck the layout under the lock. Count distinct side neighbours, never corners.
  if not exists (
    select from public.empire_buildings c
    where c.profile_id = p_profile_id and c.kind = 'coop' and c.tx is not null and (
      select count(*) from (
        select tx, ty from public.homestead_fences where profile_id = p_profile_id and c.area = 'homestead'
        union
        select tx, ty from public.empire_buildings where profile_id = p_profile_id and area = c.area and kind = 'fence'
      ) f where (f.tx in (c.tx - 1, c.tx + c.w) and f.ty between c.ty and c.ty + c.h - 1)
             or (f.ty in (c.ty - 1, c.ty + c.h) and f.tx between c.tx and c.tx + c.w - 1)
    ) >= 4
  ) then return 'home'; end if;
  if (select count(*) from public.homestead_units where profile_id = p_profile_id and stock = 'hen') >= p_capacity then
    return 'full';
  end if;
  if public.take_homestead_goods(p_profile_id, '[{"item":"wheat","quantity":1}]'::jsonb) is not null then
    return 'short';
  end if;
  insert into public.homestead_units
    (profile_id, id, stock, status, stake, yield_quantity, started_at, ready_at, last_fed_at, permanent, version)
    values (p_profile_id, p_unit_id, 'hen', 'working', p_stake, p_yield, p_now, p_ready, p_now, true, 1);
  insert into public.homestead_secret_ledger (profile_id, item_id, quantity) values (p_profile_id, 'ray-hen', 1);
  return 'given';
end;
$$;

revoke all on function public.welcome_rays_hen(uuid, uuid, timestamptz, timestamptz, integer, integer, integer) from public, anon, authenticated;
grant execute on function public.welcome_rays_hen(uuid, uuid, timestamptz, timestamptz, integer, integer, integer) to service_role;
