-- The tractor and the combine are gone. Equipment is now the better hoes
-- (lib/stackacres/hoes.ts). Production held no equipment rows when this was
-- written, so nothing is lost; the new check would refuse any tractor row left.
alter table public.homestead_equipment drop constraint if exists homestead_equipment_kind_check;
alter table public.homestead_equipment
  add constraint homestead_equipment_kind_check check (kind in ('steel_hoe', 'wide_hoe'));

comment on table public.homestead_equipment is
  'Better hoes a player owns (steel_hoe, wide_hoe). Debit first, refund if the insert lands nothing. Service-role only.';
