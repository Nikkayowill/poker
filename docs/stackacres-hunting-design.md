# The hunt

Kayo asked for hunting to be rebuilt on 27 December 2026: organic, intuitive, and a full scoped mini game beside the cooking ones. This is how it plays, who decides what, and what it costs.

It replaces the old hunt, where one animal stood in a ring that shrank and a tap in the green was the whole of it.

## How it plays

A hunt starts where it always did: the brush in the Deep Woods, or **Track game** in the Far Field. It has three parts, and one line of help at the top says what to do in each.

**1. Follow the trail.** Prints wind off through the trees. More of them show as he follows. The animals stay out of sight until he is close.

**2. Stalk.** Deer, boar and rabbits live in small bands with young ones among them. One rule carries it: *move while their heads are down, freeze when one looks up.* Then it gets richer.

- He drops to a creep by himself near them. A ring from each footfall shows how far it can be heard.
- Leaves blow across the screen. That is the wind, and it carries his scent.
- Trees hide him. Rain covers his noise. Night shortens their sight.
- Deer see best, rabbits hear best, boar smell best.
- Put up, they run once, leave deep prints and settle further on. The second time they are gone.
- A boar put up too close charges past him first.

**3. The shot.** The first one in reach gets an arrowhead over it. He can shoot from there, or creep nearer for a bigger, calmer target and a better score. Tapping it opens the close-up: hold to draw, drag to aim, let go. The aim breathes, tired arms shake, wind pushes the arrow and a walking animal needs leading. There are two arrows. A miss startles it, and it gives him one more chance.

Then the score, in the kitchen's words: Stalk %, Shot % and **Perfect**, **Well done**, **Not bad** or **It'll do**.

**Practice the shot** is free, as often as wanted, from the Far Field's hunting guide and the Supply Store. **Easy aim** gives a bigger mark and no prime cut, as before.

## What it never does

- No animal is wounded. An arrow is clean or it misses.
- A young one can't be taken. The bow never offers it.
- No blood.

## Rules that did not change

Energy per hunt, Hunting Tags and their price, yields, prime cuts, pelts, Hunting XP and the longbow's level are all as they were. No Gold moves in a hunt. One hunt still brings home one animal at most.

One thing did change: without a tag the trail is always a rabbit's. Before, he could find a deer, pay nothing and be told he couldn't take it.

Deer are likelier in the first and last light, boar at night.

## Who decides

- `start-hunt`: the server picks the animal and a seed, and spends the energy.
- `lib/stackacres/hunt-band.ts` moves the band in the browser. It only decides how near and how calm the animal is.
- `lib/stackacres/hunt-shot.ts` is the whole shot as plain arithmetic on the seed. The browser plays it. `take-shot` sends when each arrow was drawn, when it was loosed and where it pointed, and **the server plays the same shot again** to decide.
- The stalk score comes from the browser, so it is held between 0 and 100 and can only make the target bigger or smaller. A cheat gets the largest honest target and still has to hit it.

A hunt in progress keeps the shape it had in the save, so there is no migration.

## Tuning

All of it sits at the top of `hunt-band.ts` and `hunt-shot.ts`. A simulated hunter on the two real maps gives these, 40 hunts each. "Careful" stops the moment a head comes up. "Careless" never stops.

| | Careful gets a shot | Careless gets a shot | Typical stalk |
|---|---|---|---|
| Deer | 37 to 40 in 40 | 14 to 15 in 40 | 11 to 13 s |
| Boar | 38 to 39 in 40 | 11 to 22 in 40 | 12 to 18 s |
| Rabbit | 40 in 40 | 9 to 18 in 40 | 12 to 19 s |

A person reacts later than the simulation does, so real numbers will be lower and the stalk longer. Kayo's hands are the real test.

## Drawing

Every animal is drawn by code from a small skeleton (`quarry-rig.ts`), in the farm's own outline and colors. The map bakes the poses once into a sheet, and the close-up draws the same skeleton large. There are no new image files.

## Not built yet

Animals you come to know by sight, a journal, and pressure on woods that are hunted too often. They are in the [roadmap](stackacres-living-world-roadmap.md).
