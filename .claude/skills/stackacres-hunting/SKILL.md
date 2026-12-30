---
name: stackacres-hunting
description: How the StackAcres hunt is built (stalk, scope and bow shots, hit anatomy, server replay, shot review). Use when changing or debugging hunting or animals in the woods.
---

# The hunt

Read `docs/stackacres-hunting-design.md` first. Two rules from Kayo: the woods say things and the screen does
not, and nothing is scripted (the game never says "now").

## Where things live

* The shot as arithmetic on a seed: `lib/stackacres/hunt-shot.ts`
* Animal movement in the browser: `hunt-band.ts`. Wind: `hunt-wind.ts`. Words: `hunt-words.ts`
* Organs: `hunt-anatomy.ts`. Silhouettes: `hunt-sprites.ts`, written by `art/stackacres-td/hunting/pack.py`
  from the art. Don't edit it by hand.
* Scoring and replay: `hunting.ts`, `hunt-review.ts`, `hunting-tags.ts`
* UI: `components/arcade/stackacres/hunt-game.tsx`, `hunt-review.tsx`, `components/arcade/stackacres-td/hunt-aim-scene.ts`
* Server: `lib/server/stackacres-hunt-store.ts`

## Rules that must hold

* `take-shot` sends inputs only (breath, trigger time, aim, whistle) and the server plays the same shot again.
  Anything new that changes where a bullet lands has to live in `hunt-shot.ts` so both sides agree.
* The server picks the animal and seed and spends the energy. The weapon is stored with the attempt.
* The stalk score comes from the browser, so it stays clamped to 0 to 100.
* No Gold enters in a hunt. Practice is free and grants nothing.

## Tests

`pnpm exec vitest run hunt` and `STACKACRES_BROWSER=1 pnpm exec playwright test stackacres-hunt`.
