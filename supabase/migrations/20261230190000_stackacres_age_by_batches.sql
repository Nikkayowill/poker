-- A grown animal ages by the batches it has given, not by the days its player was there (lib/stackacres/bloodlines.ts).
--
-- ADDITIVE. One column and one function. `read_homestead_herd` answers whole rows, so it carries the column already.
-- Every animal already here starts its working life again from nothing given, so nobody loses any of it.
--
-- Apply before the application update. Until it is, the app finds no count and no grown animal ages.

alter table public.homestead_herd_book
  add column batches integer not null default 0 check (batches >= 0);

comment on column public.homestead_herd_book.batches is
  'Batches collected from this animal. Its working life is counted in them; growing up and carrying young count farm days.';

-- One more batch for each of these. One that has left, or was never written in, is passed over.
create function public.count_homestead_batches(p_profile_id uuid, p_units uuid[])
returns void
language sql
security definer
set search_path = ''
as $$
  update public.homestead_herd_book
  set batches = batches + 1
  where profile_id = p_profile_id and left_on is null and unit_id = any (p_units);
$$;

revoke all on function public.count_homestead_batches(uuid, uuid[]) from public, anon, authenticated;
grant execute on function public.count_homestead_batches(uuid, uuid[]) to service_role;
