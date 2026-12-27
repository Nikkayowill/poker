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
| 1 | Check the opening movie on a fresh farm, or add `?intro=1` to replay it. Try Skip, Escape, the farm mute and Play intro when the browser blocks sound. An existing save should skip the movie. Then carry on into the farm | | Full run into gameplay and real phones not tested |
| 2 | On a fresh farm, follow the first-day check above. Find the Feed Grinder, make Flour and bake Bread. Record the first step that needs help and the Gold spent on equipment. Watch carrot income, bread sales and house rent, which changed in #953 | | Not done |
| 3 | Build a coop, add four fence sections against it and buy a hen outright. Feed it, reopen the farm the next day and check progress, Straw and Gold | | Not done |
| 4 | Check bush movement and restaurant service by hand. Their browser checks timed out in the [26 December review](stackacres-sprint-review-2026-12-26.md) | | Not done |
| 5 | Check the farm on a real iPhone and Android, portrait and landscape, including Add to Home Screen. Do this before ads | | Not done |
| 6 | Check that the live rate limit actually stops repeated requests. Both Upstash variables are reported set in Vercel | | Not done |
| 7 | Run the StackAcres checks in [the launch checklist](launch-checklist.md#stackacres) on the live site before opening invitations | | Not recorded as done |

Keep invitations and public release separate from the playtest.

## Before an app store release

Not needed for the web launch. Check landscape, background and resume on a physical device. Native purchases stay hidden. See [native release checks](native-app-launch-readiness.md).

## Proposed art edits, not scheduled

1. Give Ray’s starter pouch a distinct knot and orange carrot stitching on `icons/seed-carrot-{16,24,32}.png`. Keep a clear leaf silhouette at 16 px.
2. Carry the barn’s light trim and porch shadows into `areas/homestead/props.png`. Preserve the atlas rectangles and collision footprints.
3. Give Ray’s welcome portrait in `portraits/ray-happy.png` a warm edge light matching the sunrise, with the same treatment on the corresponding sheet frame.
4. Reuse the amber leaf on `ui/title.png` as a small visual cue before the opening. Check the contrast at phone size.

All art paths above are relative to `public/stackacres-td/`. These are proposed edits.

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
- Allowed exceptions to the no new gameplay rule: [regional agriculture](regional-agriculture.md) (#942) and [kitchens](stackacres-kitchen-expansion.md) (#945, #949, #951).

## Background

- [Sprint review, 26 December](stackacres-sprint-review-2026-12-26.md)
- [Launch audit, 24 December](stackacres-launch-audit-2026-12-24.md)
- [Phase 1 research](stackacres-phase-1-research.md)

The audit and research describe the code before #928.
