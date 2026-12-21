-- A harvest settles its units first, then pays the shelf. The payout used to be one call per
-- item with failures only logged, so a hiccup on the third item left the crop collected and the
-- player short. This pays every item and bumps the revision in one transaction: all of it lands
-- or none of it does, which makes a retry safe.
--
-- The harvest ledger (homestead_harvests) is telemetry with its own CHECK constraints. It stays
-- outside this function on purpose, so a bookkeeping failure can never cancel a real payout.
create or replace function public.credit_homestead_harvest(
  p_profile_id uuid,
  p_credits jsonb
)
returns bigint
language plpgsql
security definer
set search_path = public
as $$
declare
  v_line jsonb;
  v_item text;
  v_quantity integer;
begin
  if p_credits is null or jsonb_typeof(p_credits) <> 'array' then
    raise exception 'Credits must be a list' using errcode = '22023';
  end if;

  perform public.lock_homestead_revision(p_profile_id);

  for v_line in select * from jsonb_array_elements(p_credits) loop
    v_item := v_line ->> 'item';
    v_quantity := (v_line ->> 'quantity')::integer;
    if v_item is null or v_quantity is null or v_quantity <= 0 or v_quantity > 10000 then
      raise exception 'Invalid harvest credit' using errcode = '22023';
    end if;
    perform public.adjust_homestead_processing_inventory(p_profile_id, v_item, v_quantity);
  end loop;

  return public.bump_homestead_action_revision(p_profile_id);
end;
$$;

revoke all on function public.credit_homestead_harvest(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.credit_homestead_harvest(uuid, jsonb) to service_role;
