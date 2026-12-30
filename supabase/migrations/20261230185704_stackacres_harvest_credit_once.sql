-- Shelving a harvest is retried when the first try gets no answer. The first try may have landed all the same, and
-- then the retry shelved the goods a second time. This keys the credit, so a retry of one that landed changes nothing.
-- Service-role only; no Gold lives here.
create table public.homestead_credit_keys (
  profile_id uuid not null references public.profiles(id) on delete cascade,
  key text not null check (char_length(key) between 8 and 80),
  revision bigint not null,
  created_at timestamptz not null default now(),
  primary key (profile_id, key)
);

comment on table public.homestead_credit_keys is
  'One row per harvest credit that landed, kept for a day, so a retry of it is not shelved twice.';

alter table public.homestead_credit_keys enable row level security;
revoke all on public.homestead_credit_keys from public, anon, authenticated;
grant select, insert, delete on public.homestead_credit_keys to service_role;

create or replace function public.credit_homestead_harvest_once(
  p_profile_id uuid,
  p_credits jsonb,
  p_key text
)
returns bigint
language plpgsql
security definer
set search_path = public
as $$
declare
  v_revision bigint;
begin
  -- One at a time per farm, so two tries of the same credit cannot both miss the key.
  perform public.lock_homestead_revision(p_profile_id);

  select k.revision into v_revision
  from public.homestead_credit_keys as k
  where k.profile_id = p_profile_id and k.key = p_key;
  if found then
    return v_revision;
  end if;

  v_revision := public.credit_homestead_harvest(p_profile_id, p_credits);
  insert into public.homestead_credit_keys (profile_id, key, revision) values (p_profile_id, p_key, v_revision);
  -- A retry comes within seconds. Nothing runs on a schedule here, so each credit tidies its own farm.
  delete from public.homestead_credit_keys
  where profile_id = p_profile_id and created_at < now() - interval '1 day';
  return v_revision;
end;
$$;

revoke all on function public.credit_homestead_harvest_once(uuid, jsonb, text) from public, anon, authenticated;
grant execute on function public.credit_homestead_harvest_once(uuid, jsonb, text) to service_role;
