-- What a farm's townspeople remember of talking with its farmer: how many days they have talked, the last one, and
-- which lines were heard, as short keys and never the words (lib/stackacres/talk/memory.ts), and how far the small
-- matter in their own life has got (lib/stackacres/talk/matter.ts). It was kept only in the browser, so on a new phone everyone in town met the farmer for the first time again.
--
-- One row per farm, written only by the StackAcres service once it has checked the shape. `version` guards every
-- write, so two devices cannot overwrite each other. Nothing here is read for friendship, Gold, goods or skill.
--
-- Named homestead_ and keyed by profile_id so a deleted farm takes it along
-- (reset_stackacres_save_slot_if_unchanged clears every such table, and a secondary farm's profile cascades).
create table public.homestead_talk_memory (
  profile_id uuid primary key references public.profiles(id) on delete cascade,
  talk jsonb not null check (jsonb_typeof(talk) = 'object' and octet_length(talk::text) <= 65536),
  version bigint not null default 0 check (version >= 0),
  updated_at timestamptz not null default now()
);

comment on table public.homestead_talk_memory is
  'What townspeople remember of talking with the farmer. Written only by the StackAcres service, version-guarded.';

alter table public.homestead_talk_memory enable row level security;
revoke all on public.homestead_talk_memory from public, anon, authenticated;
