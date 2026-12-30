# StackAcres release plan

Heads and findings are in the [integration review](stackacres-integration-review.md). Merging into `main` deploys.

## Before each merge

- Check the pull request's head still matches the review. A moved head needs another look.
- Apply a migration, and confirm it, **before** merging the pull request that needs it.

## Order

| Step | PR | First | Check after the deploy | Pause if |
|---|---|---|---|---|
| 1 | 1060 `0dfcd7a0` | nothing | Buy seed, sell at a counter, sleep | A purchase shows twice or a sale pays nothing |
| 2 | 1057 `706d1bb6` | nothing | Night and rain on a phone | Stutter or heat |
| 3 | 1063 `4a1a3ec3` | nothing | Walk every map; town at night | Anything missing on screen, or a garbled character |
| 4 | 1054 `8c0c3f40` | confirm F12 | Night summary fees with and without bought acres | Fees differ from the text |
| 5 | 1056 `77c64ef4` | patch 2 | A new farm on the smallest phone: menu opens | Any HUD key off screen |
| 6 | 1061 `ff7a310f` | patch 4; decide F13; resolve `city-lounge.tsx` | One hunt, one cooking round, the Lounge | A shot or order vanishes |
| 7 | 1058 `09799d34` | decide on stick assist and zoom; patch 3 | Walk a crop row with the thumb, on each side | Farmer walks where not pointed |
| 8 | 1053 `69ddfa51` | decide F2 and F7; fix F14 and F9; migration `20261230013000` | Gift and talk on an old save and a new one | A gift refused without a reason |

Steps 1 to 3 do not depend on each other. Patch 3 goes with whichever of 1056 and 1058 merges second. The two conflict
resolutions are written out in the review; if 1053 merges before 1054, resolve it on 1054 instead. Merge the review's own
pull request last.

1053's migration has an older timestamp than the last applied one, so `supabase db push` is likely to refuse it without
`--include-all` (not tested). Applying it through the connector, as this project has done, avoids that. Then rename the
file to the recorded version.

## If something breaks

Revert the merge commit in a new pull request; that redeploys the previous code. Leave migrations in place: they add to
the schema and the previous code runs with them. Fix forward with a new migration if one is wrong. Do not edit an applied
migration.

## Physical devices

1058 adds a device checklist, `docs/stackacres-physical-device-checklist.md`. Run it after step 7, and add:

- the smallest phone available, sideways: the farm menu button is on screen with the next-step tag showing;
- ten minutes in the city at night in the rain: frame rate and heat;
- a sound check of the rain, which nobody has listened to.
