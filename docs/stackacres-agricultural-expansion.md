# StackAcres agricultural expansion

Kayo approved these on 2026-12-30. This says what was built, what was left out and why.

## What is built

| Proposal | Built | Left out |
| --- | --- | --- |
| Know your animals | Name over the animal beside the farmer. A greedy hungry animal notices from further off and comes faster. A note when everyone is family | The trough itself: it needs art |
| Bloodline book | Family tree (grandparents, parents, young) on the animal's page. A visiting sire each farm year. Coats seen here: twelve to find, kept after an animal leaves, naming who is known to carry one still missing | Visits between players |
| Produce quality | Condition, from days of care running, shown on the animal's page and judged at the fair. Nothing is stored in inventory | Any price premium or recipe use: that is a new Gold source and needs a cap first |
| Farm fair | One hen, sheep and cow each farm season, placed at once, ribbon kept in the herd book. The judges' marks are shown before entering, with what would raise them | Crop entries and a town board of winners |
| Working dog | The guard dog gets up to 25% faster and wider over ten round-ups. Kept in that browser only | Server-kept training |
| Specialisation | Not built: wait for professions to settle | |

## Gold

Both new prices are sinks. Nothing here pays Gold.

| Thing | Price | Constant |
| --- | --- | --- |
| Visiting sire | What buying one of that kind costs: hen 1,750, sheep 8,500, cow 33,500 | `studPrice` in `lib/stackacres/stud-and-fair.ts` |
| Fair entry | 150 | `FAIR_ENTRY_FEE` |

A sire's traits are rolled like a bought animal's (0 or 1), so he is never a short cut to a bigger batch.
Fair places: condition (0, 12, 24, 36), 4 per trait point, 10 for being in its prime; first 70, second 52,
third 34, otherwise commended. Kayo confirmed both prices on 2026-12-30; the judging points are proposals.

## Database

`20261230123311_stackacres_stud_fair_greenhouse.sql` adds the ribbons table and two functions, returns ribbons
and every coat the farm has had from `read_homestead_herd`, and puts the Greenhouse's six-bed cap back in the stocking trigger. It is additive.
Until it is applied the sire and the fair are not offered and the rest of the farm is unchanged.
Tested on a throwaway Postgres 16 (`lib/server/stackacres-stud-fair.sql.test.ts`).
