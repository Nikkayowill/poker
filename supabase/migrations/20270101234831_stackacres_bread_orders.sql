-- Preserve all existing and legacy order types when adding bread.
alter table public.homestead_contracts
  drop constraint homestead_contracts_item_check,
  add constraint homestead_contracts_item_check
  check (item in (
    'flour', 'cheese', 'cloth', 'sauce', 'salsa', 'pickles', 'bean_casserole',
    'broccoli', 'pepper', 'bell_pepper', 'celery', 'green_bean', 'tomato', 'eggplant',
    'bluegill', 'trout', 'catfish', 'fish_fry', 'fish_chowder', 'catfish_stew',
    'stew', 'pot_pie', 'meat_pie', 'venison_stew', 'wool_blanket', 'bread'
  ));
