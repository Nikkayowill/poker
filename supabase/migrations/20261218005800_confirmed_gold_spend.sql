-- A completed purchase payment is durable before its caller grants the purchase.
-- The same key can recover a paid order after an interrupted grant.
create function public.spend_confirmed_gold_by_profile(
  p_profile_id uuid,
  p_amount integer,
  p_correlation_id text,
  p_reason text
)
returns boolean
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_paid boolean;
begin
  -- Serialize retries before the ledger's first lookup.
  perform 1 from public.profiles where id = p_profile_id for update;
  if not found then
    return false;
  end if;

  select result.success into v_paid
  from public.spend_gold_by_profile_ledgered(
    p_profile_id, p_amount, p_correlation_id, p_reason
  ) as result;
  if v_paid is not true then
    return false;
  end if;

  perform public.confirm_gold_debit_ledgered(p_correlation_id);
  return true;
end;
$$;

revoke all on function public.spend_confirmed_gold_by_profile(uuid, integer, text, text) from public, anon, authenticated;
grant execute on function public.spend_confirmed_gold_by_profile(uuid, integer, text, text) to service_role;
