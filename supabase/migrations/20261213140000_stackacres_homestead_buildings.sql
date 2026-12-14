-- Step 9: make the player's building inventory work on both playable maps.
-- Existing Far Field rows remain valid and default to the Far Field.

alter table public.empire_buildings
  add column if not exists area text not null default 'empire';

alter table public.empire_buildings
  drop constraint if exists empire_buildings_kind_check;

alter table public.empire_buildings
  add constraint empire_buildings_kind_check
  check (kind in ('coop', 'barn', 'pen', 'greenhouse', 'fence', 'doghouse'));

alter table public.empire_buildings
  add constraint empire_buildings_area_check
  check (area in ('homestead', 'empire'));

-- The original RPC remains available for old deployed clients. New clients use
-- this area-aware overload; application code still performs the full map and
-- zoning validation before calling it.
create or replace function public.place_empire_building(
  p_profile_id uuid,
  p_id uuid,
  p_kind text,
  p_area text,
  p_tx integer,
  p_ty integer,
  p_w integer,
  p_h integer,
  p_expected text
)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  placed_id uuid;
  actual_layout text;
begin
  if p_area not in ('homestead', 'empire') then
    raise exception 'invalid building area';
  end if;

  perform pg_advisory_xact_lock(hashtext('empire_buildings:' || p_profile_id::text));

  select coalesce(string_agg(
    b.id::text || ':' || b.area || ':' || b.tx::text || ':' || b.ty::text,
    ',' order by b.id::text
  ), '')
  into actual_layout
  from public.empire_buildings b
  where b.profile_id = p_profile_id and b.tx is not null and b.ty is not null;

  if actual_layout <> coalesce(p_expected, '') then return 'stale'; end if;

  if exists (
    select 1 from public.empire_buildings b
    where b.profile_id = p_profile_id
      and b.area = p_area
      and b.tx is not null and b.ty is not null
      and (p_id is null or b.id <> p_id)
      and b.tx < p_tx + p_w and p_tx < b.tx + b.w
      and b.ty < p_ty + p_h and p_ty < b.ty + b.h
  ) then return 'overlap'; end if;

  if p_id is null then
    insert into public.empire_buildings(profile_id, kind, area, tx, ty, w, h)
    values (p_profile_id, p_kind, p_area, p_tx, p_ty, p_w, p_h)
    returning id into placed_id;
    return placed_id::text;
  end if;

  update public.empire_buildings
  set kind = p_kind, area = p_area, tx = p_tx, ty = p_ty, w = p_w, h = p_h, updated_at = now()
  where profile_id = p_profile_id and id = p_id;
  if not found then return 'missing'; end if;
  return p_id::text;
end;
$$;

revoke execute on function public.place_empire_building(uuid, uuid, text, text, integer, integer, integer, integer, text) from public, anon, authenticated;
grant execute on function public.place_empire_building(uuid, uuid, text, text, integer, integer, integer, integer, text) to service_role;
