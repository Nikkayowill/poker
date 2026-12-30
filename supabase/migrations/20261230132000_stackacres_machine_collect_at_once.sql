-- Collecting a finished machine emptied it and then shelved what it made in a second write. A server that died
-- between them left the machine empty and the goods nowhere. This does both in one transaction, keyed like a
-- harvest, so a retry changes nothing and answers what the first try did.
create or replace function public.collect_homestead_machine(
  p_profile_id uuid,
  p_machine_id uuid,
  p_version bigint,
  p_now timestamptz,
  p_item text,
  p_key text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_units integer;
  v_revision bigint;
  v_result jsonb;
begin
  perform public.lock_homestead_revision(p_profile_id);

  select k.result into v_result
  from public.homestead_credit_keys as k
  where k.profile_id = p_profile_id and k.key = p_key;
  if found then
    return v_result;
  end if;

  -- The same guards as the separate write: the row as it was read, still running, and its timer up.
  select m.units_processing into v_units
  from public.homestead_machines as m
  where m.id = p_machine_id and m.profile_id = p_profile_id and m.version = p_version
    and m.status = 'working' and m.ready_at <= p_now
  for update;
  if not found then
    return jsonb_build_object('settled', false);
  end if;
  if p_item is null or v_units is null or v_units <= 0 or v_units > 10000 then
    raise exception 'Invalid machine run' using errcode = '22023';
  end if;

  update public.homestead_machines
     set status = 'idle', started_at = null, ready_at = null, recipe_id = null, units_processing = 0,
         version = version + 1
   where id = p_machine_id;
  -- What the row snapshotted at the start, never a number the caller sends.
  perform public.adjust_homestead_processing_inventory(p_profile_id, p_item, v_units);

  v_revision := public.bump_homestead_action_revision(p_profile_id);
  v_result := jsonb_build_object('settled', true, 'quantity', v_units, 'revision', v_revision);
  insert into public.homestead_credit_keys (profile_id, key, revision, result)
  values (p_profile_id, p_key, v_revision, v_result);
  delete from public.homestead_credit_keys
  where profile_id = p_profile_id and created_at < now() - interval '1 day';
  return v_result;
end;
$$;

revoke all on function public.collect_homestead_machine(uuid, uuid, bigint, timestamptz, text, text) from public, anon, authenticated;
grant execute on function public.collect_homestead_machine(uuid, uuid, bigint, timestamptz, text, text) to service_role;
