-- Count only current approvals, including testers who are offline.
create index profiles_stackacres_approved_idx on public.profiles (id)
  where stackacres_beta = 'approved';

-- Serialize admissions, including approvals from an older dashboard. The count
-- uses a fresh read after the lock so two transactions cannot take spot 15.
create function stackacres_private.reserve_beta_spot() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and old.stackacres_beta = 'approved' then return new; end if;
  perform pg_advisory_xact_lock(hashtextextended('stackacres.beta.capacity', 0));
  if (select count(*) from public.profiles where stackacres_beta = 'approved') >= 15 then
    raise exception 'StackAcres beta is full' using errcode = 'P1500';
  end if;
  return new;
end;
$$;
revoke all on function stackacres_private.reserve_beta_spot() from public, anon, authenticated;
create trigger reserve_stackacres_beta_spot before insert or update of stackacres_beta on public.profiles
  for each row when (new.stackacres_beta = 'approved')
  execute function stackacres_private.reserve_beta_spot();
