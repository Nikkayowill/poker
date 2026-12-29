-- Extend the existing placement and storage system without changing ownership or RLS.
alter table public.empire_buildings
  drop constraint empire_buildings_kind_check,
  add constraint empire_buildings_kind_check check (
    kind in ('coop', 'barn', 'pen', 'greenhouse', 'fence', 'doghouse',
             'stall', 'woodshed', 'scarecrow', 'tractor', 'silo')
  );
