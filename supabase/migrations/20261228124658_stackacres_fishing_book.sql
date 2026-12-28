/* -------------------------------------------------------------------- */
/* The fishing book, kept with the farm                                   */
/* -------------------------------------------------------------------- */

-- A farmer's fishing keepsakes: the best fish remembered of each kind, tags, derby best and lobster pots
-- (lib/stackacres/fishing-trips.ts). They were kept only in the browser, so a new phone began with an empty
-- book. One row per farm. Nothing here is read for Gold, goods or skill: it is a keepsake, written by the
-- StackAcres service after it has checked the shape. `version` guards every write, so two devices cannot
-- overwrite each other.
--
-- Named homestead_ and keyed by profile_id so a deleted farm takes its book with it
-- (reset_stackacres_save_slot_if_unchanged clears every such table, and a secondary farm's profile cascades).
create table if not exists public.homestead_fishing_book (
  profile_id uuid primary key references public.profiles(id) on delete cascade,
  book jsonb not null check (jsonb_typeof(book) = 'object' and octet_length(book::text) <= 65536),
  version bigint not null default 0 check (version >= 0),
  updated_at timestamptz not null default now()
);

comment on table public.homestead_fishing_book is
  'A farm''s fishing keepsakes. Written only by the StackAcres service, version-guarded. Never read for Gold or goods.';

alter table public.homestead_fishing_book enable row level security;
revoke all on public.homestead_fishing_book from public, anon, authenticated;
