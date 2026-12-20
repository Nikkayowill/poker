/* -------------------------------------------------------------------- */
/* Community supply: fish dishes and the Community & Grocery Supply Board */
/* -------------------------------------------------------------------- */

-- Three stew pot dishes, one per pond fish. Same list as 20261214120000 with three ids added.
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
    'fish_fry', 'fish_chowder', 'catfish_stew'
  ));

-- All three are instant and never hold a machine, but the recipe list stays in step with RECIPE_IDS.
alter table public.homestead_machines
  drop constraint if exists homestead_machines_recipe_id_check;

alter table public.homestead_machines
  add constraint homestead_machines_recipe_id_check
  check (recipe_id is null or recipe_id in (
    'flour', 'cheese', 'cloth', 'cake', 'bread', 'stew', 'salad', 'cattle_feed',
    'sauce', 'salsa', 'stuffed_peppers', 'pickles', 'sauerkraut',
    'bean_casserole', 'harvest_feast', 'metal',
    'biscuits', 'pot_pie', 'coleslaw', 'wool_blanket',
    'meat_pie', 'venison_stew', 'cured_pelt',
    'fish_fry', 'fish_chowder', 'catfish_stew'
  ));

-- The Town Board is now the Community & Grocery Supply Board (CONTRACT_RUNGS in
-- lib/stackacres/contracts.ts). The old ids stay so rows already written still pass.
alter table public.homestead_contracts
  drop constraint if exists homestead_contracts_item_check;

alter table public.homestead_contracts
  add constraint homestead_contracts_item_check
  check (item in (
    'flour', 'cheese', 'cloth', 'sauce', 'salsa', 'pickles', 'bean_casserole',
    'broccoli', 'pepper', 'bell_pepper', 'celery', 'green_bean', 'tomato', 'eggplant',
    'bluegill', 'trout', 'catfish', 'fish_fry', 'fish_chowder', 'catfish_stew',
    'stew', 'pot_pie', 'meat_pie', 'venison_stew', 'wool_blanket'
  ));
