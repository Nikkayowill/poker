-- A sale is recorded here in one transaction: the goods leave, the land fee is taken and a receipt is written.
-- No Gold moves in the farm database. The server pays the receipt through the profile ledger, keyed on its id.
-- Additive, so apply it before deploying the code.

-- Named stackacres_* with a profile_id so a farm reset clears it with the rest of the farm.
create table public.stackacres_sale_receipts (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles(id) on delete cascade,
  key text not null,
  buyer text not null,
  item text not null,
  quantity integer not null check (quantity > 0),
  gross integer not null check (gross > 0),
  net integer not null check (net >= 0 and net <= gross),
  paid_at timestamptz,
  created_at timestamptz not null default now(),
  unique (profile_id, key)
);
create index stackacres_sale_receipts_unpaid_idx on public.stackacres_sale_receipts (created_at) where paid_at is null;
alter table public.stackacres_sale_receipts enable row level security;
revoke all on public.stackacres_sale_receipts from anon, authenticated;
grant select on public.stackacres_sale_receipts to service_role;
grant update (paid_at) on public.stackacres_sale_receipts to service_role;

create function public.record_stackacres_sale(p_farm uuid, p_generation uuid, p_key text, p_buyer text,
  p_item text, p_quantity integer, p_price integer, p_day date, p_fee integer)
returns jsonb language plpgsql security definer set search_path = public
as $$
declare
  receipt public.stackacres_sale_receipts;
  upkeep integer;
begin
  -- Same lock order as a farm reset: the save slot, then the farm's revision.
  perform 1 from public.stackacres_save_slots
    where farm_profile_id = p_farm and generation = p_generation and not farm_cleared
    for share;
  if not found then return jsonb_build_object('kind', 'stale'); end if;
  perform public.lock_homestead_revision(p_farm);
  perform 1 from public.homestead_action_revisions where profile_id = p_farm for update;

  select * into receipt from public.stackacres_sale_receipts where profile_id = p_farm and key = p_key;
  if found then
    if receipt.buyer <> p_buyer or receipt.item <> p_item or receipt.quantity <> p_quantity then
      return jsonb_build_object('kind', 'conflict');
    end if;
    return jsonb_build_object('kind', 'replay', 'receipt', to_jsonb(receipt));
  end if;

  update public.homestead_processing_inventory
     set quantity = quantity - p_quantity, updated_at = now()
   where profile_id = p_farm and item = p_item and quantity >= p_quantity;
  if not found then return jsonb_build_object('kind', 'short'); end if;

  upkeep := public.take_homestead_upkeep(p_farm, p_day, p_fee, p_quantity * p_price);
  insert into public.stackacres_sale_receipts (profile_id, key, buyer, item, quantity, gross, net)
  values (p_farm, p_key, p_buyer, p_item, p_quantity, p_quantity * p_price, p_quantity * p_price - upkeep)
  returning * into receipt;
  update public.homestead_action_revisions set rev = rev + 1 where profile_id = p_farm;
  return jsonb_build_object('kind', 'sold', 'receipt', to_jsonb(receipt));
end;
$$;
revoke all on function public.record_stackacres_sale(uuid, uuid, text, text, text, integer, integer, date, integer)
  from public, anon, authenticated;
grant execute on function public.record_stackacres_sale(uuid, uuid, text, text, text, integer, integer, date, integer)
  to service_role;
