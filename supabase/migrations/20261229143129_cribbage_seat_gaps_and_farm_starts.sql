-- Someone leaving while another player joined could leave seats 0, 1 and 3. The hand was dealt for seats 0 to 2, so
-- the player in seat 3 paid a stake and could never play or win. Dealing now closes the gap first.
create or replace function public.deal_cribbage_table(
  p_table_id uuid, p_actor_id uuid, p_require_host boolean, p_expected_seats integer, p_state jsonb
)
returns public.cribbage_tables language plpgsql security definer set search_path = '' as $$
declare
  v_row public.cribbage_tables;
  v_player record;
  v_next smallint := 0;
begin
  select * into v_row from public.cribbage_tables where id = p_table_id for update;
  if v_row.id is null then
    raise exception 'No such table' using errcode = 'P0002';
  end if;
  if v_row.status <> 'waiting' then
    raise exception 'That table has already started' using errcode = 'P0001';
  end if;
  if p_require_host and v_row.host_id <> p_actor_id then
    raise exception 'Only the host can start this table early' using errcode = 'P0001';
  end if;
  -- An exact match: the hand was built for this many players.
  if (select count(*) from public.cribbage_table_players where table_id = p_table_id) <> p_expected_seats then
    raise exception 'The table changed -- try again' using errcode = 'P0001';
  end if;

  -- Lowest first, so each seat moves down into one that is already free.
  for v_player in
    select id, seat from public.cribbage_table_players where table_id = p_table_id order by seat
  loop
    if v_player.seat <> v_next then
      update public.cribbage_table_players set seat = v_next where id = v_player.id;
    end if;
    v_next := v_next + 1;
  end loop;

  update public.cribbage_tables
  set status = 'active', state = p_state, version = version + 1, started_at = now()
  where id = p_table_id
  returning * into v_row;
  return v_row;
end;
$$;

revoke all on function public.deal_cribbage_table(uuid, uuid, boolean, integer, jsonb) from public, anon, authenticated;
grant execute on function public.deal_cribbage_table(uuid, uuid, boolean, integer, jsonb) to service_role;

-- A new farm starts with full energy and fresh daily limits, but the Gold it earned stays in the wallet, so deleting
-- and starting over paid out again and again. The name stays clear of the prefixes a farm reset deletes.
create table public.farm_starts (
  owner_profile_id uuid not null references public.profiles(id) on delete cascade,
  day date not null,
  starts smallint not null,
  primary key (owner_profile_id, day)
);
alter table public.farm_starts enable row level security;
revoke all on table public.farm_starts from public, anon, authenticated;
grant select, insert, update, delete on table public.farm_starts to service_role;

create or replace function public.open_stackacres_save(p_owner_profile_id uuid, p_slot_number smallint,
  p_generation uuid, p_farm_name text)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare
  empty_slot boolean;
  farm uuid;
  v_starts smallint;
begin
  select s.farm_cleared or s.farm_profile_id is null into empty_slot
  from public.stackacres_save_slots s
  where s.owner_profile_id = p_owner_profile_id and s.slot_number = p_slot_number
    and s.generation = p_generation for update;
  if not found or empty_slot <> (nullif(btrim(p_farm_name), '') is not null) then
    return null;
  end if;
  if empty_slot then
    insert into public.farm_starts as f (owner_profile_id, day, starts)
    values (p_owner_profile_id, (now() at time zone 'utc')::date, 1)
    on conflict (owner_profile_id, day) do update set starts = f.starts + 1
    returning f.starts into v_starts;
    -- Room to fill all three saves and change your mind twice.
    if v_starts > 5 then
      raise exception 'Too many new farms today' using errcode = 'P0001';
    end if;
  end if;
  farm := public.activate_stackacres_save_slot(p_owner_profile_id, p_slot_number, p_farm_name);
  if empty_slot then
    update public.stackacres_save_slots set farm_cleared = false
    where owner_profile_id = p_owner_profile_id and slot_number = p_slot_number;
  end if;
  return farm;
end;
$$;

revoke all on function public.open_stackacres_save(uuid, smallint, uuid, text) from public, anon, authenticated;
grant execute on function public.open_stackacres_save(uuid, smallint, uuid, text) to service_role;
