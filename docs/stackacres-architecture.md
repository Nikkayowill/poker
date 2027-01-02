# StackAcres for a new engineer

Start here. This page says where the farm's code lives, how one tap travels through it, which names mean
something other than they look, and which of the other documents to trust. It was checked against the code on
28 December 2026.

For what the game should be, read [the direction](stackacres-direction.md). For what is being worked on, read
[the sprint tracker](stackacres-sprints.md).

## Run it

```bash
pnpm install
pnpm practice          # a stocked practice farm, no database, nothing real reachable
pnpm dev               # the whole app; with no Supabase settings it keeps everything in memory
```

The farm opens at `/games/stackacres`. Everything works without a database: each store has an in-memory copy
that is used when Supabase is not configured, and the tests run on it.

## Opening movie

Replay with `/games/stackacres?intro=1`. After the farmer creator, `stackacres-intro.tsx` waits for the
Homestead to draw. Its transparent canvas carries the coach, actors and title. The running Phaser map
supplies the scenery. Both cameras use the audio time through `lib/stackacres/arrival-timing.ts`.
`TopdownScene.setHomecoming` hides the usual cast from that camera and adds `homecoming-lane.ts` for
the shot. Passing `null` restores gameplay on exit. The lane never enters the save or collision grid.

## Map water

The map and its fishing gauge share the `phaser4` package alias. The pnpm patch scopes Phaser 4’s TypeScript declarations to that module so other games can keep Phaser 3. It changes no runtime code.

In `components/arcade/stackacres-td/`, `water-film.ts` bakes two periodic simplex textures at WebGL startup. Each area supplies the water box, pond tiles and painted ground. `lib/stackacres-td/water-depth.ts` fills the exported mask’s missing bank strip and measures shore distance once per area load. A world-space Beam quad sits above the ground and below the props. Tune `WATER_STYLE` in `water-shader.ts`. Canvas uses the painted ground alone.

## How one tap travels

```
farm screen (React) ──intent──▶ /api/stackacres/actions ──▶ service module ──▶ store ──▶ memory | Supabase
     ▲   │ guess shown at once                                   │
     │   ▼                                                       ▼
 map (Phaser)                                   the whole farm view comes back and replaces the guess
```

1. The player taps the map. The Phaser scene works out what was tapped and calls one of the callbacks in
   `components/arcade/stackacres/world-contract.ts` (`StackAcresWorldCallbacks`).
2. The farm screen, `components/arcade/stackacres/stackacres-farm.tsx`, turns that into an action: one member
   of the `Action` union in `lib/stackacres/farm-actions.ts`. `use-farm-actions.ts` sends it.
3. It shows the result straight away. `predictStackAcresAction` in `lib/stackacres/optimistic-actions.ts` runs
   the same rules the server will and returns the changed farm, or null when it cannot tell.
4. The action is posted to `/api/stackacres/actions` with an intent key (`newIntentKey`). The key is what makes
   a retry safe: the same key never runs twice.
5. `app/api/stackacres/actions/route.ts` checks the body with zod, checks access, and hands the action to
   `runStackAcresAction` (`lib/server/stackacres/runner.ts`), which claims the key and runs the feature's
   function inside the player's chosen save slot.
6. That function applies the rules from `lib/stackacres/` and writes through a store in `lib/server/`. Every
   answer is the whole farm view (`StackAcresView`, built by `view` in `lib/server/stackacres/core.ts`).
7. The screen replaces its guess with the answer. If the request is lost it is retried with the same key
   (`action-retry.ts`, `sent-actions.ts`). A resend that arrives while the first is still running is answered
   `stillSaving`, and the key is kept. Queued actions finish before the player can sleep or leave.

Another device learns of a change through a Supabase broadcast that carries only a revision number
(`lib/stackacres/farm-channel.ts`); it then refetches. The broadcast never carries farm data.

The browser is never trusted with Gold, goods, clocks or outcomes. Time comes from the server
(`lib/stackacres/server-clock.ts`). One farm day is 15 real minutes (`lib/stackacres/clock.ts`).

## Where things live

| Folder | What is in it |
|---|---|
| `lib/stackacres/` | The rules, as pure functions with tests beside them: prices, growth, recipes, animals, fishing, hunting, the journal. No database, no React. Shared by the server and the browser |
| `lib/stackacres-td/` | Pure logic for the map: movement, the camera, townspeople's days, casting. "td" means top-down |
| `lib/server/stackacres/` | The service: what each action does. One module per feature, listed below |
| `lib/server/stackacres-service.ts` | Re-exports the service's public functions. Routes and tests import from here |
| `lib/server/stackacres-tables/` | The main saved tables, one module per group: units, land, equipment, feed and water, ledgers, inventory, machines, town orders, friendship, energy, gathering. `lib/server/stackacres-store.ts` re-exports them |
| `lib/server/stackacres-*-store.ts` | The newer tables, one file each (fences, sprinklers, herd book, save slots and so on). Every store has a memory copy and a Supabase path |
| `lib/server/stackacres-memory.ts` | Where every store keeps its in-memory table when there is no database |
| `lib/server/stackacres-access.ts`, `stackacres-save-slot-*.ts`, `stripe-stackacres.ts` | Server access checks, the three save slots and purchase records |
| `stackacres-beta-panel.tsx`, `app/api/account/stackacres-beta`, `app/api/admin/stackacres-access`, `lib/server/profile-store.ts` | Public title, verified account requests and admin decisions. The server checks verification and approval through `stackacres_beta_gate` on each game request |
| `app/api/stackacres/` | The HTTP routes: read the farm, run an action, save slots, wardrobe, fishing book, playtime, the bite |
| `app/(lobby)/games/stackacres/` | The page, and the screen shown when the farm page breaks |
| `components/arcade/stackacres/` | The React screen: `stackacres-play-screen.tsx` (title and save slots), `stackacres-farm.tsx` (the farm), `farm-response.ts` (what the API answers), `use-farm-actions.ts` (sending an action and reacting to the answer), `use-field-work.ts`, `use-fishing-catch.ts`, `farm-action-result.ts` (what an action answers to the sheet that sent it), small shared parts (`sheet-scrim.tsx`, `action-note.tsx`, `use-server-now.ts`), and one file per sheet, panel and mini game, such as `ray-shop.tsx` and `seed-seller-sheet.tsx` |
| `components/arcade/stackacres-td/` | The Phaser map: `scene.ts` is the scene, `scene-settings.ts` its reaches, timings and art keys, `topdown-world.tsx` mounts it for React. `input-blocked.ts` says when a screen has taken the controls; `joystick.tsx`, `use-key.tsx` and `desktop-controls.tsx` all ask it. `control-prefs.ts` keeps which side the thumb stick is on; `gamepad-controls.tsx` and `gamepad-poll.ts` are a controller's way in. In `components/arcade/stackacres/`, `use-dialog-focus.ts` keeps the keyboard inside an open sheet and `use-keyboard-room.ts` lifts a sheet clear of a phone's keyboard |
| `lib/audio/stackacres-*.ts` | Music, ambience and sound effects |
| `app/styles/52-stackacres.css`, `63` to `73` | The farm's styles. The numbers are the cascade order |
| `public/stackacres-td/`, `public/audio/stackacres/` | Shipped art and sound. `art/stackacres-td/` holds the scripts that make the art |
| `supabase/migrations/` | Schema history. Add a new file; never edit an applied one |
| `tests/e2e/stackacres-*.spec.ts` | Browser tests, run only when asked (see below) |

### Light and weather on the map

All cosmetic: none of it reads or changes the save. The farm screen tells the map what today's forecast is as one
word (`sky` in `world-contract.ts`); `sky.ts` says what each forecast looks like. Each layer is built on entering an area and has its rules in a
pure file beside the tests. The look they aim for is in [art direction](stackacres-art-direction.md).

| Layer in `components/arcade/stackacres-td/` | Rules in `lib/stackacres-td/` | What it draws |
|---|---|---|
| `daylight-layer.ts` | `daylight.ts` | The tint for the hour, lamp glows, moths and sparks. When each light comes on |
| `night-windows.ts` | `window-glass.ts` | Lit window glass found in the building art, light on the ground, and what hides them |
| `sunlight-layer.ts` | `daylight.ts` | Sun shafts, cloud shade, sunlit treetops |
| `rain-layer.ts` | `sky.ts`, `ambient.ts` | Rain, storms and snow, splashes, rings on water, puddles |
| `cold-breath.ts` | `sky.ts` | The farmer's breath on a frosty day |
| `ambient-life.ts` | `ambient.ts`, `sky.ts` | Butterflies, birds, fireflies, fish, leaves, morning mist, frost |

### The service, module by module

All in `lib/server/stackacres/`. `core` imports no sibling; the rest import `core` and usually `payments`.

| Module | What it does |
|---|---|
| `core.ts` | The farm view, refusals, the save's revision, and small shared readers (land, energy, days, skill XP, Farm Board events) |
| `payments.ts` | Retries, giving things back when a write fails, payout receipts, and `payForChange`, the one path for every purchase that costs Gold |
| `runner.ts` | Runs an action once per intent key; reads a farm |
| `land-and-tools.ts` | Land upkeep, the Greenhouse, room for more stock, tools from Ray |
| `sowing.ts` | Buying stock, sowing beds, retiring stock, starter seeds |
| `watering.ts`, `feeding.ts`, `animals.ts` | Daily care: the can, feed and the Feed Silo, tending and the herd book |
| `harvest.ts` | Harvest, replant, shipping livestock |
| `gathering.ts` | Clearing land, trees, stone, forage |
| `soil-and-paths.ts` | Beds, sprinklers, paths, buying seed |
| `placement.ts` | Fences, placing and rounding up animals, dogs and the cat, buildings, acres |
| `workshop.ts` | Machines and recipes |
| `town-orders.ts` | Supply Board orders, the supply bus, the Farm Board, sales |
| `town-life.ts` | Gifts, the gym, rent, homes, town repairs |
| `grocery.ts`, `restaurant.ts`, `lounge.ts` | The three businesses a player can own |
| `fishing-and-food.ts`, `hunting.ts` | The catch and eating; the hunt |
| `house.ts` | The furniture in the player's house |
| `hired-hand.ts`, `day.ts` | Earl; sleep and rain |

## Adding or changing an action

1. Put the rule in `lib/stackacres/` as a pure function, with a test.
2. Add the action's shape to `Action` in `lib/stackacres/farm-actions.ts`.
3. Add its zod schema and its `case` in `app/api/stackacres/actions/route.ts`.
4. Write the service function in the right module of `lib/server/stackacres/` and export it from
   `lib/server/stackacres-service.ts`. If it costs Gold, spend through `payForChange`.
5. Teach `predictStackAcresAction` to guess it, or return null to wait for the server.
6. If it needs new saved state, add a migration and give the store a memory copy too.

Before any change to prices, progression or what Gold buys, read [the direction](stackacres-direction.md): say
where Gold enters and where it leaves.

## Checks

| Command | When |
|---|---|
| `pnpm exec tsc --noEmit`, `pnpm lint`, `pnpm test` | Always. CI runs these, a build and the database tests below |
| `pnpm test:acres` | Changes to saves, retries, access or payments |
| `pnpm test:acres:db` | Changes to migrations, save slots, payments or Gold. See [recovery testing](stackacres-recovery-testing.md) |
| `pnpm test:acres:integrity` | Serious risk to saves or money. Browser tests on the in-memory server, five minutes at most |
| `STACKACRES_BROWSER=1 pnpm exec playwright test <one spec>` | One browser spec, when a change needs it |

The full browser suite is not a requirement. Kayo plays gameplay and layout by hand.

In a cloud sandbox with no graphics card, browser tests that wait on game time at three times screen density
time out; run those at plain density. A few unit tests read the service's source text to pin rules such as "Gold
is only credited as a refund"; they read every module in `lib/server/stackacres/`.

## Making it faster

Measure before and after; do not guess. [Measuring StackAcres](stackacres-performance-benchmarks.md) has the
commands and what each number means. [The audit of 30 December](stackacres-performance-audit.md) has what was
found, what was fixed and what is still unknown.

- **The map and the screen.** `tests/e2e/stackacres-perf-probe.spec.ts` only runs when `PERF_OUT` names a file:
  `STACKACRES_BROWSER=1 PERF_OUT=/tmp/perf.json pnpm exec playwright test stackacres-perf-probe --trace off`.
  It writes frame times, Phaser's own update and render time, what is drawn, how much memory the pictures take,
  what the farm downloads, and with the profiler on, where the time goes. Compare two sets of runs with
  `pnpm perf:acres:compare`. The numbers are from the dev build.
- **What is left behind.** `tests/e2e/stackacres-perf-lifecycle.spec.ts` walks the same rounds over and over and
  counts what the page still holds; `PERF_MINUTES=30` plays one long session.
- **The database.** `pg_stat_statements` on the live project says what is slow. On 2026-12-29 nothing was: the
  whole-farm read (`stackacres_read_batch`) took about 5 ms inside the database and the rest 1 to 2 ms.
- **The farm's own code is a small part of a frame.** About one millisecond standing still; most of the rest is
  the graphics card drawing. The square ahead of the farmer is kept out of React's state
  (`square-ahead.ts`): walking re-renders the farm screen only when the Use key's plan changes. Put nothing the map
  reports on every step or frame into the screen's state.
- **Scenery off screen is not drawn** (`scenery-grid.ts`). Still scenery is sorted into squares when a map is
  built, and switched on and off as the screen crosses them, in every outdoor place. A new prop gets this for
  free by being in `propImages`. Anything that travels must not be added to the grid: give it `cullScenery` in
  `city-view.ts`, which asks every frame. The probe's `wrongly-skipped-*` list should stay empty.
- **Character sheets are packed** (`art/stackacres-td/limezu/trim_characters.py`). A frame is cut to the pixels it
  draws and its `.json` says where it sits in the 80 by 80 cell. Read frames through the `.json`, never by grid
  arithmetic, except `farmer`, which stays a grid. The opening film reads the same packed Ray frames as the map.
  A stylesheet cannot read the `.json`, so a character shown from one must be added to the script's grid list.
- **The map's art is asked for by hash, and kept** (`lib/stackacres-td/art-version.ts`). `next.config.ts` hashes
  every file under `public/stackacres-td` at build time; the scene's loader adds `?v=<hash>` to what it loads, and
  only a request with `v` is answered as safe to keep. Production builds only. Art loaded some other way should go
  through `versionedArt` too. Never set a long cache on an address that does not change with its file.
- **A running Web Animation keeps its element alive after the element is removed**, and whatever its handlers
  reach. An endless one must be cancelled when its element goes (`gate-pointers.ts`). One was keeping the whole
  map, its pictures and its WebGL context alive after every return to the home screen.
- **Measured and left.** Rain re-sorts every object each frame, because each splash is drawn in front of or
  behind things by where it lands. Wildlife on the Far Field does the same while it walks. Rounding its depth
  was tried and measured: no gain, so it was put back. Reusing rain's splash images was tried and measured: no
  gain, so it was taken out.
- **The lever left for a busy day.** A farm view is one batch call plus about fifteen separate table reads for
  tables newer than the batch. Folding them into `stackacres_read_batch` would cut requests, not time, so it was
  left until traffic asks for it.

## Names that mean something else

| Name | What it really is |
|---|---|
| homestead | The game's old name. Nearly every table is `homestead_*`; do not rename them. Also the home map area |
| td | Top-down, the map. Not tower defense |
| empire | The stored id of the Far Field area and its buildings (`empire-buildings.ts`, `empire_buildings`). Trees and yard pieces (`yard-decor.ts`) share that table |
| zones, sectors, districts | One thing under three names: the four rectangles of the Homestead (`zones.ts`). A sector is a zone seen as land to open; district is the word in the UI |
| acres | Eight 6 by 6 blocks of wild land around the Homestead that can be bought (`acres.ts`) |
| unit | One row for one bed's crop or one animal (`units.ts`, `homestead_units`) |
| stock | The kind of a unit, such as `carrot` or `hen` (`catalogue.ts`). Not inventory. To "buy stock outright" is to own that kind for good (`market.ts`) |
| `pig` | The stored id for sheep. Real pigs are `hog` |
| grocery | The shop in the city a player can own. On screen it is "the Market" (`grocery.ts`, `market-deal.ts`). `market.ts` is unrelated |
| institutions, revival | The town's shelter, grocery, gym and safety office, and their three repair stages |
| supply bus | The town truck that leaves every third day with what the player loaded |
| contracts | Supply Board orders (`contracts.ts`) |
| chapters, journal, first-days, farm-board | Four different guides: building milestones; a "what now" list that stores nothing; the new-farm checklist; three daily jobs that pay Gold. The Farm Board counts `FarmEvent`s (`farm-events.ts`, `farm-objectives.ts`) that the server records as actions land |
| goal | `goal.ts` supplies the Farm menu. `ray-guide.ts` and `stackacres-goal-tag.tsx` teach the first crop and later share introductions from People and talk history. During the walk, `ray-story.ts` gives the current lesson and takes priority on the map and signs. `lib/stackacres-td/ray-walk.ts` guides Ray around obstacles on the Homestead. |
| Ray’s hen | `first-days.ts` remembers lessons and pauses per save on this device. The server owns the favour and gift. `sowing.ts` checks the home and records the conversation. `stackacres-tables/ray-hen.ts` calls `welcome_rays_hen` to spend one Wheat, create a kept hen and record the gift in one transaction. Both flags live in the farm’s secret ledger. |
| tool belt | `stackacres-toolbelt.tsx` keeps a row of tools available on desktop. `use-field-work.ts` and `smart-action.ts` use the selected tool for field work or choose one in Smart mode. Touch and controllers use the kit drawer. |
| early-night | The one bedtime from noon on a new farm (`early-night.ts`). `day.ts` on the server decides, and keeps the "once" in the secret ledger |
| exchange | Only a helper for the UTC day key now. The Gold exchange it was named for is gone |
| mill | The machine's stored kind. On screen it is the Feed Grinder. "The Mill" in the city is a building |
| river | `river_*` cookies and the `__riverRoom…` global are from the app's first name. Leave them |

## Leftovers to know about

These were left alone on purpose.

- **Retired features** (the Lucky Poker Dice, hidden spots, travelers' quest storyline, wheat plots, Fermenting Vat,
  Preserves Cellar, Farm Kitchen, Smelter) are gone from the code, and `drop_retired_tables` removed their tables. Dice
  rows in `homestead_secret_ledger`, which other once-only flags still use, are ignored.
- Beara (stored as `ivy`) is now an ordinary neighbour who is always on the Homestead.
- **`homestead_harvests`** is written on every harvest and never read by the game. It is kept as a record.
- Two files are still far too long. They were left whole because a split of screen or map code needs to be
  played by hand afterwards.
  - `stackacres-farm.tsx`, about 3,180 lines, down from 5,260. Lifted out so far, each as it was: Ray's Shop
    (`ray-shop.tsx`), Cora's seed stall (`seed-seller-sheet.tsx`), the response types and offline cache
    (`farm-response.ts`), sending actions (`use-farm-actions.ts`), field work (`use-field-work.ts`) and the
    fishing catch (`use-fishing-catch.ts`), and re-reading the farm when the tab or the connection comes back
    (`use-farm-refresh.ts`). The hooks take a long list of inputs, because they were cut out of
    one component by a script. Refs and callbacks only one hook used now live inside it (the action sender takes
    37 inputs, was 47); what is left is shared with the screen, and narrowing it further needs the game played by hand. What
    is left in the screen is its state, the map's callbacks and the layout.
  - `scene.ts`, about 5,950 lines, one Phaser scene. Its settings and small types are in `scene-settings.ts`. The fishing cast (about 850 lines around one `cast`
    object) is the cleanest piece to lift out, then area loading and travel, the camera, tool swings, and the
    `setX` and `drawX` pairs for things the server places.
- The fence, path and sprinkler stores have the same shape. They stay three small files because each names its
  own database function and its parameters.
- Every store keeps its in-memory table through `stackacres-memory.ts`: `farmMemory` for the main tables, which
  one test reset empties, and `heldMemory` for the rest, which each have their own reset.

## Which document to trust

| Kind | Documents |
|---|---|
| How it works now | This page · [direction](stackacres-direction.md) (principles; some examples are old) · [fishing](stackacres-fishing.md) · [kitchens](stackacres-kitchen-expansion.md) · [own site](stackacres-own-site.md) · [launch checklist](launch-checklist.md#stackacres) · [regional agriculture](regional-agriculture.md) |
| What is being done | [sprints](stackacres-sprints.md) · [depth plan](stackacres-depth.md) · [choice test](stackacres-choice-test.md) · [living world roadmap](stackacres-living-world-roadmap.md) |
| Why a shipped feature is the way it is | [livestock](stackacres-livestock-design.md) · [bloodlines](stackacres-bloodlines-design.md) · [hunting](stackacres-hunting-design.md) · [fishing design](stackacres-fishing-design.md) · [barn routine](stackacres-barn-routine.md) · [interiors and sleep](stackacres-interiors-and-sleep.md) · [sprinklers](stackacres-sprinklers.md) · [premium life](stackacres-premium-life.md) |
| Plans that shipped differently; read the note at the top of each | [second map](stackacres-second-map-direction.md) |
| Records from one date; not kept up | [balance, 26 Dec](stackacres-balance-2026-12-26.md) |
