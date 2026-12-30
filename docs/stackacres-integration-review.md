# StackAcres integration review, 30 December 2026

## Verdict

**Ready for selected independent pull requests only.** 1057, 1060 and 1054 can merge now. 1061, 1055, 1056 and 1063 each
need a ready patch first; two of those faults only appear once 1056 and 1063 are both in. 1058 and 1053 wait for owner
decisions. The [release plan](stackacres-release-plan.md)
has the order, and the [game director review](stackacres-game-director-review.md) covers the player experience.

Nothing here was merged, deployed or applied to a database. No pull request, branch or comment of another agent was changed.

## What was reviewed

| | |
|---|---|
| `main` | `57a45790` (1052 and 1059 merged during the review) |
| Combined copy (local only) | all ten open StackAcres heads below |
| Production database | migration history ends at `20261229232618`, the same as `main`; neither new migration is applied |

| Colour | PR | Head | Department | Decision | Why |
|---|---|---|---|---|---|
| GREEN | 1057 night windows, rain, mist | `47582caa` | Art (4) | READY_TO_MERGE | Visual only; no freeze approval recorded |
| GREEN | 1060 slow saves and payouts | `dab0d345` | Reliability (9) | READY_TO_MERGE | No schema, price or rule change |
| GREEN | 1054 economy model and money text | `1ae9f83b` | Economy (5) | READY_TO_MERGE | Contains two approved-as-written fee changes; confirm them |
| YELLOW | 1061 profession feedback | `ae8be282` | Professions (7) | CHANGES_REQUIRED | F4, F5 |
| YELLOW | 1055 family trees, sire, fair, coats | `102f6682` | Agriculture (3) | CHANGES_REQUIRED | F3; migration; new gameplay |
| YELLOW | 1056 first thirty minutes | `2398cbfc` | New player (1) | CHANGES_REQUIRED | F1; one docs conflict with 1055 |
| YELLOW | 1058 phone and desktop controls | `df0dd2db` | Mobile (6) | HOLD_FOR_OWNER_DECISION | Changes how the stick walks; adds zoom |
| RED | 1053 townspeople who know you | `bb8f412b` | Living world (2) | HOLD_FOR_OWNER_DECISION | F2, F7 |
| YELLOW | 1063 draw less, hold less, stop the leak | `4bd53f7b` | Performance (8) | READY_AFTER_DEPENDENCY | Sound alone; with 1056 needs patch 5 (F10, F11) |

Departments are inferred from content. 1062 (password reset links) is not StackAcres and was not reviewed. It needs the
Supabase email template changed **after** its deploy, as its description says.

## Findings

Each correction belongs to the author of the pull request named, unless it says otherwise.

| ID | Sev | PR | Problem | Evidence and reproduction | Correction | Status |
|---|---|---|---|---|---|---|
| F1 | P1 | 1056 | At 568×320 the next-step tag pushes the farm menu button off the screen, so the menu cannot be opened. Expected: every HUD key on screen | `stackacres-mobile.spec.ts`, mobile matrix; fails on 1056 alone | patch 2 | Reproduced; fix verified on an earlier head; not touched by 1056's later commits |
| F2 | P1 | 1053 | A content question for the owner, raised privately | Read in the branch | Owner | Open |
| F3 | P2 | 1055 | A refused automatic Feed Silo run is retried every second, which also uses up the player's request limit. Expected: one try, then a pause | Stub `run-silo` to fail: 91 requests in 25 s | patch 1 | Fix verified: 1 request |
| F4 | P2 | 1060 + 1061 | A hunt shot that is slow to save says "Nothing was brought home" and the card forgets it, though it may be saved. Only happens with both merged | Answer `take-shot` with `stillSaving` | patch 4 | Confirmed in code |
| F5 | P2 | 1061 | "Sent again when you reconnect" is not true: reconnecting only re-reads the farm. It is sent on sleep, leave or returning to the tab | `use-farm-refresh.ts`, `onOnline` | patch 4 | Confirmed in code |
| F6 | P2 | 1056 + 1058 | A second thumb cannot press the next-step tag while the first holds the stick. After a mouse click the tag keeps the keyboard, so Space reopens it instead of farming | `use-second-finger-tap.ts`, `desktop-controls.tsx` | patch 3 | Touch reproduced; keyboard confirmed in code |
| F7 | P2 | 1053, 1055, 1057, 1058 | The sprint rule is "no new gameplay". The exception list does not record these. 1053 adds story scenes; 1055 adds a sire, a fair, family trees, name tags and a dog that learns | `docs/stackacres-sprints.md` | Owner records or declines | Open |
| F8 | P2 | 1054 | Restaurant and Bakery text says "real hour", but kitchens run on farm time, which sleeping moves on | `lib/server/stackacres/restaurant.ts`, `changeRestaurant` | Reword; behaviour predates the PR | Confirmed in code |
| F9 | P2 | 1053 | Four continuity faults in character lines: business ownership not checked, a contradiction, small talk giving away a scene early, one stale line | Read in the branch | 1053's author | Confirmed in code |
| F10 | P1 | 1056 + 1063 | The first-sale card shows a garbled Iris: it crops her sprite sheet by position and 1063 repacks the sheet. No merge conflict, no failing test | Crop the packed sheet at the old position ([picture](screenshots/stackacres-integration/first-sale-portrait-before-after.webp): left broken, right patched) | patch 5 | Confirmed; fix verified |
| F11 | P1 | 1056 + 1063 | Three of 1063's tests fail once 1056 is in, so `main` would go red. The game itself is unaffected | `pnpm test`, `gate-pointers.test.ts` | patch 5 | Reproduced; fix verified |

P3, none blocking:

- 1054: the away forecast is recalculated on every redraw of two desk tabs; about 1 to 5 ms here, not measured on a phone.
- 1055: the coat record is hidden once no animals are left, though it is meant to outlast them.
- 1056: the Map does not highlight Home or Workshop. A day-summary browser test fails now and then because Escape does not
  always close a dialog.
- 1057: moths may draw over roofs near some lamps (suspected).
- 1058: blocks pinch-zoom on menus. Full screen is untested on a real monitor or in Safari.
- 1060: nothing asks again after "Still saving" until the next press, sleep, leave or return. Its database script should
  run `psql` with `-X`.

## Overlap and dependencies

Of every pair of open branches, only 1055 and 1056 conflict in text, and only in `docs/stackacres-sprints.md`: keep both
sections. The shared hot files (`stackacres-farm.tsx`, `use-farm-actions.ts`, `scene.ts`, `topdown-world.tsx`) merge
cleanly. Behaviour that only breaks in combination: F4, F6, F10 and F11.

| Migration | PR | Notes |
|---|---|---|
| `20261230013000_stackacres_townspeople_remember` | 1053 | Adds friendship columns and replaces `give_homestead_gift`. Works before or after the app |
| `20261230120000_stackacres_stud_fair_greenhouse` | 1055 | Additive, with row security on. Without it the sire and fair stay closed. Edited in place since first pushed; safe because it is applied nowhere in production |

The two replace no common function. The combined copy applied all migrations to a disposable Postgres and passed.

Without 1063, the combined change is 357 files, about 15,300 lines added and 900 removed. No pull request adds a dependency.

## Test results

On all ten open pull requests with the five patches:

| Check | Result |
|---|---|
| Type check | pass |
| Unit tests | 5,552 passed, 84 skipped |
| Production build | pass |
| Browser tests, all StackAcres files with the phone-size matrix | 175 passed, 1 failed, 3 skipped |

The one failure, "a ripe crop has no global harvest button" in `stackacres-no-snapback.spec.ts`, is older than this batch
and timing-sensitive: run five times it failed once on the combined copy and four times on the earlier `main`.

On the same ten pull requests without patches: lint 0 errors and 7 warnings, `test:acres` 91 of 91, disposable Postgres
(`test:acres:db`) pass, build pass, and **3 unit tests failing** (F11).

Without 1063 and without patches, the browser run also failed F1 at 568×320.

Performance, `main` `57a45790` against the combined copy, 1063's probe, medians of three alternating runs, development
build with no graphics card. Compare these; do not quote them as phone figures.

| Main thread busy, ms per second | `main` | Combined |
|---|---|---|
| Homestead, standing | 77 | 56 |
| Homestead, walking | 151 | 146 (noise) |
| City, standing | 55 | 50 (noise) |
| City, walking | 121 | 122 (noise) |
| Far Field, standing | 62 | 51 |
| Far Field, walking | 144 | 138 (noise) |

Picture memory falls 25% on the Homestead, 55% in the city and 23% on the Far Field. JavaScript grows about 3.5%.

Not done: **physical phone or tablet**, WebKit or Safari, any test with people, and the 30-minute session probe (1063
reports its own).

![The next-step tag at 568×320 before and after patch 2](screenshots/stackacres-integration/568x320-before-patch.webp)
![After](screenshots/stackacres-integration/568x320-after-patch.webp)

## Save and money integrity

1060's review found no new way to pay or buy twice. It closes a real double-purchase window and stops one unpayable sale
holding up others. 1054 changes two land fees on purpose. No check used a real player record. Not covered: the
`supabase-js` store code against a real database, and deleting then remaking a farm in a browser.

## Patches

In [`stackacres-integration-patches/`](stackacres-integration-patches/). Each applies with `git apply` to `main` plus only
the pull requests named, so its author can take it alone.

| Patch | Needs | Fixes | Test |
|---|---|---|---|
| `1-silo-retry` | 1055 | F3 | new `stackacres-silo-retry.spec.ts` |
| `2-goal-tag-small-phones` | 1056 | F1 | existing mobile matrix |
| `3-goal-tag-touch-and-keyboard` | 1056 and 1058 | F6 | new tests in the mobile and desktop specs |
| `4-slow-hunt-shot` | 1060 and 1061 | F4, F5 | new test in the hunt spec |
| `5-packed-sheets-with-first-sale` | 1056 and 1063 | F10, F11 | new `first-sale-portrait.test.ts` |

## Risks that remain

- No physical phone has run any of this.
- Every merge to `main` deploys. Nine merges are nine builds.
- Water reflections are drawn mirrored across the map, before and after 1063, which documents it and keeps it.
- Other agents may still push. Any head that differs from the table above has not been reviewed.
