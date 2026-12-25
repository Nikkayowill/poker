-- A till, animal sale, vat, cellar or contract payout settles its source and writes a receipt in one
-- transaction. The server pays the receipt through the profile ledger, keyed on its id.
-- Additive, so apply it before deploying the code.

-- Named stackacres_* with a profile_id so a farm reset clears it with the rest of the farm.
create table public.stackacres_payout_receipts (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles(id) on delete cascade,
  kind text not null,
  gross integer not null check (gross >= 0),
  net integer not null check (net >= 0 and net <= gross),
  paid_at timestamptz,
  created_at timestamptz not null default now()
);
create index stackacres_payout_receipts_unpaid_idx
  on public.stackacres_payout_receipts (profile_id, created_at) where paid_at is null;
alter table public.stackacres_payout_receipts enable row level security;
revoke all on public.stackacres_payout_receipts from anon, authenticated;
grant select on public.stackacres_payout_receipts to service_role;
grant update (paid_at) on public.stackacres_payout_receipts to service_role;

-- p_source says what is being emptied. Every branch is guarded, so a second request finds nothing
-- to settle and answers 'moved' without a receipt.
create function public.record_stackacres_payout(p_farm uuid, p_generation uuid, p_kind text,
  p_source jsonb, p_gross integer, p_day date, p_fee integer)
returns jsonb language plpgsql security definer set search_path = public
as $$
declare
  receipt public.stackacres_payout_receipts;
  contract public.homestead_contracts;
  upkeep integer := 0;
  wanted integer;
  found_units integer;
  expected bigint := (p_source ->> 'version')::bigint;
begin
  -- Same lock order as a farm reset: the save slot, then the farm's revision.
  perform 1 from public.stackacres_save_slots
    where farm_profile_id = p_farm and generation = p_generation and not farm_cleared
    for share;
  if not found then return jsonb_build_object('kind', 'stale'); end if;
  perform public.lock_homestead_revision(p_farm);
  perform 1 from public.homestead_action_revisions where profile_id = p_farm for update;

  case p_source ->> 'type'
  when 'lounge' then
    update public.homestead_lounge t
       set (stock, till_takings, till_since, till_opened_at, collected, version, updated_at) =
           (select r.stock, r.till_takings, r.till_since, r.till_opened_at, r.collected, r.version, now()
              from jsonb_populate_record(t, p_source -> 'row') r)
     where t.profile_id = p_farm and t.version = expected;
    if not found then return jsonb_build_object('kind', 'moved'); end if;
  when 'grocery' then
    update public.empire_grocery t
       set (staff, layout, stock, till_takings, till_wages, till_since, till_opened_at, collected, loan_owed, version, updated_at) =
           (select r.staff, r.layout, r.stock, r.till_takings, r.till_wages, r.till_since, r.till_opened_at,
                   r.collected, r.loan_owed, r.version, now()
              from jsonb_populate_record(t, p_source -> 'row') r)
     where t.profile_id = p_farm and t.version = expected;
    if not found then return jsonb_build_object('kind', 'moved'); end if;
  when 'restaurant' then
    update public.homestead_restaurant t
       set (seed, layout, staff, menu, fridge, shift, till_takings, till_wages, till_opened_at, collected, version, updated_at) =
           (select r.seed, r.layout, r.staff, r.menu, r.fridge, r.shift, r.till_takings, r.till_wages,
                   r.till_opened_at, r.collected, r.version, now()
              from jsonb_populate_record(t, p_source -> 'row') r)
     where t.profile_id = p_farm and t.version = expected;
    if not found then return jsonb_build_object('kind', 'moved'); end if;
  when 'livestock' then
    -- The whole load or none of it, so the Gold on the receipt always matches what left.
    wanted := jsonb_array_length(p_source -> 'units');
    perform 1 from public.homestead_units u
      join jsonb_to_recordset(p_source -> 'units') as w(id uuid, version bigint)
        on u.id = w.id and u.version = w.version
     where u.profile_id = p_farm and u.status = 'working' and u.ready_at <= (p_source ->> 'now')::timestamptz
     for update of u;
    get diagnostics found_units = row_count;
    if wanted = 0 or found_units <> wanted then return jsonb_build_object('kind', 'moved'); end if;
    delete from public.homestead_units
     where profile_id = p_farm
       and id in (select w.id from jsonb_to_recordset(p_source -> 'units') as w(id uuid));
  when 'aging' then
    delete from public.homestead_vat_manifests
     where profile_id = p_farm and id = (p_source ->> 'id')::uuid and version = expected
       and ready_at <= (p_source ->> 'now')::timestamptz;
    if not found then return jsonb_build_object('kind', 'moved'); end if;
  when 'contract' then
    select * into contract from public.homestead_contracts
     where profile_id = p_farm and id = (p_source ->> 'id')::uuid and status = 'open' for update;
    if not found then return jsonb_build_object('kind', 'moved'); end if;
    update public.homestead_processing_inventory
       set quantity = quantity - contract.quantity, updated_at = now()
     where profile_id = p_farm and item = contract.item and quantity >= contract.quantity;
    if not found then return jsonb_build_object('kind', 'short'); end if;
    update public.homestead_contracts set status = 'fulfilled', resolved_at = now() where id = contract.id;
    if contract.influence_reward > 0 then
      perform public.adjust_homestead_influence(p_farm, contract.influence_reward);
    end if;
  else
    raise exception 'Unknown payout source' using errcode = '22023';
  end case;

  if p_fee > 0 and p_gross > 0 then
    upkeep := public.take_homestead_upkeep(p_farm, p_day, p_fee, p_gross);
  end if;
  insert into public.stackacres_payout_receipts (profile_id, kind, gross, net)
  values (p_farm, p_kind, p_gross, p_gross - upkeep)
  returning * into receipt;
  update public.homestead_action_revisions set rev = rev + 1 where profile_id = p_farm;
  return jsonb_build_object('kind', 'recorded', 'receipt', to_jsonb(receipt));
end;
$$;
revoke all on function public.record_stackacres_payout(uuid, uuid, text, jsonb, integer, date, integer)
  from public, anon, authenticated;
grant execute on function public.record_stackacres_payout(uuid, uuid, text, jsonb, integer, date, integer)
  to service_role;
