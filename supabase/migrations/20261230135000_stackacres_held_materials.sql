-- A purchase that costs Wood or Stone takes them before its Gold. When a server died part way the nightly job gave
-- the Gold back, but the materials were gone. They are now set aside in a row of their own while the purchase is
-- made: the row goes when it lands, and one left behind is put back in the pack, as the Gold is.
-- Service-role only; no Gold lives here.
create table public.homestead_held_goods (
  profile_id uuid not null references public.profiles(id) on delete cascade,
  key text not null check (char_length(key) between 8 and 80),
  goods jsonb not null check (jsonb_typeof(goods) = 'array'),
  created_at timestamptz not null default now(),
  primary key (profile_id, key)
);
create index homestead_held_goods_age on public.homestead_held_goods (created_at);

comment on table public.homestead_held_goods is
  'Materials taken for a farm purchase still being made. A row over 15 minutes old belongs to one that was cut off, and is put back in the pack.';

alter table public.homestead_held_goods enable row level security;
revoke all on public.homestead_held_goods from public, anon, authenticated;
grant select, insert, delete on public.homestead_held_goods to service_role;

-- Tried again under the same key, it takes nothing more.
create function public.hold_homestead_goods(p_profile_id uuid, p_goods jsonb, p_key text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_short text;
begin
  perform public.lock_homestead_revision(p_profile_id);
  perform 1 from public.homestead_held_goods where profile_id = p_profile_id and key = p_key;
  if found then
    return jsonb_build_object('status', 'held');
  end if;
  v_short := public.take_homestead_goods(p_profile_id, p_goods);
  if v_short is not null then
    return jsonb_build_object('status', 'short', 'item', v_short);
  end if;
  insert into public.homestead_held_goods (profile_id, key, goods) values (p_profile_id, p_key, p_goods);
  perform public.bump_homestead_action_revision(p_profile_id);
  return jsonb_build_object('status', 'held');
end;
$$;

-- The purchase landed, so the materials are spent; or it did not, and they go back. Whichever runs first decides:
-- the row is gone after it, so neither can follow the other.
create function public.settle_homestead_held_goods(p_profile_id uuid, p_key text, p_spent boolean)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_goods jsonb;
begin
  if p_spent is null then
    raise exception 'Say whether it was spent' using errcode = '22023';
  end if;
  perform public.lock_homestead_revision(p_profile_id);
  delete from public.homestead_held_goods
   where profile_id = p_profile_id and key = p_key
  returning goods into v_goods;
  if v_goods is null then
    return jsonb_build_object('status', 'gone');
  end if;
  if not p_spent then
    perform public.adjust_homestead_processing_inventory(p_profile_id, g ->> 'item', (g ->> 'quantity')::integer)
    from jsonb_array_elements(v_goods) as g;
    perform public.bump_homestead_action_revision(p_profile_id);
  end if;
  return jsonb_build_object('status', case when p_spent then 'spent' else 'returned' end);
end;
$$;

-- Puts back what purchases cut off over 15 minutes ago left behind, for one farm or for all of them.
create function public.return_stranded_homestead_goods(p_profile_id uuid default null)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_row record;
  v_returned integer := 0;
begin
  for v_row in
    select h.profile_id, h.key
    from public.homestead_held_goods as h
    where h.created_at < now() - interval '15 minutes' and (p_profile_id is null or h.profile_id = p_profile_id)
    -- By farm, so two sweeps at once take the farms' locks in the same order.
    order by h.profile_id, h.created_at
    limit 500
  loop
    if public.settle_homestead_held_goods(v_row.profile_id, v_row.key, false) ->> 'status' = 'returned' then
      v_returned := v_returned + 1;
    end if;
  end loop;
  return v_returned;
end;
$$;

revoke all on function public.hold_homestead_goods(uuid, jsonb, text) from public, anon, authenticated;
revoke all on function public.settle_homestead_held_goods(uuid, text, boolean) from public, anon, authenticated;
revoke all on function public.return_stranded_homestead_goods(uuid) from public, anon, authenticated;
grant execute on function public.hold_homestead_goods(uuid, jsonb, text) to service_role;
grant execute on function public.settle_homestead_held_goods(uuid, text, boolean) to service_role;
grant execute on function public.return_stranded_homestead_goods(uuid) to service_role;
