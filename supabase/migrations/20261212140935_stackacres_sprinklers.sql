/* -------------------------------------------------------------------- */
/* Sprinklers the player builds: one row each, paid for in Wood / Stone  */
/* -------------------------------------------------------------------- */

-- One row per (profile, soil square). tx/ty are soil tiles, the lattice the
-- beds are on (lib/stackacres/sprinklers.ts). Where one may go is application
-- code's call (open grass); the place function below only refuses a square a
-- bed, a fence piece or another sprinkler already holds.
create table public.homestead_sprinklers (
  profile_id uuid not null references public.profiles(id) on delete cascade,
  tx integer not null,
  ty integer not null,
  kind text not null check (kind in ('wooden', 'stone')),
  created_at timestamptz not null default now(),
  primary key (profile_id, tx, ty)
);

comment on table public.homestead_sprinklers is
  'One sprinkler per row on a profile''s Homestead, by soil square. Written only by place_homestead_sprinkler and remove_homestead_sprinkler, which move the Wood and Stone in the same transaction.';

alter table public.homestead_sprinklers enable row level security;
revoke all on public.homestead_sprinklers from anon, authenticated;

-- Puts one sprinkler up and takes its materials, in one transaction, so one
-- is never standing without having been paid for. One farm's placements are
-- serialised so the cap holds under two taps at once.
--
-- p_map_tx / p_map_ty are the same square on the map grid, which is where
-- fence pieces are kept.
--
-- Returns 'placed', or why not: 'taken' (a bed, a fence piece or a sprinkler
-- is there), 'full' (at the cap), 'short' (not enough Wood or Stone).
create or replace function public.place_homestead_sprinkler(
  p_profile_id uuid,
  p_tx integer,
  p_ty integer,
  p_map_tx integer,
  p_map_ty integer,
  p_kind text,
  p_wood integer,
  p_stone integer,
  p_cap integer
)
returns text
language plpgsql
security definer
set search_path to 'public'
as $$
begin
  perform pg_advisory_xact_lock(hashtext('homestead_sprinklers:' || p_profile_id::text));

  if exists (select 1 from public.homestead_sprinklers where profile_id = p_profile_id and tx = p_tx and ty = p_ty)
     or exists (select 1 from public.homestead_soil_tiles where profile_id = p_profile_id and tx = p_tx and ty = p_ty)
     or exists (select 1 from public.homestead_fences where profile_id = p_profile_id and tx = p_map_tx and ty = p_map_ty)
  then
    return 'taken';
  end if;

  if (select count(*) from public.homestead_sprinklers where profile_id = p_profile_id) >= p_cap then
    return 'full';
  end if;

  if p_wood > 0 then
    update public.homestead_processing_inventory
       set quantity = quantity - p_wood, updated_at = now()
     where profile_id = p_profile_id and item = 'wood' and quantity >= p_wood;
    if not found then
      return 'short';
    end if;
  end if;

  if p_stone > 0 then
    update public.homestead_processing_inventory
       set quantity = quantity - p_stone, updated_at = now()
     where profile_id = p_profile_id and item = 'stone' and quantity >= p_stone;
    if not found then
      -- The Wood already left in this transaction; raising rolls it back.
      raise exception 'short of stone' using errcode = 'P0001';
    end if;
  end if;

  insert into public.homestead_sprinklers (profile_id, tx, ty, kind) values (p_profile_id, p_tx, p_ty, p_kind);
  return 'placed';
exception
  when sqlstate 'P0001' then
    return 'short';
end;
$$;

-- Picks one sprinkler up and gives its materials back, in one transaction.
-- The delete returns the row at most once, so two taps cannot both be paid.
-- p_costs is { "wooden": { "wood": 10, "stone": 0 }, ... }, read by the row's own kind.
create or replace function public.remove_homestead_sprinkler(
  p_profile_id uuid,
  p_tx integer,
  p_ty integer,
  p_costs jsonb
)
returns boolean
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_kind text;
  v_wood integer;
  v_stone integer;
begin
  delete from public.homestead_sprinklers
   where profile_id = p_profile_id and tx = p_tx and ty = p_ty
  returning kind into v_kind;
  if v_kind is null then
    return false;
  end if;

  v_wood := coalesce((p_costs -> v_kind ->> 'wood')::integer, 0);
  v_stone := coalesce((p_costs -> v_kind ->> 'stone')::integer, 0);

  if v_wood > 0 then
    insert into public.homestead_processing_inventory as inv (profile_id, item, quantity)
    values (p_profile_id, 'wood', v_wood)
    on conflict (profile_id, item) do update set quantity = inv.quantity + v_wood, updated_at = now();
  end if;
  if v_stone > 0 then
    insert into public.homestead_processing_inventory as inv (profile_id, item, quantity)
    values (p_profile_id, 'stone', v_stone)
    on conflict (profile_id, item) do update set quantity = inv.quantity + v_stone, updated_at = now();
  end if;
  return true;
end;
$$;

revoke execute on function public.place_homestead_sprinkler(uuid, integer, integer, integer, integer, text, integer, integer, integer) from public, anon, authenticated;
revoke execute on function public.remove_homestead_sprinkler(uuid, integer, integer, jsonb) from public, anon, authenticated;
grant execute on function public.place_homestead_sprinkler(uuid, integer, integer, integer, integer, text, integer, integer, integer) to service_role;
grant execute on function public.remove_homestead_sprinkler(uuid, integer, integer, jsonb) to service_role;
