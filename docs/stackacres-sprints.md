# StackAcres launch sprints

The one list of launch work. Claude and Codex both read it before starting and update it in the same pull request as the work.

**Rule until launch:** no new gameplay. Only core loop integrity.

## Before starting

1. Run `git fetch`, `gh pr list` and `git branch -a`. Check the item is not already built.
2. Branch off `origin/main`. Write the branch name next to the item.
3. When it works, commit, push and open a pull request. Work left only in a folder counts as not done.

## Where it stands, 26 December

- Checked against `origin/main` at `b9db3dfd` (through #951). That commit is deployed on stackchips.app and `/api/health` is ok.
- Every migration on main is applied to production, through `20261226180858`.
- CI runs types, lint, unit tests and a build. It skips the browser and database tests.

## Verification for StackAcres

- Keep routine local verification under five minutes. Run unit tests for the changed behavior. Use `pnpm test:acres` for saves, retries, access and payments. Cover deterministic rules in Vitest.
- Kayo checks gameplay and layout manually. For a first-day check on desktop or phone, create a farmer, open the starter pouch, plant, water, sleep, harvest, sell, buy seeds and reopen the save. Check the crops, inventory and Gold.
- For serious risks, use the relevant extra checks. `pnpm test:acres:integrity` exercises save interruptions, permissions and duplicate transactions with the in-memory server. It stops at the first failure or five minutes. Investigate the specific failure. For schema or payment changes, also verify the affected SQL cases on disposable Postgres.
- Other StackAcres browser specs are opt-in diagnostics. Run a specific one only when requested, for example `STACKACRES_BROWSER=1 pnpm exec playwright test stackacres-city.spec.ts`. A full browser run is no longer a sprint or PR requirement.

## To do, in order

| # | Work | Branch | State |
|---|---|---|---|
| 1 | Set researched numbers for carrots, bread, the hen coop and house rent. See [balance notes](stackacres-balance-2026-12-26.md) | `feat/stackacres-balance-numbers` | In review |
| 2 | Check bush movement and restaurant service by hand. Their browser checks timed out in the [26 December review](stackacres-sprint-review-2026-12-26.md) | | Not done |
| 3 | Check the farm on a real iPhone and Android, portrait and landscape, including Add to Home Screen. Do this before ads | | Not done |
| 4 | Run the StackAcres checks in [the launch checklist](launch-checklist.md#stackacres) on the live site | | Not recorded as done |

## Open pull requests

| PR | What | Next step |
|---|---|---|
| #944 | Kitchen design doc, draft | Close. #945 already put the doc on main and this one conflicts |
| #916 | Native app release, draft | Not needed for the web launch. Far behind main with conflicts. Leave parked |

## Not in a pull request

- `feat/farm-journal`: uncommitted. Milestones shipped in #940 instead, so this looks replaced.
- `marketing/acres-beta-copy`: uncommitted Homestead yard changes and Facebook copy from 24 December. Not compared with the #929 facelift.

## Waiting on Kayo

- Confirm `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` are set in Vercel. Without them the rate limit only counts per server.

## Already on main, don't rebuild

- Saves and payments: each request hits the right farm, and failed sales and payouts can be finished (#928, #932, #937, #939).
- A reset waits for unpaid receipts, and queued farm actions finish before sleeping or leaving (#950).
- First growing and trading day checked on desktop and emulated touch (#950).
- First morning: free access, home screen onboarding, Bread and Stew finish when the food is made (#927, #933, #936, #938).
- Controls and menu: mouse and keyboard, one farm menu, optional milestones, Settings (#940, #941, #943, #946).
- Cleanup: shared browser test setup, unused code removed, no double charge for the cat (#947, #948).
- Allowed exceptions to the no new gameplay rule: [regional agriculture](regional-agriculture.md) (#942) and [kitchens](stackacres-kitchen-expansion.md) (#945, #949, #951).

## Background

- [Sprint review, 26 December](stackacres-sprint-review-2026-12-26.md)
- [Launch audit, 24 December](stackacres-launch-audit-2026-12-24.md)
- [Phase 1 research](stackacres-phase-1-research.md)

The audit and research describe the code before #928.
