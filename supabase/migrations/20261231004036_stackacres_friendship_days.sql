-- Same arguments and answer as before. Three points is what a loved gift is worth (POINTS_BY_PREFERENCE).
create or replace function public.give_homestead_gift(
  p_profile_id uuid,
  p_npc text,
  p_item text,
  p_points integer,
  p_today date,
  p_rung_thresholds integer[]
)
returns table (points integer, outcome text, granted_rung integer)
language plpgsql
security definer
set search_path = public
as $$
declare
  cur_points integer;
  cur_last_gifted_day date;
  cur_claimed_rungs integer[];
  new_points integer;
  claimed integer[];
  i integer;
  rung_count integer;
  g integer := null;
  remaining integer;
  is_first boolean;
  is_loved boolean := p_points >= 3;
begin
  insert into public.homestead_friendship (profile_id, npc)
  values (p_profile_id, p_npc)
  on conflict (profile_id, npc) do nothing;

  select f.points, f.last_gifted_day, f.claimed_rungs
    into cur_points, cur_last_gifted_day, cur_claimed_rungs
  from public.homestead_friendship f
  where f.profile_id = p_profile_id
    and f.npc = p_npc
  for update;

  -- A request started before UTC midnight can acquire the row lock after a newer gift.
  if cur_last_gifted_day >= p_today then
    return query select coalesce(cur_points, 0), 'already-gifted-today'::text, null::integer;
    return;
  end if;

  update public.homestead_processing_inventory
     set quantity = quantity - 1,
         updated_at = now()
   where profile_id = p_profile_id
     and item = p_item
     and quantity >= 1
  returning quantity into remaining;

  if remaining is null then
    return query select coalesce(cur_points, 0), 'insufficient-item'::text, null::integer;
    return;
  end if;

  new_points := coalesce(cur_points, 0) + p_points;
  claimed := coalesce(cur_claimed_rungs, '{}');
  -- Old saves can have points from greetings. Leave unknown first gifts unknown if a gift day exists.
  is_first := cur_last_gifted_day is null;

  rung_count := coalesce(array_length(p_rung_thresholds, 1), 0);
  for i in 1 .. rung_count loop
    if new_points >= p_rung_thresholds[i] and not ((i - 1) = any(claimed)) then
      g := i - 1;
      claimed := array_append(claimed, g);
      exit;
    end if;
  end loop;

  update public.homestead_friendship f
     set points = new_points,
         last_gifted_day = p_today,
         claimed_rungs = claimed,
         first_gift = case when is_first and f.first_gift is null then p_item else f.first_gift end,
         first_gift_day = case when is_first and f.first_gift is null then p_today else f.first_gift_day end,
         loved_gift = case when is_loved then p_item else f.loved_gift end,
         loved_gift_day = case when is_loved then p_today else f.loved_gift_day end,
         updated_at = now()
   where f.profile_id = p_profile_id
     and f.npc = p_npc;

  return query select new_points, 'gifted'::text, g;
end;
$$;

revoke all on function public.give_homestead_gift(uuid, text, text, integer, date, integer[]) from public, anon, authenticated;
