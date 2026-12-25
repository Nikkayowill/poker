-- Visitor Mode is removed. Apply only after the code without it is live, since older code reads these tables.
-- The farm reset deleted from the reactions table, so it is rebuilt first or deleting a save would fail.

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

    update public.stackacres_save_slots as s
    set last_played_at = null, farm_name = null
    where s.owner_profile_id = p_owner_profile_id and s.slot_number = p_slot_number;
  else
    select p.session_token into v_session_token
    from public.profiles as p where p.id = v_farm_profile_id;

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

drop table if exists public.homestead_farm_reactions;
drop table if exists public.homestead_farm_showcase;
