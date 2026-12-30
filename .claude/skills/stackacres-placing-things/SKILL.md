---
name: stackacres-placing-things
description: How StackAcres placing works (path tiles, house furniture, buildings, trees and yard pieces). Use when adding, moving, pricing or debugging anything a player places.
---

# Placing things in StackAcres

Three systems. Pick the one that matches before writing code.

| What | Rules | Stored in |
|---|---|---|
| Path and floor tiles | `lib/stackacres/cobblestone.ts` (`PATH_KINDS`, `PATH_CAP`) | `lib/server/stackacres-path-store.ts` |
| House furniture | `lib/stackacres/house-layout.ts` (`HOUSE_ITEMS`, `houseLayoutProblem`) | `homestead_house`, `lib/server/stackacres-house-store.ts` |
| Buildings, trees, yard pieces | `lib/stackacres/empire-buildings.ts`, `yard-decor.ts`, `building-ground.ts` | `empire_buildings` |

Actions are validated in `app/api/stackacres/actions/route.ts` and typed in `lib/stackacres/farm-actions.ts`.
The build controls are `components/arcade/stackacres/empire-build.tsx` and `build-bar.tsx`. Drawing is in
`components/arcade/stackacres-td/scene.ts`.

## Adding a yard piece

1. Add it to `DEFS` in `lib/stackacres/yard-decor.ts`. `w`/`h` is what it stands on, not what it looks like.
   A tree is only its trunk.
2. Draw it in `art/stackacres-td/limezu/yard_decor.py`, then run
   `python3 -I art/stackacres-td/limezu/yard_decor.py <packs dir> <repo root>`.
3. Append a migration that replaces `empire_buildings_kind_check` with the full kind list. `yard-decor.test.ts`
   reads the newest such migration and fails if the lists differ.
4. Apply the migration before merging (see the `deploy-checklist` skill).

## Adding house furniture

Add it to `HOUSE_ITEMS` in `house-layout.ts` and draw it in `art/stackacres-td/limezu/interiors.py`
(`house_pieces` writes `pieces.png` and `piece-plans.json`). The layout is one jsonb row, so no migration.
`role` marks the bed, stove, mirror, table and seats. The door must still reach the bed, stove and mirror.

## Things that bite

* The client draws a change at once and sends actions one at a time, in order (`send` in `empire-build.tsx`).
  Keep that order, or a piece can't go where another just stood.
* Yard pieces may stand on a path and buildings may not (`groundTakenFor`).
* Flat pieces are walked over (`isWalkedOver`).
* The house is saved with a version check. Buildings and yard pieces are placed through the
  `place_empire_building` database function. Don't write around either.
* Prices are Kayo's. New pieces stay free until Kayo gives a number.

## Tests

`yard-decor.test.ts`, `house-layout.test.ts`, `cobblestone.test.ts`, `lib/server/stackacres-house.test.ts`, and
`tests/e2e/stackacres-{yard-decor,house-furniture}.spec.ts` with `STACKACRES_BROWSER=1`.
