-- More than one kind of path tile. Only cobblestone costs Stone, so picking a
-- piece up gives Stone back only for cobblestone.

alter table public.homestead_paths
  add column kind text not null default 'cobble'
  constraint homestead_paths_kind_check
  check (kind in ('cobble', 'dirt', 'clay', 'sand', 'planks', 'flagstone', 'herringbone', 'decking'));

comment on table public.homestead_paths is
  'One path or floor tile per row on a profile''s farm, by map square. Written only by place_homestead_path and remove_homestead_path, which move any Stone in the same transaction.';

-- Code from before this change calls without p_kind and gets cobblestone.
drop function public.place_homestead_path(uuid, integer, integer, integer, integer, integer, integer);

create function public.place_homestead_path(
  p_profile_id uuid,
  p_tx integer,
  p_ty integer,
  p_soil_tx integer,
  p_soil_ty integer,
  p_stone integer,
  p_cap integer,
  p_kind text default 'cobble'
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

  insert into public.homestead_paths (profile_id, tx, ty, kind) values (p_profile_id, p_tx, p_ty, p_kind);
  return 'placed';
end;
$$;

-- p_stone is what a cobblestone piece gives back. The other kinds were free.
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
  v_kind text;
begin
  delete from public.homestead_paths
   where profile_id = p_profile_id and tx = p_tx and ty = p_ty
  returning kind into v_kind;
  if v_kind is null then
    return false;
  end if;

  if v_kind = 'cobble' and p_stone > 0 then
    insert into public.homestead_processing_inventory as inv (profile_id, item, quantity)
    values (p_profile_id, 'stone', p_stone)
    on conflict (profile_id, item) do update set quantity = inv.quantity + p_stone, updated_at = now();
  end if;
  return true;
end;
$$;

revoke execute on function public.place_homestead_path(uuid, integer, integer, integer, integer, integer, integer, text) from public, anon, authenticated;
revoke execute on function public.remove_homestead_path(uuid, integer, integer, integer) from public, anon, authenticated;
grant execute on function public.place_homestead_path(uuid, integer, integer, integer, integer, integer, integer, text) to service_role;
grant execute on function public.remove_homestead_path(uuid, integer, integer, integer) to service_role;
