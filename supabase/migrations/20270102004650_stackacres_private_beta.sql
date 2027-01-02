-- Approval belongs to a verified account. Paid entitlements and the old free
-- launch switch have no authority during the private beta.
alter table public.profiles
  add column stackacres_beta text not null default 'eligible'
    check (stackacres_beta in ('eligible','pending','approved','declined')),
  add column stackacres_requested_at timestamptz;
revoke all on public.profiles from anon, authenticated, public;

-- Auth is not an exposed schema. This owner-read view projects verified IDs only,
-- never addresses, tokens or metadata. Only the server role can use it.
create schema if not exists stackacres_private;
revoke all on schema stackacres_private from public, anon, authenticated;
grant usage on schema stackacres_private to service_role;
create view stackacres_private.verified_accounts with (security_barrier = true) as
  select id from auth.users
  where email_confirmed_at is not null and is_anonymous is not true
    and deleted_at is null and (banned_until is null or banned_until <= now());
revoke all on stackacres_private.verified_accounts from public, anon, authenticated;
grant select on stackacres_private.verified_accounts to service_role;

-- Keep only grants that can be traced to a positive admin decision. A purchase
-- or a previous free launch by itself is never an invitation.
update public.profiles p set stackacres_beta = 'approved'
where p.homestead_access and p.user_id in (select id from stackacres_private.verified_accounts)
  and (select a.detail->>'allowed' from public.admin_audit_log a
       where a.action = 'stackacres.access' and a.target = p.id::text
       order by a.id desc limit 1) = 'true';

create function stackacres_private.reset_beta_owner() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  new.stackacres_beta := 'eligible';
  new.stackacres_requested_at := null;
  return new;
end;
$$;
revoke all on function stackacres_private.reset_beta_owner() from public, anon, authenticated;
create trigger reset_stackacres_beta_owner before update of user_id on public.profiles
  for each row when (new.user_id is distinct from old.user_id)
  execute function stackacres_private.reset_beta_owner();

-- One indexed lookup per game request, including writes. Only an explicit
-- request may transition eligible -> pending. Repeat requests are read-only.
create function public.stackacres_beta_gate(p_token uuid, p_request boolean default false)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare
  player record;
begin
  if p_request then
    update public.profiles p set stackacres_beta = 'pending', stackacres_requested_at = now()
    where p.session_token = p_token and p.stackacres_beta = 'eligible' and not p.banned
      and exists (select from stackacres_private.verified_accounts v where v.id = p.user_id);
  end if;
  select p.id, p.user_id, p.banned, p.stackacres_beta, v.id as verified into player
    from public.profiles p left join stackacres_private.verified_accounts v on v.id = p.user_id
    where p.session_token = p_token;
  if not found or player.user_id is null then return jsonb_build_object('status', 'signin'); end if;
  if player.banned then return jsonb_build_object('status', 'blocked'); end if;
  if player.verified is null then return jsonb_build_object('status', 'verify'); end if;
  return jsonb_build_object('status', player.stackacres_beta, 'playerId', player.id);
end;
$$;
revoke all on function public.stackacres_beta_gate(uuid, boolean) from public, anon, authenticated;
grant execute on function public.stackacres_beta_gate(uuid, boolean) to service_role;

-- Compare the state the operator saw. A stale tab cannot undo another decision.
create function public.decide_stackacres_beta(p_profile uuid, p_expected text, p_allow boolean)
returns boolean language plpgsql security invoker set search_path = '' as $$
begin
  update public.profiles p
  set stackacres_beta = case when p_allow then 'approved' else 'declined' end
  where p.id = p_profile and p.stackacres_beta = p_expected
    and ((p_allow and p_expected in ('pending','declined') and not p.banned
          and exists (select from stackacres_private.verified_accounts v where v.id = p.user_id))
      or (not p_allow and p_expected in ('pending','approved')));
  return found;
end;
$$;
revoke all on function public.decide_stackacres_beta(uuid, text, boolean) from public, anon, authenticated;
grant execute on function public.decide_stackacres_beta(uuid, text, boolean) to service_role;
