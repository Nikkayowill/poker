-- Production already has this on. A database built from these files did not.
alter table public.runaway_connection_kills enable row level security;
