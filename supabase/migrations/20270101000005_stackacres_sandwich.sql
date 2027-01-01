-- The meat and energy or packed serving go through the original lunch transaction.
-- Lock the bag before inventory, as in change_homestead_lunch.
create function public.make_homestead_sandwich(
  p_profile_id uuid, p_input text, p_meal text, p_expected_version bigint,
  p_level integer, p_updated_at timestamptz
) returns text language plpgsql security invoker set search_path = '' as $$
declare
  result text;
begin
  if p_input is distinct from 'meat' or p_meal is distinct from 'meat_sandwich' then
    raise exception 'Invalid sandwich';
  end if;
  if p_level is null then
    perform 1 from public.homestead_equipment
      where profile_id = p_profile_id and kind = 'lunch_bag' for update;
    if not found then return 'no-bag'; end if;
  end if;
  perform 1 from public.homestead_processing_inventory
    where profile_id = p_profile_id and item = 'bread' and quantity > 0 for update;
  if not found then return 'missing'; end if;
  result := public.change_homestead_lunch(p_profile_id, p_input, p_meal, p_expected_version, p_level, p_updated_at);
  if result = 'ok' then
    update public.homestead_processing_inventory set quantity = quantity - 1, updated_at = now()
      where profile_id = p_profile_id and item = 'bread';
  end if;
  return result;
end;
$$;
revoke all on function public.make_homestead_sandwich(uuid,text,text,bigint,integer,timestamptz)
  from public, anon, authenticated;
grant execute on function public.make_homestead_sandwich(uuid,text,text,bigint,integer,timestamptz)
  to service_role;
