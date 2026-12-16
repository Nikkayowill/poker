# StackAcres top-down rewrite: start here

**Out of date (2026-09-28).** Written 2026-09-16, before HOMESTEAD_ONLY (2026-09-22) shut every
district but the Homestead, and before six of those districts -- the Fold, Cattle Pasture, the
Coastal Market, the Ancestral Oak, the Mine and Town Square -- were removed outright the same day
as this note, along with the eight travelers who stood in them
(`lib/stackacres/story/travelers.ts`'s own header). The current world is the Homestead, the City
and the Far Field; see `docs/stackacres-second-map-direction.md`. `PIPELINE.md` (how the art is
made) is current; `AREAS.md` (every area) is historical -- read its own notice first.

Handoff written 2026-09-16 at the end of a long session, so the next session can continue
without the conversation. Read this, then `PIPELINE.md` (how the art is made) and
`AREAS.md` (every area).

## What this is

StackAcres (the farm game inside the StackChips app, code in `lib/stackacres/` and
`components/arcade/stackacres/`) moved from isometric art to **Stardew-style top-down
pixel art**, with a walkable character (tap-to-move, plus a thumb stick on phones), areas as separate scenes,
enterable buildings, a marketplace, fishing and bear-defense minigames.

**Kayo's hard rule: no logic changes.** Prices, timers, catalogue, quests, unlocks and odds in
`lib/stackacres/*.ts` stay exactly as they are. This is an art, camera and interaction swap.
The economy layer is already renderer-agnostic, which is what makes that possible.

## Status

| Piece | State |
|---|---|
| Characters: Ray and the default player farmer | **Approved.** 6 animations × 4 directions, Aseprite files and sheets built |
| The other 11 people (10 travelers, Pixel Pilgrim) | **On the same rig** since Kayo's review ("same quality and same structure as Ray"): `characters/rig/wardrobe.py`. 96 frames each, sheets built, checks pass. Not yet reviewed |
| The Homestead (first area) | **Approved** ("maps look great"), then the exits, the Pilgrim, a stream with a bridge, chimney smoke and real crops were added. **Ray is NOT a ghost** (Kayo overturned that) |
| Area map | Written in `AREAS.md`, Kayo: "otherwise the maps look great" |
| The other 7 areas | **Drawn.** Kayo liked them; streams added to the Coast and a waterfall to the Mine |
| Crops | **Three drawn** (carrot, potato, radish, three stages each). Kayo: the other 13 wait until the game is playable |
| Animation | Water, streams, the waterfall, smoke and the campfire animate (4 frames, `views/*.gif`). Animals do not |
| Tiled/Phaser export | Done without Tiled (`areas/rig/export.py`) |
| Game engine (Phase 1) | **Live at `/games/stackacres`.** The isometric world was deleted on 2026-09-16 (Kayo: "rid of the old isometric") |
| Interiors | **The barn and the workshop**: walked into through their doors. Ray's counter opens the store and the workbench opens the Workshop. A real timber-framed workshop replaced the windmill that stood in for it |
| Minigame scenes, the other crops, animal animation, Ray's house and the greenhouse inside | Not started, deliberately |

Review pages:
- **Every area and sprite, drawn:** https://claude.ai/artifact/KBcywDhr8Q9tmdSviZmX4F (newest; Kayo has not seen it yet)
- Areas map: https://claude.ai/artifact/LFQwLCCQNfBTaku9CMnqov
- Homestead: https://claude.ai/artifact/KKdRejByajLnJELNBP1j7x (v2 is the real render; v1 was a rejected procedural study)
- First top-down mockup, superseded: https://claude.ai/artifact/S3LiBQqJvT2jK8V1YAB3LQ

## Where everything is

- Rigs and these docs: **`art/stackacres-td/` in the repo** (moved in on branch
  `feat/stackacres-topdown`). The rigs' generated output (Aseprite files, renders, sheets)
  is gitignored there; rebuild it. `~/Pictures/StackAcres/` is the older working copy and
  is no longer the source.
- What the game loads: `public/stackacres-td/`, written by `areas/rig/export.py`.
- The game: `/games/stackacres`, map code in `components/arcade/stackacres-td/` and
  `lib/stackacres-td/`, the shell's contract with it in `components/arcade/stackacres/world-contract.ts`.
- The early crop economy spec (carrot, potato, radish, wheat): `docs/stackacres-early-crop-economy.md`.
- Aseprite: `~/deps/aseprite/build/bin/aseprite`, rebuilt by `~/deps/build-aseprite.sh`.
- The approved engine plan: `~/.claude/plans/zany-munching-token.md`. **Parts are superseded**, see below.
- Claude memory for this project points here (`project_stackacres_*` entries).

## Settled decisions (don't re-open without Kayo)

- **Art source:** the shipped world uses the LimeZu generators, with the retained LPC Deep Woods
  builder and the older character/area rig kept where the live export still consumes them.
- **Depth through movement and polish** (2026-09-16): static texture is done; next is atmospheric
  life run in the engine, emotion through portraits and emotes on the compact rig, and motion that
  never competes with tap targets. Details in `PIPELINE.md`.
- **16×16 tiles, 48×48 character frames**, 4× integer phone camera (about 13×8 tiles).
- **Small starting area.** The big crop field is the Old Fields, its own area past a fallen
  log, not part of the Homestead.
- **Areas are scenes, the Homestead is the hub,** and every gate uses an existing unlock rule
  (details in `AREAS.md`).
- **Everyone is on the character rig.** The first pass drew the travelers at half resolution
  (the story's "refugees from a cruder game" gag); Kayo rejected that as lower quality and
  asked for Ray's structure for every character. Head styles and outfits live in
  `characters/rig/wardrobe.py`.
- **Ray is not a ghost.** `travelers.ts` still says "drawn as a spirit"; Kayo called that stale.
- **Three crops for now** (carrot, potato, radish). The rest come after the game is playable.
- **PixelLab MCP is registered** (`claude mcp add pixellab ...`, local config, HTTP with a
  bearer token). Not used for anything yet; reconnect with `/mcp` in a session to load its tools.
- **Ray's Museum was deleted** by Kayo on 2026-09-11. Don't bring it back.
- **Tap-to-move** with a breadth-first path (`lib/stackacres-td/movement.ts`). Once all eight areas
  were playable (2026-09-16) Kayo asked for a **joystick too**: a fixed thumb stick in the bottom-right
  on touch screens (`stackacres-td/joystick.tsx`), walking him directly with a small foot box that
  slides along walls. Tapping still walks, and tapping is still how you use things.

## Superseded parts of the plan file

- "First milestone: the exact same farm diagram, redrawn." **Overturned.** Kayo said it was
  "almost TOO much like what we have". The new small Homestead replaced it.
- "Phase 3: pick one purchased pack or one AI pipeline." **Decided:** our own rigs.
- Its "seven scenes" list is replaced by the eight areas in `AREAS.md` (it had dropped The
  Fold and Cattle Pasture, which are real claimable sectors).
- Still valid: Phase 1 engine approach, the `useStackAcresState()` extraction, the room/scene
  system, the minigames reusing `fishing.ts`/`wildlife.ts`, and the cutover criteria.

## Making it live: next steps, in order

Done (2026-09-16, PRs #539, #540 and the cutover):

- **Rigs in the repo** at `art/stackacres-td/`; the current LimeZu exporters and the retained
  Deep Woods/character support files run from there.
- **Export without Tiled.** `areas/rig/export.py` writes, per area, the ground pre-rendered
  once per water frame (`ground-<f>.png`: terrain, ground-level items, prop shadows), a prop
  atlas (`props.png/json`), and `area.json` (each prop's base point and anchor, the NPCs,
  the spawn, and the 16px tiles that block walking). Tiled was the plan; pre-rendering the
  ground from the same rig that draws the reviews was simpler and can't drift from them.
  Character sheets are re-keyed by frame index for Phaser's `createFromAseprite`.
- **It is the game at `/games/stackacres`.** The farm shell (`StackAcresFarm`) renders
  `components/arcade/stackacres-td/topdown-world.tsx`, which implements
  `world-contract.ts`. The back button, tool kit, HUD, shop, dialogs and every server action
  are the same ones the isometric map had, and no `lib/stackacres` logic changed. The old
  `/games/stackacres/topdown` preview route is gone.
- **The isometric world is deleted**: `stackacres-scene.ts`, `stackacres-world.tsx`, their
  Phaser managers, the yard placement dev panel, and the lib modules only they used
  (the automated farmhand, the Pilgrim's bow, traveler placement, frenzy, gait, the truck,
  the mower). It's all in git history if a piece is worth porting.
- **Dev handle**: outside production, `window.__stackacres = { scene, game }` once the map is
  up. The e2e specs use the scene's `placeFarmer`, `clientPointFor`, `npcPoint` and
  `isWalking`; ChronoDevPanel steps `game`'s clocks.
- **Two scenes** (`scene.ts`, since joined by the other areas and the barn and workshop
  interiors): the Homestead (barn = store and workshop = recipes, both walked into through
  their doors; signpost = contracts, well, dock, greenhouse footing, Ray, the player's house, the Pilgrim, Pierre and Ivy
  when unlocked, Hen Haven with the player's real hens, the loose
  board secret, the gates) and the Old Fields, which ARE the live Crop Fields tile for tile
  (`lib/stackacres-td/field.ts`, tested). The fallen log blocks the north lane until
  `cropFieldsUnlocked`; tapping it opens the unlock.
- **Tapping walks the farmer over, then fires the shell's callback**: a crop or its bed
  square gets `onUnitTap` (water, feed, harvest drags), bare field gets `onGroundTap` (the
  planting dock: beds, seeds, pipes). Verified end to end on a memory-mode server: fill the
  can at the well, walk up, water a dry carrot, harvest it into the inventory.
- **The farmer acts out drops**: the shell calls `farmerAction` when a water, harvest or
  seed drop lands, and he plays the rig's `water`, `harvest` or `chop` (the hoe, for
  planting) facing what he walked to. Fish and shoot are drawn but have nothing to attach to.
- **The canvas is device resolution with an integer camera zoom**, and the scene snaps the
  farmer and the camera to device pixels itself (`placeCamera`). Phaser's `roundPixels`
  floors the camera and the sprite separately in art pixels, which made him shake a
  pixel against the ground as he walked. Don't turn it back on.
- **Not drawn yet** (api no-ops, named in topdown-world.tsx): mowing with the scythe, the
  farmhand, pipes, wildlife and fences, drones and the truck, the greenhouse interior,
  moving a bed group, and every district except the Homestead and the Crop Fields (sheep,
  cattle and the wild areas). Crops other than carrot, potato, radish and wheat use one
  generic sprite. Wheat Plots aren't drawn.

Next, in order:

1. **Kayo plays it on prod** and says how it feels. Tune walk speed, zoom, reach and taps.
   Art under `public/stackacres/` that only the isometric map drew can be pruned; the sprite
   list in `stackacres-sprites.ts` still names it for the menus' icons, so check each file.
2. **The Fold and Cattle Pasture** as scenes, so sheep and cattle show and can be fed. Done 2026-09-16: gates open when the sector is owned, pens draw the real herd, `focusZone` travels there.
3. **The missing contract pieces**: scythe, pipes, Wheat Plots, greenhouse interior.
4. **The wild areas** as scenes, joined at the exits in `AREAS.md`. Done 2026-09-16: Coast, Oak, Mine and Town Square open with their first traveler's existing unlock (Miles, Skye, Brayden, Arthur).
5. The early crop economy (`docs/stackacres-early-crop-economy.md`) as its own change,
   with its migrations applied alongside.

Testing trap: drive a memory-mode dev server at `http://localhost:<port>` with
`--hostname localhost`. Bound to `0.0.0.0` or `127.0.0.1`, every in-page POST is refused
403 by `lib/server/request-origin.ts`, which looks exactly like the game failing.

## Working with Kayo

- **He judges by looking.** Show rendered pages or images at phone scale, never labeled-box
  schematics.
- **Players are young;** a system they can't see is unfinished. Keep things legible.
- **No commits unless asked.** One branch per task.
- **Writing style:** no em-dashes, and no comma-chained lists of examples.
- **Stay in your lane:** don't "fix" unrelated subsystems along the way.
