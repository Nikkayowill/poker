# StackAcres overnight Codex merge handoff

## Integration closeout

This table supersedes the initial merge recommendations below. The overnight branches remain on GitHub for reference. The accepted changes and review fixes were merged into main through `a492f09e`.

[PR #1077](https://github.com/Nikkayowill/poker/pull/1077) closes the final review items: slow hunt feedback, sowing order during page teardown, controller checkbox focus, next-step tag inputs and rainy visits. The small-phone tag and rotating paired conversations were already fixed. The old young-animal priority patch targeted a cue the current journal does not emit.

| Overnight branch | Resolution |
|---|---|
| Purchase retries | [#1072](https://github.com/Nikkayowill/poker/pull/1072) ports quantity-specific retry keys and receipt handling. |
| Seed accounting | [#1072](https://github.com/Nikkayowill/poker/pull/1072) ports the memory-mode fix and retains the existing SQL capacity guard. |
| Herd payments | [#1073](https://github.com/Nikkayowill/poker/pull/1073) ports payment and birth serialization. A definite failure releases the payment claim. |
| Shoreline fishing | [#1074](https://github.com/Nikkayowill/poker/pull/1074) carries both dock-free casting and the daily record, with current controls and catch feedback. |
| Friendship | [#1076](https://github.com/Nikkayowill/poker/pull/1076) carries gift and story recovery. Production recorded migration `20261231004036`. |
| Controls | [#1069](https://github.com/Nikkayowill/poker/pull/1069) supplies the current controls. [#1075](https://github.com/Nikkayowill/poker/pull/1075) adds the core-key assignment guard, focused-button behavior and zoom retention. The older settings implementation is retired. |
| Onboarding | [#1067](https://github.com/Nikkayowill/poker/pull/1067) supplies the current early-game path. [#1075](https://github.com/Nikkayowill/poker/pull/1075) carries the live wheat hints and busy grinder cue. The older first-days rewrite is retired. |
| Lighting and audio | [#1064](https://github.com/Nikkayowill/poker/pull/1064) supplies the current renderer and seasonal weather. [#1075](https://github.com/Nikkayowill/poker/pull/1075) fixes cue scheduling after unmute. The older pane and scene implementation is retired. |
| Map lighting | [#1075](https://github.com/Nikkayowill/poker/pull/1075) carries the map export corrections and tests. |
| First-loaf coverage | [#1075](https://github.com/Nikkayowill/poker/pull/1075) carries the first-loaf journey and concurrent grinder regression. |
| Performance sampling | [#1075](https://github.com/Nikkayowill/poker/pull/1075) adds per-sample weather and movement checks to the current sampler. Its previous standalone sampler is retired. |

## Final verification

- Main at `a492f09e` passed GitHub CI and CodeQL. Vercel marked the production deployment ready, and the public farm entry and health endpoint returned HTTP 200. Signed-in play on a physical phone is still unchecked.
- The full Chromium run at that exact commit finished with 206 passed, four failed, and six opt-in cases skipped. The integration tests for fishing, friendship, and the remaining review fixes passed.
- The joystick straight-line assertion, a Homestead tree click, and hunt shot timing also fail on the pre-integration baseline `80273d5f`. The Far Field bridge and woodcutting case failed once and passed twice on the final tree. These results stay open with the original assertions intact.
- The disposable PostgreSQL checks applied 304 migrations in order and passed all 112 tests. Production recorded the friendship migration as `20261231004036`. Its stale-day guard and execution permissions were verified.
- All local worktrees were clean. Older integration and archive refs remain local, including the original friendship commits with dialogue excerpts. The reviewed friendship patch without those excerpts is merged.

## Original review

Baseline review on December 30 used main at `786e30c0`, controls integration PR #1069 at `0170c48e`, townspeople PR #1053 at `7ae84bb9`, and economy PR #1054 at `192f9fdb`. Since then, #1069 has landed on main at `33fcc7e2`. Refresh the integration base before applying patches. Fetch the branches listed below from origin. Give each patch its own review against the exact revision it will land on.

| GitHub branch and tip | What it adds | Integration decision |
|---|---|---|
| codex/astra-night-retry at 48d40cf5 | Gives each unresolved purchase quantity a stable key, removes duplicate optimistic previews, and issues receipts after confirmation. | Highest priority. Both targeted Playwright regressions failed on current main. Port the change across the newer action queue and optimistic state. Keep the UI's shared Buy lock and preserve separate keys for unsettled requests. |
| codex/astra-night-sowing at c1cb8802 | Serializes in-memory sowing by farm, reserves one seed per crop, and refunds when planting is refused. | Port the memory fix. The last-seed race reproduced on main. Keep main's greenhouse-full result and existing SQL guard in 20261230123311. The old greenhouse test expected a thrown error. Assert one successful sow, one greenhouse-full outcome, six crops, one remaining seed and one revision increment. The existing state assertions already passed on main. |
| codex/acres-fishing-integration at ead4a937 | Dock-free casting in Homestead, City and Far Field, plus a daily target and notebook best. All four worker contributions are already included. | Separate feature PR once the controls base is settled. Preserve current dock handling and inputs, town-order notes, legendary release feedback and server settlement. Simulated merges on main and #1069 both conflict in scene.ts, stackacres-catch-card.tsx and stackacres-farm.tsx. |
| codex/astra-night-herd at d077fe83 | Preserves unknown payment outcomes, prevents competing sire/fair debits, and tightens birth cap and coat records in memory. | Review separately with payment tests. Main still has ambiguous fair payment readback. Keep newer transaction recovery and verify committed-but-lost responses, true failures, concurrent entry and expiry/reconciliation on disposable Postgres. |
| codex/astra-night-keys at 3d8b4971 | Protects custom binds, respects focused controls, and keeps wheel zoom through resize. | Test on the #1069 integration. It already reserves saved keys before filling defaults and preserves explicitly unassigned keys. Retain that logic. Bring over only failing focus and resize regressions and any fixes they require. |
| codex/astra-night-stories at 95f0de2a | Recovers refused dialogue, handles late gift retries across midnight, and avoids stale chapters and stray dialogue responses. | Fold into #1053 after it is rebased, using its expanded story model. Compare the RPC, ID handling, and later talk-memory migration. Assess the companion 20261230051954 SQL as a new migration only if current SQL still needs the changes. Test across UTC midnight and across two farm slots. |
| codex/astra-night-guide at c87861cf | Leads players to their next goal using live Wheat, Workshop and machine state. | Current onboarding has moved on. Reuse the scenarios for planting, stored Workshop, missed mornings and busy/finished machines. Port gaps that still reproduce. |
| codex/astra-night-lights at 54a1ed71 | Prevents queued rain cues bursting on unmute and adds pane and transition coverage. | Keep modern seasonal weather and renderer. Test the unmute timer there and port that narrow fix if it reproduces. |
| codex/astra-night-maps at 9bb8bcbc | Fixes orphan lamp glows and misplaced mill window glows, with exporter tests. | Small separate polish patch. Check the current city export and window renderer together. Apply generator, shipped map and matching tests together. |
| codex/astra-night-mill at 352664d0 | Browser test for planting, harvesting, milling and baking the first loaf, then reopening the farm. | Keep as test coverage after updating old prices, prompts and fixtures against the merged onboarding. |
| codex/astra-night-perf at 4fec1bec | Makes perf samples comparable by checking movement and locking or recording weather. | Keep useful measurement checks in the new probe. Player performance optimizations already came through #1063 and #1064. |

## Evidence on current main

Two purchase tests from last night both failed in Chromium with local memory storage. In one, a confirmed server purchase with a lost reply got a new key after the intervening refusal, and the retry executed a second buy. In the other, leaving the farm sent neither unresolved purchase on drain. In the sowing suite, two competing beds with one available seed both returned sown. The copied greenhouse test also failed because the current full outcome is returned instead of thrown. Its crop count, remaining seed and revision checks passed.

The purchase cases are in the overnight `stackacres-save-drain.spec.ts` and the seed case is in `stackacres-atomic-sow.test.ts`. Run them against the updated integration branch before porting their fixes. The original fishing suite passed 240 unit checks and seven Chromium tests on the overnight integration branch. Run those again after integration, including shoreline taps, keyboard controls, rod and net, recast, daily records, town-order feedback and legendary release. The review used local fixtures.

The published friendship branch preserves the two local fixes. Its browser test reads dialogue fixtures from the game data at runtime.

## Merge order

1. Finish #1054, then #1053.
2. Port purchase retries and seed accounting as two small PRs.
3. Review herd payment and friendship fixes separately. Run payment and relevant migration tests on a disposable PostgreSQL database.
4. Bring dock-free fishing and daily targets in as a dedicated PR against main with #1069 included.
