create table public.homestead_city_homes (
  profile_id uuid not null references public.profiles(id) on delete cascade,
  home text not null check (home in ('manager','gus','mabel','priya','hank','tomas','lena')),
  purchased_at timestamptz not null default now(),
  primary key (profile_id, home)
);
alter table public.homestead_city_homes enable row level security;
revoke all on public.homestead_city_homes from public, anon, authenticated;
grant select, insert on public.homestead_city_homes to service_role;

-- Serialize on the same wallet row used by spend_gold_by_profile. A failed insert rolls back the debit.
create function public.buy_homestead_city_home(p_profile_id uuid, p_home text, p_price integer)
returns text language plpgsql security invoker set search_path = '' as $$
begin
  perform 1 from public.profiles where id = p_profile_id for update;
  if not exists (select 1 from public.homestead_revival
      where profile_id = p_profile_id and institution = 'shelter' and stage >= 1) then
    return 'locked';
  end if;
  if exists (select 1 from public.homestead_city_homes where profile_id = p_profile_id and home = p_home) then
    return 'owned';
  end if;
  if not exists (select 1 from public.spend_gold_by_profile(p_profile_id, p_price) where success) then
    return 'funds';
  end if;
  insert into public.homestead_city_homes(profile_id, home) values (p_profile_id, p_home);
  return 'bought';
end;
$$;
revoke all on function public.buy_homestead_city_home(uuid,text,integer) from public, anon, authenticated;
grant execute on function public.buy_homestead_city_home(uuid,text,integer) to service_role;
