-- The restaurant on the City plaza (lib/stackacres/restaurant.ts): its floor, staff, menus, fridge, the shift being
-- worked and the till. One row per owner, created when it is bought. `version` guards every write, so the till pays
-- out once per emptying. Times inside `shift` and `till_opened_at` are the farm clock in ms. Service-role only; no
-- Gold lives here.
create table if not exists public.homestead_restaurant (
  profile_id uuid primary key references public.profiles(id) on delete cascade,
  seed bigint not null,
  layout jsonb not null check (jsonb_typeof(layout) = 'array'),
  staff jsonb not null default '[]'::jsonb check (jsonb_typeof(staff) = 'array'),
  menu jsonb not null check (jsonb_typeof(menu) = 'object'),
  fridge jsonb not null default '{}'::jsonb check (jsonb_typeof(fridge) = 'object'),
  shift jsonb not null check (jsonb_typeof(shift) = 'object'),
  till_takings bigint not null default 0 check (till_takings >= 0),
  till_wages double precision not null default 0 check (till_wages >= 0),
  till_opened_at bigint not null,
  collected bigint not null default 0 check (collected >= 0),
  version bigint not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.homestead_restaurant is
  'The restaurant a farmer owns: floor, staff, menus, fridge, current shift and till. Written only by the StackAcres service, version-guarded.';

alter table public.homestead_restaurant enable row level security;
revoke all on public.homestead_restaurant from public, anon, authenticated;
grant select, insert, update on public.homestead_restaurant to service_role;
