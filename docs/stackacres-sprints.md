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

## To do, in order

| # | Work | Branch |
|---|---|---|
| 2 | Bread and Stew goals complete on construction, before any food is made | |
| 3 | Play a first session from a fresh farm with no help, on phone and desktop, then fix where it stops | |
| 4 | Run the full browser suite. Give the contract payout test a fixed order so it stops skipping | |

## Kitchen and business expansion

Requested gameplay exception to the launch freeze.

| Work | Branch |
|---|---|
| [Kitchen and business expansion](stackacres-kitchen-expansion.md). Paid shifts, walk-in bakery, shared cooking and table service, home practice, farm supplies, crew hiring and business overview. Apply migration 20261226081000 before deploying. | `codex/acres-kitchen-service` |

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
