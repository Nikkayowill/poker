/* -------------------------------------------------------------------- */
/* Friendship for everyone on the personality board                      */
/* -------------------------------------------------------------------- */

-- Kept in step with FRIENDSHIP_NPCS in lib/stackacres/friendship.ts. Only widens the list: every
-- existing row (ray, pierre, ivy) still passes. Ids are the stored ones; ivy shows as Beara, kiko as
-- Kito, maya as Mateo and uma as Umar.
alter table public.homestead_friendship
  drop constraint if exists homestead_friendship_npc_check;

alter table public.homestead_friendship
  add constraint homestead_friendship_npc_check
  check (npc in (
    'ray', 'pierre', 'ivy',
    'ada', 'bruno', 'dev', 'elsie', 'gemma', 'jonah', 'kiko', 'rhea', 'vince', 'yusuf',
    'luis', 'pablo', 'quinn', 'maya', 'uma'
  ));
