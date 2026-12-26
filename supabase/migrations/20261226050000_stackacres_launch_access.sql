-- A single launch setting, independent of permanent profile grants.
create table public.stackacres_launch_access (
  singleton boolean primary key default true check (singleton),
  free boolean not null default true
);
alter table public.stackacres_launch_access enable row level security;
revoke all on public.stackacres_launch_access from public, anon, authenticated;
grant select, update (free) on public.stackacres_launch_access to service_role;
insert into public.stackacres_launch_access default values;
