-- Farm storage tracks grants and rent periods. The profile ledger owns all wallet writes.
drop function if exists public.buy_homestead_city_home(uuid, text, integer);
drop function if exists public.settle_homestead_rent(uuid, integer);

-- A pending purchase is invisible until its confirmed debit succeeds. A new save
-- gets new order IDs even when it reuses the same profile and resident.
alter table public.homestead_city_homes
  add column order_id uuid not null default gen_random_uuid() unique,
  alter column purchased_at drop not null,
  alter column purchased_at drop default,
  add column pending_hours integer check (pending_hours is null or (pending_hours > paid_hours and purchased_at is not null));
grant update (purchased_at, pending_hours, paid_hours) on public.homestead_city_homes to service_role;
