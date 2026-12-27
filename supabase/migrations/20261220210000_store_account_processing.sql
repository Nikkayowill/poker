-- Keep financial reconciliation records after erasure. Ordinary admin deletes
-- still encounter the existing RESTRICT constraints until this procedure detaches them.
alter table public.stackacres_purchases alter column profile_id drop not null;
alter table public.stripe_subscriptions alter column profile_id drop not null;
alter table public.account_deletion_requests add column pending_avatar text;
grant update (pending_avatar) on public.account_deletion_requests to service_role;

create function public.prepare_account_erasure(p_user_id uuid)
returns text language plpgsql security invoker set search_path = '' as $$
declare
  target public.profiles%rowtype;
  avatar text;
begin
  select pending_avatar into avatar from public.account_deletion_requests
    where user_id = p_user_id for update;
  if not found then raise exception 'No pending deletion request'; end if;
  select * into target from public.profiles where user_id = p_user_id for update;
  if not found then return avatar; end if;
  if exists (select 1 from public.stripe_subscriptions where profile_id = target.id
             and livemode and status not in ('canceled','incomplete_expired')) then
    raise exception 'Resolve recurring billing before deleting this account';
  end if;
  update public.stripe_subscriptions set profile_id = null where profile_id = target.id;
  update public.stackacres_purchases set profile_id = null where profile_id = target.id;
  update public.account_deletion_requests set pending_avatar = target.avatar_path where user_id = p_user_id;
  perform public.delete_profiles(array[target.id]);
  return target.avatar_path;
end;
$$;

create function public.restore_live_farm(p_user_id uuid, p_token uuid)
returns boolean language plpgsql security invoker set search_path = '' as $$
declare
  target uuid;
begin
  select id into target from public.profiles
    where user_id = p_user_id and session_token = p_token and not banned for update;
  if not found then return false; end if;
  if not exists (select 1 from public.stackacres_purchases
                 where profile_id = target and status = 'paid' and livemode) then
    return false;
  end if;
  update public.profiles set homestead_access = true, updated_at = now() where id = target;
  return true;
end;
$$;

revoke all on function public.prepare_account_erasure(uuid) from public, anon, authenticated;
revoke all on function public.restore_live_farm(uuid,uuid) from public, anon, authenticated;
grant execute on function public.prepare_account_erasure(uuid) to service_role;
grant execute on function public.restore_live_farm(uuid,uuid) to service_role;
