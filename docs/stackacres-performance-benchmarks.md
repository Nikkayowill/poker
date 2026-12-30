# Measuring StackAcres

How to measure the farm before and after a change, and how to read what comes out. For what was found and fixed
with these tools, read [the audit](stackacres-performance-audit.md).

Everything here runs on your own machine against the in-memory server the browser tests start. Nothing reaches a
real database, and Playwright's check that refuses any other server stays on.

## The three tools

| Tool | What it answers | Time |
|---|---|---|
| `tests/e2e/stackacres-perf-probe.spec.ts` | How long does a frame take, where does the time go, how much is drawn, how much memory do the pictures take | 1.5 min quick, 3 min full |
| `tests/e2e/stackacres-perf-lifecycle.spec.ts` | Does anything pile up when the same trips are made over and over | 2 min for ten rounds |
| `scripts/stackacres-perf-compare.mjs` | Did a number really move, or is it noise | instant |

Both probes are skipped unless `PERF_OUT` names a file to write, so they never run by accident.

## Before and after a change

```bash
# 1. Before: three quick runs on the code as it is. Use a second checkout of main, or run before you edit.
for i in 1 2 3; do
  STACKACRES_BROWSER=1 PERF_LIGHT=1 PERF_AREAS=homestead,city,empire \
    PERF_OUT=/tmp/before-$i.json pnpm exec playwright test stackacres-perf-probe --trace off
done

# 2. After: the same three on your change.
for i in 1 2 3; do
  STACKACRES_BROWSER=1 PERF_LIGHT=1 PERF_AREAS=homestead,city,empire \
    PERF_OUT=/tmp/after-$i.json pnpm exec playwright test stackacres-perf-probe --trace off
done

# 3. Compare.
pnpm perf:acres:compare /tmp/before-1.json,/tmp/before-2.json,/tmp/before-3.json \
                        /tmp/after-1.json,/tmp/after-2.json,/tmp/after-3.json
```

Do not edit game code while a run is going: the dev server reloads it and the run measures half of each.

Two checkouts side by side are the cleanest way. `git worktree add ../acres-before origin/main`, copy
`tests/e2e/perf.ts` and the two probe specs into it so both sides are measured by the same probe, and alternate
runs between the two so a slow minute on the machine lands on both.

### Probe options

| Setting | Meaning |
|---|---|
| `PERF_OUT=/tmp/x.json` | Where to write. Required |
| `PERF_AREAS=homestead,city,empire` | Places to measure, by area id (`AREAS` in `scene-settings.ts`). Default `homestead` |
| `PERF_LIGHT=1` | Frame times and counts only. Leave it off to add the profiler: busiest functions, who asks for depth sorts, how often each component runs |
| `PERF_HOUR=22` | Pin the game clock. Night adds window and lamp glows |
| `PERF_RAIN=1` | Rain on. Otherwise rain is forced off: a new farm's first day is rainy or dry by chance |
| `PERF_DPR=3` | Draw at a phone's pixel density. The canvas is three times as wide and as tall; without a graphics card expect a few frames a second |
| `E2E_PORT=3108` | Run beside another checkout's server |

### Lifecycle options

```bash
STACKACRES_BROWSER=1 PERF_CYCLES=25 PERF_OUT=/tmp/life.json \
  pnpm exec playwright test stackacres-perf-lifecycle --trace off
```

`PERF_ROUNDS=house,town,far,title` chooses the rounds: in and out of the house; to town, into the grocery and
back; the Far Field, the woods, Country Road and the workshop; and right out to the home screen and in again.

## What the probe writes

One JSON file. The parts worth reading:

| Key | What it is |
|---|---|
| `environment` | Commit, build, renderer, whether drawing is done in software, screen size, pixel density, canvas size |
| `conditions` | Hour, rain, which farm |
| `msToMapReady` | From opening the page to the map answering, through the save picker. Intro film and audio are skipped |
| `load` | What the browser fetched, by kind: bytes on the wire, compressed size, unpacked size, and how many it could not size |
| `fetchedTwice`, `apiCalls`, `biggestAssets` | Repeated requests, each API call's time, the largest files |
| `enter-ms-<area>` | Time to move into a place, including loading its pictures the first time |
| `frames-idle-<area>`, `frames-walking-<area>` | Ten seconds with nothing attached. See below |
| `stayed-in-<area>` | False if the walker left the place, in which case the walking numbers are not that place's |
| `scene-<area>` | Objects, how many are handed to the renderer, how many of those are off screen, pictures and their unpacked size |
| `idle-<area>`, `walking-<area>` | With the profiler: `busyMsPerSecond`, the busiest files and functions |
| `calls-*-components` | How often each React component function runs a second |
| `depth-sorts-<area>` | Depth sorts a second, and who asked |
| `wrongly-skipped-<area>` | Anything left out as off screen whose outline is on screen. Must be empty |

Inside a `frames-*` block:

| Field | Meaning |
|---|---|
| `fps`, `frameMs.median/p95/p99/max`, `over33`, `over50` | How often the browser drew, and how long between draws |
| `engineFrames` | Frames Phaser drew. Lower than `frames` means it skipped some |
| `updateMs` | Main-thread time in the scene's update, per frame |
| `renderMs` | Main-thread time Phaser spends handing a frame to WebGL, per frame |
| `longTasks` | Stretches over 50 ms in which the page could not respond |
| `walked`, `movingShare` | Map units covered, and the share of frames in which the farmer moved |
| `heapMb` | JavaScript heap. Not picture memory, not the browser's total |

## Reading the numbers

**Software rendering.** A machine with no graphics card (most cloud machines) draws with SwiftShader, and
`environment.softwareRendering` says so. Frame rate is then set by the rasteriser and tells you little about a
phone. `updateMs`, `renderMs`, `busyMsPerSecond` and every count still compare honestly, because they are the
game's own work on the main thread. On a machine with `/dev/dri` the Playwright config turns the graphics card on.

**Dev build.** The probes steer through `window.__stackacres`, which only exists outside a production build, so
every number is from `next dev`. React is several times slower in dev. Compare runs with each other; do not quote
them as what players get.

**Noise.** One run is not evidence. The compare script marks a change "noise" when it is smaller than the spread
between a side's own runs. With one run a side it treats anything under 5% as noise.

**Picture memory is an estimate.** `textureMb` is width times height times four for every picture the map holds.
It is neither the download size nor the heap. It is a fair guide to what the graphics card is asked to keep.

**A count that steps up once and stays is a cache.** The first visit to town loads town and keeps it for the way
back. A leak climbs every round. The lifecycle probe makes one unmeasured round first for that reason, and its
`per-round-*` block is the growth from the settled first reading to the last, divided by the rounds.

## What is not measured

- A real phone. Nothing here stands in for one. See the device checklist in the audit.
- The graphics card's own time. `renderMs` ends when the frame is handed over.
- The opening film, music and first-run screens, which the probes skip.
- The production build's React cost.
- The database. The probes run on the in-memory store. `lib/server/stackacres-read-budget.test.ts` guards how
  many reads a farm view makes; `pg_stat_statements` on the live project says what they cost.

## Guards that run with the ordinary tests

These are counts and facts, not timings, so they do not flake:

| Test | What it stops |
|---|---|
| `lib/stackacres-td/scenery-grid.test.ts` | Scenery on screen being left out; the cull doing work when the screen has not moved to new squares |
| `lib/stackacres-td/character-sheets.test.ts` | A character sheet regenerated and left unpacked (4 to 7 MB each instead of 0.3) |
| `lib/stackacres-td/mirror-box.test.ts` | The reflection picture growing back to the whole mask, or landing on odd pixels |
| `lib/stackacres-td/water-mask.test.ts` | A water mask of the wrong shape, or one left at full size after an export (37 MB instead of almost nothing) |
| `lib/stackacres-td/buildings-sheet.test.ts` | The buildings sheet left as one row wider than a phone can load, or two buildings overlapping |
| `lib/stackacres-td/gate-pointers.test.ts` | A removed pointer left animating, which kept the whole map alive |
| `lib/stackacres-td/city-view-cull.test.ts` | The per-frame cull that travelling sprites still use |
| `lib/server/stackacres-read-budget.test.ts` | A farm view growing more reads |

One browser test is worth running after any change to how the map is mounted or torn down:

```bash
STACKACRES_BROWSER=1 pnpm exec playwright test stackacres-leaving-frees-the-map --trace off
```

It leaves for the home screen and comes back three times and requires exactly one game, one scene and one WebGL
context to be alive, and goes to town and back four times and requires no more compiled shader programs than after
the first trip.

## A change that claims to be faster

1. Say what is slow and show the probe output that says so.
2. Three runs before, three after, same probe, same machine, alternating.
3. Paste the compare table's rows that moved into the pull request. If nothing moved beyond noise, the change
   does not go in.
4. Check `wrongly-skipped-*` is empty and `stayed-in-*` is true.
5. If anything about drawing changed, take screenshots at the same spots before and after with the clock pinned
   to night (no cloud shadows), rain off and reduced motion on, and diff them. Dawn and dusk change by the second
   and midday has drifting cloud shadows, so neither compares.
