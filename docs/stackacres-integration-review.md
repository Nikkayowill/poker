# StackAcres integration review, 30 December 2026

## Verdict

**Ready for selected independent pull requests only.** 1057 and 1063 can merge now. Five others have a fix ready as a
patch. The [release plan](stackacres-release-plan.md) has the order, and the
[game director review](stackacres-game-director-review.md) covers the player experience.

This review merged, deployed and applied nothing, and changed no other agent's branch.

**Fourth pass, 30 December.** Nothing has merged since the third. The authors had not taken patches 2 to 10, and most
branches had new commits, which were reviewed by reading the code. The branches are still being pushed.

## What was reviewed

| | |
|---|---|
| `main` | `60a1492e` |
| Production database | ended at `20261230123311` at the last check; the three migrations below are not applied |

| Colour | PR | Reviewed head | Decision | Needs |
|---|---|---|---|---|
| GREEN | 1057 night windows, rain, lamps | `9dcdd177` | READY_TO_MERGE | listen to the rain and splash |
| GREEN | 1063 draw less, hold less, stop the leak | `4a1a3ec3` | READY_TO_MERGE | |
| YELLOW | 1060 slow saves and payouts | `6d50515d` | CHANGES_REQUIRED | patch 9; migration first (F25) |
| YELLOW | 1054 economy model and money text | `bd8f2a3f` | READY_AFTER_DEPENDENCY | migration first; F12, F21 |
| YELLOW | 1065 pens, seed timing, Farm menu beds | `1652459d` | CHANGES_REQUIRED | patch 10; freeze OK |
| YELLOW | 1056 first thirty minutes, Stew Pot | `8c18ff2a` | CHANGES_REQUIRED | patches 2, 8; F22 |
| YELLOW | 1061 profession feedback, cooking taste | `5a759fe5` | HOLD_FOR_OWNER_DECISION | patch 4; F13 |
| YELLOW | 1058 phone, desktop and controller | `8e44d00e` | CHANGES_REQUIRED | patches 6, 3; F23; owner decision |
| RED | 1053 townspeople who know you | `e90106f5` | CHANGES_REQUIRED | patches 7, 11; F2, F7, F9, F14 |

**Pushed after this review:** 1053 (`5cfd0f07`), 1057 (`38791ddf`), 1058 (`64e0d8a9`), 1060 (`72bd2b40`), 1061
(`4644eb7c`), 1065 (`d794c50b`). Patches 4, 7, 9, 10 and 11 still apply to them. Patches 3 and 6 no longer apply to 1058
and need rebasing once it settles; its new commits do not touch the controller faults' code paths as far as a search shows.

1062 (password reset links) is not StackAcres and was not reviewed. It needs the Supabase email template changed **after**
its deploy, as its description says.

## Findings

Each correction belongs to the author of the pull request named, unless it says otherwise.

| ID | Sev | PR | Problem | Evidence and reproduction | Correction | Status |
|---|---|---|---|---|---|---|
| F1 | P1 | 1056 | At 568×320 the next-step tag pushes the farm menu button off the screen, so the menu cannot be opened. Expected: every HUD key on screen | `stackacres-mobile.spec.ts`, mobile matrix; fails on 1056 alone | patch 2 | Reproduced; fix verified on an earlier head; not touched by 1056's later commits |
| F2 | P1 | 1053 | A content question for the owner, raised privately | Read in the branch | Owner | Open |
| F3 | P2 | 1055 | A refused automatic Feed Silo run was retried every second | 91 requests in 25 s before the fix | patch 1 | **Fixed and merged** |
| F4 | P2 | 1060 + 1061 | A hunt shot that is slow to save says "Nothing was brought home" and the card forgets it, though it may be saved. Only happens with both merged | Answer `take-shot` with `stillSaving` | patch 4 | Confirmed in code |
| F5 | P2 | 1061 | "Sent again when you reconnect" is not true: reconnecting only re-reads the farm. It is sent on sleep, leave or returning to the tab | `use-farm-refresh.ts`, `onOnline` | patch 4 | Confirmed in code |
| F6 | P2 | 1056 + 1058 | A second thumb cannot press the next-step tag while the first holds the stick. After a mouse click the tag keeps the keyboard, so Space reopens it instead of farming | `use-second-finger-tap.ts`, `desktop-controls.tsx` | patch 3 | Touch reproduced; keyboard confirmed in code |
| F7 | P2 | 1053, 1055, 1057, 1058, 1065 | The sprint rule is "no new gameplay". The exception list does not record these. 1053 adds story scenes; 1055 adds a sire, a fair, family trees, name tags and a dog that learns | `docs/stackacres-sprints.md` | Owner records or declines | Open |
| F8 | P2 | 1054 | Restaurant and Bakery text says "real hour", but kitchens run on farm time, which sleeping moves on | `lib/server/stackacres/restaurant.ts`, `changeRestaurant` | Reword; behaviour predates the PR | Confirmed in code |
| F9 | P2 | 1053 | Four continuity faults in character lines: business ownership not checked, a contradiction, small talk giving away a scene early, one stale line | Read in the branch | 1053's author | Confirmed in code |
| F10 | P1 | 1056 + 1063 | The first-sale card would have shown a garbled Iris ([picture](screenshots/stackacres-integration/first-sale-portrait-before-after.webp)) | Crop the packed sheet at the old position | 1063 keeps her sheet a grid | **Fixed on 1063** |
| F11 | P1 | 1056 + 1063 | Three of 1063's tests failed once 1056 was in | `gate-pointers.test.ts` | one line in the test | **Fixed on 1063** |
| F12 | P2 | 1054 | Land upkeep is now 40 Gold per bought acre and nothing else, removing 130 to 367 Gold a day of fees. The only record that this was decided is the PR's own docs | `lib/stackacres/upkeep.ts` | Owner confirms | Open |
| F13 | P2 | 1061 | Cooking by hand now gives 5 to 10 energy with no daily cap, scored from a seed and presses the browser chooses, so a changed client gets the most on every dish. Energy buys casts that earn Gold. The hunt wait drops to 20 s, which also shortens an unreported foul shot | `lib/server/stackacres/workshop.ts`, `hunting.ts` | Cap it per day, or owner accepts | Confirmed in code |
| F14 | P2 | 1053 | The paired conversations only ever play their last part: the farm day counts from 1970, so `day / 96` is always past the end. The town book also reads as new every real day | `lib/stackacres-td/town-pairs.ts`, `pairExchanges`; `talk/town-book.ts` | 1053's author | Open |
| F15 | P2 | `main` | The harvest browser test failed 4 runs in 5: it tapped before the camera had followed the farmer | `stackacres-no-snapback.spec.ts` | fixed in this pull request | 10 of 10 pass |
| F16 | P1 | 1058 | With a controller the stick walks behind the open bag or seed wheel, the A press that closes a menu uses the tool, unplugging leaves him walking, and focusing the hunting guide's tick box leaves every button dead | `stackacres-gamepad.spec.ts` | patch 6 | Ready on `8e44d00e`; the A-press half has no test |
| F17 | P2 | 1060 | Closing the page releases a single sowing before its bed is saved; the server plants it in the next free bed and takes the seed | Reproduced in memory mode | patch 9 | Ready; no test for the page close |
| F18 | P2 | 1053 | Rain does not call off gatherings or friends' visits for people with no rainy routine, though the dialogue says it does | `npc-routine.ts`, `stepsFor` | patch 7 | Ready, with test |
| F19 | P2 | 1056 | Delete a farm and start another in the same slot on the same farm day, and the night summary shows the old farm's totals | `lib/stackacres/day-tally.ts` | patch 8 | Ready, with test |
| F20 | P2 | 1065 | "A young one is waiting" outranks harvest, water and orders, and stays while the pen is full | `lib/stackacres/journal.ts`, `CUE_ORDER` | patch 10 | Ready |
| F21 | P2 | 1054 | Animals now age by batches collected, and every grown animal restarts at zero, so "earned its rest" animals work again. Without the migration, grown animals stop ageing | `20261230190000_stackacres_age_by_batches.sql`; new and old code both run either side of it | Apply first; owner confirms the numbers | Migration verified on disposable Postgres |
| F22 | P2 | 1056 | The Stew Pot's price drops from 1,500 to 1,000 Gold. The owner's recorded reply to the question was "If it makes sense to do". Refunding those who paid 1,500 is undecided | `lib/stackacres/machines.ts`; the PR session, checked | Owner confirms, and decides refunds | Open |
| F23 | P2 | 1058 | Much of the controller flow cannot be reached: with two or more seeds held, X changes seed instead of opening the kit; build trays, Arrange, picking up a piece and the hunting guide's Hunt button have no controller route | `stackacres-kit-button.tsx`, `gamepad-controls.tsx` | 1058's author | Confirmed by reading |
| F24 | P2 | 1053 | A building refresh in town switches off a gathering's lanterns and fires until the area is redrawn | `scene.ts`, `drawBuildings` | patch 11 | Ready; type check only |
| F25 | P2 | 1060 | Its new migration `20261230061500` is older than the applied one, and until it is applied a lost answer can still shelve a harvest twice | `stackacres_harvest_credit_once.sql` | Apply first, through the connector or with `--include-all` | Open |

P3, none blocking:

- 1053: each person's gathering line plays once ever.
- 1054: an animal never collected from never ages. The away forecast is recalculated on every redraw of two desk tabs.
- 1056: "plant something quick" ignores the price of the seed. "Full list" is about 32 px tall.
- 1057: none found on its current head.
- 1058: blocks pinch-zoom on menus. Full screen and controllers are untested on real hardware.
- 1060: a press on a just-sown crop, or a repeated house edit, is still lost on page close.
- 1061: the taste message claims the energy even if writing it failed.
- 1065: the seed picker ignores enriched beds, so its days can differ from the server's there.

## Overlap and dependencies

Git conflicts, and how they were resolved in the combined copy. Whichever merges second carries the fix.

| Pair | File | Resolution |
|---|---|---|
| 1054 + 1065 | `seed-seller-sheet.tsx` | 1054's "farm day" wording with 1065's `inSeason` value |
| 1054 + 1061 | `city-lounge.tsx` | keep 1054's `aheadLine`; use 1061's `CityLounge` signature, which adds `saveRef` |
| 1053 + 1054 | `stackacres-friendship-dialogue.tsx` | both import blocks; `` `${alreadyGifted(npc)} Come back in ${untilNextExchangeDay(new Date(serverNow()))}.` `` |
| 1053 + 1056 | `stackacres-farm.tsx` | import `StackAcresDaySummary` without the removed type, plus 1053's three imports |
| 1054 + 1065 | `farm-action-result.ts`, `use-farm-actions.ts`, `hired-hand.ts` | keep both reward fields and `siloLine`; 1065's out-of-seed toast with 1054's "for this farm day"; both sets of imports |
| 1053 + 1061 | `use-restaurant.tsx`, `restaurant-manager.ts` | keep 1061's `live` state and both sets of context fields; in `managerGreeting`, 1061's business report comes first, then 1053's greeting |

One break git does not flag: **1054 + 1065**. `herd-news.test.ts` needs `batches: 0` in its `record()` helper, or the
type check fails. Unit tests still pass, so only the type check catches it.

Behaviour that only breaks in combination: F4 (1060 with 1061) and F6 (1056 with 1058).

Three migrations are left, all additive and safe to apply before their app code: 1053's
`20261230013000_stackacres_townspeople_remember`, 1060's `20261230061500_stackacres_harvest_credit_once` and 1054's
`20261230190000_stackacres_age_by_batches`. The first two are older than the last applied one.

No pull request adds a dependency.

## Test results

Third pass, nine heads with conflicts resolved and patches 2 to 10:

| Check | Result |
|---|---|
| Type check | pass |
| Unit tests | 5,694 passed, 85 skipped |
| Lint | 0 errors, 7 warnings |
| Build | pass |
| Browser: controller, desktop, mobile matrix, hunt, first morning, day turnover, harvest | 29 of 29 |
| Patch 6 on 1058 `703d8cab`: type check, controller and desktop | 5 of 5 |

The full browser suite and the database suites were not rerun on these heads.

Fourth pass, narrower: the 1054 + 1065 merge type-checks with 1,692 unit tests passing; patch 6 on 1058 `8e44d00e` passes 5
of 5 controller and desktop specs; patches 7 and 11 type-check, and patch 7's tests pass. The nine branches were not
rebuilt together.

First pass, on the earlier heads with the patches: type check, lint (0 errors, 7 warnings), 5,552 unit tests, build,
`test:acres` 91 of 91, disposable Postgres, and a browser run of 175 passed, 1 failed (F15), 3 skipped.

Performance, measured on the first pass (`main` `57a45790` against the combined copy, 1063's probe, medians of three
alternating runs, development build with no graphics card). Compare these; do not quote them as phone figures.

| Main thread busy, ms per second | `main` | Combined |
|---|---|---|
| Homestead, standing | 77 | 56 |
| Homestead, walking | 151 | 146 (noise) |
| City, standing | 55 | 50 (noise) |
| City, walking | 121 | 122 (noise) |
| Far Field, standing | 62 | 51 |
| Far Field, walking | 144 | 138 (noise) |

Picture memory fell 25% on the Homestead, 55% in the city and 23% on the Far Field.

Not done: **physical phone or tablet**, WebKit or Safari, any test with people.

![The next-step tag at 568×320 before and after patch 2](screenshots/stackacres-integration/568x320-before-patch.webp)
![After](screenshots/stackacres-integration/568x320-after-patch.webp)

## Save and money integrity

1060's review found no new way to pay or buy twice. It closes a real double-purchase window and stops one unpayable sale
holding up others. 1054 changes two land fees on purpose. No check used a real player record. Not covered: the
`supabase-js` store code against a real database, and deleting then remaking a farm in a browser.

## Patches

In [`stackacres-integration-patches/`](stackacres-integration-patches/). Each applies with `git apply` to the current
`main` plus only the pull requests named. Patch 1 landed with 1055 and patch 5 is no longer needed; both are removed.

| Patch | Needs | Fixes |
|---|---|---|
| `2-goal-tag-small-phones` | 1056 | F1 |
| `3-goal-tag-touch-and-keyboard` | 1056 and 1058 | F6 |
| `4-slow-hunt-shot` | 1060 and 1061 | F4, F5 |
| `6-controller-behind-menus` | 1058 | F16 |
| `7-rain-calls-off-outings` | 1053 | F18 |
| `8-new-farm-new-day-tally` | 1056 | F19 |
| `9-sow-waits-for-its-bed` | 1060 | F17 |
| `10-young-tip-below-chores` | 1065 | F20 |
| `11-gathering-lanterns-stay-lit` | 1053 | F24 |

## Risks that remain

- No physical phone has run any of this.
- F1 was last reproduced on an earlier 1056 head; the sizing rules that cause it have not changed since.
- Every merge to `main` deploys.
- Water reflections are drawn mirrored across the map, before and after 1063, which documents it and keeps it.
- Branches are still moving. Any head that differs from the table above has not been reviewed.
