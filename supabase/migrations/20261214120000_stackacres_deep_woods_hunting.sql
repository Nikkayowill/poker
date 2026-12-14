/* -------------------------------------------------------------------- */
/* Deep Woods hunting: a Hunting skill, game goods and a hunting record   */
/* -------------------------------------------------------------------- */

-- New shelf items: Prime Venison, the Hunting Tag, and what the kitchen makes
-- from game (Hearty Meat Pie, Venison Stew, Cured Pelt). 'meat' and 'pelt'
-- were already on the list. Same list as 20261212142044 with five ids added.
alter table public.homestead_processing_inventory
  drop constraint if exists homestead_processing_inventory_item_check;

alter table public.homestead_processing_inventory
  add constraint homestead_processing_inventory_item_check
  check (item in (
    'wheat', 'straw', 'flour', 'milk', 'wool', 'cheese', 'cloth', 'cake', 'bread', 'stew', 'salad',
    'cattle_feed', 'sauce', 'salsa', 'stuffed_peppers', 'pickles', 'sauerkraut',
    'bean_casserole', 'harvest_feast', 'eggs',
    'garlic', 'onion', 'beet', 'poppy', 'potato', 'carrot', 'cabbage',
    'cucumber', 'pepper', 'brokoly', 'sunflower', 'sunflowe_broken', 'wheat1', 'tomato',
    'corn', 'corn2', 'eggplant', 'grap', 'grap2', 'pumpkin', 'wheat2', 'artichoke',
    'lettuce', 'spinach', 'radish', 'broccoli', 'bell_pepper', 'celery', 'green_bean',
    'bluegill', 'trout', 'catfish', 'meat', 'pelt', 'wood', 'stone', 'iron_ore', 'metal',
    'biscuits', 'pot_pie', 'coleslaw', 'wool_blanket',
    'prime_venison', 'hunting_tag', 'meat_pie', 'venison_stew', 'cured_pelt'
  ));

alter table public.homestead_machines
  drop constraint if exists homestead_machines_recipe_id_check;

alter table public.homestead_machines
  add constraint homestead_machines_recipe_id_check
  check (recipe_id is null or recipe_id in (
    'flour', 'cheese', 'cloth', 'cake', 'bread', 'stew', 'salad', 'cattle_feed',
    'sauce', 'salsa', 'stuffed_peppers', 'pickles', 'sauerkraut',
    'bean_casserole', 'harvest_feast', 'metal',
    'biscuits', 'pot_pie', 'coleslaw', 'wool_blanket',
    'meat_pie', 'venison_stew', 'cured_pelt'
  ));

-- A fifth skill. Kept in step with SKILL_IDS in lib/stackacres/skills.ts.
alter table public.homestead_skills
  drop constraint if exists homestead_skills_skill_check;

alter table public.homestead_skills
  add constraint homestead_skills_skill_check
  check (skill in ('farming', 'forestry', 'fishing', 'husbandry', 'hunting'));

-- One row per farmer: the Hunting Tags bought in the current game week
-- (lib/stackacres/hunting-tags.ts) and the shot in progress, if any.
-- `version` guards every write, so a tag cannot be spent twice and one
-- harvest cannot settle twice. Service-role only; no Gold lives here.
create table if not exists public.homestead_hunt (
  profile_id uuid primary key references public.profiles(id) on delete cascade,
  tag_week integer not null default 0 check (tag_week >= 0),
  tags_bought integer not null default 0 check (tags_bought >= 0),
  -- The stalk the server has begun: species, maturity, seed and when it started.
  attempt jsonb check (attempt is null or jsonb_typeof(attempt) = 'object'),
  -- After a spooked shot or a refused sighting the woods are quiet until then.
  quiet_until timestamptz,
  version bigint not null default 0,
  updated_at timestamptz not null default now()
);

comment on table public.homestead_hunt is
  'Hunting Tags bought this game week and the shot in progress. Written only by the StackAcres service, version-guarded.';

alter table public.homestead_hunt enable row level security;
revoke all on public.homestead_hunt from public, anon, authenticated;

-- The pie and the venison stew can be eaten for energy. Same function as
-- 20261206224405_stackacres_cut_dishes_from_food.sql with the two dishes added
-- to the list; lib/server/stackacres-food-sql.test.ts keeps it matched to
-- lib/stackacres/energy.ts.
create or replace function public.eat_homestead_food(
  p_profile_id uuid,
  p_item text,
  p_expected_version bigint,
  p_level integer,
  p_updated_at timestamptz
)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_left integer;
  v_rows integer;
begin
  if p_item not in ('bread', 'cake', 'stew', 'salad', 'meat_pie', 'venison_stew') then
    raise exception 'eat_homestead_food: % is not food', p_item using errcode = '22023';
  end if;

  update public.homestead_processing_inventory
     set quantity = quantity - 1,
         updated_at = now()
   where profile_id = p_profile_id
     and item = p_item
     and quantity >= 1
  returning quantity into v_left;

  if v_left is null then
    return 'no-food';
  end if;

  if p_expected_version = 0 then
    insert into public.homestead_energy (profile_id, level, updated_at, version)
    values (p_profile_id, p_level, p_updated_at, 1)
    on conflict (profile_id) do nothing;
  else
    update public.homestead_energy
       set level = p_level,
           updated_at = p_updated_at,
           version = version + 1
     where profile_id = p_profile_id
       and version = p_expected_version;
  end if;

  get diagnostics v_rows = row_count;
  if v_rows = 0 then
    raise exception 'eat_homestead_food: energy moved on' using errcode = '40001';
  end if;

  return 'eaten';
end;
$$;

comment on function public.eat_homestead_food(uuid, text, bigint, integer, timestamptz) is
  'Eats one Bread, Cake, Stew, Salad, Hearty Meat Pie or Venison Stew: debits it and writes the energy anchor in one transaction. Raises 40001 when the energy row is not at p_expected_version. See eatStackAcresFoodAction in lib/server/stackacres-service.ts.';

revoke all on function public.eat_homestead_food(uuid, text, bigint, integer, timestamptz)
  from public, anon, authenticated;
