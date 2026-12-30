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

## A finished animal can be collected, hungry or not

**Approved by Kayo and changed on 30 December 2026.** A hen is due another meal a minute or two after its eggs are ready.
Until this change a hungry animal answered "Feed them first", so anyone a few minutes late paid for a second feed that bought
nothing, and a rented hen on bought feed lost 9 Gold even at the lower rent. Now 7 is what it earns whenever it is collected.

- Hunger still stops an animal that is part way through its batch.
- Rented sheep and cows gain too: they finish just as a meal falls due, so they need one feed and one Straw fewer.
- A kept animal still owes that meal. It starts its next batch hungry, counted from the collection and not before, so it
  costs what it always did. With a Feed Silo the meal is served as it is collected, and the Silo no longer feeds an animal
  that is waiting to be collected.
- A finished animal cannot be fed. That also stops a finished hen being given Spinach over and over for more eggs.
- Hogs and steers are as they were: their last meal adds weight before they are sold.

The rule is `finishedBeforeHungry` in `lib/stackacres/units.ts`, shared by the server and the screen.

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
feeds that fall due before the batch is finished. Straw for sheep and cows is not counted, as no shop sells it.
