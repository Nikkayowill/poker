-- Signals on channels only the server can send on.
--
-- Realtime signals carry no cards or Gold, but they went out on open channels, so anyone who knew a table's id could
-- send on it too: fake emoji reactions, or make an opponent refetch until they were rate limited.
--
-- A private channel checks row security on realtime.messages. The policy below lets anyone listen to our own channels.
-- There is deliberately no insert policy, so no browser can send on them.
--
-- Every signal goes out on both the private and the open channel for now, so tabs opened before this keep working, and
-- so does a browser whose private channel is refused. Once private channels are seen working, a later migration can drop
-- the open send, which is the last line of send_signal.

drop policy if exists "Anyone can listen for StackChips signals" on realtime.messages;
create policy "Anyone can listen for StackChips signals"
  on realtime.messages
  for select
  to anon, authenticated
  using (
    extension = 'broadcast'
    and (select realtime.topic()) ~ '^(table|pvp|crib|sng|hu|notify|stackacres):'
  );

create or replace function public.send_signal(p_payload jsonb, p_event text, p_topic text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform realtime.send(p_payload, p_event, p_topic, true);
  perform realtime.send(p_payload, p_event, p_topic, false);
end;
$$;

revoke all on function public.send_signal(jsonb, text, text) from public, anon, authenticated, service_role;

create or replace function public.broadcast_game_signal()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.send_signal(
    jsonb_build_object(
      'v', 1,
      'version', new.version,
      'updatedAt', to_char(
        new.updated_at at time zone 'utc',
        'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'
      )
    ),
    'TABLE_STATE_CHANGED',
    'table:' || new.game_id::text
  );
  return null;
end;
$$;

create or replace function public.broadcast_pvp_signal()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  first_id uuid;
  second_id uuid;
begin
  if tg_table_name = 'pvp_challenges' then
    first_id := new.challenger_id;
    second_id := new.opponent_id;
  elsif tg_table_name = 'pvp_matches' then
    first_id := new.player0_id;
    second_id := new.player1_id;
  else
    return null;
  end if;

  perform public.send_signal(
    jsonb_build_object('v', 1),
    'PVP_STATE_CHANGED',
    'pvp:' || first_id::text
  );

  if second_id is not null then
    perform public.send_signal(
      jsonb_build_object('v', 1),
      'PVP_STATE_CHANGED',
      'pvp:' || second_id::text
    );
  end if;

  return null;
end;
$$;

create or replace function public.broadcast_crib_signal()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_table_id uuid;
begin
  -- NEW is an unassigned record (not merely null) on a DELETE row trigger,
  -- and OLD likewise on INSERT -- referencing the wrong one raises "record
  -- is not assigned yet" rather than reading as null, so this branches on
  -- tg_op instead of trying to coalesce across both.
  if tg_table_name = 'cribbage_tables' then
    -- Only ever fires for insert/update (see the trigger below), so NEW is
    -- always assigned here.
    v_table_id := new.id;
  elsif tg_table_name = 'cribbage_table_players' then
    if tg_op = 'DELETE' then
      v_table_id := old.table_id;
    else
      v_table_id := new.table_id;
    end if;
  else
    return null;
  end if;

  perform public.send_signal(
    jsonb_build_object('v', 1),
    'CRIB_STATE_CHANGED',
    'crib:lobby'
  );

  perform public.send_signal(
    jsonb_build_object('v', 1),
    'CRIB_STATE_CHANGED',
    'crib:' || v_table_id::text
  );

  return null;
end;
$$;

create or replace function public.broadcast_notification_signal()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.send_signal(
    jsonb_build_object('v', 1),
    'NOTIFICATION_CREATED',
    'notify:' || new.profile_id::text
  );
  return null;
end;
$$;

create or replace function public.broadcast_sit_and_go_signal()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_table_id uuid;
begin
  if tg_table_name = 'sit_and_go_tables' then
    v_table_id := new.id;
  elsif tg_table_name = 'sit_and_go_table_players' then
    if tg_op = 'DELETE' then
      v_table_id := old.table_id;
    else
      v_table_id := new.table_id;
    end if;
  else
    return null;
  end if;

  perform public.send_signal(jsonb_build_object('v', 1), 'SNG_STATE_CHANGED', 'sng:lobby');
  perform public.send_signal(jsonb_build_object('v', 1), 'SNG_STATE_CHANGED', 'sng:' || v_table_id::text);

  return null;
end;
$$;

create or replace function public.broadcast_heads_up_signal()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ids uuid[];
  v_id uuid;
  v_table_id uuid;
  v_actor uuid;
begin
  if tg_table_name = 'heads_up_tables' then
    select coalesce(array_agg(distinct s.x), '{}')
      into v_ids
      from (
        select new.host_id as x
        union select new.invitee_id
        union select p.player_id from public.heads_up_table_players p where p.table_id = new.id
      ) s
      where s.x is not null;
  elsif tg_table_name = 'heads_up_table_players' then
    if tg_op = 'DELETE' then
      v_table_id := old.table_id;
      v_actor := old.player_id;
    else
      v_table_id := new.table_id;
      v_actor := new.player_id;
    end if;
    -- The table row can already be gone when a delete cascades from it, in
    -- which case only the acting player is left to ping.
    select coalesce(array_agg(distinct s.x), '{}')
      into v_ids
      from (
        select v_actor as x
        union select t.host_id from public.heads_up_tables t where t.id = v_table_id
        union select t.invitee_id from public.heads_up_tables t where t.id = v_table_id
      ) s
      where s.x is not null;
  else
    return null;
  end if;

  foreach v_id in array v_ids loop
    perform public.send_signal(jsonb_build_object('v', 1), 'HEADS_UP_STATE_CHANGED', 'hu:' || v_id::text);
  end loop;

  return null;
end;
$$;

create or replace function public.broadcast_stackacres_revision()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.send_signal(
    jsonb_build_object('v', 1, 'revision', new.rev),
    'STACKACRES_FARM_CHANGED',
    'stackacres:' || new.profile_id::text
  );
  return null;
end;
$$;
