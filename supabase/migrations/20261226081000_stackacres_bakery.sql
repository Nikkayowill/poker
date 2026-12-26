-- The bakery has an independent, versioned kitchen and till. Existing restaurant saves keep their keys.
create table public.homestead_bakery (like public.homestead_restaurant including all);
alter table public.homestead_bakery add foreign key (profile_id) references public.profiles(id) on delete cascade;
alter table public.homestead_bakery enable row level security;
revoke all on public.homestead_bakery from public, anon, authenticated;
grant select, insert, update on public.homestead_bakery to service_role;

-- Serialize new hires across all three workplaces, even when two tabs hire the same person.
create function public.stackacres_check_staff() returns trigger
language plpgsql set search_path = public as $$
declare
  hired text;
begin
  if tg_op = 'UPDATE' and old.staff = new.staff then return new; end if;
  perform pg_advisory_xact_lock(hashtextextended(new.profile_id::text, 773));
  for hired in select coalesce(item ->> 'name', item #>> '{}') from jsonb_array_elements(to_jsonb(new.staff)) item loop
    if tg_op = 'UPDATE' and (to_jsonb(old.staff) ? hired or to_jsonb(old.staff) @> jsonb_build_array(jsonb_build_object('name', hired))) then continue; end if;
    if (tg_table_name <> 'empire_grocery' and exists (select 1 from public.empire_grocery where profile_id = new.profile_id and hired = any(staff)))
      or (tg_table_name <> 'homestead_restaurant' and exists (select 1 from public.homestead_restaurant where profile_id = new.profile_id and staff @> jsonb_build_array(jsonb_build_object('name', hired))))
      or (tg_table_name <> 'homestead_bakery' and exists (select 1 from public.homestead_bakery where profile_id = new.profile_id and staff @> jsonb_build_array(jsonb_build_object('name', hired))))
    then raise exception 'Worker already employed' using errcode = '23505'; end if;
  end loop;
  return new;
end;
$$;
revoke all on function public.stackacres_check_staff() from public, anon, authenticated;
create trigger check_new_staff before insert or update of staff on public.homestead_bakery
  for each row execute function public.stackacres_check_staff();
create trigger check_new_staff before insert or update of staff on public.homestead_restaurant
  for each row execute function public.stackacres_check_staff();
create trigger check_new_staff before insert or update of staff on public.empire_grocery
  for each row execute function public.stackacres_check_staff();

-- Preserve every earlier receipt source and settle bakery orders under the same farm lock.
create or replace function public.record_stackacres_payout(p_farm uuid, p_generation uuid, p_kind text,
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
  when 'bakery' then
    update public.homestead_bakery t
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
  when 'bus' then
    update public.homestead_supply_bus
       set status = p_source ->> 'status', paid = p_gross, version = version + 1, updated_at = now()
     where profile_id = p_farm and cycle = (p_source ->> 'cycle')::integer and version = expected
       and status = 'open';
    if not found then return jsonb_build_object('kind', 'moved'); end if;
    if (p_source ->> 'influence')::integer > 0 then
      perform public.adjust_homestead_influence(p_farm, (p_source ->> 'influence')::integer);
    end if;
  when 'board' then
    update public.homestead_farm_board
       set board = p_source -> 'board', version = version + 1, updated_at = now()
     where profile_id = p_farm and period_kind = p_source ->> 'period_kind'
       and period_start = (p_source ->> 'period_start')::date and version = expected;
    if not found then return jsonb_build_object('kind', 'moved'); end if;
    -- A line already in the grants ledger was claimed before receipts, so it is not owed again.
    insert into public.homestead_farm_board_grants
      (idempotency_key, profile_id, code, period_start, gold_amount, influence_amount)
    values (
      'farm_board:' || (p_source ->> 'code') || ':' || p_farm::text || ':' || (p_source ->> 'period_start'),
      p_farm, p_source ->> 'code', (p_source ->> 'period_start')::date, p_gross, (p_source ->> 'influence')::integer
    )
    on conflict (idempotency_key) do nothing;
    if not found then return jsonb_build_object('kind', 'moved'); end if;
    if (p_source ->> 'influence')::integer > 0 then
      perform public.adjust_homestead_influence(p_farm, (p_source ->> 'influence')::integer);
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
