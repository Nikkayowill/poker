-- Five functions moved Gold without a gold_ledger row, so a balance could not be
-- explained from the ledger. Balances, guards and return values are unchanged.
-- `create or replace` keeps each function's existing grants.

CREATE OR REPLACE FUNCTION public.claim_daily_gold(p_token uuid, p_amount integer)
 RETURNS TABLE(claimed boolean, gold_balance integer)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_profile_id uuid;
  v_last timestamptz;
  v_balance integer;
begin
  select p.id, p.last_daily_claim_at, p.gold_balance into v_profile_id, v_last, v_balance
  from public.profiles as p
  where p.session_token = p_token
  for update;

  if not found then
    return query select false, 0;
    return;
  end if;

  if v_last is not null and (v_last at time zone 'utc')::date = (now() at time zone 'utc')::date then
    return query select false, v_balance;
    return;
  end if;

  update public.profiles
  set gold_balance = public.profiles.gold_balance + p_amount,
      last_daily_claim_at = now(),
      updated_at = now()
  where session_token = p_token
  returning public.profiles.gold_balance into v_balance;

  insert into public.gold_ledger (profile_id, amount, kind, correlation_id, reason)
  values (
    v_profile_id, p_amount, 'credit',
    'daily_gold:' || v_profile_id::text || ':' || (now() at time zone 'utc')::date::text, 'daily_gold'
  )
  on conflict (correlation_id, kind) do nothing;

  return query select true, v_balance;
end;
$function$;

CREATE OR REPLACE FUNCTION public.grant_mission_reward(p_profile_id uuid, p_mission_code text, p_period_start date, p_gold_amount integer)
 RETURNS TABLE(granted boolean, gold_balance integer)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_key text;
  v_rows integer;
  v_success boolean;
  v_balance integer;
begin
  if p_gold_amount is null or p_gold_amount <= 0 then
    raise exception 'Invalid mission reward amount' using errcode = '22023';
  end if;

  v_key := 'mission:' || p_mission_code || ':' || p_profile_id::text || ':' || p_period_start::text;

  insert into public.mission_reward_grants (idempotency_key, profile_id, mission_code, period_start, gold_amount)
  values (v_key, p_profile_id, p_mission_code, p_period_start, p_gold_amount)
  on conflict (idempotency_key) do nothing;
  get diagnostics v_rows = row_count;

  if v_rows = 0 then
    -- Already granted: report the current balance rather than crediting
    -- again -- the same "a lost race did not happen" contract as spend_gold.
    select p.gold_balance into v_balance from public.profiles as p where p.id = p_profile_id;
    return query select false, coalesce(v_balance, 0);
    return;
  end if;

  select c.success, c.gold_balance into v_success, v_balance
  from public.credit_gold_by_profile_ledgered(p_profile_id, p_gold_amount, v_key, 'mission_reward') as c;

  return query select v_success, v_balance;
end;
$function$;

CREATE OR REPLACE FUNCTION public.grant_achievement_reward(p_profile_id uuid, p_achievement_code text, p_gold_amount integer, p_cosmetic_id text DEFAULT NULL::text)
 RETURNS TABLE(granted boolean, gold_balance integer)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_rows integer;
  v_success boolean;
  v_balance integer;
begin
  if p_gold_amount is null or p_gold_amount < 0 then
    raise exception 'Invalid achievement reward amount' using errcode = '22023';
  end if;

  insert into public.achievement_grants (profile_id, achievement_code, gold_amount, cosmetic_id)
  values (p_profile_id, p_achievement_code, p_gold_amount, p_cosmetic_id)
  on conflict (profile_id, achievement_code) do nothing;
  get diagnostics v_rows = row_count;

  if v_rows = 0 then
    -- Already granted: the same "a lost race did not happen" contract as
    -- spend_gold and grant_mission_reward -- report the current balance
    -- rather than crediting, or awarding the cosmetic, a second time.
    select p.gold_balance into v_balance from public.profiles as p where p.id = p_profile_id;
    return query select false, coalesce(v_balance, 0);
    return;
  end if;

  if p_cosmetic_id is not null then
    insert into public.player_cosmetics (profile_id, cosmetic_id, source)
    values (p_profile_id, p_cosmetic_id, 'award')
    on conflict (profile_id, cosmetic_id) do nothing;
  end if;

  -- Public flair, alongside the season-rollover badges rollover_season()
  -- already writes here. season_id null: this badge belongs to no season.
  insert into public.profile_badges (profile_id, badge, season_id)
  values (p_profile_id, 'achievement-' || p_achievement_code, null)
  on conflict (profile_id, badge) do nothing;

  if p_gold_amount > 0 then
    select c.success, c.gold_balance into v_success, v_balance
    from public.credit_gold_by_profile_ledgered(
      p_profile_id, p_gold_amount,
      'achievement:' || p_achievement_code || ':' || p_profile_id::text, 'achievement_reward'
    ) as c;
  else
    select p.gold_balance into v_balance from public.profiles as p where p.id = p_profile_id;
    v_success := true;
  end if;

  return query select v_success, v_balance;
end;
$function$;

CREATE OR REPLACE FUNCTION public.purchase_cosmetic(p_token uuid, p_cosmetic_id text, p_price integer)
 RETURNS TABLE(ok boolean, reason text, new_balance integer)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_profile_id uuid;
  v_balance integer;
  v_unlimited boolean;
  v_correlation_id text := 'cosmetic:' || p_cosmetic_id || ':' || gen_random_uuid()::text;
begin
  if p_price is null or p_price <= 0 then
    raise exception 'Invalid price' using errcode = '22023';
  end if;

  select p.id, p.gold_balance, p.unlimited_gold
    into v_profile_id, v_balance, v_unlimited
  from public.profiles as p
  where p.session_token = p_token
  for update;

  if not found then
    return query select false, 'not_found'::text, 0;
    return;
  end if;

  if exists (
    select 1 from public.player_cosmetics as c
    where c.profile_id = v_profile_id and c.cosmetic_id = p_cosmetic_id
  ) then
    return query select false, 'already_owned'::text, v_balance;
    return;
  end if;

  if not v_unlimited and v_balance < p_price then
    return query select false, 'insufficient'::text, v_balance;
    return;
  end if;

  -- An unlimited-Gold profile owns the item without paying, mirroring
  -- spend_gold: it is never charged, so it must never be debited here.
  if not v_unlimited then
    update public.profiles
    set gold_balance = public.profiles.gold_balance - p_price,
        updated_at = now()
    where session_token = p_token
    returning public.profiles.gold_balance into v_balance;

    -- 'confirmed' in the same transaction, or the reconcile sweep would refund the item.
    insert into public.gold_ledger (profile_id, amount, kind, correlation_id, reason)
    values
      (v_profile_id, -p_price, 'debit', v_correlation_id, 'cosmetic_purchase'),
      (v_profile_id, 0, 'confirmed', v_correlation_id, 'cosmetic_purchase');
  end if;

  insert into public.player_cosmetics (profile_id, cosmetic_id, source)
  values (v_profile_id, p_cosmetic_id, 'purchase');

  return query select true, 'ok'::text, v_balance;
end;
$function$;

CREATE OR REPLACE FUNCTION public.adjust_gold_by_profile(p_profile_id uuid, p_delta integer)
 RETURNS TABLE(success boolean, gold_balance integer)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_before integer;
  v_balance integer;
  v_correlation_id text := 'admin_adjust:' || gen_random_uuid()::text;
begin
  if p_delta is null or p_delta = 0 then
    raise exception 'Invalid Gold adjustment' using errcode = '22023';
  end if;

  select p.gold_balance into v_before from public.profiles as p where p.id = p_profile_id for update;

  update public.profiles
  set gold_balance = greatest(0, public.profiles.gold_balance + p_delta),
      updated_at = now()
  where id = p_profile_id
  returning public.profiles.gold_balance into v_balance;

  if not found then
    return query select false, 0;
    return;
  end if;

  -- What actually moved: the clamp at zero can make it less than p_delta.
  if v_balance > v_before then
    insert into public.gold_ledger (profile_id, amount, kind, correlation_id, reason)
    values (p_profile_id, v_balance - v_before, 'credit', v_correlation_id, 'admin_adjust');
  elsif v_balance < v_before then
    insert into public.gold_ledger (profile_id, amount, kind, correlation_id, reason)
    values
      (p_profile_id, v_balance - v_before, 'debit', v_correlation_id, 'admin_adjust'),
      (p_profile_id, 0, 'confirmed', v_correlation_id, 'admin_adjust');
  end if;

  return query select true, v_balance;
end;
$function$;
