# StackAcres launch sprints

The one list of launch work. Claude and Codex both read it before starting and update it in the same pull request as the work.

**Rule until launch:** no new gameplay. Only core loop integrity.

## Before starting

1. Run `git fetch`, `gh pr list` and `git branch -a`. Check the item is not already built.
2. Branch off `origin/main`. Write the branch name next to the item.
3. When it works, commit, push and open a pull request. Work left only in a folder counts as not done.

## Done

| Work | Where |
|---|---|
| Animated pixel art prep tools, oven and stove with kitchen sound effects, individual artwork for all 12 dishes, and clearer plating cues in the kitchen mini-games | `art/kitchen-hd945` |
| Desktop controls: mouse hover and click, number keys, any-key binding, a bag belt along the bottom, and no on-screen pad or Use button for a mouse | `feat/stackacres-desktop-controls` |
| StackAcres starts free for everyone. Admin console → StackAcres access switches between free launch and purchase or grant. Apply 20261226045555 before deploying. Saved farms and grants persist. | `ui/mobile-core-three` |
| One LimeZu farm menu with instant side tabs, item lookup, a farm overview and optional milestones in any order on phone and desktop, plus compact energy percentage | `fix/acres-menu` |
| Enlarged the three featured phone lobby cards and used the lakeside scene for StackAcres. Kept the ownership badge and purchase link. | `ui/game-gloss` |
| Save generations, so requests and deletes hit the right farm | PR #928 |
| One save target per tab, cache cleanup, Visitor Mode removed | PR #928 |
| Direct sales are recorded so a failed payment can be finished | PR #928 |
| Till, upkeep and cat ledger keys after farm 1 is deleted | PR #928 |
| Old browser tests repaired, hired hand fixes | PR #928 |
| Save lockdown applied to production | `20261225132439` |
| Homestead facelift, open lawns for player layouts, and dock alignment | `feat/stackacres-homestead-facelift` |
| Tills, animal sales, vat, cellar and contract payouts are recorded so a failed payment can be finished | PR #932, `20261225162731` applied |
| Sprint 1E: the specs share their setup steps from `tests/e2e/farm.ts`, and the 8 browser failures are fixed | `chore/stackacres-sprint-1e-1g` |
| Sprint 1F: unused code and stale comments removed | `chore/stackacres-sprint-1e-1g` |
| A second cat can no longer be charged, and the barn sheet no longer scrolls sideways | `chore/stackacres-sprint-1e-1g` |
| Sprint 1G: unit tests, database tests, build and the StackAcres browser run. 5 browser tests failed in the full run and passed when run alone | `chore/stackacres-sprint-1e-1g` |
| Reset refuses unpaid receipts under the save lock; recovery drains backlogs over 500, including zero-net and failed second-page payments | PR #950, `codex/acres-review-dec26` |
| Sleep and voluntary exit confirm sow/tool queues; background/resume retries uncertain requests with their original keys; duplicate cleanup removed | PR #950, `codex/acres-review-dec26` |
| First growing and trading day verified on desktop and emulated touch with ordinary funds. Future walkthroughs are manual | PR #950, `codex/acres-review-dec26` |
| Eligible contract and Farm Board fixtures replace random acceptance skips; fixture guards reject production and real databases | PR #950, `codex/acres-review-dec26` |

## Verification for StackAcres

- Keep routine local verification under five minutes. Run unit tests for the changed behavior. Use `pnpm test:acres` for saves, retries, access and payments. Cover deterministic rules in Vitest.
- Kayo checks gameplay and layout manually. For a first-day check on desktop or phone, create a farmer, open the starter pouch, plant, water, sleep, harvest, sell, buy seeds and reopen the save. Check the crops, inventory and Gold.
- For serious risks, use the relevant extra checks. `pnpm test:acres:integrity` exercises save interruptions, permissions and duplicate transactions with the in-memory server. It stops at the first failure or five minutes. Investigate the specific failure. For schema or payment changes, also verify the affected SQL cases on disposable Postgres.
- Other StackAcres browser specs are opt-in diagnostics. Run a specific one only when requested, for example `STACKACRES_BROWSER=1 pnpm exec playwright test stackacres-city.spec.ts`. A full browser run is no longer a sprint or PR requirement.

## Sprint 1 closeout

[PR #950](https://github.com/Nikkayowill/poker/pull/950) covers the remaining save and payment fixes. See the [26 December review](stackacres-sprint-review-2026-12-26.md) for evidence and limitations. Production has the reset guard `20261226180858`. Both receipt checks and service-only execution were verified. The two December 20 account migrations from #916 match the production ledger and are included for fresh installs. Do not reapply them.

## Sprint 2 · Invite playtest preparation

Branch `codex/acres-launch-next`. Keep prices and rewards unchanged while checking whether players can find the next step.

- [x] Explain the first loaf in the Wheat guide. Show fence placement at the coop and livestock shelf. Correct the Straw guide to match the charge per outright hen.
- [ ] On a fresh farm, follow the first-day checklist above. Find the Feed Grinder, make Flour and bake Bread. Record the first step requiring help and Gold spent on equipment.
- [ ] Build a coop, add four adjacent fence sections and buy a hen outright. Feed it, reopen the farm the following day and check progress, Straw and Gold.
- [ ] Review crop returns, bread costs and offline rent before changing the economy. Keep invitations and public release separate from this preparation.

## Native release preparation · #916

Native background events use the same save queue as web visibility changes. Native purchases stay hidden. Verify landscape, background and resume on a physical device before store submission. The Android emulator preview runs on manual dispatch. See [native release checks](native-app-launch-readiness.md).

## Kitchen and business expansion

Requested gameplay exception to the launch freeze.

| Work | Branch |
|---|---|
| [Kitchen and business expansion](stackacres-kitchen-expansion.md). Paid shifts, walk-in bakery, shared cooking and table service, home practice, farm supplies, crew hiring and business overview. Migration 20261226081000 is live. | `codex/acres-kitchen-service` |
| [New restaurant and bakery rooms](stackacres-kitchen-expansion.md#the-rooms). Bigger floor, each venue its own look, more furniture and decor, and more guests for more seats. No migration. | `feat/stackacres-kitchen-rooms` |

## Waiting on Kayo

- The economy questions in the launch audit (carrots, bread cost, hen requirements, house rent).

## Background

- [Launch audit, 24 December](stackacres-launch-audit-2026-12-24.md)
- [Phase 1 research](stackacres-phase-1-research.md)

Both describe the code before #928.

## Regional agriculture and economy · feat/acres-regional

Requested gameplay exception to launch freeze. See [audit and verification](regional-agriculture.md).

- [x] 0 Audit and transient weather notice
- [x] 1 Regional planting calendar
- [x] 2 Forecast, water and stress
- [x] 3 NPC procurement
- [x] 4 Demand and harvest planning
- [x] 5 Owner procurement
