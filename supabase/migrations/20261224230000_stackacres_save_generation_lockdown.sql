-- Step 2 of 2. Apply only after the code that calls open_stackacres_save and
-- delete_stackacres_save is live. Older code still calls the functions revoked here.

-- A slot 1 farm restarted by the old code after step 1 is still flagged cleared.
-- A reset nulls last_played_at, so a stamped row is a farm in use.
update public.stackacres_save_slots set farm_cleared = false
where farm_cleared and last_played_at is not null;

-- Keep the old profile creation and cleanup routines internal. A service
-- caller must hold the slot lock and match the generation before either runs.
revoke execute on function public.activate_stackacres_save_slot(uuid, smallint, text),
  public.reset_stackacres_save_slot(uuid, smallint),
  public.reset_stackacres_save_slot_if_unchanged(uuid, smallint, bigint) from service_role;
