-- Better watering cans join the hoes in homestead_equipment (lib/stackacres/hoes.ts).
-- Only the check on kind changes. The water functions already take the can's capacity as an argument.
alter table public.homestead_equipment drop constraint if exists homestead_equipment_kind_check;
alter table public.homestead_equipment
  add constraint homestead_equipment_kind_check
  check (kind in ('steel_hoe', 'wide_hoe', 'copper_can', 'steel_can'));

comment on table public.homestead_equipment is
  'Better hoes and watering cans a player owns (steel_hoe, wide_hoe, copper_can, steel_can). Debit first, refund if the insert lands nothing. Service-role only.';
