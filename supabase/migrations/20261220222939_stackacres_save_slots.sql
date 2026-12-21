-- Three independent server-side farm identities per player. Slot 1 keeps the
-- profile ID that existing StackAcres rows already use, so no current farm
-- data has to be copied or rewritten. Empty slots receive private profile IDs
-- the first time they are opened.
create table public.stackacres_save_slots (
  owner_profile_id uuid not null references public.profiles(id) on delete cascade,
  slot_number smallint not null check (slot_number between 1 and 3),
  farm_profile_id uuid references public.profiles(id) on delete cascade,
  farm_name varchar(24) check (farm_name is null or char_length(btrim(farm_name)) between 1 and 24),
  last_played_at timestamptz,
  created_at timestamptz not null default now(),
  primary key (owner_profile_id, slot_number),
  unique (farm_profile_id),
  check ((slot_number = 1 and farm_profile_id = owner_profile_id)
      or (slot_number > 1 and (farm_profile_id is null or farm_profile_id <> owner_profile_id)))
);

insert into public.stackacres_save_slots (owner_profile_id, slot_number, farm_profile_id)
select p.id, s.slot_number::smallint, case when s.slot_number = 1 then p.id else null end
from public.profiles as p
cross join generate_series(1, 3) as s(slot_number)
on conflict (owner_profile_id, slot_number) do nothing;

alter table public.stackacres_save_slots enable row level security;
revoke all privileges on table public.stackacres_save_slots from public, anon, authenticated;

create or replace function public.list_stackacres_save_slots(p_owner_profile_id uuid)
returns table (slot_number smallint, farm_profile_id uuid, farm_name varchar, last_played_at timestamptz)
language plpgsql
security definer
set search_path = public
as $$
#variable_conflict use_column
begin
  insert into public.stackacres_save_slots (owner_profile_id, slot_number, farm_profile_id)
  select p_owner_profile_id, s.slot_number::smallint,
    case when s.slot_number = 1 then p_owner_profile_id else null end
  from generate_series(1, 3) as s(slot_number)
  on conflict (owner_profile_id, slot_number) do nothing;

  return query
  select s.slot_number, s.farm_profile_id, s.farm_name, s.last_played_at
  from public.stackacres_save_slots as s
  where s.owner_profile_id = p_owner_profile_id
  order by s.slot_number;
end;
$$;

create or replace function public.activate_stackacres_save_slot(
  p_owner_profile_id uuid,
  p_slot_number smallint,
  p_farm_name text default null
) returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_farm_profile_id uuid;
  v_session_token uuid;
  v_name varchar(18);
begin
  if p_slot_number < 1 or p_slot_number > 3 then
    raise exception 'Invalid save slot' using errcode = '22023';
  end if;

  if not exists (select 1 from public.profiles where id = p_owner_profile_id) then
    raise exception 'Player profile not found' using errcode = 'P0002';
  end if;

  insert into public.stackacres_save_slots (owner_profile_id, slot_number, farm_profile_id)
  select p_owner_profile_id, s.slot_number::smallint,
    case when s.slot_number = 1 then p_owner_profile_id else null end
  from generate_series(1, 3) as s(slot_number)
  on conflict (owner_profile_id, slot_number) do nothing;

  if p_slot_number = 1 then
    v_farm_profile_id := p_owner_profile_id;
  else
    select s.farm_profile_id into v_farm_profile_id
    from public.stackacres_save_slots as s
    where s.owner_profile_id = p_owner_profile_id and s.slot_number = p_slot_number
    for update;

    if not found then
      raise exception 'Farm save slot not found' using errcode = 'P0002';
    end if;

    if v_farm_profile_id is null then
      v_session_token := gen_random_uuid();
      select p.display_name into v_name from public.profiles as p where p.id = p_owner_profile_id;
      insert into public.player_sessions (token, display_name)
      values (v_session_token, v_name);

      insert into public.profiles (
        session_token, display_name, initials, avatar_preset, avatar_url,
        avatar_path, accent, avatar_config, equipped, homestead_access,
        gold_balance, unlimited_gold
      )
      select v_session_token, p.display_name, p.initials, p.avatar_preset,
        p.avatar_url, p.avatar_path, p.accent, p.avatar_config, p.equipped,
        p.homestead_access, 0, false
      from public.profiles as p
      where p.id = p_owner_profile_id
      returning id into v_farm_profile_id;

      update public.stackacres_save_slots as s
      set farm_profile_id = v_farm_profile_id
      where s.owner_profile_id = p_owner_profile_id and s.slot_number = p_slot_number;
    end if;
  end if;

  update public.stackacres_save_slots as s
  set last_played_at = now(),
      farm_name = coalesce(s.farm_name, nullif(left(btrim(p_farm_name), 24), ''))
  where s.owner_profile_id = p_owner_profile_id and s.slot_number = p_slot_number;
  return v_farm_profile_id;
end;
$$;

-- Deletes one farm so the slot starts over. Slot 1 is the player's own profile,
-- so only its StackAcres rows are wiped; the profile, Gold and poker data stay.
-- Slots 2 and 3 own a private profile, which is removed along with its rows.
-- Returns false when the slot had nothing to delete.
create or replace function public.reset_stackacres_save_slot(
  p_owner_profile_id uuid,
  p_slot_number smallint
) returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_farm_profile_id uuid;
  v_session_token uuid;
  v_table text;
begin
  if p_slot_number < 1 or p_slot_number > 3 then
    raise exception 'Invalid save slot' using errcode = '22023';
  end if;

  select s.farm_profile_id into v_farm_profile_id
  from public.stackacres_save_slots as s
  where s.owner_profile_id = p_owner_profile_id and s.slot_number = p_slot_number
  for update;

  if not found or v_farm_profile_id is null then
    return false;
  end if;

  if p_slot_number = 1 then
    for v_table in
      select t.table_name
      from information_schema.tables as t
      join information_schema.columns as c
        on c.table_schema = t.table_schema and c.table_name = t.table_name
      where t.table_schema = 'public'
        and t.table_type = 'BASE TABLE'
        and c.column_name = 'profile_id'
        and (t.table_name like 'homestead\_%' or t.table_name like 'stackacres\_%')
        and t.table_name not in ('stackacres_save_slots', 'stackacres_purchases')
    loop
      execute format('delete from public.%I where profile_id = $1', v_table)
        using v_farm_profile_id;
    end loop;

    delete from public.homestead_farm_reactions
    where farm_profile_id = v_farm_profile_id or viewer_profile_id = v_farm_profile_id;

    update public.stackacres_save_slots as s
    set last_played_at = null, farm_name = null
    where s.owner_profile_id = p_owner_profile_id and s.slot_number = p_slot_number;
  else
    select p.session_token into v_session_token
    from public.profiles as p where p.id = v_farm_profile_id;

    delete from public.homestead_farm_reactions
    where farm_profile_id = v_farm_profile_id or viewer_profile_id = v_farm_profile_id;
    delete from public.profiles where id = v_farm_profile_id;
    if v_session_token is not null then
      delete from public.player_sessions where token = v_session_token;
    end if;

    update public.stackacres_save_slots as s
    set farm_profile_id = null, last_played_at = null, farm_name = null
    where s.owner_profile_id = p_owner_profile_id and s.slot_number = p_slot_number;
  end if;

  return true;
end;
$$;

revoke all on function public.list_stackacres_save_slots(uuid) from public, anon, authenticated;
revoke all on function public.activate_stackacres_save_slot(uuid, smallint, text) from public, anon, authenticated;
grant execute on function public.list_stackacres_save_slots(uuid) to service_role;
grant execute on function public.activate_stackacres_save_slot(uuid, smallint, text) to service_role;
revoke all on function public.reset_stackacres_save_slot(uuid, smallint) from public, anon, authenticated;
grant execute on function public.reset_stackacres_save_slot(uuid, smallint) to service_role;
