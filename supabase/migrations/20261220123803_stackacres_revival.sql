/* -------------------------------------------------------------------- */
/* Town Revival: how far each institution has been repaired              */
/* -------------------------------------------------------------------- */

-- One row per farmer per institution, kept in step with INSTITUTION_IDS and REVIVAL_MAX_STAGE in
-- lib/stackacres/institutions.ts and lib/stackacres/revival.ts. No row means stage 0, so every existing farm
-- starts there with no backfill. Deliveries are not stored here: they are added up from filled
-- homestead_contracts rows.
create table if not exists public.homestead_revival (
  profile_id uuid not null references public.profiles(id) on delete cascade,
  institution text not null check (institution in ('shelter', 'grocery', 'gym', 'safety')),
  stage smallint not null default 0 check (stage between 0 and 3),
  updated_at timestamptz not null default now(),
  primary key (profile_id, institution)
);

comment on table public.homestead_revival is
  'StackAcres Town Revival: the stage each institution has been repaired to. Moved only by advance_homestead_revival. Service-role only.';

alter table public.homestead_revival enable row level security;

-- Moves one institution from p_expected to p_expected + 1, or does nothing. The Gold and materials are taken
-- before this runs (lib/server/stackacres-service.ts repairStackAcresInstitution), so this answers whether the
-- repair landed: the new stage, or null when the stage was no longer p_expected (a second tab got there first)
-- and the caller refunds.
create or replace function public.advance_homestead_revival(
  p_profile_id uuid,
  p_institution text,
  p_expected smallint
)
returns smallint
language plpgsql
security definer
set search_path = public
as $$
declare
  v_stage smallint;
begin
  if p_expected < 0 or p_expected >= 3 then
    return null;
  end if;

  insert into public.homestead_revival (profile_id, institution)
  values (p_profile_id, p_institution)
  on conflict (profile_id, institution) do nothing;

  update public.homestead_revival
     set stage = stage + 1,
         updated_at = now()
   where profile_id = p_profile_id
     and institution = p_institution
     and stage = p_expected
  returning stage into v_stage;

  return v_stage;
end;
$$;

comment on function public.advance_homestead_revival(uuid, text, smallint) is
  'Advances one Town Revival institution by exactly one stage when it is still at p_expected. Returns the new stage, or null when another request already moved it.';

revoke all on function public.advance_homestead_revival(uuid, text, smallint) from public, anon, authenticated;
grant execute on function public.advance_homestead_revival(uuid, text, smallint) to service_role;
