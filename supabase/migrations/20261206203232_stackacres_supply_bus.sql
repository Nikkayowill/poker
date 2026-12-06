-- The supply bus (lib/stackacres/supply-bus.ts): every third game day a bus carries the town's order, and
-- this is one row per player and bus.
--
-- The manifest is drawn once and stored, so a farm that buys a hen midday does not see its list change.
-- `loaded` is units loaded so far by item. `status` goes open to full or short exactly once, through a
-- version-guarded update that returns the row at most once; only that call pays (in TypeScript, through the
-- ledgered credit, so no Gold moves in this file). `paid` is a receipt, not a mover.
create table public.homestead_supply_bus (
  profile_id uuid not null references public.profiles(id) on delete cascade,
  -- Game day divided by three, from the farm's own clock. Not a calendar date.
  cycle integer not null check (cycle >= 0),
  manifest jsonb not null,
  loaded jsonb not null default '{}'::jsonb,
  status text not null default 'open' check (status in ('open', 'full', 'short')),
  paid integer not null default 0 check (paid >= 0),
  version integer not null default 1 check (version >= 1),
  updated_at timestamptz not null default now(),
  primary key (profile_id, cycle)
);

comment on table public.homestead_supply_bus is
  'One supply bus per player and cycle: the drawn manifest, what has been loaded, and how it left (full or short). Service-role only.';

alter table public.homestead_supply_bus enable row level security;
revoke all on public.homestead_supply_bus from anon, authenticated;
