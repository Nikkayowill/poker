-- Each home earns from its purchase instant. Preserve partial hours across settlements.
alter table public.homestead_city_homes add column paid_hours integer not null default 0 check (paid_hours >= 0);
grant update (paid_hours) on public.homestead_city_homes to service_role;
grant select (owner_profile_id, farm_profile_id) on public.stackacres_save_slots to service_role;

-- Serialize on the same wallet row used by spend_gold_by_profile. A failed insert rolls back the debit.
create or replace function public.buy_homestead_city_home(p_profile_id uuid, p_home text, p_price integer)
returns text language plpgsql security invoker set search_path = '' as $$
declare
  wallet uuid;
begin
  select coalesce((select owner_profile_id from public.stackacres_save_slots
    where farm_profile_id = p_profile_id), p_profile_id) into wallet;
  perform 1 from public.profiles where id = wallet for update;
  if not exists (select 1 from public.homestead_revival
      where profile_id = p_profile_id and institution = 'shelter' and stage >= 1) then
    return 'locked';
  end if;
  if exists (select 1 from public.homestead_city_homes where profile_id = p_profile_id and home = p_home) then
    return 'owned';
  end if;
  if not exists (select 1 from public.spend_gold_by_profile(wallet, p_price) where success) then
    return 'funds';
  end if;
  insert into public.homestead_city_homes(profile_id, home) values (p_profile_id, p_home);
  return 'bought';
end;
$$;
revoke all on function public.buy_homestead_city_home(uuid,text,integer) from public, anon, authenticated;
grant execute on function public.buy_homestead_city_home(uuid,text,integer) to service_role;

-- Lock the wallet before reading the payment cursors, in the same order as a purchase.
create function public.settle_homestead_rent(p_profile_id uuid, p_hourly integer)
returns integer language plpgsql security invoker set search_path = '' as $$
declare
  wallet uuid;
  rental record;
  hours_due integer;
  total integer := 0;
begin
  select coalesce((select owner_profile_id from public.stackacres_save_slots
    where farm_profile_id = p_profile_id), p_profile_id) into wallet;
  perform 1 from public.profiles where id = wallet for update;
  for rental in select home, purchased_at, paid_hours from public.homestead_city_homes
      where profile_id = p_profile_id for update loop
    hours_due := floor(extract(epoch from (now() - rental.purchased_at)) / 3600)::integer - rental.paid_hours;
    if hours_due > 0 then
      update public.homestead_city_homes set paid_hours = paid_hours + hours_due
        where profile_id = p_profile_id and home = rental.home;
      total := total + hours_due * p_hourly;
    end if;
  end loop;
  if total > 0 then
    if not exists (select 1 from public.credit_gold_by_profile(wallet, total) where success) then
      raise exception 'Could not deposit rent';
    end if;
  end if;
  return total;
end;
$$;
revoke all on function public.settle_homestead_rent(uuid,integer) from public, anon, authenticated;
grant execute on function public.settle_homestead_rent(uuid,integer) to service_role;
