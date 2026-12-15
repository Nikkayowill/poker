-- The Lantern Lounge a farmer can buy (lib/stackacres/lounge.ts): the meals stocked in its kitchen and the
-- till they sell into. One row per owner, created when the Lounge is bought. `version` guards every write, so
-- the till pays out once per emptying. Service-role only; no Gold lives here.
create table if not exists public.homestead_lounge (
  profile_id uuid primary key references public.profiles(id) on delete cascade,
  stock jsonb not null default '{}'::jsonb check (jsonb_typeof(stock) = 'object'),
  till_takings bigint not null default 0 check (till_takings >= 0),
  till_since timestamptz not null default now(),
  till_opened_at timestamptz not null default now(),
  collected bigint not null default 0 check (collected >= 0),
  version bigint not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.homestead_lounge is
  'The Lantern Lounge a farmer owns: kitchen stock and till. Written only by the StackAcres service, version-guarded.';

alter table public.homestead_lounge enable row level security;
revoke all on public.homestead_lounge from public, anon, authenticated;
