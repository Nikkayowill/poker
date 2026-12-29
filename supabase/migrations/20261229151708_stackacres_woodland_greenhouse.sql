-- Match the 112 by 84 Homestead. The server checks all five by four tiles,
-- the door and ownership. PostgreSQL bounds the saved top-left coordinate.
alter table public.homestead_greenhouse
  drop constraint homestead_greenhouse_tx_check,
  drop constraint homestead_greenhouse_ty_check,
  add constraint homestead_greenhouse_tx_check check (tx between 0 and 111),
  add constraint homestead_greenhouse_ty_check check (ty between 0 and 83);
