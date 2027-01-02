-- Meals belong to this save's equipment row. Old saves start with no packed meals.
alter table public.homestead_equipment
  drop constraint homestead_equipment_kind_check,
  add constraint homestead_equipment_kind_check
    check (kind in ('steel_hoe', 'wide_hoe', 'copper_can', 'steel_can', 'lunch_bag')),
  add column lunch text[] not null default '{}' check (cardinality(lunch) <= 3);

-- Service validates the recipe and computes energy. A null input takes a packed meal.
-- A null level packs a serving instead of eating it.
create function public.change_homestead_lunch(
  p_profile_id uuid, p_input text, p_meal text, p_expected_version bigint,
  p_level integer, p_updated_at timestamptz
) returns text language plpgsql security invoker set search_path = '' as $$
declare
  meals text[];
  slot integer;
begin
  if p_input is null or p_level is null then
    select lunch into meals from public.homestead_equipment
      where profile_id = p_profile_id and kind = 'lunch_bag' for update;
    if not found then return 'no-bag'; end if;
    if p_level is null and cardinality(meals) >= 3 then return 'full'; end if;
  end if;

  if p_input is null then
    slot := array_position(meals, p_meal);
    if slot is null then return 'missing'; end if;
    update public.homestead_equipment set lunch = meals[1:slot-1] || meals[slot+1:]
      where profile_id = p_profile_id and kind = 'lunch_bag';
  else
    update public.homestead_processing_inventory set quantity = quantity - 1, updated_at = now()
      where profile_id = p_profile_id and item = p_input and quantity > 0;
    if not found then return 'missing'; end if;
  end if;

  if p_level is null then
    update public.homestead_equipment set lunch = array_append(meals, p_meal)
      where profile_id = p_profile_id and kind = 'lunch_bag';
  else
    update public.homestead_energy set level = p_level, updated_at = p_updated_at, version = version + 1
      where profile_id = p_profile_id and version = p_expected_version;
    if not found then raise exception 'Energy changed' using errcode = '40001'; end if;
  end if;
  return 'ok';
end;
$$;

revoke all on function public.change_homestead_lunch(uuid,text,text,bigint,integer,timestamptz)
  from public, anon, authenticated;
grant execute on function public.change_homestead_lunch(uuid,text,text,bigint,integer,timestamptz)
  to service_role;
