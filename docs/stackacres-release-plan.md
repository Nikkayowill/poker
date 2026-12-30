# StackAcres release plan

Heads and findings are in the [integration review](stackacres-integration-review.md). Merging into `main` deploys.

## Before each merge

- Check the pull request's head still matches the review. A moved head needs another look.
- Apply a migration, and confirm it, **before** merging the pull request that needs it.

## Order

| Step | PR | First | Check after the deploy | Pause if |
|---|---|---|---|---|
| 1 | 1057 `9dcdd177` | nothing | Night and rain on a phone | Stutter or heat |
| 2 | 1063 `4a1a3ec3` | nothing | Walk every map; town at night | Anything missing on screen, or a garbled character |
| 3 | 1060 `6d50515d` | patch 9; **apply `20261230061500`** | Buy seed, sell at a counter, sleep | A purchase shows twice or a sale pays nothing |
| 4 | 1054 `bd8f2a3f` | confirm F12 and F21; **apply `20261230190000`** | Night fees; an old animal's page | Fees or ages differ from the text |
| 5 | 1065 `1652459d` | patch 10; resolve the four 1054 conflicts; freeze OK | A round-up; a full pen | Animals stick or jitter |
| 6 | 1056 `8c18ff2a` | patches 2 and 8; confirm the Stew Pot price | A new farm on the smallest phone: menu opens | Any HUD key off screen |
| 7 | 1061 `5a759fe5` | patch 4; decide F13; resolve `city-lounge.tsx` | One hunt, one cooking round, the Lounge | A shot or order vanishes |
| 8 | 1058 `8e44d00e` | patches 6 and 3 (rebase if it has moved); fix F23; decide on controller, stick assist and zoom | Thumb stick on each side; a real controller | Farmer walks where not pointed |
| 9 | 1053 `e90106f5` | patches 7 and 11; fix F14 and F9; decide F2 and F7; **apply `20261230013000`** | Gift and talk on an old save and a new one | A gift refused without a reason |

Steps 1 to 3 do not depend on each other. Patch 3 goes with whichever of 1056 and 1058 merges second. The conflict
resolutions are in the review and are written for this order; in another order, the second of each pair carries them.
Merge the review's own pull request last.

1053's migration has an older timestamp than the last applied one, so `supabase db push` is likely to refuse it without
`--include-all` (not tested). Applying it through the connector, as this project has done, avoids that. Then rename the
file to the recorded version.

## If something breaks

Revert the merge commit in a new pull request; that redeploys the previous code. Leave migrations in place: they add to
the schema and the previous code runs with them. Fix forward with a new migration if one is wrong. Do not edit an applied
migration.

## Physical devices

1058 adds a device checklist, `docs/stackacres-physical-device-checklist.md`. Run it after step 8, and add:

- the smallest phone available, sideways: the farm menu button is on screen with the next-step tag showing;
- ten minutes in the city at night in the rain: frame rate and heat;
- a sound check of the rain, which nobody has listened to.
