-- Bread and Stew used to finish on construction. They now finish on the first loaf and the first stew,
-- so farms that already built those buildings are marked as done.
insert into public.homestead_secret_ledger (profile_id, item_id, quantity)
select distinct m.profile_id, 'chapter-made:bread', 1
from public.homestead_machines as m
where m.kind = 'mill'
  and exists (select 1 from public.homestead_machines as o where o.profile_id = m.profile_id and o.kind = 'oven')
on conflict (profile_id, item_id) do nothing;

insert into public.homestead_secret_ledger (profile_id, item_id, quantity)
select distinct profile_id, 'chapter-made:stew', 1
from public.homestead_machines
where kind = 'stew_pot'
on conflict (profile_id, item_id) do nothing;
