-- A wood swing spent energy, then wrote the tree and Wood, then (separately) added XP, with a refund
-- if the swing missed. A crash between steps lost energy or XP. These wrap the already-shipped chop
-- and mine functions so the energy, the tree or boulder, the pay, the XP and the revision commit in
-- one transaction. A swing that does not land changes nothing, so there is no refund to get wrong.
--
-- Energy keeps its anchor-plus-regen model: the server works out the new anchor from the regen math
-- and the database only checks the version and writes it, the same split eat_homestead_food uses.

create or replace function public.chop_stackacres_wood_node_spend(
  p_profile_id uuid,
  p_node_id text,
  p_expected_version bigint,
  p_next_hits integer,
  p_next_felled_at timestamptz,
  p_wood integer,
  p_expected_energy_version bigint,
  p_energy_level integer,
  p_energy_updated_at timestamptz,
  p_xp integer
)
returns table (
  status text,
  hits_remaining integer,
  felled_at timestamptz,
  version bigint,
  revision bigint
)
language plpgsql
security definer
set search_path = public
as $$
#variable_conflict use_column
declare
  v_energy_version bigint;
  c record;
begin
  if p_energy_level < 0 or p_energy_level > 100 or p_xp < 0 or p_xp > 1000 then
    raise exception 'Invalid swing' using errcode = '22023';
  end if;

  perform public.lock_homestead_revision(p_profile_id);

  select e.version into v_energy_version
    from public.homestead_energy as e
   where e.profile_id = p_profile_id;
  if coalesce(v_energy_version, 0) <> p_expected_energy_version then
    return query select 'energy_stale'::text, null::integer, null::timestamptz, null::bigint, null::bigint;
    return;
  end if;

  select * into c from public.chop_stackacres_wood_node(
    p_profile_id, p_node_id, p_expected_version, p_next_hits, p_next_felled_at, p_wood);

  if not c.landed then
    return query select 'node_stale'::text, c.hits_remaining, c.felled_at, c.version, null::bigint;
    return;
  end if;

  if v_energy_version is null then
    insert into public.homestead_energy (profile_id, level, updated_at, version)
    values (p_profile_id, p_energy_level, p_energy_updated_at, 1);
  else
    update public.homestead_energy
       set level = p_energy_level, updated_at = p_energy_updated_at, version = v_energy_version + 1
     where profile_id = p_profile_id;
  end if;

  if p_xp >= 1 then
    perform public.add_homestead_skill_xp(p_profile_id, 'forestry', p_xp);
  end if;

  return query select 'landed'::text, c.hits_remaining, c.felled_at, c.version, c.revision;
end;
$$;

create or replace function public.mine_stackacres_stone_node_with_xp(
  p_profile_id uuid,
  p_node_id text,
  p_quality text,
  p_now timestamptz,
  p_xp_swing integer,
  p_xp_break integer
)
returns table (
  landed boolean,
  broke boolean,
  yield_amount integer,
  node_id text,
  hits_remaining smallint,
  broken_at timestamptz,
  version integer,
  revision bigint
)
language plpgsql
security definer
set search_path = public
as $$
#variable_conflict use_column
declare
  m record;
  v_xp integer;
begin
  if p_xp_swing < 0 or p_xp_break < 0 or p_xp_swing > 1000 or p_xp_break > 1000 then
    raise exception 'Invalid swing' using errcode = '22023';
  end if;

  select * into m from public.mine_stackacres_stone_node_for_profile(p_profile_id, p_node_id, p_quality, p_now);

  if m.landed then
    v_xp := p_xp_swing + case when m.broke then p_xp_break else 0 end;
    if v_xp >= 1 then
      perform public.add_homestead_skill_xp(p_profile_id, 'forestry', v_xp);
    end if;
  end if;

  return query select m.landed, m.broke, m.yield_amount, m.node_id,
                      m.hits_remaining, m.broken_at, m.version, m.revision;
end;
$$;

revoke all on function public.chop_stackacres_wood_node_spend(uuid, text, bigint, integer, timestamptz, integer, bigint, integer, timestamptz, integer) from public, anon, authenticated;
revoke all on function public.mine_stackacres_stone_node_with_xp(uuid, text, text, timestamptz, integer, integer) from public, anon, authenticated;
grant execute on function public.chop_stackacres_wood_node_spend(uuid, text, bigint, integer, timestamptz, integer, bigint, integer, timestamptz, integer) to service_role;
grant execute on function public.mine_stackacres_stone_node_with_xp(uuid, text, text, timestamptz, integer, integer) to service_role;
