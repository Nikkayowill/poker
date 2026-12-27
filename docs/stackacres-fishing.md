# StackAcres fishing

An exception to the no new gameplay rule, asked for by Kayo on 27 December 2026.

## What there is

- Twenty fish in two waters: eleven in the Homestead lake, nine in the City harbour. Four rarities. Some only bite
  by day or by night. The list is `lib/stackacres/fishing.ts`.
- A cast, a wait with a shadow circling the float, then a fight on its own underwater screen
  (`components/arcade/stackacres/fishing-gauge-scene.ts`). Hold to raise the net, let go to drop it. Each kind of fish
  moves its own way, and the hard ones bolt, with a warning first (`lib/stackacres/fishing-gauge.ts`).
- A catch card with the fish's size and whether it is a first or a best, and a Fish Log in the farm menu.

## Gold

Gold enters only when a fish is sold, as before. Nothing in fishing costs Gold. Prices and odds are set so an average
cast is worth within 10% of what it was with three fish, and a test holds that (`lib/stackacres/fishing.test.ts`).

## Who decides the fish

The server. `GET /api/stackacres/bite` says what is under the float so the fight can draw it. It stores nothing.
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
