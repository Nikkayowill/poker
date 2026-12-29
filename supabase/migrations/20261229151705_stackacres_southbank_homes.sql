-- Keep existing rental rows, permissions and purchase ledger unchanged.
alter table public.homestead_city_homes
  drop constraint homestead_city_homes_home_check,
  add constraint homestead_city_homes_home_check check (home in (
    'manager','gus','mabel','priya','hank','tomas','lena',
    'iris','felix','sam','olive','rhea','vince','winnie','tilly','hugo','ned'
  ));
