# A hen that pays for itself

**Proposed, not changed.** Rent a hen for 25 Gold instead of 35. It is `hen.seedCost` in `lib/stackacres/catalogue.ts`.

## Why

`lib/stackacres/market.test.ts` holds the game to one rule: renting any animal should "pay a little". It compares the rent
with what the goods sell for and leaves out feed. With feed counted, the hen is the only animal that breaks it.

| One rented batch, on bought feed | Rent | Feed | Sells for | Result |
| --- | --- | --- | --- | --- |
| **Hen at 35 (now)** | 35 | 16 | 48 | **loses 3** |
| **Hen at 25** | 25 | 16 | 48 | **earns 7** |
| Feeder Pig, 2 hours | 250 | 64 | 600 | earns 286 |

The hen and pig at today's prices were measured in the running game. A sheep (170 for 240 of fleece) and a cow (670 for 960
of milk) have room for their feed at 16 a serving; that is from the price tables, not played.

## What each rent would do

| Rent | On bought feed | On one Spinach | Buy to keep |
| --- | --- | --- | --- |
| 35 (now) | loses 3 | earns 23 | 1,750 |
| 30 | earns 2 | earns 28 | 1,500 |
| **25** | **earns 7** | **earns 33** | **1,250** |
| 20 | earns 12 | earns 38 | 1,000 |

- **25 is enough to feel like a gain and still small.** Growing Spinach stays the better way.
- **Buying a hen to keep gets cheaper too.** That price is always 50 times the rent. Holding it at 1,750 would need a rule of its own.
- **It cannot run away.** A coop starts with room for three hens. Three on Spinach would earn 99 Gold a farm day, up from 69, and each needs feeding by hand every batch.
- Nothing in a saved farm changes. Anyone who already bought a hen for 1,750 paid 500 more.

## What it does not fix

The coop costs 2,500 Gold. At 25, three hens on bought feed earn 21 a batch, so the coop takes about 119 batches to pay
back, near 30 hours of play. On Spinach it is about 25 batches, a little over six hours. The coop is bought because hens
are nice to have, not for the money. If that should change, the coop's price is the thing to look at.

## If approved

Change the one number, update the three tests that name 35 and make the "pay a little" test count feed, so this cannot slip
back in. With 25 tried in place, those three were the only failures among 2,524 farm tests.
