-- Two limits counted per player, across all of their farms: crop Gold at the town counters, and city homes.
-- Additive, so apply it before deploying the code.

-- Keyed on the player under another column name, so deleting a farm does not clear the day's count.
create table public.stackacres_crop_sale_days (
  owner_profile_id uuid not null references public.profiles(id) on delete cascade,
  day date not null,
  gold integer not null default 0 check (gold >= 0),
  primary key (owner_profile_id, day)
);
alter table public.stackacres_crop_sale_days enable row level security;
revoke all on public.stackacres_crop_sale_days from public, anon, authenticated;
grant select on public.stackacres_crop_sale_days to service_role;

-- record_stackacres_sale with the crop limit. p_crop_full is null for goods the limit leaves alone. Otherwise units
-- sell at p_price until the player has sold p_crop_full Gold of crops that day, and at p_crop_percent of it after.
-- lib/stackacres/crop-pay.ts works out the same sum.
create function public.record_stackacres_sale_v2(p_farm uuid, p_generation uuid, p_key text, p_buyer text,
  p_item text, p_quantity integer, p_price integer, p_day date, p_fee integer,
  p_crop_full integer, p_crop_percent integer)
returns jsonb language plpgsql security definer set search_path = public
as $$
declare
  receipt public.stackacres_sale_receipts;
  owner uuid;
  sold integer;
  at_full integer;
  total integer := p_quantity * p_price;
  upkeep integer;
begin
  -- Same lock order as a farm reset: the save slot, then the farm's revision. The player's day comes last.
  select owner_profile_id into owner from public.stackacres_save_slots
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

  if p_crop_full is not null then
    insert into public.stackacres_crop_sale_days (owner_profile_id, day) values (owner, p_day) on conflict do nothing;
    select gold into sold from public.stackacres_crop_sale_days where owner_profile_id = owner and day = p_day for update;
    at_full := least(p_quantity, ceil(greatest(0, p_crop_full - sold)::numeric / p_price)::integer);
    if at_full < p_quantity then
      total := at_full * p_price + greatest(1, floor((p_quantity - at_full)::numeric * p_price * p_crop_percent / 100)::integer);
    end if;
    update public.stackacres_crop_sale_days set gold = gold + total where owner_profile_id = owner and day = p_day;
  end if;

  upkeep := public.take_homestead_upkeep(p_farm, p_day, p_fee, total);
  insert into public.stackacres_sale_receipts (profile_id, key, buyer, item, quantity, gross, net)
  values (p_farm, p_key, p_buyer, p_item, p_quantity, total, total - upkeep)
  returning * into receipt;
  update public.homestead_action_revisions set rev = rev + 1 where profile_id = p_farm;
  return jsonb_build_object('kind', 'sold', 'receipt', to_jsonb(receipt));
end;
$$;
revoke all on function public.record_stackacres_sale_v2(uuid, uuid, text, text, text, integer, integer, date, integer, integer, integer)
  from public, anon, authenticated;
grant execute on function public.record_stackacres_sale_v2(uuid, uuid, text, text, text, integer, integer, date, integer, integer, integer)
  to service_role;

-- What this farm's player has used of both limits: crop Gold sold on p_day, and homes owned on their other farms.
create function public.read_stackacres_player_limits(p_farm uuid, p_day date)
returns jsonb language sql stable security invoker set search_path = public
as $$
  with me as (select owner_profile_id as id from public.stackacres_save_slots where farm_profile_id = p_farm)
  select jsonb_build_object(
    'crop_gold', coalesce((select gold from public.stackacres_crop_sale_days d join me on d.owner_profile_id = me.id where d.day = p_day), 0),
    'homes_elsewhere', (select count(*) from public.homestead_city_homes h
      join public.stackacres_save_slots s on s.farm_profile_id = h.profile_id
      join me on s.owner_profile_id = me.id
      where h.profile_id <> p_farm and h.purchased_at is not null)
  );
$$;
revoke all on function public.read_stackacres_player_limits(uuid, date) from public, anon, authenticated;
grant execute on function public.read_stackacres_player_limits(uuid, date) to service_role;
