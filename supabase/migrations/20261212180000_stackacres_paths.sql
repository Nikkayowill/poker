/* -------------------------------------------------------------------- */
/* Cobblestone paths the player lays: one row each, paid for in Stone    */
/* -------------------------------------------------------------------- */

-- One row per (profile, map square). tx/ty are map tiles of the shared plane
-- (lib/stackacres/cobblestone.ts), the same squares fence pieces are kept on, so
-- the Far Field's squares sit well to the right of the Homestead's. Where one
-- may go is application code's call (open grass); the place function below
-- only refuses a square a bed, a fence piece, a sprinkler or another path
-- already holds.
create table public.homestead_paths (
  profile_id uuid not null references public.profiles(id) on delete cascade,
  tx integer not null,
  ty integer not null,
  created_at timestamptz not null default now(),
  primary key (profile_id, tx, ty)
);

comment on table public.homestead_paths is
  'One cobblestone path piece per row on a profile''s farm, by map square. Written only by place_homestead_path and remove_homestead_path, which move the Stone in the same transaction.';

alter table public.homestead_paths enable row level security;
revoke all on public.homestead_paths from anon, authenticated;

-- Lays one piece and takes its Stone, in one transaction, so one is never
-- down without having been paid for. One farm's placements are serialised so
-- the cap holds under two taps at once.
--
-- p_soil_tx / p_soil_ty are the same square on the soil lattice, which is where
-- beds and sprinklers are kept.
--
-- Returns 'placed', or why not: 'taken' (a bed, a fence piece, a sprinkler or
-- a path is there), 'full' (at the cap), 'short' (not enough Stone).
create or replace function public.place_homestead_path(
  p_profile_id uuid,
  p_tx integer,
  p_ty integer,
  p_soil_tx integer,
  p_soil_ty integer,
  p_stone integer,
  p_cap integer
)
returns text
language plpgsql
security definer
set search_path to 'public'
as $$
begin
  perform pg_advisory_xact_lock(hashtext('homestead_paths:' || p_profile_id::text));

  if exists (select 1 from public.homestead_paths where profile_id = p_profile_id and tx = p_tx and ty = p_ty)
     or exists (select 1 from public.homestead_soil_tiles where profile_id = p_profile_id and tx = p_soil_tx and ty = p_soil_ty)
     or exists (select 1 from public.homestead_sprinklers where profile_id = p_profile_id and tx = p_soil_tx and ty = p_soil_ty)
     or exists (select 1 from public.homestead_fences where profile_id = p_profile_id and tx = p_tx and ty = p_ty)
  then
    return 'taken';
  end if;

  if (select count(*) from public.homestead_paths where profile_id = p_profile_id) >= p_cap then
    return 'full';
  end if;

  if p_stone > 0 then
    update public.homestead_processing_inventory
       set quantity = quantity - p_stone, updated_at = now()
     where profile_id = p_profile_id and item = 'stone' and quantity >= p_stone;
    if not found then
      return 'short';
    end if;
  end if;

  insert into public.homestead_paths (profile_id, tx, ty) values (p_profile_id, p_tx, p_ty);
  return 'placed';
end;
$$;

-- Picks one piece up and gives its Stone back, in one transaction. The
-- delete returns the row at most once, so two taps cannot both be paid.
create or replace function public.remove_homestead_path(
  p_profile_id uuid,
  p_tx integer,
  p_ty integer,
  p_stone integer
)
returns boolean
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_count integer;
begin
  delete from public.homestead_paths
   where profile_id = p_profile_id and tx = p_tx and ty = p_ty;
  get diagnostics v_count = row_count;
  if v_count = 0 then
    return false;
  end if;

  if p_stone > 0 then
    insert into public.homestead_processing_inventory as inv (profile_id, item, quantity)
    values (p_profile_id, 'stone', p_stone)
    on conflict (profile_id, item) do update set quantity = inv.quantity + p_stone, updated_at = now();
  end if;
  return true;
end;
$$;

revoke execute on function public.place_homestead_path(uuid, integer, integer, integer, integer, integer, integer) from public, anon, authenticated;
revoke execute on function public.remove_homestead_path(uuid, integer, integer, integer) from public, anon, authenticated;
grant execute on function public.place_homestead_path(uuid, integer, integer, integer, integer, integer, integer) to service_role;
grant execute on function public.remove_homestead_path(uuid, integer, integer, integer) to service_role;
