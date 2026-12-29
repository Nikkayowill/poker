-- Where the furniture stands in a player's house (lib/stackacres/house-layout.ts). No row means the house is still as
-- it came. `version` guards every write, so two devices can't overwrite each other. Service-role only; no Gold lives here.
create table public.homestead_house (
  profile_id uuid primary key references public.profiles(id) on delete cascade,
  layout jsonb not null check (jsonb_typeof(layout) = 'array' and octet_length(layout::text) <= 65536),
  version bigint not null default 1,
  updated_at timestamptz not null default now()
);

comment on table public.homestead_house is
  'The furniture in a player''s house and where it stands. Written only by the StackAcres service, version-guarded.';

alter table public.homestead_house enable row level security;
revoke all on public.homestead_house from public, anon, authenticated;
grant select, insert, update on public.homestead_house to service_role;
