# StackAcres integration review

30 December. The open StackAcres pull requests, reviewed at the heads below. This review merged, deployed and applied
nothing, and changed no other agent's branch. The branches are still being pushed: **a head that differs from this table
has not been reviewed.**

## Verdict

**1057 and 1063 are combined into this pull request**, at `0f0da5b6` and `cfc7fa0b`, so merging it ships them with the fixes
below. Do not merge them separately first. The rest need a patch, a fix from their author, a migration or an owner
decision. Order and checks are in the [release plan](stackacres-release-plan.md); the
player's view is in the [game director review](stackacres-game-director-review.md), written on the first pass.

| Colour | PR | Reviewed head | Decision | Before merging |
|---|---|---|---|---|
| GREEN | 1057 night windows, rain, snow, storms | `0f0da5b6` | IN THIS PULL REQUEST | listen to the rain and splash |
| GREEN | 1063 draw less, hold less, stop the leak | `cfc7fa0b` | IN THIS PULL REQUEST | check the cache header after deploy |
| YELLOW | 1060 slow saves and payouts | `f7ecbcde` | CHANGES_REQUIRED | patch 9; three migrations first (F25) |
| YELLOW | 1056 first thirty minutes | `f3a0c91c` | CHANGES_REQUIRED | patch 2; confirm the Stew Pot price (F22) |
| YELLOW | 1054 economy model and money text | `8b3dfa6c` | CHANGES_REQUIRED | F26; migration first; confirm F12, F21 |
| YELLOW | 1065 pens, seed timing, herd life | `d794c50b` | CHANGES_REQUIRED | patch 10; owner confirms it fits the freeze |
| YELLOW | 1061 profession feedback, cooking taste | `4644eb7c` | HOLD_FOR_OWNER_DECISION | patch 4; decide F13 |
| YELLOW | 1058 phone, desktop and controller | `c3c9bdd0` | CHANGES_REQUIRED | patches 6 and 3; F23; owner decision |
| RED | 1053 townspeople who know you | `12f91fe5` | CHANGES_REQUIRED | patch 7; F14, F27; F2, F7, F9 |

Pushed after review: 1053 (`d52f4fcd`), 1058 (`fb8d64d8`; `15377fcf` before it added tests only), 1061 (`19aa9864`), 1065
(`363bfde5`, for which patch 10 was regenerated). 1055, 1052 and 1059 are merged. 1062 (password reset links) is not
StackAcres; it needs the Supabase email template changed **after** its deploy. No pull request contains another.

## Open findings

Each correction belongs to the author of the pull request named.

| ID | Sev | PR | Problem | Correction |
|---|---|---|---|---|
| F1 | P1 | 1056 | At 568×320 the next-step tag pushes the farm menu button off screen ([before](screenshots/stackacres-integration/568x320-before-patch.webp), [after](screenshots/stackacres-integration/568x320-after-patch.webp)). The sizing rules have not changed since it was reproduced | patch 2 |
| F2 | P1 | 1053 | A content question for the owner, raised privately | owner |
| F4, F5 | P2 | 1060 + 1061 | A slow hunt shot says "Nothing was brought home" though it may be saved, and "sent again when you reconnect" is not true | patch 4 |
| F6 | P2 | 1056 + 1058 | A second thumb cannot press the next-step tag, and after a click it keeps the keyboard | patch 3 |
| F7 | P2 | 1053, 1058, 1065 | New gameplay during a freeze, with no recorded owner approval | owner records it or holds it |
| F9 | P2 | 1053 | Continuity faults in character lines (business ownership unchecked, a contradiction, a scene given away early, a stale line). Found on the first pass, not rechecked | author |
| F12 | P2 | 1054 | Land upkeep is now 40 Gold per bought acre and nothing else; the only record of the decision is the PR's own docs | owner confirms |
| F13 | P2 | 1061 | Cooking by hand gives 5 to 10 energy with no daily cap, scored from values the browser chooses. Energy buys casts that earn Gold | cap it, or owner accepts |
| F14 | P2 | 1053 | Paired conversations only ever play their last part: the farm day counts from 1970, so `day / 96` is always past the end (`town-pairs.ts`) | author decides the pacing |
| F16 | P1 | 1058 | A focused tick box in the hunting guide leaves every controller button dead. The stick also walks behind the open bag, which the branch now documents as intended | patch 6; owner decides the stick |
| F17 | P2 | 1060 | Closing the page can send a single sowing before its bed; the server plants the next free bed and takes the seed | patch 9 |
| F18 | P2 | 1053 | A friend still walks out to the farm in the rain | patch 7 |
| F20 | P2 | 1065 | "A young one is waiting" outranks harvest and water, and stays while the pen is full | patch 10 |
| F21 | P2 | 1054 | Animals now age by batches, and every grown animal restarts at zero, so retired ones work again | owner confirms |
| F22 | P2 | 1056 | The Stew Pot drops from 1,500 to 1,000 Gold. The recorded owner reply was "If it makes sense to do"; refunds are undecided | owner |
| F23 | P2 | 1058 | With two or more seeds held, X changes seed instead of opening the kit. Build trays, Arrange, picking up a piece and Hunt have no controller route | author, or accept as limits |
| F25 | P2 | 1060 | Its three migrations are older than the last applied one, and the harvest fixes stay off until they are applied | apply through the connector, or `--include-all` |
| F26 | P2 | 1054 | Some purchases of 10,000 Gold or more still take one tap: pen capacity, the market loan down payment, sending for or pairing cattle, building the Feed Silo or Bigger Barn. The Hunting Tag also drops from 50 to 40 Gold | author adds the swipe; owner confirms the price |
| F27 | P3 | 1053 | "a eel"; a few sentences start with a lowercase number; a condolence line can name a sold or returned animal | author |

Closed since the first pass: F3, F10 and F11 (fixed by their authors); F24 lanterns and the town book (fixed
on 1053); the A press that closed a menu using the tool, and unplugging leaving him walking (fixed on 1058). F19 was
**wrong** and is withdrawn: the day tally is keyed by the save's generation, so a new farm cannot inherit it.

F8 (P3, 1054): restaurant text says "real hour" while kitchens run on farm time.

## The combined pull requests

1057 and 1063 conflicted in one place in `scene.ts`: 1063 renamed `cityView` to `view`, 1057 added a smoke rate. Both are
kept. No migration, price, timer or rule changes.

Their last commits (storm wind, frost, season day length for light only, drawing and re-render savings) were **not given a
separate review**: types, 5,496 unit tests and a few browser specs were run on them.

- After the deploy, run the header check in the Network section of `docs/stackacres-performance-audit.md`; it has not
  been run on Vercel.
- **If a rollback ever follows an art change,** a browser can keep the newer art under the older address for a year. Change
  the affected files again, or turn on Vercel skew protection.
- P3: falling snow thins while walking north; reduced motion still moves the frost glints.

## Migrations

None of these is applied. All are additive and safe to apply before their app code. Production ended at `20261230123311`
at the last successful check.

| Migration | PR |
|---|---|
| `20261230220859_stackacres_townspeople_remember` | 1053 |
| `20261230061500`, `20261230073000`, `20261230081500` (harvest and machine collection) | 1060 |
| `20261230212413_stackacres_age_by_batches` | 1054 |

The first four are older than the last applied one.

## Merge conflicts

Found on earlier heads; whichever merges second carries the fix, and newer commits may have added more.

| Pair | File | Resolution |
|---|---|---|
| 1054 + 1065 | `farm-action-result.ts`, `use-farm-actions.ts`, `hired-hand.ts`, `seed-seller-sheet.tsx` | keep both reward fields and `siloLine`; 1065's out-of-seed toast with 1054's "for this farm day"; both sets of imports; 1054's "farm day" wording with 1065's `inSeason`. Add `batches: 0` to `herd-news.test.ts`'s `record()` helper, which git does not flag |
| 1054 + 1061 | `city-lounge.tsx` | keep 1054's `aheadLine`; use 1061's `CityLounge` signature, which adds `saveRef` |
| 1053 + 1054 | `stackacres-friendship-dialogue.tsx` | both import blocks; `` `${alreadyGifted(npc)} Come back in ${untilNextExchangeDay(new Date(serverNow()))}.` `` |
| 1053 + 1056 | `stackacres-farm.tsx` | import `StackAcresDaySummary` without the removed type, plus 1053's three imports |
| 1053 + 1061 | `use-restaurant.tsx`, `restaurant-manager.ts` | keep 1061's `live` state and both sets of context fields; in `managerGreeting`, the business report comes first |

## Fixes in this pull request

Three faults already on `main`, found by a separate hunt, each with a test that failed before:

- farm music could start after you left or muted, if it was still loading (`stackacres-music.ts`);
- deleting a farm left its fishing, hunting and talk storage behind (`save-visit.ts`);
- a server read error after a fish landed let the same cast be landed again (`fishing-and-food.ts`).

And the harvest browser test, which tapped before the camera had followed the farmer.

Noticed and left for the owner: a bite with bait takes no radish until the fish is landed, so letting it go keeps the radish.

## Patches

In [`stackacres-integration-patches/`](stackacres-integration-patches/). Each applies with `git apply` to the PR's reviewed
head (patch 3 also needs 1056; patch 4 needs both its PRs). None has been taken by its author yet.

| Patch | For | Fixes | How it was checked |
|---|---|---|---|
| `2-goal-tag-small-phones` | 1056 | F1 | mobile matrix, first pass |
| `3-goal-tag-touch-and-keyboard` | 1056 + 1058 | F6 | applies; selectors only |
| `4-slow-hunt-shot` | 1060 + 1061 | F4, F5 | hunt spec, first pass |
| `6-controller-tick-box` | 1058 | F16 | new browser test fails without it |
| `7-rain-puts-off-visits` | 1053 | F18 | unit test |
| `9-sow-waits-for-its-bed` | 1060 | F17 | type check |
| `10-young-tip-below-chores` | 1065 | F20 | journal tests |

## What was not done

- No physical phone or controller, no WebKit, no test with people.
- The nine branches were last built and browser-tested together on the third pass (build, lint, 5,694 unit tests, 29
  browser specs). Later commits were reviewed branch by branch.
- The full browser suite and the database suites were not rerun on the latest heads.
- Performance was measured on the first pass only: 1063 lowered main-thread time standing still and picture memory by 23
  to 55%. It was a development build with no graphics card, so compare those figures and do not quote them as phone ones.
- Every merge to `main` deploys.
