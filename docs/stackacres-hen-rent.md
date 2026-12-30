# A hen that pays for itself

**Approved by Kayo and changed on 30 December 2026: 25 Gold, down from 35.** It is `hen.seedCost` in `lib/stackacres/catalogue.ts`.

## Why

`lib/stackacres/market.test.ts` holds the game to one rule: renting any animal should "pay a little". It compares the rent
with what the goods sell for and left out feed. With feed counted, the hen was the only animal that broke it.

| One rented batch, on bought feed | Rent | Feed | Sells for | Result |
| --- | --- | --- | --- | --- |
| **Hen at 35 (before)** | 35 | 16 | 48 | **loses 3** |
| **Hen at 25 (now)** | 25 | 16 | 48 | **earns 7** |
| Feeder Pig, 2 hours | 250 | 64 | 600 | earns 286 |

A lucky harvest, about one in 17, gives two eggs more. That adds 1.4 Gold to the average batch and is not in this table; a hen
at 35 still lost Gold on average. After the change one hen was rented, fed and collected in the running game: 25 paid, one
serving eaten. It happened to be a lucky one, 6 eggs for 72.

The hen at 35 and the pig were measured in the running game. A sheep (170 for 240 of fleece) and a cow (670 for 960
of milk) have room for their feed at 16 a serving; that is from the price tables, not played.

## Correction: this holds only if the eggs are collected at once

Found the same day, after the change. A hen is hungry again one or two minutes after its eggs are ready, and a hungry animal
answers "Feed them first" when you try to collect. The second feed buys nothing: it still lays 4 eggs.

| Rented hen at 25, measured in the running game | Feeds | Result on bought feed | Result on Spinach |
| --- | --- | --- | --- |
| Collected at 15½ minutes | 1 | earns 7 | earns 33 |
| Collected at 18 minutes | 2 | **loses 9** | earns about 31 |

So most players on bought feed still lose Gold, though 10 less than before. The feed figures in this page are the best case.
Sheep and cows finish at the very moment they get hungry, so they nearly always want the extra feed too. Their prices have
room for it.

**Proposed, not built: an animal that has finished can always be collected, hungry or not.** Hunger would still stop an
animal that is part way through. Tried in place, the rule is one condition in `isStackAcresUnitHungry` and all 2,525 farm
tests still passed. The Feed Silo, which goes on feeding a finished animal, and the hunger reminder would need to follow it.
It makes keeping animals a little cheaper: one feed a batch, and one Straw for sheep and cows.
Lowering the rent instead would take 15 Gold or less, which makes a hen to keep 750.

## What each rent would do

| Rent | On bought feed | On one Spinach | Buy to keep |
| --- | --- | --- | --- |
| 35 (before) | loses 3 | earns 23 | 1,750 |
| 30 | earns 2 | earns 28 | 1,500 |
| **25** | **earns 7** | **earns 33** | **1,250** |
| 20 | earns 12 | earns 38 | 1,000 |

- **25 is enough to feel like a gain and still small.** Growing Spinach stays the better way.
- **Buying a hen to keep gets cheaper too.** That price is always 50 times the rent. Two more prices are set from it, so they move too: pairing two hens is 500 (was 700) and a visiting sire for a hen is 1,250 (was 1,750).
- **It cannot run away.** A coop starts with room for three hens. Three on Spinach would earn 99 Gold a farm day, up from 69, and each needs feeding by hand every batch.
- Nothing in a saved farm changes. Anyone who already bought a hen for 1,750 paid 500 more.

## What it does not fix

The coop costs 2,500 Gold. At 25, three hens on bought feed earn 21 a batch, so the coop takes about 119 batches to pay
back, near 30 hours of play. On Spinach it is about 25 batches, a little over six hours. The coop is bought because hens
are nice to have, not for the money. If that should change, the coop's price is the thing to look at.

## What keeps it true

The "pay a little" test now adds the feed an animal eats while it works, bought by the sack, to its rent. It counts the
fewest feeds a batch can take, so it does not catch the late feed described above. Straw for sheep and cows is not counted, as no shop sells it.
