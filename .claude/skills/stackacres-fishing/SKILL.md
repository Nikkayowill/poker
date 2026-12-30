---
name: stackacres-fishing
description: How StackAcres fishing is built (casting, rod and net fights, trips, fish log, server rolls). Use when changing or debugging anything about fish.
---

# Fishing

Read `docs/stackacres-fishing.md` for player behaviour and `docs/stackacres-fishing-design.md` for the research
and playtest guide.

## Where things live

* Species, rarity, prices: `lib/stackacres/fishing.ts`
* Fight: `fishing-gauge.ts`, `fishing-score.ts`, `components/arcade/stackacres/fishing-gauge-scene.ts`
* Outings (derby, tags, pots): `lib/stackacres/fishing-trips.ts`
* Casting on the map: `lib/stackacres-td/fishing-cast.ts`, `cast-water.ts`, `north-rod.ts`, `shore-casting.ts`
* Controls: `components/arcade/stackacres-td/fishing-setup.tsx`
* Server: `lib/server/stackacres-fishing.ts`, `stackacres-fish-log-store.ts`, `stackacres-fishing-book-store.ts`
* Art: `art/stackacres-td/fishing/`. Run `water_mask.py` after regenerating the Homestead or City maps.

## Rules that must hold

* The server picks the fish. `POST /api/stackacres/bite` takes the cast's energy once per `castId`, and
  `catch-fish` rolls the same fish again. Never make the bite free: a script could reroll until a rare one came up.
* Gold only comes in when a fish is sold. `fishing.test.ts` holds the average cast's worth within 10%.
* A landing ring is only offered where the whole tool fits on open water.

## Tests

`pnpm exec vitest run fishing fish-log cast-water north-rod shore-casting` and
`STACKACRES_BROWSER=1 pnpm exec playwright test stackacres-fishing-cast`.
