-- Trees and yard pieces a player sets out on the Homestead. They share the buildings' table, storage and rules.
alter table public.empire_buildings
  drop constraint empire_buildings_kind_check,
  add constraint empire_buildings_kind_check check (kind in (
    'coop', 'barn', 'pen', 'greenhouse', 'fence', 'doghouse', 'stall', 'woodshed', 'scarecrow', 'tractor',
    'silo', 'apple-tree', 'lemon-tree', 'peach-tree', 'orange-tree', 'banana-tree', 'shade-tree', 'cypress',
    'swing-tree', 'potted-apple', 'potted-orange', 'round-bush', 'topiary', 'flower-box', 'sunflower-pot',
    'flower-bucket', 'hedge-bear', 'hedge-elephant', 'hay-bale', 'hay-pile', 'log-pile', 'feed-sacks',
    'bucket', 'crate', 'milk-can', 'clay-pot', 'stone-well', 'water-trough', 'hay-trough', 'wood-sign',
    'cow-sign', 'chalk-sign', 'cheese-rack', 'garden-cart', 'watering-can', 'birdhouse', 'garden-shed',
    'park-bench', 'lamp-post', 'camp-lantern', 'campfire', 'cooking-fire', 'picnic-table', 'picnic-blanket',
    'camp-chair', 'tent', 'signpost', 'notice-board', 'washing-line', 'swing-set', 'sandbox', 'stone-basin',
    'fountain', 'water-maiden', 'angel-statue', 'small-statue', 'stone-column'
  ));
