-- StackAcres fishing: seventeen more fish, in the Homestead lake and the City harbour (lib/stackacres/fishing.ts),
-- and the Fish Log that remembers what each farmer has landed (lib/stackacres/fish-log.ts).
--
-- Only adds: the game before this change runs against it unchanged, so it can be applied first. Apply it BEFORE the
-- code goes live, or landing a new fish is refused by the item check (and the energy and bait handed back).
-- No Gold moves here.

-- The rest of the list is unchanged from 20261220003112.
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
    'prime_venison', 'hunting_tag', 'meat_pie', 'venison_stew', 'cured_pelt',
    'fish_fry', 'fish_chowder', 'catfish_stew',
    'perch', 'bass', 'carp', 'walleye', 'pike', 'eel', 'koi', 'sturgeon', 'herring',
    'mackerel', 'flounder', 'striped_bass', 'snapper', 'pufferfish', 'squid', 'tuna', 'marlin'
  ));

create table public.homestead_fish_log (
  profile_id uuid not null references public.profiles(id) on delete cascade,
  -- Kept in step with FISH_SPECIES in lib/stackacres/fishing.ts.
  species text not null check (species in (
    'bluegill', 'perch', 'trout', 'bass', 'carp', 'walleye', 'catfish', 'pike', 'eel', 'koi',
    'sturgeon', 'herring', 'mackerel', 'flounder', 'striped_bass', 'snapper', 'pufferfish', 'squid', 'tuna', 'marlin'
  )),
  caught integer not null check (caught >= 1),
  best_mm integer not null check (best_mm >= 1),
  first_caught_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (profile_id, species)
);

comment on table public.homestead_fish_log is
  'Every kind of fish a StackAcres player has landed, how many, and the longest in millimetres. Service-role only.';

alter table public.homestead_fish_log enable row level security;
revoke all on public.homestead_fish_log from public, anon, authenticated;

create or replace function public.record_homestead_catch(
  p_profile_id uuid,
  p_species text,
  p_length_mm integer
)
returns void
language sql
security definer
set search_path = public
as $$
  insert into public.homestead_fish_log as log (profile_id, species, caught, best_mm)
  values (p_profile_id, p_species, 1, p_length_mm)
  on conflict (profile_id, species) do update
    set caught = log.caught + 1,
        best_mm = greatest(log.best_mm, p_length_mm),
        updated_at = now();
$$;

comment on function public.record_homestead_catch(uuid, text, integer) is
  'Adds one landed fish to a player''s log atomically, keeping the longest. Raises 23514 for a species it does not know.';

revoke all on function public.record_homestead_catch(uuid, text, integer) from public, anon, authenticated;
grant execute on function public.record_homestead_catch(uuid, text, integer) to service_role;
