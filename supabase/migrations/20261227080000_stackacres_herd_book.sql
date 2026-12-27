-- The herd book: names, ages, breeding and bloodlines (lib/stackacres/bloodlines.ts).
--
-- ADDITIVE. Two new tables and five functions. Nothing that exists changes, so
-- farms open as they did, and the app runs with or without this applied: until
-- it is, nobody can be named or paired and animals simply do not age.
--
-- Apply before the application update if it can be. The order is not critical.
--
-- NO GOLD MOVES IN HERE. The service debits a pairing first and refunds it if
-- `pair_homestead_animals` answers false, the same order every other purchase keeps.

-- One row per farm: the days its player has been there for. Every age is
-- counted from this, never from the farm's clock, so a herd does not grow old
-- while nobody is home.
create table public.homestead_herd_clock (
  profile_id uuid primary key references public.profiles(id) on delete cascade,
  days integer not null default 0 check (days >= 0),
  last_day bigint not null
);

-- One row per animal. No foreign key to homestead_units on purpose: the row
-- outlives the animal, because its young still name it as a parent and the
-- player can still look it up.
create table public.homestead_herd_book (
  unit_id uuid primary key,
  profile_id uuid not null references public.profiles(id) on delete cascade,
  stock text not null check (stock in ('hen', 'pig', 'cattle', 'hog', 'steer')),
  name text check (name is null or char_length(name) between 1 and 16),
  born_on integer not null,
  giving smallint not null default 0 check (giving between 0 and 5),
  hardy smallint not null default 0 check (hardy between 0 and 5),
  gentle smallint not null default 0 check (gentle between 0 and 5),
  coat text not null default 'pp' check (coat ~ '^[prsh]{2}$'),
  parent_a uuid,
  parent_b uuid,
  generation integer not null default 1 check (generation > 0),
  expecting_with uuid,
  due_on integer,
  bred_year bigint,
  young integer not null default 0 check (young >= 0),
  left_on integer,
  created_at timestamptz not null default now(),
  check ((expecting_with is null) = (due_on is null)),
  check ((parent_a is null) = (parent_b is null))
);

create index homestead_herd_book_profile_idx on public.homestead_herd_book (profile_id, left_on);

comment on table public.homestead_herd_clock is
  'StackAcres: farm days a player has been present for. Animal ages count from it. Service-role only.';
comment on table public.homestead_herd_book is
  'StackAcres: one row per animal, kept after it has left. unit_id is homestead_units.id with no foreign key, so parents can still be read. name is typed by the player, cleaned and bounded by the service, and shown only on their own farm. Service-role only.';

alter table public.homestead_herd_clock enable row level security;
alter table public.homestead_herd_book enable row level security;
revoke all on public.homestead_herd_clock from public, anon, authenticated;
revoke all on public.homestead_herd_book from public, anon, authenticated;
grant select, insert, update, delete on public.homestead_herd_clock to service_role;
grant select, insert, update, delete on public.homestead_herd_book to service_role;

-- The whole book in one read: everyone here, and the last two dozen who have gone.
create function public.read_homestead_herd(p_profile_id uuid)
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
    ), '[]'::jsonb)
  );
$$;

-- Keeps the book up to date: moves the herd's day on once per farm day, writes
-- in animals it has not met, and marks the ones that have gone. Safe to run
-- twice: a second call on the same day changes nothing.
create function public.keep_homestead_herd(p_profile_id uuid, p_day bigint, p_new jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_days integer;
begin
  insert into public.homestead_herd_clock (profile_id, days, last_day)
  values (p_profile_id, 0, p_day)
  on conflict (profile_id) do update
    set days = public.homestead_herd_clock.days + 1, last_day = excluded.last_day
    where public.homestead_herd_clock.last_day < excluded.last_day;

  select c.days into v_days from public.homestead_herd_clock c where c.profile_id = p_profile_id;

  insert into public.homestead_herd_book (unit_id, profile_id, stock, born_on, giving, hardy, gentle, coat)
  select u.id, p_profile_id, u.stock, v_days - n.age, n.giving, n.hardy, n.gentle, n.coat
  from jsonb_to_recordset(coalesce(p_new, '[]'::jsonb))
    as n(unit_id uuid, age integer, giving smallint, hardy smallint, gentle smallint, coat text)
  join public.homestead_units u on u.id = n.unit_id and u.profile_id = p_profile_id
  where u.stock in ('hen', 'pig', 'cattle', 'hog', 'steer')
  on conflict (unit_id) do nothing;

  update public.homestead_herd_book b
  set left_on = v_days, expecting_with = null, due_on = null
  where b.profile_id = p_profile_id
    and b.left_on is null
    and not exists (select 1 from public.homestead_units u where u.id = b.unit_id);

  return public.read_homestead_herd(p_profile_id);
end;
$$;

create function public.name_homestead_animal(p_profile_id uuid, p_unit_id uuid, p_name text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.homestead_herd_book
  set name = p_name
  where unit_id = p_unit_id and profile_id = p_profile_id and left_on is null;
  return found;
end;
$$;

-- Pairs two animals. False means one of them is no longer free, and nothing was
-- written. Whether they may be paired at all (age, season, kin, care) is the
-- service's rule; this holds what a race could break: one pairing a farm year
-- for each, and nobody expecting twice.
create function public.pair_homestead_animals(
  p_profile_id uuid, p_carrier uuid, p_partner uuid, p_carry_days integer, p_year bigint)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_free integer;
  v_days integer;
begin
  if p_carrier = p_partner or p_carry_days <= 0 then
    return false;
  end if;
  perform 1 from public.homestead_herd_book
  where unit_id in (p_carrier, p_partner) and profile_id = p_profile_id
  order by unit_id
  for update;

  select count(*) into v_free
  from public.homestead_herd_book b
  join public.homestead_units u on u.id = b.unit_id and u.profile_id = p_profile_id
  where b.unit_id in (p_carrier, p_partner)
    and b.profile_id = p_profile_id
    and b.left_on is null
    and b.expecting_with is null
    and b.bred_year is distinct from p_year;
  if v_free <> 2 then
    return false;
  end if;

  select c.days into v_days from public.homestead_herd_clock c where c.profile_id = p_profile_id;
  update public.homestead_herd_book
  set bred_year = p_year,
      expecting_with = case when unit_id = p_carrier then p_partner end,
      due_on = case when unit_id = p_carrier then v_days + p_carry_days end
  where unit_id in (p_carrier, p_partner) and profile_id = p_profile_id;
  return true;
end;
$$;

-- Brings a young one into the world: the animal and its page in the book, or
-- neither. False when nobody is due. A full pen is refused by the trigger on
-- homestead_units, which raises and undoes all of it, so the parent simply
-- goes on waiting until there is room.
create function public.welcome_homestead_young(
  p_profile_id uuid, p_carrier uuid, p_unit_id uuid, p_stake numeric, p_yield integer,
  p_started_at timestamptz, p_ready_at timestamptz,
  p_giving smallint, p_hardy smallint, p_gentle smallint, p_coat text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_carrier public.homestead_herd_book%rowtype;
  v_days integer;
  v_other integer;
begin
  select * into v_carrier from public.homestead_herd_book
  where unit_id = p_carrier and profile_id = p_profile_id and left_on is null
  for update;
  select c.days into v_days from public.homestead_herd_clock c where c.profile_id = p_profile_id;
  if v_carrier.unit_id is null or v_carrier.expecting_with is null or v_carrier.due_on > coalesce(v_days, 0) then
    return false;
  end if;
  select b.generation into v_other from public.homestead_herd_book b
  where b.unit_id = v_carrier.expecting_with and b.profile_id = p_profile_id;

  insert into public.homestead_units
    (id, profile_id, stock, stake, status, yield_quantity, started_at, ready_at, last_fed_at, permanent)
  values
    (p_unit_id, p_profile_id, v_carrier.stock, p_stake, 'working', p_yield, p_started_at, p_ready_at, p_started_at, true);

  insert into public.homestead_herd_book
    (unit_id, profile_id, stock, born_on, giving, hardy, gentle, coat, parent_a, parent_b, generation)
  values
    (p_unit_id, p_profile_id, v_carrier.stock, v_days, p_giving, p_hardy, p_gentle, p_coat,
     p_carrier, v_carrier.expecting_with, greatest(v_carrier.generation, coalesce(v_other, 1)) + 1);

  update public.homestead_herd_book
  set young = young + 1,
      expecting_with = case when unit_id = p_carrier then null else expecting_with end,
      due_on = case when unit_id = p_carrier then null else due_on end
  where profile_id = p_profile_id and unit_id in (p_carrier, v_carrier.expecting_with);
  return true;
end;
$$;

revoke all on function public.read_homestead_herd(uuid) from public, anon, authenticated;
revoke all on function public.keep_homestead_herd(uuid, bigint, jsonb) from public, anon, authenticated;
revoke all on function public.name_homestead_animal(uuid, uuid, text) from public, anon, authenticated;
revoke all on function public.pair_homestead_animals(uuid, uuid, uuid, integer, bigint) from public, anon, authenticated;
revoke all on function public.welcome_homestead_young(uuid, uuid, uuid, numeric, integer, timestamptz, timestamptz, smallint, smallint, smallint, text) from public, anon, authenticated;
grant execute on function public.read_homestead_herd(uuid) to service_role;
grant execute on function public.keep_homestead_herd(uuid, bigint, jsonb) to service_role;
grant execute on function public.name_homestead_animal(uuid, uuid, text) to service_role;
grant execute on function public.pair_homestead_animals(uuid, uuid, uuid, integer, bigint) to service_role;
grant execute on function public.welcome_homestead_young(uuid, uuid, uuid, numeric, integer, timestamptz, timestamptz, smallint, smallint, smallint, text) to service_role;
