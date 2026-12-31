# StackAcres release plan

Heads and findings are in the [integration review](stackacres-integration-review.md). Merging into `main` deploys.

## Before each merge

- Check the pull request's head still matches the review. A moved head needs another look.
- Apply a migration, and confirm it, **before** merging the pull request that needs it.

## Order

| Step | PR | First | Check after the deploy | Pause if |
|---|---|---|---|---|
| 1 | this pull request (includes 1057 `0f0da5b6` and 1063 `cfc7fa0b`) | nothing | Walk every map; night, rain and snow on a phone; the cache header | Stutter, heat, anything missing or garbled |
| 2 | 1060 `f7ecbcde` | patch 9; **apply its three migrations** | Buy seed, sell at a counter, pick a crop, sleep | A purchase or harvest counted twice |
| 3 | 1054 `8b3dfa6c` | F26; confirm F12, F21; **apply `20261230212413`** | Night fees; an old animal's page | Fees or ages differ from the text |
| 4 | 1065 `d794c50b` | patch 10; resolve the 1054 conflicts; freeze OK | A round-up; a full pen | Animals stick or jitter |
| 5 | 1056 `f3a0c91c` | patch 2; confirm the Stew Pot price | A new farm on the smallest phone: menu opens | Any HUD key off screen |
| 6 | 1061 `4644eb7c` | patch 4; decide F13; resolve `city-lounge.tsx` | One hunt, one cooking round, the Lounge | A shot or order vanishes |
| 7 | 1058 `c3c9bdd0` | patches 6 and 3; owner decision | Thumb stick on each side; a real controller | Farmer walks where not pointed |
| 8 | 1053 `12f91fe5` | patch 7; F14, F9, F27; decide F2 and F7; **apply `20261230220859`** | Gift and talk on an old save and a new one | A gift refused without a reason |

Steps 1 and 2 do not depend on each other. Patch 3 goes with whichever of 1056 and 1058 merges second. Conflict resolutions
are in the review, written for this order. A head that has moved needs another look first.

The migrations for 1053 and 1060 are older than the last applied one, so `supabase db push` is likely to refuse them without
`--include-all` (not tested). Applying through the connector, as this project has done, avoids that. Then rename each file
to the recorded version.

## If something breaks

Revert the merge commit in a new pull request; that redeploys the previous code. Leave migrations in place: they add to
the schema and the previous code runs with them. Fix forward with a new migration if one is wrong. Do not edit an applied
migration.

## Physical devices

1058 adds a device checklist, `docs/stackacres-physical-device-checklist.md`. Run it after step 8, and add:

- the smallest phone available, sideways: the farm menu button is on screen with the next-step tag showing;
- ten minutes in the city at night in the rain: frame rate and heat;
- a sound check of the rain, which nobody has listened to.
