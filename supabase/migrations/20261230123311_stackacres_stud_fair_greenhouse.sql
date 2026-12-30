-- A visiting stud, farm fair ribbons, and the Greenhouse's six-bed cap put back in the database.
--
-- ADDITIVE. One new table, two new functions, and two existing functions replaced with the same signature. The app
-- runs without it: the stud and the fair say they are not open yet, and the Greenhouse cap is then only the
-- service's own check, as it is today.
--
-- NO GOLD MOVES IN HERE. The service debits the stud's fee first and refunds it if the pairing does not land.

create table public.homestead_fair_ribbons (
  profile_id uuid not null references public.profiles(id) on delete cascade,
  season bigint not null,
  stock text not null check (stock in ('hen', 'pig', 'cattle')),
  unit_id uuid not null,
  name text not null check (char_length(name) between 1 and 40),
  place smallint not null check (place between 1 and 4),
  score integer not null check (score >= 0),
  created_at timestamptz not null default now(),
  -- One entry of each kind a farm season.
  primary key (profile_id, season, stock)
);

comment on table public.homestead_fair_ribbons is
  'StackAcres: how each farm fair entry placed. Service-role only.';

alter table public.homestead_fair_ribbons enable row level security;
revoke all on public.homestead_fair_ribbons from public, anon, authenticated;
grant select, insert, update, delete on public.homestead_fair_ribbons to service_role;

-- False when this kind has already been entered this season, and nothing was written.
create function public.enter_homestead_fair(
  p_profile_id uuid, p_season bigint, p_stock text, p_unit_id uuid, p_name text, p_place integer, p_score integer)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.homestead_fair_ribbons (profile_id, season, stock, unit_id, name, place, score)
  values (p_profile_id, p_season, p_stock, p_unit_id, p_name, p_place, p_score)
  on conflict (profile_id, season, stock) do nothing;
  return found;
end;
$$;

-- One animal has young by a visiting sire. He has no page and no place in the pen: only his id is kept, as the young
-- one's other parent. False means the animal is no longer free, and nothing was written.
create function public.pair_homestead_stud(
  p_profile_id uuid, p_carrier uuid, p_stud uuid, p_carry_days integer, p_year bigint)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_days integer;
begin
  if p_carrier = p_stud or p_carry_days <= 0
     or exists (select 1 from public.homestead_herd_book where unit_id = p_stud) then
    return false;
  end if;
  select c.days into v_days from public.homestead_herd_clock c where c.profile_id = p_profile_id;
  update public.homestead_herd_book b
  set bred_year = p_year, expecting_with = p_stud, due_on = v_days + p_carry_days
  where b.unit_id = p_carrier
    and b.profile_id = p_profile_id
    and b.left_on is null
    and b.expecting_with is null
    and b.bred_year is distinct from p_year
    and exists (select 1 from public.homestead_units u where u.id = p_carrier and u.profile_id = p_profile_id);
  return found;
end;
$$;

revoke all on function public.enter_homestead_fair(uuid, bigint, text, uuid, text, integer, integer) from public, anon, authenticated;
revoke all on function public.pair_homestead_stud(uuid, uuid, uuid, integer, bigint) from public, anon, authenticated;
grant execute on function public.enter_homestead_fair(uuid, bigint, text, uuid, text, integer, integer) to service_role;
grant execute on function public.pair_homestead_stud(uuid, uuid, uuid, integer, bigint) to service_role;

-- The book's one read, now with the ribbons and every coat the farm has had (`gone` stops at 24).
create or replace function public.read_homestead_herd(p_profile_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'days', coalesce((select c.days from public.homestead_herd_clock c where c.profile_id = p_profile_id), 0),
    'last_day', (select c.last_day from public.homestead_herd_clock c where c.profile_id = p_profile_id),
    'animals', coalesce((
      select jsonb_agg(to_jsonb(b) order by b.created_at, b.unit_id)
      from public.homestead_herd_book b
      where b.profile_id = p_profile_id and b.left_on is null
    ), '[]'::jsonb),
    'gone', coalesce((
      select jsonb_agg(to_jsonb(g) order by g.left_on desc, g.created_at desc)
      from (
        select * from public.homestead_herd_book b
        where b.profile_id = p_profile_id and b.left_on is not null and b.stock in ('hen', 'pig', 'cattle')
        order by b.left_on desc, b.created_at desc
        limit 24
      ) g
    ), '[]'::jsonb),
    'ribbons', coalesce((
      select jsonb_agg(to_jsonb(r) order by r.season desc, r.stock)
      from (
        select * from public.homestead_fair_ribbons f
        where f.profile_id = p_profile_id
        order by f.season desc, f.stock
        limit 24
      ) r
    ), '[]'::jsonb),
    'coats', coalesce((
      select jsonb_agg(to_jsonb(h) order by h.stock, h.coat)
      from (
        select distinct b.stock, b.coat from public.homestead_herd_book b
        where b.profile_id = p_profile_id and b.stock in ('hen', 'pig', 'cattle')
      ) h
    ), '[]'::jsonb)
  );
$$;

create or replace function public.homestead_units_enforce_stock_shape()
returns trigger
language plpgsql
set search_path to 'public'
as $function$
declare
  yield_ceiling integer;
  occupied_count integer;
  v_extra_slots integer;
  v_barn_slots integer;
  cap integer;
begin
  yield_ceiling := case new.stock
    when 'sprout' then 3
    when 'cash_crop' then 5
    when 'hen' then 4
    when 'pig' then 6
    when 'cattle' then 8
    when 'hog' then 6
    when 'steer' then 13
    else null
  end;

  if yield_ceiling is not null and new.yield_quantity > yield_ceiling then
    raise exception
      'StackAcres yield % exceeds the ceiling of % for %',
      new.yield_quantity, yield_ceiling, new.stock
      using errcode = 'check_violation';
  end if;

  -- The Greenhouse's six beds. Dropped from this function by a later rewrite, which left only the service's
  -- check before the insert, so sows racing each other could all pass it.
  -- Keep in step with GREENHOUSE_SLOT_CAP in lib/stackacres/greenhouse.ts.
  if new.housed_in = 'greenhouse' then
    perform pg_advisory_xact_lock(hashtext(new.profile_id::text));
    if (select count(*) from public.homestead_units
        where profile_id = new.profile_id and housed_in = 'greenhouse') >= 6 then
      raise exception 'StackAcres Greenhouse full: 6 slots already occupied'
        using errcode = 'check_violation';
    end if;
  end if;

  if new.stock not in ('hen', 'pig', 'cattle', 'hog', 'steer') then
    return new;
  end if;

  perform pg_advisory_xact_lock(hashtext(new.profile_id::text));

  select coalesce(max(extra_slots), 0) into v_extra_slots
  from public.homestead_capacity
  where profile_id = new.profile_id and stock = new.stock;

  select case when exists (
    select 1 from public.homestead_machines
    where profile_id = new.profile_id and kind = 'barn'
  ) then 2 else 0 end into v_barn_slots;

  cap := 3 + v_extra_slots + v_barn_slots;

  select count(*) into occupied_count
  from public.homestead_units
  where profile_id = new.profile_id
    and stock = new.stock;

  if occupied_count >= cap then
    raise exception
      'StackAcres cap reached: % of % % already occupied', occupied_count, cap, new.stock
      using errcode = 'check_violation';
  end if;

  return new;
end;
$function$;

revoke execute on function public.homestead_units_enforce_stock_shape() from public, anon, authenticated;
