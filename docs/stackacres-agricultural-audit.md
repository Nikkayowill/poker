# StackAcres agricultural audit

30 December 2026 (UTC). Audited from `origin/main` at `f18bb260`, then rebased onto `eac387b7` (#1049, #1050, #1051). Scope: crops, livestock, herds, breeding, feeding,
machines and automation. Companions: [simulation](stackacres-agricultural-simulation.md) and
[expansion notes](stackacres-agricultural-expansion.md).

## How it was checked

- Read the rule and service code for each system.
- Wrote failing checks for the defects that were fixed, or reproduced them with a temporary probe.
- Played many farm days through the real server actions (see the simulation).
- Opened a fresh farm and a stocked practice farm in Chromium at phone landscape size, and compared the barn
  sheet on `main` and on this branch.
- **Not done:** a hand-played season, a real phone, or any test against Postgres. Animal movement was checked
  by unit tests, by a movement model at 12 to 60 frames a second, and for 20 seconds in the game with a dog.

## What is there

- **Crops:** 16 crops over 1 to 8 farm days, daily watering (wheat needs none), rain, seasons, soil
  enrichment, sprinklers in two sizes, a Greenhouse (6 beds, 30% faster), rows and group actions.
- **Animals:** hens, sheep and cows to own or rent; hogs and steers raised for the sale barn. Meals on a
  clock, tending with a streak bonus, temperament, open pens with a chance of wandering off, round-up.
- **Breeding:** a herd book with names, ages, three traits, coats, seasonal pairing, young, kin rules, old age
  and a remembered list. Animals only age on days the player acts.
- **Machines:** Feed Grinder, Dairy, Loom, Oven, Stew Pot, Kitchen Counter, Feed Silo, Bigger Barn, coop,
  sprinklers and Earl the hired hand.

## Assessment

Farming has more depth than it shows. The herd book is the strongest part: a named animal with parents, a
coat and children is something a player can get attached to, and aging only on days played is kind. The Silo,
sprinklers and Earl give a clear path out of chores.

What holds it back:

- Animals are hard to tell apart in the world. There are no name labels, temperament differences are subtle,
  and "First to the trough" has no trough behind it.
- The family tree stops after two generations without outside blood, and nothing says so.
- Most crops differ only in numbers. Several have no recipe or feed use.
- Early raw crops earn almost nothing.
- The farm is mostly one player's loop; nothing farmed is shown off to anyone.

## Fixed on this branch

| Defect | Effect before | Fix |
|---|---|---|
| Rented animals could pair, and aged | Two cheap rentals produced young the player owned outright | No herd-book life for rentals; pairing refused |
| Herd could wander off on the Far Field | "Away" rolls ran on a map with no open-pen rule to close | Far Field skipped |
| Fence or sprinkler could be placed on an animal's square | Animal stuck inside the piece | Refused on client and server |
| Animals walked through fence corners, or stayed stuck in a piece placed around them | Herd outside its pen | Diagonal corner check, step out to nearest open ground |
| Hens could appear inside a fence | Same | Spawn spot checked |
| Animals stranded after a round-up stopped with no clear way home | Animal left out | Fades back to its spot |
| The dog on a round-up ran at the fence behind the herd and turned back and forth 45 to 130 times a minute at 20 frames a second or more, and set the herd turning too | A shaking dog and a restless herd | It goes as near as the ground allows, turns its head over a few frames and waits when hemmed in. Under 2 a minute now |
| Long frames made driven animals overshoot | More turning back on slow phones | A round-up is stepped in slices of 34 ms or less |
| A full pen said "make a space" and not how | A young one waited and the player had no next step | The animal's page sells the extra place at the price it already had, and names the other ways |
| The seed picker showed a name and a count, so the season and weather advice was only at Cora's stall | Seed planted out of season and slow, with no sign why | Days on every seed, in red as "slow" or "risky" (weather due to take one). The server, stall and picker read one rule |
| A crop that weather had cost one from never said so | A short harvest looked like a fault | Tapping it says so, until hand watering has made it up |
| Greenhouse beds showed "% grown" | Not something to plan by | Days left, and the days on each seed before sowing |
| An animal set down inside another tried to walk out through it, was refused, and walked on the spot for ever | Overlapping, frozen animals in tight pens | It may push past to get out, either of the two may move, and no walk lasts over 12 seconds. Under 1% of the time in the movement model |
| A young animal wandered as if its mother were a stranger | The herd did not look like a family | It keeps by her, usually lies down when she does, and has the odd run about |
| Ray's tip never mentioned a young one waiting, or that a pairing season was on | A missed season costs a farm year | Both are tips now, the season as it opens and as it runs out |
| The Feed Silo fed animals on return without a word, and said nothing when the barn ran short | Hungry animals with a Silo standing there, and no reason given | It says how often it fed and what is short. Its Workshop card says whether the stores would last if the player left now |
| "While you were out" listed trees, bushes and pens but not the crops | The one thing a farmer opens it for | The beds and the Greenhouse head the list: ripe, dry, empty, or how long is left |
| Animals slept wherever they stopped, however far from each other | A herd that did not act like one | Each kind draws in at dusk and in the rain, inside its own pen |
| Nothing said a pen was unsafe until an animal had gone, and a closed pen over 36 squares counts as open | Fencing that looked right and still lost animals | Each animal's card says what is wrong: not closed, too big, or crowded. The Farm menu counts them |
| A hungry hog with no feed in the barn had two lines of its card drawn over each other | Unreadable | They stack |
| Beans enriching a bed was told only by a faint green tint | A bonus few would find | Said as they are picked, with which crops it helps |
| Six Greenhouse beds took up to 18 taps a round, each sowing waiting on the last | Tedious, and slowest on a poor connection | One tap waters, collects or sows every bed. The server counts beds and seed |
| The farm fair gave a place and no reason, and old ribbons showed only on the animal that won them | 150 Gold spent blind | The page shows the judges' marks, the place it would take and what would raise it. Ribbons are listed by season, and Ray mentions a likely first or second as the season closes |
| An animal at the end of its working life stopped giving without a word | Produce fell away and a place in the pen stayed taken | Its page counts the days left, Ray says when it rests, and warns a week ahead if none of its kind is younger |
| Earl picked Greenhouse beds and left them empty, though he "waters, picks and sows your beds" | A bare Greenhouse and a day's wage for it | He sows them again from the player's seed, as he does outdoors |
| Plain feed fills a hog or steer but adds no weight, and nothing said so | Gold lost with no way to know why | Its card warns when plain feed is all there is. The Bigger Barn also halves the meals it gains by; that fix is the economy branch's (#1054) |
| What the browser shows before the server answers was wrong in ten ways. A hen left hungry past her batch kept asking for a meal the server refused until the farm was read again; in a Bigger Barn a new animal's next meal showed too early; a seed sown in rain or under a sprinkler flashed dry; beans re-sown in their own bed showed too many days; a full pen, the last pen place and its wood were not known; a hen's Spinach egg was missing and then outlived its batch; ready goods were shown as collected from an animal that had since gone hungry | Numbers that jump a moment after a tap, and refusals for doing what the screen asked | Each guess follows the server's rule. `stackacres-guess-parity.test.ts` plays seeded random farm work through both and compares every field: 76 kinds of mismatch before, none across 300 farms of 120 steps after |
| An animal could be set down on a sprinkler, and a bed dug under one, though the first batch had stopped a sprinkler going on an animal | Animal stuck inside a solid piece | Refused both ways, in one rule for the server and the browser (`herd-ground.ts`) |
| In a round-up, one animal beaten to a square kept its own without holding it, so a third could be sent there and end up standing nowhere | Only from a request naming one square twice, which the game never sends | Whoever stays put holds their square |
| Setting an animal down, fencing it in or taking a fence away did not show at once who that sends off or brings home. The browser also ignored dogs, brush, sprinklers and paths when showing something placed, and a seventh Greenhouse bed | Things appeared, then vanished | Same rules as the server; the parity test now also covers the herd, fences, paths, the Greenhouse, rows of beds and the Mill (210 farms, no mismatch) |
| An animal moved to open ground at midday could "wander off in the night" at once | Loss for a move with no night in it | Safe until the next night (Kayo agreed). One already missing stays missing however it is moved, or that would bring it home free. Needs migration `20261230180423_stackacres_herd_moved.sql`, applied before the code goes live |
| A full pen could suggest sending away the very animal whose young was waiting for a place, and her card stopped saying it was there | The young one lost for good, unwarned | She is never the one suggested, her card keeps saying it, and saying goodbye warns first |
| The Feed Silo skips hogs and steers, yet its card said it "could feed everyone", and two tips said it feeds only hens | 12,000 Gold spent on a wrong idea of it | The card and both tips say who it feeds. The Workshop's own line is reworded on the economy branch (#1054) |
| Watering several beds that rain had just wet was refused | An error for a fair tap | Nothing happens and no water goes, as for one bed |
| Earl left a bed bare when its seed ran out, and never said | Empty beds while his wage went on | He says which seed is gone |
| Feed Silo ran only inside another action | A returning player saw hungry animals the Silo owed | Runs once when the player comes back |
| Enriched soil spent on a crop it could not speed up | The bonus was wasted on 1 and 2 day crops | Kept for a crop it helps |
| A row that could not be sown gave one vague refusal | Player could not tell seed from bed | Three reasons |
| Seed stall did not say which crops need water, and told wheat growers to water | Wrong advice | Stated per crop |
| Barn sheet did not show feed, Straw, pen room, rentals or why a hungry animal could not eat | Guesswork | Shown |
| Two animals could arrive with the same name | Two hens both called Clover | A new one takes a name nobody here has |
| A fence was refused with "an animal standing there" on a square that looked empty, because its animal had wandered | Baffling | It says an animal lives there and how to move it |
| A new Feed Silo skipped animals that were already hungry | It looked broken until each was fed once by hand | Fed from the player's stores as it is built, losing the hungry time as by hand (Kayo, 2026-12-30) |

No price, yield, rate or timer changed. The [expansion](stackacres-agricultural-expansion.md) adds one migration.

### Before and after

- Barn sheet: `main` lists animals only. This branch adds "0 feed and 200 straw in the stores. Hens 2 of 3 ·
  Sheep 2 of 3 · Cows 2 of 3.", marks rentals, labels young and resting animals, and says what a hungry one
  is missing.
- Silo: see the hungry-look counts in the [simulation](stackacres-agricultural-simulation.md).

### Save compatibility

Nothing stored changes shape. Young already born from rented parents stay owned. A rented animal with a name
or history keeps its name; its age, traits and family are no longer shown. A rented parent already expecting
can still be welcomed, since the pairing was paid for.

## Confirmed or likely defects left open

| Item | Owner | Note |
|---|---|---|
| Greenhouse 6-bed cap was a check before insert, not atomic | Fixed | `20261230123311` puts it back in the trigger, applied 2026-12-30 |
| A failed harvest credit is silent | Persistence | Read from the code; needs a database fault to show |
| Sowing on a square with no bed uses the lowest free bed | Kayo | An existing test says this is intended. Should it refuse? |
| Rain on days the farm was closed is not credited | Kayo | Design choice |
| Permanent crops keep the grow time they were bought with | Economy | |
| Feed Grinder starts flour from 3 Wheat on any Collect | Kayo | Deliberate and tested, with no setting; it can take wheat meant for hens |
| Since #1050 a farm with no Log Shelter must build the Workshop (500 Gold, 24 Wood, 12 Stone) to reach its machines | Kayo | Merged while this was in progress; please confirm it is intended. Not tried in play |
| Buildings and yard pieces can still be set down on an animal's square; the animal steps out | Buildings | |
| Taking a fence down can make an animal inside it "wander off in the night" at once | Kayo | A move no longer does; a fence still does, since it is what holds the pen |
| Grandparent and grandchild may pair | Kayo | Only parent/child and siblings are barred |
| A young animal is hungry the day it grows up | Kayo | |
| Open-pen settle does not check sprinklers or acre ownership | Persistence | Only a hand-made request can reach it |
| Animals that already share a default name keep it | Herd | Renaming somebody's animal for them would be worse |

## Recommendations

For the economy work: see the simulation's table. The three questions are the price of early crops, the gap
between animals and crops, and whether radish should return more than its seed.

For professions: husbandry XP already comes from feeding, which the Silo takes over. Give it from tending,
births and first-of-a-coat too, so automation does not end the skill.

## Shared with the economy branch (#1054)

Both branches touch the herd, so whichever merges second has these to settle:

- **Ageing.** #1054 ages grown animals by the batches they give, not by farm days. `workingDaysLeft` in
  `lib/stackacres/bloodlines.ts`, the "rest" news in `herd-news.ts` and the days left on the animal page count days, and
  must count batches instead.
- **Meal times.** #1054 moves `hungerWindowMs` to `barn.ts` and gives it the animal. `siloOutlook` in `feed-silo.ts` calls the
  old one.
- **Watering beds that are already wet.** Keep this branch's check, which covers every wet bed, and #1054's rain, which
  comes before it.
- **Wording.** Take #1054's Workshop lines for the Feed Silo and the Bigger Barn. Keep this branch's Silo outlook under them.
