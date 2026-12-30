---
name: stackacres-bakery
description: How the StackAcres bakery and restaurant are built (recipe bench, dough work, scoring, mastery, guest routing). Use when changing cooking, serving or café guests.
---

# Bakery and restaurant

Read `docs/bakery-gameplay.md`. Restaurant background is in `docs/stackacres-kitchen-expansion.md`.

## Where things live

* Bakery rules: `lib/stackacres/bakery.ts`, `bakery-hands.ts`, `bakery-dialogue.ts`
* Shared shift, layout, menu, cooking: `restaurant-{shift,layout,menu,cooking,chef,manager}.ts`
* UI: `components/arcade/stackacres/bakery-{game,dough,book,till,art}.tsx`, `restaurant-*.tsx`, `use-restaurant.tsx`
* Server: `lib/server/stackacres-restaurant-store.ts`

## Rules that must hold

* The server checks the ingredient list, recipe and dough coordinates, then scores flavour 25%, portion 35%,
  dough 40%. Glaze colour and extra touches are cosmetic and never raise the score.
* Building the recipe on the bench does not take stock a second time.
* The shift, layout and floor files serve both venues. Keep bakery-only behaviour behind the venue check.
* One router: the furniture-aware grid already shared with layout validation. Don't add a navmesh plugin.

## Tests

`pnpm exec vitest run bakery restaurant` and `STACKACRES_BROWSER=1 pnpm exec playwright test stackacres-restaurant`.
