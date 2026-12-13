-- Real farm goods in the city grocery's backroom. The service owns the
-- contents; clients only receive filtered snapshots through the batch RPC.
alter table public.empire_grocery
  add column if not exists stock jsonb not null default '{}'::jsonb
  check (jsonb_typeof(stock) = 'object');

comment on column public.empire_grocery.stock is
  'Farm goods held by the grocery, keyed by MachineItemId; retail sales consume these before wholesale fallback.';
