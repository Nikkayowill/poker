# StackAcres integration review, 30 December 2026

## Verdict

**Ready for selected independent pull requests only.** 1057, 1060 and 1063 can merge now. 1056 and 1061 need a ready
patch. 1054, 1058 and 1053 wait for owner decisions. The [release plan](stackacres-release-plan.md) has the order, and the
[game director review](stackacres-game-director-review.md) covers the player experience.

This review merged, deployed and applied nothing, and changed no other agent's branch.

**Second pass, later on 30 December.** 1055 was merged by the owner side, taking patch 1's fix, and its migration is
applied (`20261230123311`, matching the file on `main`; Vercel reports success). 1063 fixed F10 and F11 itself. Six other
branches got new commits, reviewed below.

## What was reviewed

| | |
|---|---|
| `main` | `60a1492e` (1052, 1059 and 1055 merged during the review) |
| Combined copy (local only) | all eight open StackAcres heads below on that `main` |
| Production database | ends at `20261230123311`, the same as `main`; 1053's migration is not applied |

| Colour | PR | Head | Department | Decision | Why |
|---|---|---|---|---|---|
| GREEN | 1057 night windows, rain, lamps | `706d1bb6` | Art (4) | READY_TO_MERGE | Visual only; no freeze approval recorded |
| GREEN | 1060 slow saves and payouts | `0dfcd7a0` | Reliability (9) | READY_TO_MERGE | No schema, price or rule change |
| GREEN | 1063 draw less, hold less, stop the leak | `4a1a3ec3` | Performance (8) | READY_TO_MERGE | F10 and F11 fixed on the branch |
| YELLOW | 1054 economy model and money text | `8c0c3f40` | Economy (5) | HOLD_FOR_OWNER_DECISION | F12 |
| YELLOW | 1061 profession feedback, cooking taste | `ff7a310f` | Professions (7) | CHANGES_REQUIRED | F4, F5, F13 |
| YELLOW | 1056 first thirty minutes | `77c64ef4` | New player (1) | CHANGES_REQUIRED | F1 |
| YELLOW | 1058 phone and desktop controls | `09799d34` | Mobile (6) | HOLD_FOR_OWNER_DECISION | Changes how the stick walks; adds zoom |
| RED | 1053 townspeople who know you | `69ddfa51` | Living world (2) | HOLD_FOR_OWNER_DECISION | F2, F7, F9, F14 |

Departments are inferred from content. 1062 (password reset links) is not StackAcres and was not reviewed. It needs the
Supabase email template changed **after** its deploy, as its description says.

## Pushed after the cutoff, not reviewed

| PR | New head | What the commit messages say |
|---|---|---|
| 1053 | `99f157e0` | a yearly harvest supper (F14's pairs line is unchanged) |
| 1054 | `1902237a` | buyers told how long a kept animal works; herds age in the model |
| 1056 | `0dc14b1d` | day's tally survives a reload; fills bare beds |
| 1057 | `b7ce2be7` | houses go to bed; dimmer rooms in rain |
| 1058 | `c44bfd1e` | sheets and menus work with a phone keyboard |
| 1060 | `8cf24c6a` | sends presses still waiting when the page closes (touches saving: review before merging) |
| 1065 | `b4e26891` | new pull request: round-up dog, full pens, seed timing |

The verdicts above are for the reviewed heads only. Patches 2, 3 and 4 still apply to the new 1056, 1058 and 1060 heads.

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
| F7 | P2 | 1053, 1055, 1057, 1058 | The sprint rule is "no new gameplay". The exception list does not record these. 1053 adds story scenes; 1055 adds a sire, a fair, family trees, name tags and a dog that learns | `docs/stackacres-sprints.md` | Owner records or declines | Open |
| F8 | P2 | 1054 | Restaurant and Bakery text says "real hour", but kitchens run on farm time, which sleeping moves on | `lib/server/stackacres/restaurant.ts`, `changeRestaurant` | Reword; behaviour predates the PR | Confirmed in code |
| F9 | P2 | 1053 | Four continuity faults in character lines: business ownership not checked, a contradiction, small talk giving away a scene early, one stale line | Read in the branch | 1053's author | Confirmed in code |
| F10 | P1 | 1056 + 1063 | The first-sale card would have shown a garbled Iris ([picture](screenshots/stackacres-integration/first-sale-portrait-before-after.webp)) | Crop the packed sheet at the old position | 1063 keeps her sheet a grid | **Fixed on 1063** |
| F11 | P1 | 1056 + 1063 | Three of 1063's tests failed once 1056 was in | `gate-pointers.test.ts` | one line in the test | **Fixed on 1063** |
| F12 | P2 | 1054 | Land upkeep is now 40 Gold per bought acre and nothing else, removing 130 to 367 Gold a day of fees. The only record that this was decided is the PR's own docs | `lib/stackacres/upkeep.ts` | Owner confirms | Open |
| F13 | P2 | 1061 | Cooking by hand now gives 5 to 10 energy with no daily cap, scored from a seed and presses the browser chooses, so a changed client gets the most on every dish. Energy buys casts that earn Gold. The hunt wait drops to 20 s, which also shortens an unreported foul shot | `lib/server/stackacres/workshop.ts`, `hunting.ts` | Cap it per day, or owner accepts | Confirmed in code |
| F14 | P2 | 1053 | The new paired conversations only ever play their last part: the farm day counts from 1970, so `day / 96` is always past the end. Friends also walk out in the rain, and the town book reads as new every real day | `lib/stackacres-td/town-pairs.ts`, `pairExchanges`; `visitors.ts`; `talk/town-book.ts` | 1053's author | Pairs confirmed; others confirmed in code by review |
| F15 | P2 | `main` | The harvest browser test failed 4 runs in 5: it tapped before the camera had followed the farmer | `stackacres-no-snapback.spec.ts` | fixed in this pull request | 10 of 10 pass |

P3, none blocking:

- 1054: the away forecast is recalculated on every redraw of two desk tabs; about 1 to 5 ms here, not measured on a phone.
- 1056: "plant something quick" ignores whether the farmer can afford the seed. The Map does not highlight Home or
  Workshop.
- 1057: hoeing a puddle in the rain leaves it drawn on the new bed. Sparks live up to twice as long as intended.
- 1058: blocks pinch-zoom on menus. Full screen is untested on a real monitor or in Safari.
- 1060: nothing asks again after "Still saving". Its database script should run `psql` with `-X`.
- 1061: the taste message claims the energy even if writing it failed.

## Overlap and dependencies

Two pairs now conflict in text. Both resolve by keeping both sides:

- **1054 and 1061**, `city-lounge.tsx`: keep 1054's `aheadLine` function, and use 1061's `CityLounge` signature, which adds
  `saveRef`.
- **1053 and 1054**, `stackacres-friendship-dialogue.tsx`: keep both import blocks, and make the already-gifted line
  `` `${alreadyGifted(npc)} Come back in ${untilNextExchangeDay(new Date(serverNow()))}.` ``

Behaviour that only breaks in combination: F4 (1060 with 1061) and F6 (1056 with 1058).

One migration is left: `20261230013000_stackacres_townspeople_remember` (1053). It adds friendship columns, replaces
`give_homestead_gift`, and works before or after the app. Its timestamp is older than the last applied one.

No pull request adds a dependency.

## Test results

Second pass, all eight open heads on `main` `60a1492e` with both conflicts resolved as above:

| Check | Result |
|---|---|
| Type check | pass |
| Unit tests | 5,605 passed, 84 skipped |
| Browser tests, lint, build, database | **not rerun** on the new heads |
| The harvest test fixed here | 10 of 10 |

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

In [`stackacres-integration-patches/`](stackacres-integration-patches/). Each still applies with `git apply` to the current
`main` plus only the pull requests named. Patch 1 landed with 1055 and patch 5 is no longer needed; both are removed.

| Patch | Needs | Fixes | Test |
|---|---|---|---|
| `2-goal-tag-small-phones` | 1056 | F1 | existing mobile matrix |
| `3-goal-tag-touch-and-keyboard` | 1056 and 1058 | F6 | tests in the mobile and desktop specs |
| `4-slow-hunt-shot` | 1060 and 1061 | F4, F5 | test in the hunt spec |

## Risks that remain

- No physical phone has run any of this.
- F1 was last reproduced on an earlier 1056 head; its style file has not changed since.
- Every merge to `main` deploys.
- Water reflections are drawn mirrored across the map, before and after 1063, which documents it and keeps it.
- Branches are still moving. Any head that differs from the table above has not been reviewed.
