# StackAcres performance audit, 30 December 2026

What was measured, what was wrong, what was changed and what is still unknown. To run the measurements yourself,
read [Measuring StackAcres](stackacres-performance-benchmarks.md).

Branch `perf/stackacres-engine-optimization`, from `eac387b` on main.

## Read this first

Every number here comes from one machine: a cloud sandbox with four cores and **no graphics card**. Chromium 153
drew with SwiftShader, a software rasteriser. The build was `next dev`. The screen was 932 by 430 at one pixel per
CSS pixel, the canvas the same, the farm a new save.

That decides what the numbers can and cannot say.

- **Frame rate here is the rasteriser's, not the game's.** It moved when the game drew fewer things, but it is no
  guide to a phone. Nothing in this document is a claim about frames a second on real hardware.
- **Main-thread times and counts are the game's own work** and compare honestly: the scene's update, the time
  Phaser spends handing a frame to WebGL, how many objects are handed over, how much picture memory is held, what
  is still alive after a clean-up.
- **Picture memory is an estimate**: width times height times four for each picture held. It is not the download
  size and not the JavaScript heap.
- **The production build could not be played here.** Production refuses the in-memory store on purpose, and the
  sandbox has no container runtime for a throwaway database. `pnpm build` passes. React's cost in production is
  therefore not measured.

## The short version

| What | Before | After | Change |
|---|---|---|---|
| Homestead, objects handed to the renderer each frame | 1,874 | 331 | −82% |
| Homestead, main-thread render time per frame, standing | 1.8 ms | 0.7 ms | −61% |
| Homestead, the same, walking | 2.0 ms | 0.9 ms | −55% |
| Far Field, the same, walking | 1.3 ms | 0.9 ms | −31% |
| Homestead, main thread busy while standing | 94 ms a second | 48 ms a second | −49% |
| Picture memory held, Homestead | 177 MB | 86 MB | −52% |
| Picture memory held, city | 484 MB | 170 MB | −65% |
| Picture memory held, Far Field | 229 MB | 114 MB | −50% |
| Time to enter the city the first time | 1,808 ms | 1,427 ms | −21% |
| One move between places, town round | 403 ms | 243 ms | −40% |
| Heap kept per round trip to the home screen | 3,561 KB | 220 KB | −94% |
| DOM nodes kept per round trip to the home screen | 155 | 0 | |
| Phaser games alive after four round trips | 5 | 1 | |
| WebGL contexts alive after four round trips | 5 | 1 | |

All dev build, software rendering. The frame and memory rows are the finished branch against the starting
commit, medians of three alternating runs each; the busy time is one profiled run each side; the home-screen rows
are ten round trips each side. The city's own frame times did not change beyond noise, and neither did the time
from opening the page to the map answering (3.8 seconds both sides).

On this machine the Homestead also drew more often, 35 frames a second to 40 standing and 29 to 31 walking, and
frames over 50 ms while standing went from three in ten seconds to none. That is the software rasteriser having
less to do and is not a forecast for a phone.

## The measuring tool was wrong first

The probe that was there, `tests/e2e/stackacres-perf-probe.spec.ts`, had four faults. Each was confirmed and fixed
before any game code was touched, and the same fixed probe measured both sides of every comparison.

| Fault | What it did | Fix |
|---|---|---|
| Every measurement started a new frame-counting loop and never stopped the last | Later phases counted each frame several times. The city read 1,737 frames in 12 seconds, 145 a second, on a machine drawing about 48 | Each measurement owns its loop and listeners and stops them |
| Sizes came from `Content-Length` | Missing on many responses and recorded as zero bytes. Phaser's second read of each picture through a `blob:` address counted as another download | The browser's resource timing: bytes on the wire, compressed, unpacked, and a count of what it could not size |
| The walker held one key | He walked out of the city gate. The "city" profile, object count and depth sorts were the Homestead's | He turns when he stops making ground and steers away from exits. The result says whether he stayed |
| Profiler and coverage ran over the frames being counted | The instruments were in the numbers | Frame times are taken with nothing attached; the profiler phases are separate |

Two more traps turned up while comparing screenshots and are now handled:

- **A new farm's first day is rainy or dry by chance.** Rain is three hundred more things to draw. One run in
  three was rainy. The probe now sets the weather.
- **Midday has drifting cloud shadows placed at random, and dawn and dusk change by the second.** Screenshots
  compare only at night, with rain off and reduced motion on.

## What was found and fixed

### 1. The Homestead drew everything, on or off screen

**Seen.** `scene-homestead`: 1,880 objects, 1,875 handed to the renderer every frame, 1,793 of them with no part
on screen. The city and the Far Field skipped off-screen scenery; the Homestead, rebuilt since with as many
pictures as they have, was never added to the list of places that did.

**Why it cost.** Phaser asks every object whether to draw it and builds its four corners for the graphics card
whether or not they land on screen. In the profile `batchSprite` was the busiest function on the page.

**Change.** `components/arcade/stackacres-td/scenery-grid.ts`. Still scenery is sorted into 128-unit squares once,
when a map is built. When the screen moves onto a new row or column of squares, about once a second at a walk,
the pictures in the squares that came or went have Phaser's own per-camera filter switched. Nothing is asked per
picture per frame. It replaces the per-picture check in the city and the Far Field (which was itself the busiest
function in the city's profile) and adds the Homestead, the Deep Woods and Country Road.

A picture's square covers it however it is turned about its anchor, so a swaying crown or a felling tree is never
clipped. Travelling sprites (the trucks) keep the old per-frame check.

**Result.** Three runs each side, alternating:

| | Before | After |
|---|---|---|
| Homestead `renderMs` median, standing | 2.0 (1.7 to 2.3) | 0.7 (0.7 to 1.3) |
| Homestead `renderMs` median, walking | 2.4 (1.9 to 2.4) | 1.1 (0.8 to 1.4) |
| Far Field `renderMs` median, standing | 1.5 (1.4 to 1.6) | 1.0 (0.9 to 1.2) |
| Homestead objects handed over | 1,875 | 331 |
| City | no change beyond noise | |

**Checked.** The probe's wrongly-skipped list is empty in all three places. Fifteen night screenshots across the
three maps match the old code pixel for pixel. `lib/stackacres-td/scenery-grid.test.ts` walks a camera over a
random map for 400 steps, with jumps and zoom changes, and fails if any picture whose outline touches the screen
is left out.

### 2. The townspeople's sprite sheets were 93% empty

**Seen.** `scene-city.textureMb`: 484 MB. Fifty-five character sheets came to 274 MB unpacked. Every frame sits
in an 80 by 80 cell so a swung tool has room, and a townsperson's body is 16 by 23 of it.

**Change.** `art/stackacres-td/limezu/trim_characters.py` cuts each frame to the pixels it draws, shares one copy
between identical frames, and packs them. The `.json` records where each frame belongs in its cell, which Phaser
and the staff portraits already read. `farmer` and `iris` stay as grids, because the wardrobe and two stylesheets
read them cell by cell. The opening film draws Ray cell by cell too, so it was given its own copy of his grid
(`public/stackacres/films/ray.png`) and the map's sheet of him is packed.

**Result.** 53 sheets: 262 MB unpacked down to 15 MB. City picture memory 484 MB to 240 MB, the first trip into
town 1,800 ms to 1,366 ms, and the downloads 57 KB smaller.

`iris` was packed at first and put back. The onboarding work (#1056) shows her on the first-sale card by cutting one
cell out of her sheet from a stylesheet, which cannot read the `.json`; packed, the card showed the wrong pixels. The
integration review caught it. Keeping her sheet as a grid costs 4.5 MB in town and means neither change depends on
the other.

**Checked.** The script rebuilds every frame from the packed sheet and compares it with the original cell. In the
browser, every frame of eleven characters stamped through Phaser matched the old sheet pixel for pixel.
`lib/stackacres-td/character-sheets.test.ts` fails if a regenerated sheet is left unpacked, and holds the whole
folder under 34 MB. The opening film was played with Ray's copy and draws him as before. The pipeline note in `art/stackacres-td/PIPELINE.md` says when to run the script.

### 3. The water's reflections had a picture the size of the whole map

**Seen.** `water:homestead:reflect`, 3,584 by 2,688, 37 MB. A snapshot of it showed 24,348 pixels in use, a
quarter of one per cent, all inside a quarter of its area. The city's and the Far Field's were never released:
after one trip to town its 9 MB picture stayed for the session.

**Change.** `water-film.ts`. The picture is the box around the reflections, on even pixels, and the shader is
told where on the mask the box sits. It is reused while it still covers what is reflected. A place's reflections
are released when the place is unloaded.

**Result.** With the two changes above, as first measured: Homestead 177 MB to 133 MB, city 484 MB to 213 MB, Far
Field 229 MB to 172 MB.

**Checked.** Fifteen night screenshots, lakes and rivers on all three maps, match pixel for pixel, including the
Homestead after its picture was removed and remade. Getting there found that Phaser makes a drawn-to picture an
even size: an odd box was stretched to fill it and shifted reflections by a pixel across the river.
`lib/stackacres-td/mirror-box.test.ts` pins that.

### 4. The water masks were stored at a thousand times their size

**Seen.** After the changes above the Homestead's largest picture but one was its water mask: 3,584 by 2,688, 37 MB
unpacked, holding one bit a pixel. The Far Field's was 11 MB.

**Cause.** The exports save the mask doubled to match the ground picture, but the water is worked out a map square
at a time. Halving the mask and doubling it back gave exactly the same picture, and went on doing so five times:
the Homestead's whole mask is a picture 112 by 84 with every pixel repeated 1,024 times.

**Change.** `art/stackacres-td/limezu/shrink_water_masks.py` halves a mask for as long as that loses nothing, and
leaves the city's, which has real detail. The shader reads a mask by where a point lies across it, so it needed no
change. The one place that reads the mask pixel by pixel, to decide what is reflected, takes the mask's scale from
the picture.

**Result.** Homestead 133 MB to 96 MB, Far Field 172 MB to 124 MB, city 217 MB to 180 MB.

**Checked.** Fifteen night screenshots across the three maps match the commit before pixel for pixel.
`lib/stackacres-td/water-mask.test.ts` already required each mask to be exactly its water box at the exported scale,
to catch a mask of the wrong shape; it now requires that size divided evenly, the same across and down, and fails if
an export leaves a mask at more than a pixel to a map unit.

### 5. The buildings sheet was one row, 3,762 pixels wide

**Seen.** `buildings`, 6.5 MB unpacked, three quarters of it empty, and wider than the 2,048 pixels the oldest
phones can take as one picture.

**Change.** `art/stackacres-td/limezu/repack_atlases.py` moves the twenty frames into a sheet 494 by 1,164. No frame
is cut down, because `see-through.ts` reads a building's own pixels by its size.

**Result.** 6.5 MB to 2.2 MB, on every map. With Ray's sheet packed as well: Homestead 96 MB to 86 MB, city 180 MB
to 170 MB, Far Field 124 MB to 114 MB.

**Checked.** The script compares every frame with the original after the move. Screenshots around the farmhouse
match. `lib/stackacres-td/buildings-sheet.test.ts` holds the sheet under 2,048 a side and checks no two buildings
overlap.

### 6. Every visit to the farm left a whole game behind

**Seen.** With the new lifecycle probe, a round trip to the home screen kept 3.5 MB of heap, 155 DOM nodes and 22
listeners, every time, after a forced clean-up. Counting live objects through the browser's debugger: after four
round trips, five Phaser games, five scenes and **five WebGL contexts** were alive.

**Cause.** A heap snapshot gave the path. The "walk to" pointers at a map's ways out nudge their arrow with an
endless Web Animation. A browser keeps the element of a running animation alive whether or not it is on the page.
The removed button kept its tap handler, the handler kept the pointers object, and that kept the scene, the game,
its pictures and its graphics context.

**Change.** `gate-pointers.ts` cancels the animation when a pointer is taken away.

**Result.** Ten round trips: heap kept per trip 3,561 KB to 220 KB, DOM nodes 155 to 0, listeners 22 to 1. One
game, one scene and one WebGL context alive after eight trips.

The one listener still kept is Phaser's own page-visibility listener, which it adds when a game starts and never
removes. It holds an emptied event emitter and nothing else.

**Checked.** `tests/e2e/stackacres-leaving-frees-the-map.spec.ts` fails on the old code and passes on the new.
`lib/stackacres-td/gate-pointers.test.ts` checks the animation is cancelled on each way a pointer can go.

### 7. The Homestead's water shader was thrown away on every trip to town

**Seen.** The same probe: the Homestead held one more hidden `Shader` object after every trip to a place with
water. `water-film.ts` keeps the Homestead's film because building it compiles a shader, but any other place's
water forgot it without destroying it, so it was never reused and a new one was compiled on the way home.

**Change.** The kept film survives other places' water and is destroyed properly if it ever has to be remade.

**Result.** One move between places in the town round, 403 ms to 243 ms; in and out of the house, 221 ms to
156 ms. Those include the smaller sheets and reflection picture as well.

### 8. A dead shader program stayed behind for every trip to town

**Seen.** Two heap snapshots fourteen laps apart: 42 more `WebGLProgram` objects and 924 more uniform handles.

**Cause.** A fault in Phaser 3.90. Destroying a `Shader` object is meant to let go of its uniform handles, but the
code walks the uniforms as a list when they are kept by name, so it lets go of none. The renderer keeps every
handle, and each handle keeps its compiled program.

**Change.** `water-film.ts` lets the handles go by hand when one of its shaders is destroyed.

**Result.** Live programs over eight town rounds: 33, 35, 37, 39, 41 before; 32 throughout after.

**Checked.** A second test in `stackacres-leaving-frees-the-map.spec.ts`: the count of live programs after one trip
to town equals the count after four. The lifecycle probe now reports live programs each reading.

The same snapshots explain the heap creep of the long session. Most of what grew was the debugger's own record of
network requests, which exists only because the probe attaches it; a player's browser does not keep it.

### 9. Entering a place sent its pictures to the graphics card all over again

**Seen.** Going back into town blocked the main thread for 122 ms, and the Far Field for 79, with everything already
loaded. A profile put 67 ms of the city's in `texImage2D`, under the water layer.

**Cause.** The water's shader is given its pictures with sampling options (sharp, held at the edges). Given any
options, Phaser uploads the picture again in full: mask, film and ground, 14 MB of ground in the city and 19 on the
Far Field. The options asked for what the pictures already had. Leaving them out is not enough, because Phaser
starts every channel with options of its own (`repeat`), which uploads again and leaves the ground smoothed.

**Change.** `water-film.ts` clears each channel's options before attaching its picture, and gives options only to a
picture that lacks the settings (one that is a power of two each way). It also remembers which pixels of a mask are
wet instead of reading the mask back on every entry, 10 ms in the city.

**Result.** Time the main thread is held on entering, medians of five:

| Place | Before | After |
|---|---|---|
| City | 122 ms (118 to 145) | 37 ms (34 to 51) |
| Far Field | 79 ms (76 to 87) | 34 ms (30 to 37) |
| Homestead, farmhouse | no change | |

What is left of the city's is mostly opening the grocery's working day, 25 ms.

**Checked.** Fifteen night screenshots match the commit before pixel for pixel. A third test in
`stackacres-leaving-frees-the-map.spec.ts` fails if going back into town uploads a map-sized picture; it fails on
the old code.

### 10. The grocery's warm-up built text to compare squares

**Seen.** Walking into the grocery plays its first ninety seconds of trade at once, 1,800 steps, so the shop is
already busy. At eleven in the morning that took 86 ms here in Node. Checking whether a square is taken wrote every
walker's square out as text, on every step.

**Change.** `Crowd.isTaken` in `work-board.ts` compares the numbers.

**Result.** 86.5 ms (85.7 to 88.3) to 70.2 ms (67.7 to 73.2), four alternating runs each.

**Checked.** Thirty-six shops, six hours by six seeds, four minutes of trade each: all 6,444 events and everyone's
position every half second are identical before and after.

**Left.** Most of the rest is route-finding, much of it the same route asked for again by someone who is stuck.
Remembering routes would save more, but one could go stale when the player moves furniture, so it is for whoever
owns the shop.

## Tried and dropped

**Reusing rain's splash images.** Rain lands about 230 splashes a second, each an image made and destroyed.
Reusing them is the obvious saving. Three alternating runs with and without it: walking update 0.9 ms against
0.8 ms, inside the spread. It was taken out. Rain's cost is the three hundred drops themselves.

## How the game spends its time now

Main-thread milliseconds per frame, dev build, medians.

| Place | Standing: update / render | Walking: update / render | Objects handed over |
|---|---|---|---|
| Homestead, day | 0.4 / 0.7 | 0.7 / 0.9 | 331 |
| Homestead, rain | 0.4 / 1.2 | 0.8 / 1.3 | 667 |
| Homestead, night | 0.3 / 0.6 | 0.5 / 0.8 | 277 |
| City | 0.4 / 0.3 | 0.5 / 0.4 | 132 |
| Far Field | 0.4 / 0.8 | 0.5 / 0.9 | 450 |
| Deep Woods, night | 0.3 / 0.4 | 0.3 / 0.4 | 385 |
| Farmhouse, workshop, grocery, restaurant | 0.1 to 0.2 / 0.1 to 0.2 | the same | 38 to 95 |

- **Standing still**, the game's own work is about one millisecond of a sixteen-millisecond frame on this
  processor. The interiors are a fraction of that.
- **Walking** adds two things. The scene's update rises by 0.1 to 0.3 ms. The farm's React screen re-renders when
  a new square changes what the Use key would do, one to two times a second on open ground (see React and the map).
  Standing still it re-renders about once a second, for the clock.
- **Rain** roughly doubles the main-thread work on the Homestead: three hundred drops to move and draw, and a
  re-sort of every object each frame because each splash is drawn in front of or behind things by where it lands.
- **The Far Field** re-sorts about thirty times a second while wildlife walks. Rounding its depth was tried
  before this audit and did not help.
- **The most demanding place** for the main thread is the Homestead in rain; for memory, the city.

### Where picture memory goes now

The Homestead holds about 86 MB. The ground picture is 37 MB of it (3,584 by 2,688), the reflections 11 MB, the
farmer's sheet 7.5 MB, livestock 6.3 MB, the flat decor layers 4.1 MB and the hunt's animals 3.3 MB. The Homestead
is kept loaded everywhere, so every other place carries it as well.

What is left to take is smaller and dearer. The livestock sheet is 62% empty and the hunt's 75%, about 6 MB
between them, but an existing test reads livestock frame sizes and both are being drawn on by others. The farmer's
sheet is 92% empty and has to stay a grid for the wardrobe. The reflections' picture is still mostly empty inside
its box.

## Lifecycle

`tests/e2e/stackacres-perf-lifecycle.spec.ts`, ten rounds of each kind, counts taken after a forced clean-up.

| Round | Heap per round | DOM nodes | Listeners | Pictures | Timers | Scene listeners |
|---|---|---|---|---|---|---|
| House and back | 100 KB | 0 | 0 | 0 | 0 | 0 |
| Town, grocery, town, home | 81 KB | 0 | 0 | 0 | 0 | 0 |
| Far Field, woods, road, workshop, home | 61 KB | 0 | 0 | 0 | 0 | 0 |
| Home screen and back | 220 KB (was 3,561) | 0 (was 155) | 1 (was 22) | 0 | 0 | 0 |

Moving between places was already clean: a place's objects are destroyed and rebuilt, pictures are released when
the farmer is far from a place's door, and no listeners or timers pile up. The 60 to 100 KB a round that remains
did not show a pattern in ten rounds.

### One long session

`PERF_MINUTES=30`: 31.1 minutes, 43 laps. Each lap walks the Homestead, goes in and out of the house, to town and
into the grocery, out to the Far Field, the woods, Country Road and the workshop, and opens the farm menu; every
fourth lap leaves for the home screen and comes back. The same reading was taken every five minutes at the same
spot with the weather set.

| Minute | Heap | DOM nodes | Pictures | Objects | Timers | Standing: frames a second, update / render ms | One move |
|---|---|---|---|---|---|---|---|
| 0 | 34.5 MB | 406 | 55, 140 MB | 1,880 | 1 | 39.9, 0.4 / 0.7 | 157 ms |
| 6 | 37.4 MB | 407 | 55, 140 MB | 1,884 | 1 | 40.3, 0.4 / 0.7 | 179 ms |
| 11 | 38.9 MB | 405 | 55, 140 MB | 1,887 | 1 | 56.3, 0.3 / 0.4 (night) | 167 ms |
| 16 | 39.7 MB | 413 | 55, 140 MB | 1,884 | 1 | 39.4, 0.4 / 0.6 | 173 ms |
| 21 | 39.5 MB | 413 | 55, 140 MB | 1,884 | 1 | 40.7, 0.4 / 0.6 | 180 ms |
| 26 | 40.0 MB | 399 | 55, 140 MB | 1,887 | 1 | 56.9, 0.3 / 0.4 (night) | 168 ms |
| 31 | 40.9 MB | 413 | 55, 140 MB | 1,888 | 1 | 40.7, 0.4 / 0.6 | 161 ms |

- **It does not slow down.** Frame times and the time to move between places are the same at the end as at the
  start. The two faster readings fell at night in the game, when sunlight is off.
- **Pictures, objects, timers, canvases and scene listeners do not grow.**
- **The heap crept up 6.4 MB**, quickly at first and about 0.15 MB a minute by the end. Traced afterwards (finding
  8): most of it is the debugger's record of network requests, which a player's browser does not keep, and the rest
  the shader handles now let go.
- No console errors and no failed requests in 31 minutes. API calls ran at two to four a minute, counting the
  ones each return from the home screen makes.

This session ran on the fixed code only. It was not played on the old code, where the ten trips to the home
screen alone would have left about 35 MB and ten WebGL contexts behind.

## React and the map

The farm screen is one component of about 3,200 lines and every state change re-runs all of it. While walking, the
state that changed was the square ahead, set by the map on every new square. The screen makes two things of it: the
Use key's plan (`resolveSmartAction`), and whether there is a square at all. Most steps change neither.

**Change.** `components/arcade/stackacres/square-ahead.ts` holds the square outside React's state. The screen reads
its plan with `useSyncExternalStore` and renders again only when the plan differs. The plan is still worked out
afresh from the current square on every render, whatever caused it, so the key cannot show a plan for an old
square or an old farm.

**Result.** Walking the Homestead, three alternating runs each side, dev build:

| | Before | After |
|---|---|---|
| Farm screen renders a second | 5.2 to 5.7 | 1.2 to 1.8 |
| Squares walked a second | 4.7 to 4.8 | 4.7 |
| Main thread busy, ms a second | 146 (144 to 148) | 99 (99 to 102) |
| Long tasks in nine seconds | 1, 1, 2 | 2, 1, 1 |

React is several times slower in dev than in production, so the milliseconds saved for a player are fewer; the
renders saved are the same.

The first version made long tasks worse, 1 to 4 before and 11 to 16 after: a change seen through
`useSyncExternalStore` renders at once, which put the render inside the map's own frame. The screen is now told
after the frame.

**Checked.** Unit tests in `lib/stackacres/square-ahead.test.ts`, and the browser specs for the Use key, the
toolbelt, the corner markers, instant watering, desktop controls and fishing.

## Network

A new farm, from opening the page to the map answering: about 3.7 seconds here in the dev build, through the
save picker.

| Kind | Requests | On the wire |
|---|---|---|
| Pictures | 54 | 2.6 MB |
| Sound effects, and the music as it streams | 49 | 0.6 MB and up |
| Area and sheet `.json` | 35 | 0.1 MB (1.2 MB unpacked) |
| API | 8 | 18 KB |

- **API calls on entry:** `/api/profile` twice, the save slots, selecting a slot, the farm, the fishing book, the
  wardrobe and one action. `/api/profile` is the only one asked twice.
- **Standing still: none.** Walking: none. One during a ten-second stand in town, the playtime beat.
- **Nothing is fetched twice** apart from `/api/profile`.
- All fifteen area descriptions load at boot, 1.2 MB unpacked, the city's and the Far Field's 165 KB each.
- The hunting quarry sheet (129 KB, 3.3 MB unpacked) and the fishing sounds load with the farm, before either is
  used. Small next to the ground picture, so left.

**The larger cost was on a return visit.** Files under `public/` are served to be checked with the server every
time; the live site answers `cache-control: public, max-age=0, must-revalidate`. A returning player's browser asked
about each of the map's pictures and descriptions again and was told each was unchanged.

The map now asks for each of its files as `file?v=<a hash of the file>`, and the server marks an answer to a
request carrying `v` as safe to keep for a year (`lib/stackacres-td/art-version.ts`, `next.config.ts`). The hashes
are taken at build time from the files being deployed. The address changes exactly when the file does, so a kept
copy cannot be stale and a picture always matches the `.json` beside it. The path is unchanged, so a file with no
hash, or a server that ignored the rule, behaves exactly as before. It is on in production builds only.

- **Measured in the dev build with it switched on** (`STACKACRES_ART_VERSIONS=1`): on a second visit 72 of the
  map's 85 art files needed no request at all, where before every one was re-checked.
- **Checked on a local production build:** a hashed request answers `max-age=31536000, immutable`; the same file
  asked for plainly, the audio and the pages answer as they did.
- **Not checked on Vercel.** After the first deploy, run
  `curl -sI 'https://www.stackchips.app/stackacres-td/common/sprites.png?v=x' | grep -i cache-control`. It should
  say `immutable`. If it says `max-age=0` the rule is not being applied there and nothing is worse than before.
- **Not covered:** the thirteen art files loaded outside the map's own loader (wardrobe layers, portraits, the hunt
  and fishing scenes) and the sounds. They are still re-checked.
- It adds a list of 633 short hashes to the map's script, 6.7 KB compressed.

## The server

Not a bottleneck on any evidence available here.

- `lib/server/stackacres-read-budget.test.ts` passes: a farm view is still one batch call plus the separate reads
  it guards.
- The in-memory store answers the farm in 140 to 180 ms in the dev build, most of it the dev server.
- The earlier live measurement (`pg_stat_statements`, 29 December) found the whole-farm read at about 5 ms. Nothing
  in this work touched a query, a route or a store, so it was not repeated. A memory-mode test says nothing about
  database time.

## Effects, for whoever owns how it looks

On this machine the frame rate is the rasteriser's, so these are relative and about fill, not about a phone.

| Effect | What was seen |
|---|---|
| Sunlight on crowns, sun rays, cloud shade | Standing on the Homestead drew 39 frames a second by day and 52 at night, when all three are off. The dearest effect to draw here |
| Rain | 34 frames a second against 42 dry, and double the main-thread work |
| Water film | One shader over the whole map. Every pixel on screen runs at least its mask test |
| Daylight tint | One full-screen multiply. Cheap |
| Window and lamp glows | Five on the Homestead. Not measurable |

## Not verified on a real device

None of this has been seen on a phone. In order of what matters:

1. **Does the city still fit in memory on an older phone?** It holds about 170 MB of pictures where it held 484.
   Whether 484 was already crashing tabs is unknown. Open town on the oldest iPhone and Android to hand and walk
   its length.
2. **Frame rate on the Homestead by day, in rain, and walking**, at the phone's real pixel density. The canvas
   is the screen at up to three pixels per CSS pixel: 2,796 by 1,290 on a large phone, 3.6 million pixels a frame.
   One run at that density here (`PERF_DPR=3`) drew five frames a second in software on both sides, which says
   nothing about a phone; the main-thread render time fell the same way, 2.2 ms to 0.9 ms.
3. **Leaving for the home screen and returning five times.** It used to leave a game and a graphics context
   behind each time, and browsers allow only so many live contexts before they drop the oldest.
4. **A thirty-minute session**: does it warm, slow or reload the tab.
5. **Backgrounding and returning** after a minute and after ten.
6. **The walk itself.** Does the farmer hitch as each new square comes up? That would be the React re-render, now rarer, and
   only a real phone on the production build can say.

For each: device, OS, browser or installed app, and whether it was smooth, hitched or failed.

## Recommendations, in order

1. **Confirm the art cache on Vercel, then extend it.** The map's own files are now asked for by hash and kept
   (see Network). Check the header on the live site after the first deploy. Then do the same for the sounds and
   for the art loaded outside the map's loader, through `versionedArt`. Never give a long cache to an address
   that does not change with the file: a stale picture beside its fresh `.json` draws garbage.
2. **Pack the livestock and hunt sheets**, about 6 MB between them, once their art has settled. Livestock needs
   `body-room.test.ts` to read the cell size from `sourceSize` instead of the frame.
3. **Stop the one-second clock re-running the whole farm screen.** What needs it is a few countdowns and the
   energy figure; they could read the clock themselves, as `use-server-now.ts` does for sheets.
4. **Reflections are drawn in the wrong place.** The shader reads the reflections' picture from the far end of the
   mask, so each reflection appears mirrored across the middle of the map instead of under the thing reflected.
   That is how it has always been and this work kept it exactly. One line in `water-film.ts` fixes it; it changes
   what every lake shows, so it is for whoever owns the look.
5. **Load a place's description when the place loads**, not all fifteen at boot.
6. **Remove Phaser's leftover visibility listener** if round trips to the home screen become common.

## For the other agents

- **Art and effects.** Sunlight is the dearest effect to draw; rain is next. Run `trim_characters.py` after
  `characters.py` or a test fails. Reflections are in the wrong place (recommendation 4). New still scenery is
  culled for free if it goes through `propImages`; anything that travels must not be added to the grid.
- **Mobile controls.** Nothing here changes input. The gate pointers behave the same; they now stop their
  animation when removed. The Use key's plan reaches the screen just after the map's frame, as it did before.
- **Professions.** The fishing and hunting scenes were not measured. The hunt's quarry sheet and the fishing
  sounds load with the farm.
- **Saves and QA.** No route, store, action or query was touched. The read-budget test passes unchanged.
- **Integration.** Every open pull request merged cleanly against this branch when it was pushed. `lightCanopy`
  lost its sixth argument and now returns the image it makes; `GatePointers` and `WaterFilm` kept their shapes.
  The budgets worth holding: Homestead objects handed over under 400 by day, character sheets under 40 MB, one
  game alive after leaving.
