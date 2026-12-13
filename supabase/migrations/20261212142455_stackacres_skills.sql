-- StackAcres skills: how much work a farmer has done in each trade
-- (lib/stackacres/skills.ts). One row per profile and skill, made on the first
-- bit of work. No row means no XP.
--
-- XP only goes up, and only the server adds it, from inside the action that did
-- the work. No Gold moves here.
create table public.homestead_skills (
  profile_id uuid not null references public.profiles(id) on delete cascade,
  -- Kept in step with SKILL_IDS in lib/stackacres/skills.ts.
  skill text not null check (skill in ('farming', 'forestry', 'fishing', 'husbandry')),
  xp integer not null default 0 check (xp >= 0),
  updated_at timestamptz not null default now(),
  primary key (profile_id, skill)
);

comment on table public.homestead_skills is
  'XP a StackAcres player has earned in each skill. Only goes up. Service-role only.';

alter table public.homestead_skills enable row level security;
revoke all on public.homestead_skills from public, anon, authenticated;

create or replace function public.add_homestead_skill_xp(
  p_profile_id uuid,
  p_skill text,
  p_amount integer
)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  next_xp integer;
begin
  if p_amount < 1 then
    raise exception 'Skill XP only goes up' using errcode = 'check_violation';
  end if;

  insert into public.homestead_skills as s (profile_id, skill, xp)
  values (p_profile_id, p_skill, p_amount)
  on conflict (profile_id, skill) do update
    set xp = s.xp + p_amount,
        updated_at = now()
  returning s.xp into next_xp;

  return next_xp;
end;
$$;

comment on function public.add_homestead_skill_xp(uuid, text, integer) is
  'Adds XP to one of a player''s skills atomically and returns the new total. Raises 23514 for a skill it does not know or an amount under 1.';

revoke all on function public.add_homestead_skill_xp(uuid, text, integer) from public, anon, authenticated;
grant execute on function public.add_homestead_skill_xp(uuid, text, integer) to service_role;
