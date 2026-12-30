-- An animal set down on open ground at midday could "wander off in the night"
-- at once: who is missing is worked out from where the herd stands now, so a
-- move answered to last night's roll. The day of the last move is kept, and an
-- animal moved today is safe until the next night (lib/stackacres/herd-risk.ts).
--
-- moved_lost is true when it was already missing at that move. Without it,
-- picking a lost animal up and putting it down again would bring it home free.
--
-- No Gold and no goods move. Every animal there is now loads as never moved,
-- which is how it is treated today.
alter table public.homestead_units
  add column if not exists moved_on date,
  add column if not exists moved_lost boolean not null default false;

comment on column public.homestead_units.moved_on is
  'UTC day an animal was last picked up or set down, or null. See lib/stackacres/herd-risk.ts.';
comment on column public.homestead_units.moved_lost is
  'Whether it was missing when it was moved on moved_on, so the move does not bring it home.';
