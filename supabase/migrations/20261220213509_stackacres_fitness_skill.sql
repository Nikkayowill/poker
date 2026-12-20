-- A sixth skill, Fitness, trained at the Community Gym. Kept in step with SKILL_IDS in lib/stackacres/skills.ts.
alter table public.homestead_skills
  drop constraint if exists homestead_skills_skill_check;

alter table public.homestead_skills
  add constraint homestead_skills_skill_check
  check (skill in ('farming', 'forestry', 'fishing', 'husbandry', 'hunting', 'fitness'));
