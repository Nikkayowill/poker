-- A cat purchase and its Gold ledger entries commit together. Lock the
-- profile before checking ownership so two concurrent requests charge once.
create function public.buy_homestead_cat(p_profile_id uuid)
returns boolean
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_correlation text := 'stackacres-cat:' || p_profile_id::text;
  v_paid boolean;
begin
  perform 1 from public.profiles where id = p_profile_id for update;
  if not found then
    return false;
  end if;

  if exists (
    select 1 from public.homestead_secret_ledger
    where profile_id = p_profile_id and item_id = 'homestead_cat_owned' and quantity > 0
  ) then
    return true;
  end if;

  select result.success into v_paid
  from public.spend_gold_by_profile_ledgered(
    p_profile_id, 10000, v_correlation, 'stackacres_buy_cat'
  ) as result;
  if v_paid is not true then
    return false;
  end if;

  insert into public.homestead_secret_ledger (profile_id, item_id, quantity)
  values (p_profile_id, 'homestead_cat_owned', 1)
  on conflict (profile_id, item_id) do update set quantity = 1, updated_at = now();

  perform public.confirm_gold_debit_ledgered(v_correlation);
  return true;
end;
$$;

revoke all on function public.buy_homestead_cat(uuid) from public, anon, authenticated;
grant execute on function public.buy_homestead_cat(uuid) to service_role;
