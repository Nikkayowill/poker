-- The Market can be bought on a loan (lib/stackacres/market-deal.ts).
--
-- loan_owed: what is still owed on it, in whole Gold. Zero for a store paid for outright. A share of each
-- emptied till goes to it, and the owner can pay it down from the wallet any time. It is written with the rest
-- of the row under the same version check, so a payment and a till collected at once cannot both land on the
-- same balance.
alter table public.empire_grocery
  add column if not exists loan_owed bigint not null default 0 check (loan_owed >= 0);

comment on column public.empire_grocery.loan_owed is
  'Gold still owed on the loan the Market was bought with. Zero when paid for outright or cleared.';
