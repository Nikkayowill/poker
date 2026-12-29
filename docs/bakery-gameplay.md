# Bakery recipe bench and service movement

Branch: `codex/bakery-gameplay`. Requested bakery gameplay exception to the launch freeze. Cooking work is separate.

## Research and direction

Papa's Bakeria connects the customer's ticket to a physical product across distinct stations. Its [build station](https://www.flipline.com/blog/archives/13562) requires ingredient choices and controlled portions; its [oven](https://www.flipline.com/blog/archives/13609) provides a deliberate wait and optional timing aids; its [topping station](https://www.flipline.com/blog/archives/13679) connects ingredient, amount and position to the ticket. These are useful principles for an original bakery, rather than a reason to duplicate its characters or artwork.

The [Phaser crafting tutorial](https://phaser.io/tutorials/game-mechanics/crafting-recipes) separates recipe data from rendering and matches the assembled materials against a recipe. This bakery uses quantities from the existing pantry recipe instead of a spatial 3×3 crafting grid: cakes need eggs and milk, while pies need their actual filling ingredients. Players add scoops, inspect the live recipe counts, undo mistakes, then mix and pour. Wrong or extra ingredients prevent mixing. The server checks the appended ingredient IDs; two-value submissions remain accepted for clients already open before deployment.

The supplied [phaser-navmesh repository](https://github.com/sporadic-labs/phaser-navmesh) separates walkable geometry, route search and following waypoints. The bakery already has furniture-aware grid routing shared with layout validation. Keep that router rather than introducing a second collision model or Phaser plugin. This change repairs destination handling and uses existing crowd avoidance; it does not install the navmesh package. The tutorial targets Phaser 4; this project uses Phaser 3.90.

## Behavior

- Recipe assembly comes before flavour selection and pouring. Icons, live quantities, undo and touch/keyboard buttons use the existing recipe catalogue. The station reservation is 60 seconds to allow time to learn the new bench.
- The existing pour, oven, decoration, discovery and regular-customer systems remain connected to the same ticket.
- Bakery breakfast has six visits and tea has seven, with narrow timing jitter and no extra arrivals from adding café chairs. Paid shifts still let the player request the next order. Restaurant arrival rules stay unchanged.
- Bakery guests walk from the door to the customer side of the order counter, then to pickup or a chair approach, and out through the door. The initial snapshot no longer places them straight into chairs.
- Failed routes retry without completing an action. Sitting requires the final adjacent step into the chair. Work animations require actual arrival at the station. Existing crowd avoidance handles occupied routes.
- Bakery arrangement protects the public ordering spot as well as station access, pickup spots and chair approaches.

## Economy and compatibility

No new Gold charge, payout rate, ingredient debit, migration or API action. Ingredient assembly does not debit inventory a second time. Bakery customer volume is deliberately lower, so owner sales opportunities per day are lower; wages and per-order prices are unchanged. Extra chairs provide seating rather than increasing traffic. Restaurant cooking behavior is outside this change.

Shared integration files for the cooking agent: `restaurant-shift.ts`, `restaurant-layout.ts`, `restaurant-floor.ts` and their tests. Behavioral routing and arrival changes are conditional on the bakery. The destination animation check also prevents an actor appearing to work at a destination it has not reached.

## Verification

- 75 focused unit tests pass across bakery rules, floor movement, shift rules and server actions; all 64 save/access/payment checks in `pnpm test:acres` pass after rebasing onto current main.
- TypeScript and focused ESLint checks pass.
- The full paid bakery browser flow passes at phone landscape size; final phone and desktop checks also assert that recipe controls fit on screen and save screenshots.
- Production build remains unverified: Turbopack's instrumentation loader cannot bind a local port in this environment. The supported webpack fallback fails processing unchanged `app/icon.svg` with `unsupported file type`. Neither failure concerns a changed bakery source file; both need build-environment follow-up before release.

Recipe bench screenshots: [phone landscape](screenshots/stackacres-kitchen/recipe-bench-812.png) · [desktop](screenshots/stackacres-kitchen/recipe-bench-1280.png).
