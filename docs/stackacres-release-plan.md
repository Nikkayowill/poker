# StackAcres release plan

Heads and findings are in the [integration review](stackacres-integration-review.md). Merging into `main` deploys.

## Before the first merge

- Check each pull request's head still matches the review. A moved head needs another look.
- Apply a migration, and confirm it, **before** merging the pull request that needs it.

## Order

| Step | PR | First | Check after the deploy | Pause if |
|---|---|---|---|---|
| 1 | 1057 `47582caa` | nothing | Night and rain on a phone: smooth, text readable | Stutter or heat |
| 2 | 1060 `dab0d345` | nothing | Buy seed, sell at a counter, sleep | A purchase shows twice or a sale pays nothing |
| 3 | 1054 `1ae9f83b` | confirm the hen-room fee and the empty-pen change | Night summary fees on a farm with and without hens | Fees differ from the text |
| 4 | 1061 `ae8be282` | step 2; patch 4 | One hunt, one cooking round | A shot or order vanishes |
| 5 | 1055 `102f6682` | patch 1; migration `20261230120000` | Barn, greenhouse, Feed Silo | Repeated error messages |
| 6 | 1056 `2398cbfc` | patch 2; merge `main` and keep both sprint sections | A new farm on the smallest phone: menu opens | Any HUD key off screen |
| 7 | 1063 `4bd53f7b` | after step 6; patch 5 | Walk every map at each zoom; a first sale on a new farm; night by water | Anything missing on screen, or a garbled character |
| 8 | 1058 `df0dd2db` | decide on stick assist and zoom; patch 3 | Walk a crop row with the thumb; second thumb on the belt | Farmer walks where not pointed |
| 9 | 1053 `bb8f412b` | owner decisions F2 and F7; migration `20261230013000` | Gift and talk on an old save and a new one | A gift refused without a reason |

1063 can merge earlier if wanted. Patch 5 then travels with 1056, which merges second.

Steps 1 to 3 do not depend on each other. Patch 3 goes with whichever of 1056 and 1058 merges second.
Steps 7 to 9 do not depend on each other. Patches are for each pull request's author to take; merge the review's own pull
request last.

1053's migration has the older timestamp. If 1055's is applied first, `supabase db push` is likely to refuse 1053's without
`--include-all` (not tested). Applying it through the connector, as this project has done, avoids that.

## If something breaks

Revert the merge commit in a new pull request; that redeploys the previous code. Leave migrations in place: both add to
the schema and the previous code runs with them. Fix forward with a new migration if one is wrong. Do not edit an applied
migration.

## Physical devices

1058 adds a device checklist, `docs/stackacres-physical-device-checklist.md`. Run it after step 8, and add:

- the smallest phone available, sideways: the farm menu button is on screen with the next-step tag showing;
- ten minutes in the city at night in the rain: frame rate and heat;
- a sound check of the rain, which nobody has listened to.
