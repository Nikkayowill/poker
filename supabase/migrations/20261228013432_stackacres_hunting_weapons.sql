-- The bow and the rifle are bought at the Store and kept.
alter table public.homestead_hunt
  add column if not exists has_bow boolean not null default false,
  add column if not exists has_rifle boolean not null default false;
