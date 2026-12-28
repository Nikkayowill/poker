-- Every dish the farm's own kitchen cooks can be eaten there. Biscuits, Pot Pie, Coleslaw and the
-- three fish dishes were added as recipes without being added to this list.
-- Same function as 20261214120000_stackacres_deep_woods_hunting.sql with those six added;
-- lib/server/stackacres-food-sql.test.ts keeps it matched to lib/stackacres/energy.ts.
create or replace function public.eat_homestead_food(
  p_profile_id uuid,
  p_item text,
  p_expected_version bigint,
  p_level integer,
  p_updated_at timestamptz
)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_left integer;
  v_rows integer;
begin
  if p_item not in ('bread', 'cake', 'stew', 'salad', 'meat_pie', 'venison_stew',
                    'biscuits', 'pot_pie', 'coleslaw', 'fish_fry', 'fish_chowder', 'catfish_stew') then
    raise exception 'eat_homestead_food: % is not food', p_item using errcode = '22023';
  end if;

  update public.homestead_processing_inventory
     set quantity = quantity - 1,
         updated_at = now()
   where profile_id = p_profile_id
     and item = p_item
     and quantity >= 1
  returning quantity into v_left;

  if v_left is null then
    return 'no-food';
  end if;

  if p_expected_version = 0 then
    insert into public.homestead_energy (profile_id, level, updated_at, version)
    values (p_profile_id, p_level, p_updated_at, 1)
    on conflict (profile_id) do nothing;
  else
    update public.homestead_energy
       set level = p_level,
           updated_at = p_updated_at,
           version = version + 1
     where profile_id = p_profile_id
       and version = p_expected_version;
  end if;

  get diagnostics v_rows = row_count;
  if v_rows = 0 then
    raise exception 'eat_homestead_food: energy moved on' using errcode = '40001';
  end if;

  return 'eaten';
end;
$$;

revoke all on function public.eat_homestead_food(uuid, text, bigint, integer, timestamptz) from public, anon, authenticated;
grant execute on function public.eat_homestead_food(uuid, text, bigint, integer, timestamptz) to service_role;
