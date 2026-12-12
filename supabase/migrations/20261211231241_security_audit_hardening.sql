-- Three fixes from the 2026-12-11 security audit.
--
-- 1. Gold bought with a card that is later refunded or disputed gets taken back.
-- 2. Every admin action leaves a row that the app cannot edit or delete.
-- 3. The browser roles lose their grants on gold_ledger, and new tables stop
--    inheriting them.

-- ---- 1. Gold purchase refunds and disputes ---------------------------------
--
-- stripe_payments already holds one row per paid session. These columns record
-- that the payment was taken back and how much Gold that actually removed, so
-- a dispute the seller wins can put exactly that amount back.

alter table public.stripe_payments
  add column if not exists reversal_status text
    check (reversal_status in ('refunded', 'disputed')),
  add column if not exists reversed_at timestamptz,
  add column if not exists reversed_gold integer
    check (reversed_gold is null or reversed_gold >= 0);

-- Takes back the Gold a live purchase paid out, once. The status guard makes
-- the UPDATE return the row at most one time, so a refund event and a dispute
-- event for the same payment cannot both take Gold. Never takes a balance below
-- zero, and never touches an unlimited-Gold profile. Returns the Gold removed,
-- or null when there was nothing to reverse (unknown session, a support
-- payment, a test payment, or already reversed).
--
-- Deliberately writes nothing to gold_ledger: the reconcile sweep refunds any
-- ledger debit that has no matching credit, which would undo this.
create or replace function public.reverse_stripe_gold_payment(
  p_stripe_session_id text,
  p_status text
) returns integer
language plpgsql
security invoker
set search_path = public
as $$
declare
  payment public.stripe_payments;
  balance integer;
  unlimited boolean;
  taken integer := 0;
begin
  if p_status not in ('refunded', 'disputed') then
    raise exception 'Invalid reversal status' using errcode = '22023';
  end if;

  update public.stripe_payments
  set reversal_status = p_status,
      reversed_at = now()
  where stripe_session_id = p_stripe_session_id
    and kind = 'gold_purchase'
    and livemode
    and reversal_status is null
  returning * into payment;

  if not found then
    return null;
  end if;

  if payment.profile_id is not null then
    select gold_balance, unlimited_gold into balance, unlimited
    from public.profiles
    where id = payment.profile_id
    for update;

    if found and not unlimited then
      taken := least(balance, payment.gold_amount);
      update public.profiles
      set gold_balance = gold_balance - taken,
          updated_at = now()
      where id = payment.profile_id;
    end if;
  end if;

  update public.stripe_payments
  set reversed_gold = taken
  where stripe_session_id = p_stripe_session_id;
  return taken;
end;
$$;

-- A dispute the seller won gives the Gold back, the same amount that was
-- taken. Status-guarded like the reversal: it returns the amount at most once.
create or replace function public.restore_stripe_gold_payment(
  p_stripe_session_id text
) returns integer
language plpgsql
security invoker
set search_path = public
as $$
declare
  payment public.stripe_payments;
  returned integer;
begin
  update public.stripe_payments
  set reversal_status = null,
      reversed_at = null
  where stripe_session_id = p_stripe_session_id
    and kind = 'gold_purchase'
    and livemode
    and reversal_status = 'disputed'
  returning * into payment;

  if not found then
    return null;
  end if;

  returned := coalesce(payment.reversed_gold, 0);
  if returned > 0 and payment.profile_id is not null then
    update public.profiles
    set gold_balance = gold_balance + returned,
        updated_at = now()
    where id = payment.profile_id
      and not unlimited_gold;
  end if;

  update public.stripe_payments
  set reversed_gold = null
  where stripe_session_id = p_stripe_session_id;
  return returned;
end;
$$;

revoke all on function public.reverse_stripe_gold_payment(text, text)
  from public, anon, authenticated;
grant execute on function public.reverse_stripe_gold_payment(text, text)
  to service_role;
revoke all on function public.restore_stripe_gold_payment(text)
  from public, anon, authenticated;
grant execute on function public.restore_stripe_gold_payment(text)
  to service_role;

-- ---- 2. Admin audit log ----------------------------------------------------
--
-- The app writes one row per admin action and per admin sign-in attempt.
-- service_role can insert and read but not change or remove a row, so a bug or
-- a stolen service key in the app cannot quietly clean up after itself.

create table if not exists public.admin_audit_log (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  action text not null check (length(action) between 1 and 64),
  target text check (target is null or length(target) <= 200),
  detail jsonb not null default '{}'::jsonb,
  ip text check (ip is null or length(ip) <= 64)
);

create index if not exists admin_audit_log_at_idx
  on public.admin_audit_log (at desc);

alter table public.admin_audit_log enable row level security;
revoke all on table public.admin_audit_log from public, anon, authenticated;
revoke all on table public.admin_audit_log from service_role;
grant select, insert on table public.admin_audit_log to service_role;

-- ---- 3. gold_ledger and default privileges ---------------------------------
--
-- gold_ledger was the one public table that still gave anon and authenticated
-- every privilege. Row-level security kept it unreadable, but TRUNCATE ignores
-- row-level security, and a single policy added by mistake would have exposed
-- the money ledger.

revoke all on table public.gold_ledger from public, anon, authenticated;

-- Tables created by this role after today no longer hand anon/authenticated
-- anything automatically. A table that really needs browser access has to say
-- so with its own grant. service_role keeps its default.
alter default privileges for role postgres in schema public
  revoke all on tables from anon, authenticated;
alter default privileges for role postgres in schema public
  revoke all on sequences from anon, authenticated;
