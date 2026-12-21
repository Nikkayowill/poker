-- Atomic commits for StackAcres saves.
--
-- Three things used to be several round trips with a gap between them:
--   * the look (profiles.avatar_config.farmer) was read, merged in the server and
--     written back, so two tabs could overwrite each other;
--   * resetting a save could wipe a farm another tab had just played;
--   * a landed swing wrote the node, then credited the shelf, then bumped the
--     revision as separate calls, so a failure in between spent the swing and paid
--     nothing.
-- Each is now one function, so it commits whole or not at all. Every function here is new
-- (old names untouched) so the previous app build keeps working while this deploys.

-- 0. The Mine's swing function could never land a swing. Its `version = version + 1` and
-- `returning version` read as ambiguous between the table column and the function's own `version`
-- output column, which Postgres rejects when a swing lands (every node in production still shows
-- version 0 and 4 hits). Same body as 20260919030825, with `use_column` so a bare `version` means
-- the column. The mine wrapper below calls this function, so it has to be right first.
create or replace function public.mine_stackacres_stone_node(
  p_node_id text,
  p_quality text,
  p_now timestamptz
)
returns table (
  landed boolean,
  broke boolean,
  yield_amount integer,
  node_id text,
  hits_remaining smallint,
  broken_at timestamptz,
  version integer
)
language plpgsql
security definer
set search_path = public
as $$
#variable_conflict use_column
declare
  v_row public.homestead_stone_nodes%rowtype;
  v_hits_to_break constant smallint := 4;
  v_regrow_ms constant bigint := 18 * 60 * 1000;
  v_yield integer;
begin
  if p_quality not in ('hit', 'sweet') then
    raise exception 'Invalid swing quality' using errcode = '22023';
  end if;

  select * into v_row
  from public.homestead_stone_nodes
  where public.homestead_stone_nodes.node_id = p_node_id
  for update;

  if not found then
    raise exception 'No such stone node' using errcode = '22023';
  end if;

  -- Regrow first, under the same lock, so two racing swings can never both
  -- "discover" the same regrow and both take a fresh node's first hit twice.
  if v_row.broken_at is not null
     and extract(epoch from (p_now - v_row.broken_at)) * 1000 >= v_regrow_ms then
    v_row.hits_remaining := v_hits_to_break;
    v_row.broken_at := null;
  end if;

  if v_row.broken_at is not null or v_row.hits_remaining <= 0 then
    -- Already broken, not yet regrown: the swing does not land. Nothing is
    -- spent or paid, and the row is still written back so a regrow applied
    -- above (if any) is not lost.
    update public.homestead_stone_nodes
    set hits_remaining = v_row.hits_remaining,
        broken_at = v_row.broken_at,
        updated_at = p_now
    where public.homestead_stone_nodes.node_id = p_node_id;

    return query select false, false, 0, v_row.node_id, v_row.hits_remaining, v_row.broken_at, v_row.version;
    return;
  end if;

  v_yield := case p_quality when 'sweet' then 2 else 1 end;
  v_row.hits_remaining := v_row.hits_remaining - 1;

  if v_row.hits_remaining <= 0 then
    v_row.broken_at := p_now;
  end if;

  update public.homestead_stone_nodes
  set hits_remaining = v_row.hits_remaining,
      broken_at = v_row.broken_at,
      version = version + 1,
      updated_at = p_now
  where public.homestead_stone_nodes.node_id = p_node_id
  returning version into v_row.version;

  return query
    select true, (v_row.broken_at is not null), v_yield, v_row.node_id, v_row.hits_remaining, v_row.broken_at, v_row.version;
end;
$$;

-- Lock order. Every function here that touches a farm's data takes that farm's revision row FIRST,
-- then its data rows. A reset wipes data and a swing writes it, and two functions that took those
-- locks in opposite orders deadlocked under load. The revision row is the one every action already
-- ends up holding when it bumps, so taking it first adds no waiting that was not already there.
create or replace function public.lock_homestead_revision(p_profile_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  -- Only for a profile that exists: the counter references profiles, and an unknown id should fall
  -- through to the caller's own "nothing to do" answer instead of a foreign-key error.
  insert into public.homestead_action_revisions (profile_id, rev)
  select p_profile_id, 0
  where exists (select 1 from public.profiles where id = p_profile_id)
  on conflict (profile_id) do nothing;

  perform 1 from public.homestead_action_revisions where profile_id = p_profile_id for update;
end;
$$;

-- 1. The look: compare-and-swap on a per-profile revision.
-- A new column with a constant default is a metadata change in Postgres, so existing rows
-- read 1 without a rewrite or a backfill pass.
alter table public.profiles
  add column if not exists farmer_look_rev bigint not null default 1;

create or replace function public.save_farmer_wardrobe(
  p_profile_id uuid,
  p_expected_revision bigint,
  p_state jsonb
)
returns table (ok boolean, revision bigint, state jsonb)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_rev bigint;
  v_current jsonb;
begin
  -- The WHERE is the compare. Two saves holding the same revision both reach this
  -- statement; the row lock makes the second wait, then re-test the predicate against
  -- the new revision and match nothing.
  update public.profiles as p
     set avatar_config = (case when jsonb_typeof(p.avatar_config) = 'object' then p.avatar_config else '{}'::jsonb end)
                         || jsonb_build_object('farmer', p_state),
         farmer_look_rev = p.farmer_look_rev + 1
   where p.id = p_profile_id
     and p.farmer_look_rev = p_expected_revision
  returning p.farmer_look_rev into v_rev;

  if found then
    return query select true, v_rev, p_state;
    return;
  end if;

  select p.farmer_look_rev, p.avatar_config -> 'farmer'
    into v_rev, v_current
    from public.profiles as p
   where p.id = p_profile_id;

  if not found then
    raise exception 'Player profile not found' using errcode = 'P0002';
  end if;

  return query select false, v_rev, v_current;
end;
$$;

-- 2. Resetting a save: refuse when the farm moved since the player looked.
-- The farm's revision is the counter every completed action bumps
-- (homestead_action_revisions). A missing row is a farm never acted on: 0.
create or replace function public.list_stackacres_save_slots_v2(p_owner_profile_id uuid)
returns table (
  slot_number smallint,
  farm_profile_id uuid,
  farm_name varchar,
  last_played_at timestamptz,
  farm_revision bigint
)
language plpgsql
security definer
set search_path = public
as $$
#variable_conflict use_column
begin
  perform public.list_stackacres_save_slots(p_owner_profile_id);

  return query
  select s.slot_number, s.farm_profile_id, s.farm_name, s.last_played_at,
         coalesce(r.rev, 0)::bigint
  from public.stackacres_save_slots as s
  left join public.homestead_action_revisions as r on r.profile_id = s.farm_profile_id
  where s.owner_profile_id = p_owner_profile_id
  order by s.slot_number;
end;
$$;

create or replace function public.reset_stackacres_save_slot_if_unchanged(
  p_owner_profile_id uuid,
  p_slot_number smallint,
  p_expected_farm_revision bigint
)
returns table (ok boolean, farm_revision bigint, was_reset boolean)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_farm uuid;
  v_rev bigint;
begin
  if p_slot_number < 1 or p_slot_number > 3 then
    raise exception 'Invalid save slot' using errcode = '22023';
  end if;

  select s.farm_profile_id into v_farm
  from public.stackacres_save_slots as s
  where s.owner_profile_id = p_owner_profile_id and s.slot_number = p_slot_number
  for update;

  if not found or v_farm is null then
    return query select true, 0::bigint, false;
    return;
  end if;

  -- Lock the counter so an action finishing right now waits for this reset
  -- instead of slipping in between the check and the wipe. A farm that has
  -- never acted has no counter row, so the helper makes one first.
  perform public.lock_homestead_revision(v_farm);

  select r.rev into v_rev
  from public.homestead_action_revisions as r
  where r.profile_id = v_farm
  for update;
  v_rev := coalesce(v_rev, 0);

  if v_rev <> p_expected_farm_revision then
    return query select false, v_rev, false;
    return;
  end if;

  return query select true, v_rev, public.reset_stackacres_save_slot(p_owner_profile_id, p_slot_number);
end;
$$;

-- 3. Swings: node write, shelf credit and revision bump in one transaction.
-- The predicate on version is what stops two taps both landing the felling swing. A lost
-- race changes nothing: no Wood, no bump.
create or replace function public.chop_stackacres_wood_node(
  p_profile_id uuid,
  p_node_id text,
  p_expected_version bigint,
  p_next_hits integer,
  p_next_felled_at timestamptz,
  p_wood integer
)
returns table (
  landed boolean,
  hits_remaining integer,
  felled_at timestamptz,
  version bigint,
  revision bigint
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_hits integer;
  v_felled timestamptz;
  v_version bigint;
  v_rev bigint;
begin
  if p_next_hits < 0 or p_wood < 0 or p_wood > 50 then
    raise exception 'Invalid swing' using errcode = '22023';
  end if;

  perform public.lock_homestead_revision(p_profile_id);

  update public.homestead_wood_nodes as n
     set hits_remaining = p_next_hits,
         felled_at = p_next_felled_at,
         version = n.version + 1
   where n.profile_id = p_profile_id
     and n.node_id = p_node_id
     and n.version = p_expected_version
  returning n.hits_remaining, n.felled_at, n.version
       into v_hits, v_felled, v_version;

  if not found then
    select n.hits_remaining, n.felled_at, n.version
      into v_hits, v_felled, v_version
      from public.homestead_wood_nodes as n
     where n.profile_id = p_profile_id and n.node_id = p_node_id;
    return query select false, v_hits, v_felled, v_version, null::bigint;
    return;
  end if;

  if p_wood > 0 then
    perform public.adjust_homestead_processing_inventory(p_profile_id, 'wood', p_wood);
  end if;
  v_rev := public.bump_homestead_action_revision(p_profile_id);

  return query select true, v_hits, v_felled, v_version, v_rev;
end;
$$;

-- The stone node is shared by every player and already locks its own row
-- (mine_stackacres_stone_node). This wraps it so the swing, the Stone credit and
-- this profile's revision commit together.
create or replace function public.mine_stackacres_stone_node_for_profile(
  p_profile_id uuid,
  p_node_id text,
  p_quality text,
  p_now timestamptz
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
declare
  m record;
  v_rev bigint;
begin
  perform public.lock_homestead_revision(p_profile_id);
  select * into m from public.mine_stackacres_stone_node(p_node_id, p_quality, p_now);

  if m.landed then
    perform public.adjust_homestead_processing_inventory(p_profile_id, 'stone', m.yield_amount);
    v_rev := public.bump_homestead_action_revision(p_profile_id);
  end if;

  return query select m.landed, m.broke, m.yield_amount, m.node_id,
                      m.hits_remaining, m.broken_at, m.version, v_rev;
end;
$$;

revoke all on function public.lock_homestead_revision(uuid) from public, anon, authenticated;
revoke all on function public.save_farmer_wardrobe(uuid, bigint, jsonb) from public, anon, authenticated;
revoke all on function public.list_stackacres_save_slots_v2(uuid) from public, anon, authenticated;
revoke all on function public.reset_stackacres_save_slot_if_unchanged(uuid, smallint, bigint) from public, anon, authenticated;
revoke all on function public.chop_stackacres_wood_node(uuid, text, bigint, integer, timestamptz, integer) from public, anon, authenticated;
revoke all on function public.mine_stackacres_stone_node_for_profile(uuid, text, text, timestamptz) from public, anon, authenticated;
grant execute on function public.save_farmer_wardrobe(uuid, bigint, jsonb) to service_role;
grant execute on function public.list_stackacres_save_slots_v2(uuid) to service_role;
grant execute on function public.reset_stackacres_save_slot_if_unchanged(uuid, smallint, bigint) to service_role;
grant execute on function public.chop_stackacres_wood_node(uuid, text, bigint, integer, timestamptz, integer) to service_role;
grant execute on function public.mine_stackacres_stone_node_for_profile(uuid, text, text, timestamptz) to service_role;
