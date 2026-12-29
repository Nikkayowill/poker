# StackAcres second map: empire/town direction (draft)

> **Checked 28 December 2026.** The Far Field (stored as `empire`), the City, the Market, housing and Far Field
> buildings all shipped and their migrations are applied. The status notes below are from September and say
> otherwise. Several files and scripts named here no longer exist, the smelter is retired, and line numbers are
> stale. The `feedback_*` and `project_*` names are an agent's notes, not files. Sections 1 to 6 and 8 are still
> open design. For where things live now, see [the architecture guide](stackacres-architecture.md).

Status: **v1 world scaffold build authorized and started 2026-09-24** (Kayo: "You are to build the
first map reference I gave you first than this second map" — build-order confirmed in section 7).
Scope authorization (OPEN item 1) is resolved for the v1 slice described in section 7 specifically
— NOT for the rest of this doc, which is still design-open. Assembled 2026-09-24 from conversation
with Kayo plus a codebase research pass. This is not a companion to `docs/stackacres-direction.md`
— it is a *candidate* direction doc for a new, adjacent scope. It does not change anything about the
Homestead, which keeps `docs/stackacres-direction.md` and `feedback_stackacres_homestead_only_focus`
exactly as they are. Most sections below are still marked OPEN and need Kayo's answer before further
implementation — see section 8 and the build-status note after section 7.

## 1. What this is

A second, physically separate map from the Homestead. The player reaches it by crossing a bridge
(or similar boundary), reusing the scene-switch transition the Homestead already uses for building
interiors — not a new travel system.

The core loop, in Kayo's words: *"the user will be able to build their own empire if they work
enough. itll be hard but as they continue to earn more cash they can expand their farm and go into
the city to buy stores and make partnerships and gain relationships."* It's a hard-earned expansion,
not a freebie — the whole point of building it, per Kayo, is a second investment/sink layer for
Gold on top of the Homestead's.

Four expansion pillars, as named by Kayo: **Personal, Relationships, Business, Fishing.**

## 2. Confirmed pieces

These are things Kayo has actually said, not inferred:

- The map is chopped/cleared by the player (forest clearing), same physical-investment feel as
  Homestead land clearing.
- The player can hire NPCs to build infrastructure over time (roads, tile placement) — this is
  investment/progression, explicitly **not** the rejected Homestead "pre-painted decor road" idea.
- There's a grocery store on the map, already NPC-owned and running when the player arrives. The
  player does not start as its owner.
- Arc to ownership: (1) fulfill delivery/contract requests for the store — Ray-or-owner posts
  "need 20 wheat," player delivers, earns Gold + trust — this is a quest/contract queue like the
  existing Town Board, not a live marketplace; (2) enough trust/volume unlocks a purchase offer;
  (3) post-purchase, hire a produce-clerk NPC to run it and expand its build-out.
- The purchase offer is not automatic at a trust threshold. The player must physically find and
  talk to the store's manager NPC somewhere in the city — locating/networking with them *is* the
  Relationships pillar's first concrete mechanic, not a separate stat layered on top.
- Once bought, the store runs fully passively — visiting is a booster, never required. Kayo's own
  framing: *"i originally designed this game to be an investment and a sink for my apps entirety"*
  — so the store follows the same investment-not-idle-dashboard shape as the rest of StackAcres,
  not a new passive-income model.
- Kayo has explicitly authorized revisiting the Homestead north star's "no continuous/ongoing Gold
  sink" rule for this layer specifically: *"were changing the locked in decisions then."* Scope of
  that revision is this second map only — the Homestead's own economy is untouched.

## 3. Scale and structure (reference image, 2026-09-24)

Kayo sent a second reference — a map-key graphic from an existing game, *Chef RPG* (credited "by
ranituran" in-image), showing shops/vending machines/NPC home locations — with "this is what the
second map will be." **This is someone else's game and fan-made reference art, not an asset to
reuse.** What's confirmed direction is the *scale and structure* it shows, not its specific
content — nothing here should carry over actual location names, character designs, or art from
that game.

Structure confirmed:
- **A full town, not a single building.** Multiple named districts across one map (in the
  reference: cliffs, swamp, harbor, forest farmland, a train station), connected by paths.
- **Many NPCs, each with their own home** shown as a distinct building on the map, not an
  abstracted "the NPCs live somewhere."
- **Many shops, each with its own operating hours** (open weekdays only, open 24/7, open specific
  windows like 5pm-11pm for a bar) — shops are not uniformly available; a player visiting at the
  wrong time finds it closed. This is a new mechanic StackAcres doesn't have yet.
- **Standalone vending machines** as smaller, always-available points of interest distinct from
  full shops (drinks, candy, vitamins) — a lighter-weight commerce object than a staffed building.
- **Specialized crafting/research facilities** (in the reference: mixology, seafood, molecular
  gastronomy, BBQ, vegetarian, baking) — reads as a skill-tree-adjacent system, each facility
  teaching or enabling a different production specialty.
- A town hall, library, bathhouse, infirmary, barber shop and similar civic/service buildings
  alongside commercial ones — the town has non-economic destinations too, not just shops.

This is a materially bigger scope than section 2's single-grocery-store description. It doesn't
contradict section 2 (the grocery-store ownership arc can still be the player's first foothold in
this town) but it means the town itself is a much larger build than "a bridge, a clearing, and one
store." New open questions below (section 8) reflect this.

## 4. Visual direction (reference image, 2026-09-24)

Kayo sent a reference screenshot with the instruction to match its look for the second map. This
is a picture of a **developed end-game state**, not a fixed layout to build or hardcode. The
specific placement of plots, buildings and tiers in the reference is illustrative only — the
player builds and places their own layout over time, the same player-places-everything philosophy
`project_stackacres_map_design_framework` already established for the Homestead (house-only day
one, no pre-placed paths, player decides where things go). What carries over from the reference is
the *style and construction system*, not a floor plan:

- **Terraced elevation is a construction system, not a preset shape.** Stone retaining walls and
  wooden staircases are what clearing/building on a slope should look like once a player has
  developed a tier — but which tiers exist, how many, and their shape are outcomes of what the
  player has cleared and built, not a fixed map baked in ahead of time. A new player's second map
  should start far emptier than the reference and grow toward something like it, never spawn
  pre-terraced.
- **Persistent resource HUD, top-left, always visible**: an icon + number per resource — in the
  reference, Gold, Wood, Wheat, Workers. This maps directly onto the second map's own economy:
  Gold (shared currency), Wood (the material NPCs consume to build roads/tiles, per section 2),
  a crop/goods count, and a Workers headcount — the last one is a strong visual argument for
  showing hired-NPC count as a first-class HUD stat, which bears on OPEN item 5 (payroll
  shape): if Workers is a HUD number, payroll should probably be one line item per profile keyed
  off headcount, not per-NPC micromanagement.
- **A visible processing structure** (tank + external pipe run into a building) distinct from the
  greenhouse and silo — reads as a dedicated "this crop becomes a good" building, consistent with
  the existing StackAcres pattern of separate production buildings (Mill, Oven, Vat) rather than
  one generic factory.
- **Dirt paths connecting plots and buildings** are present and intentional here — this is fine for
  the second map specifically, since `feedback_stackacres_no_roads_clean_lawn` (no dirt paths,
  clean lawn) is a Homestead-specific rule; the second map's roads are explicitly meant to be
  player/NPC-built infrastructure per section 2, not rejected decor, and appear only where the
  player has actually chosen to hire NPCs to build them.
- **Dense pine treeline framing the playable area**, with a river and stone bridge at one edge —
  consistent with the "reached by crossing a bridge" travel note in section 1.
- Character art: overalls, straw hats, simple 4-ish direction pixel sprites, doing visible on-map
  work (watering, carrying baskets) rather than idling — matches the existing StackAcres character
  rig approach, not a new art system.

This is visual direction only — a picture of where a developed empire ends up, not a starting
layout. No art assets exist yet for the second map; this section exists so a future art pass has a
written reference for style and construction system, without treating the reference's specific
building placement as something to reproduce.

## 5. Far Field purpose and capacity (confirmed 2026-09-24)

Kayo: *"it should be the working fields. it needs clearing but can be designed to hold massive crop
fields, a stable for horses, space for potential cattle, more animals, and industrial factories so
when the character reaches this point they can begin building and hiring once they reach the
proper quest and made the right connection."*

This is the Far Field's intended **purpose and capacity**, not a floor plan — same distinction as
section 4's visual reference. Nothing here says where any of this goes; it says what the space is
*for* once the player clears and develops it:

- **Massive crop fields** — larger-scale, higher-throughput farming than the Homestead's plots.
  Not yet decided whether this is the same crop system scaled up or a distinct large-field
  mechanic; see open item 6 below.
- **A stable for horses.** A new animal, not currently in StackAcres' animal roster.
- **Space for cattle**, and room for animal variety generally beyond what's named. Reads as an
  expansion of the existing pen/livestock system (Cattle Pasture already exists as a concept in the
  old, currently-hidden district set — worth checking whether this revives that idea or is a fresh
  design for the Far Field specifically before building).
- **Industrial factories** — large-scale processing, beyond the Homestead's single-machine
  buildings (Mill, Oven, Vat). Scale and distinctness from those existing machines not yet decided.
- **Building and hiring only unlock "once they reach the proper quest and made the right
  connection."** This confirms the Far Field's capacity is quest/relationship-gated, the same
  pattern already established for the grocery store purchase in section 2 (trust/contract queue,
  then finding and networking with a specific NPC) — reuse that gating mechanic here too rather
  than inventing a second one. Exactly which quest(s) gate which capability (crop fields vs. stable
  vs. factories, gated together or separately) is not yet decided.

**How this changes the OPEN list below:** it doesn't resolve any open item outright, but items 2
(pillar relationship), 3 (second NPC job), 5 (payroll shape) and 6 (town scale) should now be read
against "crop fields + stable + cattle + industry, quest-gated" as the Far Field's actual intended
content, not against the abstract town-scale-only framing those items were originally written for.

## 6. The upkeep/liquidity-crisis mechanic

Kayo's pasted proposal (2026-09-24): a Dynamic Upkeep Matrix — land property tax scaling with plots
held, NPC worker salaries by skill tier, machine maintenance — and a Liquidity Crisis bankruptcy
state if upkeep goes unpaid: workers idle with a "No Coins" thought bubble, buildings lose power,
deliveries stop, recoverable by manual farming or an injection of Gold earned elsewhere in
StackChips.

**A working precedent for the tax half already exists and should be reused, not reinvented.**
`lib/stackacres/upkeep.ts` ("Land Maintenance") already runs continuous upkeep on the Homestead:

- Charged on slots of cleared ground held, `n^1.5` superlinear, first 3 plots free.
- Never a standalone wallet debit — netted off the top of the next Gold payout
  (`netUpkeepFromPayout` in `lib/server/stackacres-service.ts`), clamped at that payout so it can
  zero it out but never create debt. A farm that never sells never pays it.
- Assessed lazily off stored UTC-day timestamps (`homestead_upkeep`, one row per profile per day),
  no cron, no simulated tick loop — same elapsed-time-not-simulated pattern the north star already
  mandates for offline production.
- Best-effort: a maintenance-calc failure falls back to the full gross payout rather than erroring
  a payout that already earned its Gold.

This is the actual resolution to "continuous cost vs. never a per-action tax": the empire layer's
payroll/maintenance should copy this shape (skim-off-next-payout, timestamp-derived, never
negative), not invent a wallet-debit tax or a background job.

**Money-movement primitives to reuse:** `creditGoldByProfileLedgered`/`spendGoldByProfileLedgered`
in `lib/server/profile-store.ts` — an append-only `gold_ledger` table, idempotent on
`correlationId`, safe against retries/crashes. This is the version-guarded settlement pattern
CLAUDE.md's money-ordering rules require for every staked/economic system in this repo. Any
payroll/bankruptcy debit-credit path goes through this, not a bare `creditGoldByProfile`.

**Correction to earlier assumption:** `STACKACRES_GOLD_CEILING` (a flat 15,000 Gold/day cap) was
cited in older memory as the valve that would stop a StackChips-to-farm Gold injection from
printing money. It was removed entirely on 2026-09-12 — `lib/stackacres/exchange.ts` now states
StackAcres has no cap on earning, and the migration
`20260913002832_stackacres_drop_gold_exchange.sql` dropped the reserve/release RPCs and the
`homestead_exchanges` table outright. **There is currently no ceiling on Gold earned anywhere in
StackAcres.** If the empire layer's rescue loop (bounce to StackChips, earn Gold, inject it back)
needs a limiter, that limiter does not exist yet and is an open decision (see below), not something
already enforced elsewhere.

**Not yet built, confirmed by a 2026-09-24 codebase pass:** no bankruptcy/liquidity-crisis state
machine, no NPC payroll registry, no recurring debit beyond the existing land-upkeep skim.

**Worth checking before design locks in (not yet done):** whether `lib/stackacres/journal.ts` and
`lib/stackacres/building-cues.ts`'s existing cue-ladder pattern (which already derives "what needs
your attention" — hungry animals, ready crops, waiting travelers — from a snapshot, no server
round trip) can directly drive the bankruptcy-state UI (idle workers, degraded buildings) instead
of a second status-derivation system.

## 7. Build order (confirmed 2026-09-24)

Kayo confirmed sequencing: build toward the section 4 visual reference (terraced farm/processing
complex — Gold/Wood/Wheat/Workers HUD, stone-tier construction, greenhouse/silo/processing
building) **first**, as the second map's actual v1 buildable content. The section 3 Chef-RPG-scale
town (many districts, many NPCs, many shops with hours) is later work, not part of this first pass.
This resolves item 6 below to a concrete v1: a single-district terraced farm/production complex the
player clears and builds up from empty, reached by crossing the bridge, with the persistent
resource HUD — no multi-district town, no NPC homes-with-hours yet.

**Build status (2026-09-24): the world scaffold for this v1 slice is built**, uncommitted, in
worktree `.claude/worktrees/agent-a74758a575a0aa595` (branch `worktree-agent-a74758a575a0aa595`) —
not yet reviewed or merged. What exists there: a bridge exit from the Homestead into a new
`"empire"` district (gated behind its own `EMPIRE_ENABLED` flag, separate from and not touching
`HOMESTEAD_ONLY`'s existing six districts), using the Homestead's existing scene-transition system
rather than a new one, plus the top-left Gold/Wood/Wheat/Workers HUD wired to real (currently
stub/zero) server state via a new `empire` field on `StackAcresView`. `tsc`/`lint`/`build` clean;
`pnpm test` 4996/4997 (the one failure is a pre-existing unrelated regression on `main`). No
migration — crossing the bridge is free, so there's no per-profile state to persist yet.

**Correction (2026-09-24, after seeing it screenshotted): the field was built as a flat, prop-free
40x30 grass rectangle — that's wrong.** Kayo, after seeing that screenshot, sent a Stardew Valley
starting-farm reference and said "the map needs these foundations." "Empty" was never meant to mean
a blank void; it means **uncleared**: scattered trees, stumps, rocks and weeds the player chops/
mines/clears to make room, the same way a fresh Stardew farm looks and the same way the Homestead's
own wilderness areas already work in this codebase (see `feedback_stackacres_no_roads_clean_lawn`
and `project_stackacres_wild_debris_and_see_through` in memory — reuse that existing
prop/clearing system, don't invent a new one). The flat field needs to be rebuilt with real
clearable wilderness content before this is actually done. Growth direction stays the terraced
end-state from section 4; the starting foundation is what this correction fixes.

**Correction fixed, same day.** The field is now populated: 20 props (trees, spruces, boulders,
bushes, weighted toward trees like the Homestead's own treelines) scattered naturally across the
field, seeded (`random.seed(20260924)`) so it's reproducible, clear of the perimeter wall, the
doorway, and a buffer around the spawn point. Built via a new `scripts/gen-empire-wilderness-props.py`
that calls the Homestead's own art-generator functions directly (`kit.round_tree`, `kit.spruce`,
`kit.bush`, `props.rockfall` from `art/stackacres-td/areas/rig/kit.py`/`props.py`) — same code, same
palette, not invented art — and packs them into a real per-area atlas via the current area export
pipeline (found to be the actual active exporter; the older `areas/rig/export.py` is superseded).
`empire/area.json` kept its existing `name`/`width`/`height`/`tile`/`spawn`/`npcs`/`blocked`/
`zones`/`exits`/`indoor`/`lights`/`emitters`/`ambient` byte-for-byte identical — only `props` (plus
the new `props.png`/`props.json` atlas) changed, so the bridge/doorway/spawn work from the first
pass is untouched. None of the new props carry a clearing `tag` yet — they render and block
movement like uncleared land, but aren't wired to any interaction, which matches this pass's scope.
`empire-area.test.ts` now asserts real props exist, every frame resolves in the atlas, and neither
the spawn point nor the doorway is blocked by a prop. `pnpm test` 4999/5000 (same pre-existing
unrelated failure as before), lint clean, build clean, empire-district tests 7/7.

Deliberately still not built: the actual clearing interaction/mechanic (chop/mine this map's
props), real Wood/Wheat/Workers numbers, payroll, NPCs, the store, or anything from section 3's
town scale. **Next slice:** the clearing interaction itself (turning these props into something a
player can actually chop/mine, reusing the Homestead's chop-node/land-obstacle pattern rather than
decorative-only props), then wiring real resource state once the economy
questions in section 8 have answers.

**Verified working 2026-09-24 via screenshot** (isolated memory-mode dev server, no real writes):
the bridge transition reaches a new area titled "The Far Field," and the HUD renders correctly
(Gold/Wood/Wheat/Workers) once entered through the real `travelTo` transition. **Bug found while
testing, not yet fixed:** the scene's dev/test teleport helper `placeFarmer` (around line 3512 of
`components/arcade/stackacres-td/scene.ts`) does not fire `onPlaceEntered`, so it silently skips
setting the React-side flag the empire HUD depends on (`onEmpireMap` in
`components/arcade/stackacres/stackacres-farm.tsx`, around line 2789). Any test/screenshot tooling
that teleports via `placeFarmer` will show a wrong HUD state with no error — use `travelTo` instead,
or fix `placeFarmer` to also invoke the callback.

**Worker bulletin board (2026-09-25, branch `feat/stackacres-worker-board`, uncommitted).** The NPC
labor engine now exists as pure logic: plots, the store and customers post notes to a board, and hired
hands (farmhand, hauler, clerk) claim the ones their job covers and walk the 16px grid to do them
(`lib/stackacres-td/worksite.ts` and its `work-*.ts` parts). It is seeded and holds no Gold, so a sale is
only an event for now. The one way to see it is the dev-only `__stackacres.scene.startWorksiteDemo()` in
the Far Field, with no buildings drawn. Still open: payroll, what a sale pays and who credits it
(server), buildings to hang the layout on, and workers standing on the same square.

**Placeable buildings (2026-09-25, same branch, uncommitted).** Kayo: buildings cost Wood, Metal and
Gold to buy; moving and picking up are free. Metal comes from mining ore and smelting it in the
Workshop, which is the next slice (not built yet, so Metal has no source for players; an admin-only
`/api/admin/stackacres-items` grants it for testing). Built: a Barn (the Homestead's own drawing). The Grocery is
NOT placeable: Kayo confirmed it is the city's existing store, walk-in, bought through its manager. Its
drawing (same gable kit) waits for the city (`art/stackacres-td/rich/gable_buildings.py`, exported by
`export_buildings.py`), shared placement rules in `lib/stackacres/empire-buildings.ts` (map edge, trees
and rocks, the bridge, overlap, every door reachable), `empire_buildings` table plus
`place_empire_building` RPC (migration `20260926025010`, NOT applied to production yet), buy/place/pick-up
actions, and a Build button in the Far Field with a tray and a tick/cross placing bar. First-pass
price: Barn 6,000 Gold + 60 Wood + 10 Metal. Reviewed 2026-09-25: the placement rules are re-checked under the
database lock through a layout fingerprint (`place_empire_building`'s `p_expected`, refused as 'stale'),
the browser keeps the farmer from building on or walling in himself, and refusals are shown on the build
bar. Not yet: the worker sim reading its layout from placed buildings, a cap on how many of each, crop plots to place.

**Worker and customer behaviour, toward Chef RPG (2026-09-25, same branch).** Researched Chef RPG's
staff and diners (its wiki: staff stats, stamina that runs out and forces breaks, traits with trade-offs,
patience shown as emotes, satisfaction feeding prestige, lunch/dinner rushes) and built the equivalents
into the pure sim: nobody shares a square (wait, route round, step aside; idle people make way), urgent
work first (a clerk turns round for the till), harvests chained into an armful, per-worker profiles and
traits (overworker, brisk, steady, dawdler) with energy and breaks at a break spot, customers with
shopping lists, a real queue at each till, patience that runs down only while waiting, a satisfaction
score per visit and a store reputation that sets how often people come, opening hours and rushes off the
farm clock, and staff-only squares behind the tills. Mood shows as behaviour (impatient customers glance
about), never as an icon. 15-minute simulations: 73-86 average satisfaction, reputation 83-98.

**NPC logic research foundation (2026-11-03).** The next NPC pass should make the existing routines
feel more like people without replacing the deterministic simulation with an LLM. The target is a
layered system:

1. **Schedule layer** — keep `npc-schedules.ts` as the stable daily intention: homes, shops, work
   stations, breaks and sleep. Chef RPG's schedule work is a useful reference for making NPCs exist
   in the world even when the player is elsewhere: characters run shops, visit friends, go home and
   sleep on a daily timetable ([Chef RPG schedule devlog](https://chef-rpg.backerkit.com/hosted_preorders/project_updates?page=4)).
2. **Routine playback** — keep `npc-routine.ts` responsible for deterministic routes, doors, stations
   and visible chores. A schedule should be reproducible from character + farm day, so a player can
   learn a person's rhythm and tests can assert it.
3. **Motive selection** — extend `npc-mind.ts` with a small utility score over needs and opportunities:
   work, rest, eat, visit, talk, help, shop and return home. A schedule supplies the default priority;
   utility only chooses when something interrupts it or when several actions are equally valid. This
   follows the motive-based agent model in [Anthology](https://ojs.aaai.org/index.php/AIIDE/article/view/21967).
4. **Goal fallback** — use lightweight GOAP-style preconditions/effects for recoverable interruptions:
   a closed shop, blocked station, hungry worker, missing tool or unfinished delivery. Do not use a
   planner for every frame. Replan only when the current goal becomes invalid, following the
   real-time, regressive planning approach in [Behavior-Oriented Design for Game AI](https://cdn.aaai.org/Workshops/2004/WS-04-04/WS04-04-006.pdf).
5. **Character differences** — traits must create trade-offs, not just buffs: fast but tiring, social
   but distractible, careful but slow, dependable but inflexible. Chef RPG's staff model is a strong
   reference here: stats, stamina, breaks and traits affect what workers do and how well they do it
   ([Chef RPG restaurant/staff systems](https://chefrpg.wiki.gg/wiki/Restaurant)).
6. **Social state** — relationships, recent favors, promises, irritation and familiarity should alter
   available interactions and small behaviors. Keep the state compact and authored; [Social Modeling
   via Logic Programming in *City of Gangsters*](https://ojs.aaai.org/index.php/AIIDE/article/view/18912)
   is the useful reference for legible social rules at scale.
7. **Character beats** — insert occasional authored micro-events between world events: a worker
   notices a new building, two NPCs stop for a conversation, someone takes shelter in rain, or a
   shopkeeper reacts to a rush. These should be rare, interruptible and visually readable rather than
   text-heavy. See [Never a Dull Moment](https://ojs.aaai.org/index.php/AIIDE/article/view/21974).

**Implementation rule.** The simulation remains pure and seedable. `npc-schedules.ts` provides the
default plan, `npc-routine.ts` turns it into movement, `npc-mind.ts` handles interruptions and social
reactions, and `npc-talk.ts` supplies authored dialogue. New decisions should be represented as
typed actions with explicit preconditions, effects, duration and priority, then tested without Phaser.
The player should infer personality from destinations, timing, animation, choices and consequences;
NPCs should not constantly announce their internal state in UI text.

**Do not build yet.** LLM-controlled NPC decisions, unconstrained autonomous dialogue, per-frame
replanning, and opaque personality scores are explicitly out of scope. They make behavior harder to
test, harder to balance and less consistent across saves. The research supports a structured,
simulation-first foundation; generative text can be layered on later only where it cannot change
gameplay state.

**v2: a grocery market sim, not a farm (2026-09-25, same branch).** Kayo: "this sim is a grocery market
sim. not the farming sim", staff sell produce shipped in and hand it out, nobody stands on plots. The farm
side (`work-farm.ts`, plots, farmhands, haulers) is gone. The sim now runs the city grocery's walk-in
interior (exported to `public/stackacres-td/areas/grocery/`), and reads every work
and shopping square from zones painted on the room itself: shelves and bulk bins, a served produce market,
two tills with one shared queue, the stockroom doors, a break chair. Deliveries come in at 7 AM and 1 PM.
Staff are named and wear the store's forest green (`lib/stackacres-td/store-cast.ts`): June and Omar on
the tills, Rosa on produce, Dale on stock; six named shoppers in their own clothes. New LPC animations for
carry, basket, reach, give, scan, sit and despair (`art/stackacres-td/lpc/build.py`), and walk frames that
advance with distance so nobody glides. The room is reachable in development only until the city exists.
Day-long runs: about 120 visits, 80+ produce orders, satisfaction 79-82.

**V3 floor plan (2026-09-25, same branch).** The grocery is now 28 by 18 tiles: a stockroom bay stepping out
of the back wall, two double-sided aisles with endcaps, a pantry and bulk bins, a produce island the clerk
works from inside, and a manager's corner. The plan lives in the grocery area export and its
painting guides until that
art arrives. Tested over five simulated days before it was built. A one-row staff floor inside the island
jammed the clerk and stocker, so the island's floor is two rows and open at both ends. Collision stays on
whole 16px tiles.

**Rush hours (2026-09-25, same branch).** Kayo wanted the shop much busier at lunch and dinner, as many people
as fit without lag. The simulation was never the limit (about 0.05ms a step with everyone in); the floor was.
So the front was rebuilt for flow: four checkout lanes, each with its own two-deep queue and the cashier at
the foot, emptying into a corridor two squares wide; a three-place produce counter with one shared queue; and
a four-square doorway split into a way out on the lanes' side and a way in on the other. Customers never
route through a lane unless they're queueing in it, staff never walk down one, two people face to face in a
one-square gap squeeze past each other, and someone whose shopping is on the belt waits it out. The crew is
nine (four cashiers, three produce clerks, two stockers) and there are thirty shoppers. Full days run about
320 to 345 visits with thirty-odd in the shop at the peaks and 4 to 7 percent walking out. The grocery's
character sheets are cropped to what each frame draws and store a repeated frame once, about a tenth of the
old size.

**Running the grocery: hiring, the till and arranging the floor (2026-09-26, branch
`feat/stackacres-store-manager`).** Kayo asked for the UI to hire people, manage the store and customize its inside,
and picked, from the options given: wages skim off the takings, fixtures that move plus decor, ownership
development-only until the purchase story is built, and a daily Help Wanted board of applicants.

- *Where Gold enters:* emptying the till at the manager's desk. The till fills at a rate per real hour worked out
  from the store as it stands (`lib/stackacres/grocery-economy.ts`): shoppers come in for what the shelves and
  produce tables hold, more with decor (appeal, up to +50%); produce clerks and stockers get it to them; cashiers
  ring it up; whichever runs out first caps the sales, and a shop that lets people down gets fewer of them. The
  simulation (`worksite.ts`) is the picture of that, and the model was checked against it for which hire helps
  most. Tuned 2026-12-07 against the Market's 100,000 Gold price: 6 Gold kept per thing sold, the starting crew of four nets
  about 150 Gold an hour (27 days of daily collecting to earn the price back), the best crew the starting floor can hold
  about 340 (12 days). While a loan is owed, half of each till goes to it.
- *Where Gold leaves:* wages, taken off the takings when the till is emptied, never from the wallet and never below
  nothing (Land Maintenance's shape). A hiring fee (20 hours of the person's wage) and the price of a fixture or piece
  of decor, paid from the wallet first and refunded once if the change can't be written.
- *The till holds one real day of takings* (the farm's offline accumulation limit, `docs/stackacres-direction.md`
  section 21). Once it's full the shop waits, and the staff aren't paid for the wait either. Emptying it is a
  version-guarded write before a ledgered credit keyed on that version, so it pays at most once for what it held.
- *Hiring:* four named townsfolk a day on the board (seeded by player and UTC day, so the server and the browser
  agree without storing it; hiring one brings the next in line onto the board). Each card shows their job, three
  star ratings, traits with their trade-offs, the fee and the wage. A cashier needs a till, a produce clerk a place
  at the counter, and the stockroom has room for three stockers, so hiring past that means arranging first. The
  store comes with June, Omar, Rosa and Dale; the rest of the old rush crew and seven new faces are on the board.
- *The desk* (tap the manager's table) shows the till climbing live, takings against wages each hour, service and
  appeal meters, and one line saying what's holding the shop back with the key that fixes it ("Hire a produce
  clerk", "Add a checkout lane"). The Help Wanted board hangs on the stockroom bay by the staff doors; tapping it
  opens hiring. Tapping someone at work opens the staff tab with them picked out.
- *Arranging:* checkout lanes, aisle shelving, the produce island, fridges, wall shelving, pantry and bulk bins, the
  bakery counter, and decor (plants, a lamp that glows at night, a clock, a bench, carts, rugs). Everything moves,
  stores or is bought from a tray, over green and red squares. The shop shuts while you arrange. The rules
  (`lib/stackacres/grocery-layout.ts`, checked in the browser and again on the server) keep every square used once,
  wall pieces against the back wall, the doorway and desk clear, the floor below each lane open, at least one till
  and something to sell, and they refuse any layout that leaves a shopper unable to reach a shelf or get out, or a
  worker unable to reach a post without cutting down a lane. Each fixture's picture is the room's own pieces that
  stood on it, so Kayo's painted grocery should keep each fixture on its own layer.
- Table `empire_grocery` (migration `20260926153050_stackacres_grocery.sql`), one row per owner, every write guarded
  on its version. Not applied to production; production can't reach any of this until the purchase story exists.

Still open: the purchase story itself (deliveries, finding the manager, the price), what the store stocks
(shipped-in goods now, the player's own crops later?), the bankruptcy/idle-worker state beyond "the wages ate the
takings", and a real tuning pass on every number above.

**The City (2026-09-26 and 2026-09-27, branch `design/stackacres-city-and-homestead`).** Kayo set the world as
two maps, the Homestead and the City, with the Far Field dropped, and picked the City's shape (item 6 below).
The City is `art/stackacres-td/areas/rig/city.py`, exported by `rich/export_city.py`: the market square with
the grocery on it (drawn from Kayo's whiteboard sketch, its interior walked into through the front doors), a
lane of cottages and the manager's house, the river with a stone bridge, a quay and a watermill, and a green,
a churchyard and allotments to the south. The Homestead's west bridge now leads there. The City and the grocery
load for every player; taking the grocery over stays development-only until the purchase story exists. The
townsfolk have no names or stories yet, and the manager isn't a character yet.

**The Far Field stays (2026-09-28).** Kayo: "The original single map should remain." Its way in moved to the gap
in the Homestead's east treeline, across the yard from the City's bridge, where the Fold's overgrown hedge stood.
You come out on the Far Field's west side, where its entrance was already drawn. The City's pictures (and the
grocery's, and their people's) now load when you walk in and are let go when you leave, rather than at boot.

**The six unbuilt districts are gone outright (2026-09-28).** The Fold, Cattle Pasture, the Coastal Market, the
Ancestral Oak, the Mine and Town Square -- switched off behind `HOMESTEAD_ONLY` since PR #609 (2026-09-22) -- had
their map files, gates and treeline openings deleted, not just re-hidden. With them went the eight travelers who
stood in those districts (Miles, Skye, Barnaby, Arthur, Brayden, Wes, Bea, Leo) and everything only they used: their
quests, dialogue and reward items, and Leo's whole "finale" mechanic. Ray, Pierre and Ivy remain, all three on the
Homestead. The Map sheet now shows only the Crop Fields and the Homestead.

Two things Kayo chose to KEEP rather than delete, both now stranded with no home:
- **Sheep and Cattle Pens.** Kayo: "all livestock will be able to be named and also placed... right now I want
  them to simply be behind a pay gold gate. and then u can place them depending on the users design of their
  farm." The Gold-clearing ladder for `wallow`/`oxfields` (`lib/stackacres/sectors.ts`) is untouched and left
  fully `claimable` -- same price, same requirements, same working capacity/hunger/feeding/harvest economy once
  a row says a farm holds them, all of which a first pass at reclassifying them `wild` broke (dozens of
  `stackacres-service.test.ts` cases) before it was reverted. What is actually gone is only the WAY to reach
  `claimable`: clearing land means walking onto it and chopping what stands there
  (`lib/stackacres/land-clearing.ts`), and there is no map left to walk onto. A place-it-yourself building (the
  pattern `lib/stackacres/empire-buildings.ts` already has for the Far Field's Barn) is the planned way back in
  -- not built yet.
- **Hunting.** Found while removing the Oak: the wildlife-photography loop (`lib/stackacres/hunting.ts`,
  `hunt-proximity.ts`, the scope minigame) was never gated by its own code -- its only trigger was a `"thicket"`
  tag that existed nowhere but the Oak's own map. That means it has had no way to fire since HOMESTEAD_ONLY shut
  the Oak on 2026-09-22, six days before this pass, independent of today's removal. The mechanic still compiles
  and still holds its own tests; it just has nowhere to stand a player in front of a thicket any more. Worth a
  real decision (drop it, or give it a thicket somewhere reachable) whenever that's picked back up.
  Since then the Deep Woods and the Far Field gave it a home, and [the hunt](stackacres-hunting-design.md) replaced it.

## 8. OPEN — needs Kayo's answer before any of this is built

1. ~~**Scope authorization.**~~ **Resolved.** `feedback_stackacres_homestead_only_focus` is itself
   superseded: the six districts it named are removed outright (2026-09-28), not merely off the
   table, and Kayo has since directed and confirmed real build work on the City, the Far Field and
   this removal in the same conversation.
2. **Four-pillar relationship.** Personal / Relationships / Business / Fishing — one unified stat
   sheet, or four independent tracks? Not decided.
3. **Second hireable NPC job.** The produce clerk is named; the second NPC role is not.
4. **Rename.** Kayo floated that "Homestead"/"StackAcres" both imply just a farm plot, and this
   concept is closer to a settlement/town-building game with farming as one activity among several.
   No name chosen.
5. ~~**NPC payroll shape.**~~ **Resolved 2026-09-26 for the grocery:** each worker has an hourly wage, and wages
   come off the store's own takings when the till is emptied, never from the wallet and never below nothing. It
   is separate from Land Maintenance and doesn't stack with it (the till isn't netted for upkeep). Far Field
   workers, when they exist, aren't decided.
6. ~~**Town scale, actually pinned down.**~~ **Resolved 2026-09-27 for v1:** a small town in three areas, in an
   old English market town style: the market square with the grocery, a residential lane of named homes (the
   manager's among them), and the riverside where the road from the Homestead comes in. See section 7's City
   entry. The original question, kept for the later expansions:
   Section 3 confirms "many districts, many NPCs, many shops"
   as a direction but not a count. How many districts at launch? How many NPCs? Is every shop in
   the reference's spirit (grocery, apparel, bar, bathhouse, library, barber, infirmary, fishing
   supplies, specialized crafting facilities) actually wanted, or is that upper-bound inspiration
   for a much smaller v1? Building the full reference scale is a large-months project, not a single
   feature — needs an explicit v1 cut.
7. **Shop operating hours.** New mechanic, not decided how deep: does StackAcres already have a
   day/night or time-of-day clock this could hook into, or does one need to be built? (Not yet
   checked in a research pass — don't assume either answer.)
8. **Bankruptcy trigger and recovery mechanics**, in concrete terms: what exactly halts (does
   *all* NPC labor stop, or just the specific job whose wage is unpaid), what the manual-recovery
   path looks like in-game, and whether there's a floor (can a player's empire actually be
   liquidated / lose owned assets, or does it only ever stall).
9. **StackChips-to-farm Gold injection.** Confirmed there's no cap stopping it currently. Whether
   the empire layer wants its own limiter (so the "rescue loop" stays a deliberate, occasional
   thing rather than a routine bypass of the whole upkeep mechanic) is undecided.
10. **Relationship to Phase 6.** `project_stackacres_progression_architecture`'s Phase 6 (Homestead
    economy-number rebalance) is explicitly gated behind a playtest, "do not start without asking."
    Does a second-map economy launching first conflict with that gate, or are they independent
    enough to proceed in parallel? Not decided.

## 9. How to use this doc

Nothing here is a green light to write game code. It's a single place holding what's actually been
decided versus what's still open, so the next design pass doesn't have to re-derive it from
scattered conversation. When Kayo resolves an OPEN item, update this doc in place rather than
letting the answer live only in chat.
