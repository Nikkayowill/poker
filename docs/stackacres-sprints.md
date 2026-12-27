# StackAcres launch sprints

The one list of launch work. Claude and Codex both read it before starting and update it in the same pull request as the work.

**Rule until launch:** no new gameplay. Only core loop integrity.

## Before starting

1. Run `git fetch`, `gh pr list` and `git branch -a`. Check the item is not already built.
2. Branch off `origin/main`. Write the branch name next to the item.
3. When it works, commit, push and open a pull request. Work left only in a folder counts as not done.

## Where it stands, 27 December

- Checked against `origin/main` at `d63e79bc` (through #954). That commit is live on stackchips.app, `/api/health` is ok and CI passed.
- Every migration on main is applied to production, through `20261226180858`. That includes the two December 20 account migrations from #916. Do not reapply them.
- CI runs types, lint, unit tests and a build. It skips the browser and database tests.

## Verification for StackAcres

- Keep routine local verification under five minutes. Run unit tests for the changed behavior. Use `pnpm test:acres` for saves, retries, access and payments. Cover deterministic rules in Vitest.
- Kayo checks gameplay and layout manually. For a first-day check on desktop or phone, create a farmer, open the starter pouch, plant, water, sleep, harvest, sell, buy seeds and reopen the save. Check the crops, inventory and Gold.
- For serious risks, use the relevant extra checks. `pnpm test:acres:integrity` exercises save interruptions, permissions and duplicate transactions with the in-memory server. It stops at the first failure or five minutes. Investigate the specific failure. For schema or payment changes, also verify the affected SQL cases on disposable Postgres.
- Other StackAcres browser specs are opt-in diagnostics. Run a specific one only when requested, for example `STACKACRES_BROWSER=1 pnpm exec playwright test stackacres-city.spec.ts`. A full browser run is no longer a sprint or PR requirement.

## To do, in order

| # | Work | Branch | State |
|---|---|---|---|
| 1 | Check the opening movie on a fresh farm, or add `?intro=1` to replay it. Try Restart, Skip, Escape, the farm mute and Play intro when the browser blocks sound. An existing save should skip the movie, even if the pouch is unclaimed. Then carry on into the farm | | Full run into gameplay and real phones not tested |
| 2 | On a fresh farm, follow the first-day check above. Find the Feed Grinder, make Flour and bake Bread. Record the first step that needs help and the Gold spent on equipment. Watch carrot income, bread sales and house rent, which changed in #953 | | Rules pass on a local server: 700 Gold on equipment, bread on farm day 6. See the [playtest](stackacres-playtest-2026-12-27.md). Still to do: one run by hand to see whether a player finds the Feed Grinder |
| 3 | Build a coop, add four fence sections against it and buy a hen outright. Feed it, reopen the farm the next day and check progress, Straw and Gold | #958, #959, #960 | Done on a local server. It turned up fence, feed and placement bugs, fixed in these pull requests and waiting for review |
| 4 | Check bush movement and restaurant service by hand. Their browser checks timed out in the [26 December review](stackacres-sprint-review-2026-12-26.md) | | Restaurant rules pass on a local server. Walking through bushes and a shift by hand are not done |
| 5 | Check the farm on a real iPhone and Android, portrait and landscape, including Add to Home Screen. Do this before ads | | Not done. Needs real phones. Include item 1 |
| 6 | Check that the live rate limit actually stops repeated requests. Both Upstash variables are reported set in Vercel | | Not done. Send 45 quick requests to `/api/stackacres/save-slots` on the live site. After 30 in a minute they should return 429 |
| 7 | Run the StackAcres checks in [the launch checklist](launch-checklist.md#stackacres) on the live site before opening invitations | | The rules pass on a local server, except two entries that no longer match the game. Not done on the live site |
| 8 | Fishing overhaul: apply `20261227164815_stackacres_fish_and_fish_log.sql` **before** its code goes live. Then play it by hand on a real phone: feel of the fight, sound, frame rate | `claude/kind-einstein-6zwdcj` | Built and unit tested. The migration ran on a throwaway Postgres only. Not on a real phone. See [fishing](stackacres-fishing.md) |
| 10 | One path for every farm purchase that costs Gold (`payForChange` in `stackacres-service.ts`), always on the Gold ledger. A failed purchase refunds once, a saved one is never refunded, and one cut off part way is refunded by the nightly sweep. The Market loan too | `claude/practical-heisenberg-gonjyg` | Built and unit tested. No migration |

Keep invitations and public release separate from the playtest.

## Livestock and hunting, asked for on 27 December

Kayo asked for big upgrades to both, so they are an exception to the no new gameplay rule. The first two change no database, price or yield, so either can go out before or after the playtest. Which one is Kayo's choice. #965 includes #964, so one preview plays both. Merge #964 first. What comes after them is in the [roadmap](stackacres-living-world-roadmap.md).

| Work | Branch | State |
|---|---|---|
| Animals that behave like animals, and rounding them up on foot. [Design](stackacres-livestock-design.md) | `feat/stackacres-living-herd` | Built, waiting for Kayo to play it |
| The hunt as a full mini game: trail, stalk, shot and score. [Design](stackacres-hunting-design.md) | `feat/stackacres-big-hunt` | Built, waiting for Kayo to play it |
| Names, life spans, breeding seasons and bloodlines. [Design](stackacres-bloodlines-design.md) | `feat/stackacres-bloodlines` | Built on top of the other two. **Has a migration that is not applied**, `20261227080000`. Kayo chose that old animals rest and pairing costs 40% of buying |

## Homecoming · art/acres-homecoming-sound

The playback check is to-do item 1.

- [x] Add the 59-second opening with an original score, coach sounds and footsteps. The saved farmer rides into the valley, steps off the coach, and meets Granddaddy Ray. The stop bell returns in the porch chimes. The soundtrack drives the camera and sprite animation. Each empty slot opens the farmer creator before the movie, even if the account already has a look. Appearance remains shared across slots.

### Picture and title passes

The scene renders at 640 × 360 with one palette and ordered dithering. The people are drawn after the grade in their farm colours, at 3 or 5 whole pixels per art pixel when the camera is still. The farmer turns side-on at the first gravel step and Ray faces them until both look up at the farm. The window melts into the road and the road into the porch. The camera makes one continuous move on the road (`arrivalCamera`). `drawArrivalPlate` produces text-free frames. `drawArrival` adds the matte, the StackAcres wordmark and the fades. Ray talks in the farm’s own speech box, placed over the canvas by `stackacres-intro.tsx`.

### Sound and picture checks

The audio clock selects one of 1,418 frames at 24 fps. The contact frames in `lib/stackacres/arrival-timing.ts` correspond to the impacts in `arrival.mp3`. At 48 kHz the sample offset is the frame number multiplied by 2,000. If the walk cycles or the edit change, check the contact frames against the boot poses and retime the sound with them.

- At 11.50 and 12.125 seconds the boots land on metal. At 12.75 and 13.375 seconds they land on gravel.
- The next walk starts with a gravel contact at 21.75 seconds. Ray joins at 22.5. Both are still before Ray speaks again. The last footfall starts at 25.25 seconds.
- Ray talks from 19.2 to 48 seconds. The theme’s 169-frame phrase from 30.76 seconds plays twice more under him, quieter, and everything after it moves by `TALK_SECONDS`.

## Before an app store release

Not needed for the web launch. Check landscape, background and resume on a physical device. Native purchases stay hidden. See [native release checks](native-app-launch-readiness.md).

## Open pull requests

| PR | What | Next step |
|---|---|---|
| #955 | The first version of this list | Close once this file merges. Everything in it is here |
| #958 | Hen feed, the Straw message and outright crop purchases | Review |
| #959 | Coop fence sections | Review. Merge before #960 |
| #960 | Nothing goes inside a Homestead building | Review after #959 |
| #961 | Seed pouch, shed trim and Ray's portrait | Look at the art, then merge |
| #956 | A longer opening with sound | Check playback on a real phone. It also edits this file |
| #957 | Restaurant manager | Check it against the no new gameplay rule. It also edits this file |
| `fix/city-waterfront` | Citywide movement, workshop and both docks | Check the rear lanes behind all 23 tall buildings and cross the east canal |

## Proposed art edits, not scheduled

- Reuse the amber leaf on `public/stackacres-td/ui/title.png` as a small visual cue before the opening, and check the contrast at phone size. Not started: that picture has no amber leaf in it, so this needs a new drawing or a different source.

The other three edits on this list (seed pouch, shed trim and Ray's portrait) are in #961.

## Social kitchen gate · feat/stackacres-restaurant-manager

- [x] Introduce Marlowe, the restaurant manager, when the player enters the kitchen.
- [x] Require manager check-in before taking a prep, cook or plate station, serving an order, or receiving automatic shift attendance.
- [ ] Manually play the manager conversation and cooking loop on desktop and phone; tune dialogue after the first video pass.

## Not in a pull request

- `feat/farm-journal`: uncommitted. Milestones shipped in #940 instead, so this looks replaced.
- `marketing/acres-beta-copy`: uncommitted Homestead yard changes and Facebook copy from 24 December. Not compared with the #929 facelift.

## Already on main, don't rebuild

- Saves and payments: each request hits the right farm, and failed sales and payouts can be finished (#928, #932, #937, #939).
- A reset waits for unpaid receipts, and queued farm actions finish before sleeping or leaving (#950).
- First growing and trading day checked on desktop and emulated touch (#950).
- Opening: each new farm starts with the farmer creator, then the bus arrival with Granddaddy Ray (#954).
- First morning: free access, home screen onboarding, Bread and Stew finish when the food is made (#927, #933, #936, #938).
- Guidance: the first loaf in the Wheat guide and fence placement at the coop (#952).
- Economy: carrot yield, bread per Flour, coop Straw and house rent. See [balance notes](stackacres-balance-2026-12-26.md) (#953).
- Controls and menu: mouse and keyboard, one farm menu, optional milestones, Settings (#940, #941, #943, #946).
- Native app preparation (#916, #920).
- Cleanup: shared browser test setup, unused code removed, no double charge for the cat (#947, #948).
- Repository cleanup: dead code, duplicate tests and comments removed, and materials or Gold returned when a save fails. Merge #956, #963, #964 and #965 first, because they edit the same files.
- Allowed exceptions to the no new gameplay rule: the [fishing overhaul](stackacres-fishing.md) (asked for by Kayo on 27 December), [regional agriculture](regional-agriculture.md) (#942) and [kitchens](stackacres-kitchen-expansion.md) (#945, #949, #951).

## Background

- [Sprint review, 26 December](stackacres-sprint-review-2026-12-26.md)
- [Launch audit, 24 December](stackacres-launch-audit-2026-12-24.md)
- [Phase 1 research](stackacres-phase-1-research.md)

The audit and research describe the code before #928.
