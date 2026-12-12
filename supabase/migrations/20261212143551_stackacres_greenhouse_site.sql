-- The Greenhouse is placed by the player now (lib/stackacres/greenhouse-site.ts), not drawn on the map,
-- so the row keeps the Homestead map square its plan's top-left corner stands on.
--
-- Not null with no default on purpose: production holds no Greenhouse rows, and a database that does
-- should fail here rather than have a Greenhouse invented for it.

alter table public.homestead_greenhouse
  add column tx integer not null check (tx between 0 and 63),
  add column ty integer not null check (ty between 0 and 51);

comment on column public.homestead_greenhouse.tx is
  'Homestead map column of the top-left square of the Greenhouse''s 5 by 4 plan. The app checks the yard rules; this only keeps it on the map.';
comment on column public.homestead_greenhouse.ty is
  'Homestead map row of the top-left square of the Greenhouse''s plan.';

-- The one-argument build is replaced, not overloaded, so nothing can build without choosing a square.
drop function public.build_homestead_greenhouse(uuid);

create or replace function public.build_homestead_greenhouse(
  p_profile_id uuid,
  p_tx integer,
  p_ty integer
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  flour_needed integer := 20; -- Keep in step with GREENHOUSE_BUILD_COST in lib/stackacres/greenhouse.ts.
  cloth_needed integer := 12;
  flour_qty integer;
  cloth_qty integer;
begin
  perform pg_advisory_xact_lock(hashtext(p_profile_id::text || ':greenhouse'));

  if exists (select 1 from public.homestead_greenhouse where profile_id = p_profile_id) then
    return false;
  end if;

  select quantity into flour_qty
  from public.homestead_processing_inventory
  where profile_id = p_profile_id and item = 'flour'
  for update;

  select quantity into cloth_qty
  from public.homestead_processing_inventory
  where profile_id = p_profile_id and item = 'cloth'
  for update;

  if coalesce(flour_qty, 0) < flour_needed or coalesce(cloth_qty, 0) < cloth_needed then
    raise exception 'Not enough materials for a Greenhouse (need % Flour, % Cloth)', flour_needed, cloth_needed
      using errcode = 'check_violation';
  end if;

  perform public.adjust_homestead_processing_inventory(p_profile_id, 'flour', -flour_needed);
  perform public.adjust_homestead_processing_inventory(p_profile_id, 'cloth', -cloth_needed);

  insert into public.homestead_greenhouse (profile_id, tx, ty) values (p_profile_id, p_tx, p_ty);

  return true;
end;
$$;

comment on function public.build_homestead_greenhouse(uuid, integer, integer) is
  'Builds a player''s Greenhouse exactly once, at the given map square: an advisory lock serializes concurrent attempts, FOR UPDATE locks the Flour/Cloth rows, both are debited and the row is inserted in one transaction. Returns false (spending nothing) if one already exists; raises check_violation (spending nothing) if the materials are short. The Gold is taken by the app before this runs and given back if it does not build.';

-- `public` is load-bearing: see 20260905120146_stackacres_greenhouse.sql. Verify with proacl after applying.
revoke all on function public.build_homestead_greenhouse(uuid, integer, integer) from public, anon, authenticated;
