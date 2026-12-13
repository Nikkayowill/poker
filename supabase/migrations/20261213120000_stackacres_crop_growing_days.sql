-- Crops grow in growing days, not minutes (lib/stackacres/crop-days.ts).
--
-- A growing day runs 6 AM to 6 AM on the farm's own clock (lib/stackacres/clock.ts growDayAt). A crop
-- gains one day of growth at each turnover, only if its soil was watered during the day that ended, and
-- soil dries again every morning. Livestock and machines keep their real-time clocks.
--
--   grow_days    days of growth the crop needs, snapshotted at sowing
--   days_grown   days grown as of settled_day
--   settled_day  the growing day days_grown was last brought up to
--   watered_day  the growing day the soil was last watered, null if never
--
-- All null on livestock. For a crop, ready_at is now only a nominal estimate and nothing reads it as
-- readiness; started_at and last_watered_at stay (last_watered_at null still means never watered).
--
-- The read batch returns whole rows (to_jsonb), so it needs no change.

alter table public.homestead_units
  add column if not exists grow_days smallint,
  add column if not exists days_grown smallint,
  add column if not exists settled_day integer,
  add column if not exists watered_day integer;

comment on column public.homestead_units.grow_days is
  'Crops only: growing days needed, snapshotted at sowing. Null on livestock. See lib/stackacres/crop-days.ts.';
comment on column public.homestead_units.days_grown is
  'Crops only: growing days grown as of settled_day.';
comment on column public.homestead_units.settled_day is
  'Crops only: the growing day days_grown was last brought up to (floor((now + offset_ms - 225000 ms) / 15 min), 225000 ms being 6 AM).';
comment on column public.homestead_units.watered_day is
  'Crops only: the growing day the soil was last watered. Null if never. Soil is dry on any later day.';

-- Crops already in the ground keep their progress. Each working crop's fraction done becomes whole days
-- done (rounded down) and it counts as watered today, so it grows tonight. Seed that was never watered
-- starts at zero and unwatered (wheat needs no water, so it keeps its progress). A crop that already finished stays finished.
-- Rows that already have grow_days are skipped, so running this twice cannot undo growth.
with farm_day as (
  select
    u.id,
    -- 225000 ms is 6 AM on a 15 minute day (6 game hours of 37.5 s), the same as growDayAt in clock.ts.
    floor(
      (extract(epoch from now()) * 1000 + coalesce(c.offset_ms, 0) - 225000) / 900000
    )::integer as today
  from public.homestead_units u
  left join public.homestead_clock c on c.profile_id = u.profile_id
),
days as (
  select
    u.id,
    case u.stock
      when 'radish' then 1
      when 'carrot' then 2
      when 'lettuce' then 2
      when 'spinach' then 2
      when 'onion' then 3
      when 'cabbage' then 3
      when 'potato' then 3
      when 'wheat' then 4
      when 'broccoli' then 6
      when 'pepper' then 6
      when 'bell_pepper' then 6
      when 'celery' then 6
      when 'green_bean' then 6
      when 'tomato' then 6
      when 'corn' then 7
      when 'eggplant' then 8
    end as need
  from public.homestead_units u
)
update public.homestead_units u
   set grow_days = d.need,
       days_grown = case
         when u.last_watered_at is null and u.stock <> 'wheat' then 0
         when u.ready_at <= now() then d.need
         else least(
           d.need,
           greatest(
             0,
             floor(
               d.need * extract(epoch from (now() - u.started_at))
                 / nullif(extract(epoch from (u.ready_at - u.started_at)), 0)
             )::integer
           )
         )
       end,
       settled_day = f.today,
       watered_day = case when u.last_watered_at is null then null else f.today end
  from days d
  join farm_day f on f.id = d.id
 where u.id = d.id
   and d.need is not null
   and u.grow_days is null
   and u.status = 'working';
