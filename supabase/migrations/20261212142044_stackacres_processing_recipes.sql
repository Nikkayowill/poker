/* -------------------------------------------------------------------- */
/* Four new processed goods: Biscuits, Pot Pie, Coleslaw, Wool Blanket   */
/* -------------------------------------------------------------------- */

-- The Oven bakes Biscuits and Pot Pie, the Counter chops Coleslaw and the Loom
-- weaves a Wool Blanket from Cloth. Each needs a place on the shelf (the item
-- check) and a name a running machine can hold (the recipe check).
-- Same lists as 20261031171705 and 20260929201320 with the four ids added.
-- Cake moving from the Dairy to the Oven needs no change here: the recipe id
-- and the item id are both still 'cake'.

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
    'biscuits', 'pot_pie', 'coleslaw', 'wool_blanket'
  ));

alter table public.homestead_machines
  drop constraint if exists homestead_machines_recipe_id_check;

alter table public.homestead_machines
  add constraint homestead_machines_recipe_id_check
  check (recipe_id is null or recipe_id in (
    'flour', 'cheese', 'cloth', 'cake', 'bread', 'stew', 'salad', 'cattle_feed',
    'sauce', 'salsa', 'stuffed_peppers', 'pickles', 'sauerkraut',
    'bean_casserole', 'harvest_feast', 'metal',
    'biscuits', 'pot_pie', 'coleslaw', 'wool_blanket'
  ));
