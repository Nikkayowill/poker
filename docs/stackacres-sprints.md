# StackAcres launch sprints

The one list of launch work. Claude and Codex both read it before starting and update it in the same pull request as the work.

**Rule until launch:** no new gameplay. Only core loop integrity.

## Before starting

1. Run `git fetch`, `gh pr list` and `git branch -a`. Check the item is not already built.
2. Branch off `origin/main`. Write the branch name next to the item.
3. When it works, commit, push and open a pull request. Work left only in a folder counts as not done.

## Where it stands, 26 December

- Kitchen design draft #944 was superseded by #945. Playtest guidance #952 and native preparation #916 are merged.
- Every migration on main is applied to production, through `20261226180858`.
- CI runs types, lint, unit tests and a build. It skips the browser and database tests.

## Verification for StackAcres

- Keep routine local verification under five minutes. Run unit tests for the changed behavior. Use `pnpm test:acres` for saves, retries, access and payments. Cover deterministic rules in Vitest.
- Kayo checks gameplay and layout manually. For a first-day check on desktop or phone, create a farmer, open the starter pouch, plant, water, sleep, harvest, sell, buy seeds and reopen the save. Check the crops, inventory and Gold.
- For serious risks, use the relevant extra checks. `pnpm test:acres:integrity` exercises save interruptions, permissions and duplicate transactions with the in-memory server. It stops at the first failure or five minutes. Investigate the specific failure. For schema or payment changes, also verify the affected SQL cases on disposable Postgres.
- Other StackAcres browser specs are opt-in diagnostics. Run a specific one only when requested, for example `STACKACRES_BROWSER=1 pnpm exec playwright test stackacres-city.spec.ts`. A full browser run is no longer a sprint or PR requirement.

## Sprint 1 closeout

[PR #950](https://github.com/Nikkayowill/poker/pull/950) covers the remaining save and payment fixes. See the [26 December review](stackacres-sprint-review-2026-12-26.md) for evidence and limitations. Production has the reset guard `20261226180858`. Both receipt checks and service-only execution were verified. The two December 20 account migrations from #916 match the production ledger and are included for fresh installs. Do not reapply them.

## Sprint 2 · Invite playtest preparation

Branches `codex/acres-launch-next` and `feat/stackacres-balance-numbers`. See [balance notes](stackacres-balance-2026-12-26.md) for the four changes in #953.

- [x] Explain the first loaf in the Wheat guide. Show fence placement at the coop and livestock shelf. Correct the Straw guide to match the one-time charge at coop construction.
- [ ] On a fresh farm, follow the first-day checklist above. Find the Feed Grinder, make Flour and bake Bread. Record the first step requiring help and Gold spent on equipment.
- [ ] Build a coop, add four adjacent fence sections and buy a hen outright. Feed it, reopen the farm the following day and check progress, Straw and Gold.
- [x] Set base carrot yield to three, bake two loaves per Flour, charge 12 Straw per coop and limit accrued rent to 24 hours per home.

## Native release preparation · #916

Native background events use the same save queue as web visibility changes. Native purchases stay hidden. Verify landscape, background and resume on a physical device before store submission. The Android emulator preview runs on manual dispatch. See [native release checks](native-app-launch-readiness.md).

### Manual playtest

- Check bush movement and restaurant service. The earlier browser checks timed out.
- Check iPhone and Android in portrait and landscape, including Add to Home Screen, before ads.
- Use the [launch checklist](launch-checklist.md#stackacres) on the live site before opening invitations.

## Production configuration

- Vercel lists both `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` for production. This confirms configuration only. The live rate limiter still needs a functional check.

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
