-- One pair per farm, bought through the General Store's equipment purchase.
alter table public.homestead_equipment
  drop constraint homestead_equipment_kind_check,
  add constraint homestead_equipment_kind_check
    check (kind in ('steel_hoe', 'wide_hoe', 'copper_can', 'steel_can', 'lunch_bag', 'binoculars'));
