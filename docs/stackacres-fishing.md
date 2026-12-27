# StackAcres fishing

An exception to the no new gameplay rule, asked for by Kayo on 27 December 2026.

## What there is

- Twenty fish in two waters: eleven in the Homestead lake, nine in the City harbour. Four rarities. Some only bite
  by day or by night. The list is `lib/stackacres/fishing.ts`.
- Pick Rod or Cast net while aiming, or open the bag by water. The keyboard shortcuts are 8 and 9. Pick a depth and, if available, toggle radish bait. Hold over the water and let go to cast.
- The rod uses a hook and a moving depth band. Hold to lift it and release to let it fall. Follow the fish until the tube fills.
- The net opens in flight. Hold to lift, then release when the mesh turns gold. Make two to five pulls depending on rarity. A miss costs a second.
- The catch card shows size, records, points and Cast again. An escape ends the streak and offers a retry. The personal best is local to the save on this device.
- Jonah's notebook in the Fish Log groups catches into four sets. The log shows time, preferred depth and trophy sizes. Old catches count.

See the [design research and playtest guide](stackacres-fishing-design.md) for scoring, sources and proposed follow-ups.

## Gold

Gold enters only when a fish is sold, as before. Nothing in fishing costs Gold. Prices and odds are set so an average
cast is worth within 10% of what it was with three fish, and a test holds that (`lib/stackacres/fishing.test.ts`).

## Who decides the fish

The server chooses rarity from cast quality and bait. Depth weights species within that rarity. A matching depth triples a common species’ weight and multiplies other weights by 1.5. Older clients can omit it.

`GET /api/stackacres/bite` says what is under the float so the fight can draw it. It stores nothing.
`catch-fish` works out the same fish again when it is landed. The roll depends on the farm, its fishing XP and a
two-minute window, so asking again does not give another roll. If the first answer never arrives, the fight still
runs, and the fish on the card can differ from the one in the fight.

## Before it goes live

Apply `supabase/migrations/20261227164815_stackacres_fish_and_fish_log.sql` first. Without it the new fish are refused
by the item check, and the energy and bait are handed back. It only adds, so the current code runs against it unchanged.

## Art and sound

All drawn by scripts, so they can be changed and run again:

- `art/stackacres-td/fishing/fish_art.py`: the fish, their icons and `public/stackacres-td/common/fish.png`. It replaces
  `art/stackacres-td/rich/fish.py`.
- `art/stackacres-td/fishing/scene_art.py`: the underwater scene.
- `art/stackacres-td/fishing/water_mask.py`: where the lake and harbour shimmer. Run it after `limezu/homestead.py`,
  `limezu/city.py` or `limezu/civic.py`.
- `art/stackacres-td/audio/underwater.py`: the sound under the water.
