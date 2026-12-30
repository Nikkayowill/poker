# StackAcres progression analysis, 30 December 2026

Model output from `pnpm run simulate:acres`, 1,000 starting Gold, not measured play. Read
[how the model works](stackacres-economic-simulation.md) before quoting a number. "Real day" is a calendar day of
the scenario's play; a farm day is 15 minutes.

## The ten scenarios

| Scenario | Plays (min a day, visits) | Real day it first holds 10k | 100k | 1M | Gold after 100 farm days | after 365 |
|---|---|--:|--:|--:|--:|--:|
| New farmer | 20, 1 | 10 | 71 | not in 183 days | 70k | 264k |
| Casual | 30, 2 | 7 | 16 | 48 | 593k | 3.2M |
| Dedicated farmer | 120, 4 | 1 | 3 | 7 | 1.57M | 9.4M |
| Livestock | 60, 4 | 3 | 10 | 41 | 300k | 1.6M |
| Fisherman | 60, 2 | 14 | 53 | not in 61 days | 39k | 179k |
| Chef | 60, 2 | 3 | 13 | 48 | 216k | 1.3M |
| Business owner | 45, 3 | 3 | 36 | not in 82 days | 93k | 939k |
| Entrepreneur | 90, 3 | 1 | 8 | 18 | 218k | 3.7M |
| Passive investor | 15, 1 | 9 | 55 | 151 | 28k | 2.8M |
| Optimizer | 120, 6 | 1 | 1 | 8 | 1.49M | 13.8M |

Balances dip after big purchases. "First holds" is the first time the wallet reached the figure.

## Wealth steps

| Gold | What it opens | Does money still matter? |
|---|---|---|
| Start to 1k | Seed, first beds, Feed Grinder (200), Oven (500) | Yes |
| 1k to 10k | Every other machine, a hen (1,750), sheep (8,500), Greenhouse | Yes |
| 10k to 50k | Cows, Bigger Barn, Bakery and Lounge (40k), first city homes, Iron Shovel (45k) | Yes |
| 50k to 100k | Restaurant (60k), Market (100k, or nothing down with a loan) | Yes |
| 100k to 1M | 17 homes (340k), Golden Spade (250k), revival projects | Less each week |
| Above 1M | Nothing new in the farm | No |

The one-off things listed in the shops and town come to about 1 million Gold, plus revival projects and extra
animal room. A player who farms crops seriously passes that in one to three weeks of real time. After it the only
farm sinks are seed, feed, wages and land maintenance.

## When things become affordable

- **First machine:** the first farm day, for every scenario.
- **First animal:** real day 1 or 2 for scenarios that want one. Renting a hen costs 35.
- **First business:** the Market needs no Gold at all with its loan. Bought for cash in the scenarios, the first
  Bakery, Lounge or Market lands on real days 3 to 5 for players with about an hour a day, 12 for the casual
  player and 45 for the passive investor. The new farmer never aims for one.
- **Land:** acres start at 300 and are optional: about 10,000 soil tiles are free before buying any.

## Ways to earn

| Activity | Gold per active minute, beginner to expert | Limit |
|---|--:|---|
| Paid kitchen shift | 59 to 79 | 6 orders a farm day per unowned venue |
| Hunting | 11 to 65 | Energy |
| Fishing | 10 to 40 | Energy |
| Crops | far higher once sprinkled | Visits, not minutes |

Shifts, hunting and fishing matter early and stop mattering once crops are laid out. Crops are the pressure: a
player who wants Gold has one best answer. Animals are second (hogs and steers), businesses third.

## Crops

Profit per bed per growing day, watered by hand: corn 17.4, eggplant 17.2, green bean 14.2, broccoli and celery
12.9, carrot 12.0, pepper, bell pepper and tomato 11.6, wheat 6.3. Lettuce, spinach, radish, onion, cabbage and
potato earn 1 to 2.2, and 0 to 0.6 sprinkled. Carrot is a good beginner crop (1 Gold seed). The other 1 Gold crops
are only worth growing for a recipe or an order.

Out of season a crop grows slower, which the model includes. The Greenhouse does not pay back for a player with two
visits a day, because open beds are free and unlimited.

## Animals

| One batch, fed on time | Profit | Break-even batches |
|---|--:|--:|
| Hen, rented | -3 | never |
| Hen, owned (1,750) | 32 | 55 |
| Sheep, rented | 38 | |
| Sheep, owned (8,500) | 208 | 41 |
| Cow, rented | 242 | |
| Cow, owned (33,500) | 912 | 37 |
| Hog (250) | 630 | |
| Steer (1,000) | 2,368 | |

Hogs and steers are far the best return on Gold: six of either pay for themselves within a real day.

## Businesses

Per real day, after wages. "Grown" charges the farm's ingredients at their sale price.

| Business | Unstocked or bought-in | Grown |
|---|--:|--:|
| Market | 1,578 (empty shelves) | 12,864 (eggplant) |
| Bakery | -1,836 (delivery) | 2,844 (bread), 6,594 (cake) |
| Restaurant | -1,200 (delivery) | 2,972 (bread), 6,582 (cake) |
| Lantern Lounge | 0 | up to 2,256 |
| 17 city homes | 10,200 | |

## Long-term gaps

1. Nothing to save for after about a million Gold.
2. Money does not depend on skill or variety once beds are laid.
3. The same harvest and replant loop carries the whole late game.
4. Fishing and hunting never catch up, so they read as side activities.

No new mechanics are proposed here.
