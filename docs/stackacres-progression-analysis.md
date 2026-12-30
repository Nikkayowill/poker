# StackAcres progression analysis, 30 December 2026

Model output from `pnpm run simulate:acres`, 1,000 starting Gold, not measured play. Read
[how the model works](stackacres-economic-simulation.md) before quoting a number. "Real day" is a calendar day of
the scenario's play; a farm day is 15 minutes.

## The ten scenarios

| Scenario | Plays (min a day, visits) | Real day it first holds 10k | 100k | 1M | Gold after 100 farm days | after 365 |
|---|---|--:|--:|--:|--:|--:|
| New farmer | 20, 1 | 9 | 66 | not in 183 days | 77k | 288k |
| Casual | 30, 2 | 4 | 16 | 47 | 600k | 3.2M |
| Dedicated farmer | 120, 4 | 1 | 6 | 18 | 193k | 2.8M |
| Livestock | 60, 4 | 3 | 11 | 42 | 294k | 1.5M |
| Fisherman | 60, 2 | 5 | 52 | not in 61 days | 37k | 186k |
| Chef | 60, 2 | 2 | 13 | 48 | 212k | 1.3M |
| Business owner | 45, 3 | 2 | 36 | not in 82 days | 96k | 949k |
| Entrepreneur | 90, 3 | 1 | 11 | 26 | 158k | 2.4M |
| Passive investor | 15, 1 | 4 | 55 | 150 | 27k | 2.8M |
| Optimizer | 120, 6 | 1 | 2 | 14 | 100k | 4.7M |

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
animal room. A player who farms crops seriously passes that in two to four weeks of real time. After it the only
farm sinks are seed, feed, wages and acre upkeep.

## When things become affordable

- **First machine:** the first farm day, for every scenario.
- **First animal:** real day 1 or 2 for scenarios that want one. Renting a hen costs 35.
- **First business:** the Market needs no Gold at all with its loan. Bought for cash in the scenarios, the first
  Bakery, Lounge or Market lands on real days 3 to 5 for players with about an hour a day, 12 for the casual
  player and 44 for the passive investor. The new farmer never aims for one.
- **Land:** acres start at 300 and are optional: about 10,000 soil tiles are free before buying any.

## Ways to earn

| Activity | Gold per active minute, beginner to expert | Limit |
|---|--:|---|
| Paid kitchen shift | 59 to 79 | 6 orders a farm day per unowned venue |
| Hunting | 11 to 20 | Energy, and three tags a game week |
| Fishing | 10 to 40 | Energy |
| Crops | far higher once sprinkled | Visits, not minutes. 60% pay after 50,000 Gold a real day |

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

A bought animal retires after 140 batches (hen), 120 (sheep) or 96 (cow), and pays for itself in 55, 41 or 37. That
holds however its owner plays ([figures](stackacres-balance-recommendations.md)).

Hogs and steers are far the best return on Gold: six of either pay for themselves within a real day.

Sheep and cows also take a straw at every feed, and straw only comes from wheat, 3 a bed. So each 3 feeds need a
wheat bed. The simulator plants those first. It costs the two herd scenarios 1 to 2% over 365 farm days.

## Businesses

Per real day, after wages. "Grown" charges the farm's ingredients at their sale price.

| Business | Unstocked or bought-in | Grown |
|---|--:|--:|
| Market | 1,578 (empty shelves) | 12,864 (eggplant) |
| Bakery | -1,836 (delivery) | 2,844 (bread), 6,594 (cake) |
| Restaurant | -1,200 (delivery) | 2,972 (bread), 6,582 (cake) |
| Lantern Lounge | 0 | up to 2,256 |
| 17 city homes | 10,200 | |

## Running a business

One real day, one farm, from the game's settlement functions. "Margin" is net over takings.

| Case | Bakery net | Restaurant net | What happens |
|---|--:|--:|---|
| Farm supplied, full crew, away (cake) | 6,594 | 6,582 | 75 plates, about 20,200 takings, 1,056 wages, 12,600 of goods used, margin 33% |
| Farm supplied, cook only, away (cake) | 7,266 | 7,193 | Same plates, 384 wages |
| Bought from the Market, away (best dish) | -1,836 | -1,200 | 3,840 or 1,200 paid for ingredients, takings do not cover them |
| No crew, away | 0 | 0 | Nothing is served and nothing is used |
| Empty fridge | 0 | 0 | Takings stop when the food runs out. Wages never exceed takings |

For cake the farm must supply eggs and milk in bulk, which takes a large herd. A day's fridge is the working
capital: about 12,600 Gold of goods grown, or 1,200 to 3,840 bought. It turns over once a day.

| Other case | Per real day |
|---|--:|
| Market, empty shelves | 1,578 |
| Market, 10 eggplant on the shelves | 2,348 |
| Market, stocked all day with eggplant (342 sold) | 27,912 paid, 12,864 above selling them raw |
| Lantern Lounge, 48 cakes | 2,256 |

A player working the floor in person is not simulated: it depends on how fast they serve. They keep the wages
they would have paid. Owning several businesses adds their results, but both cake kitchens draw on the same eggs
and milk, so their figures cannot simply be added.

In the away results, a server and a host add wages and no takings. They matter only while the player is there.

## Machine chains

| Chain | Sold raw | Sold made | Supply Board | Machine time |
|---|--:|--:|--:|--:|
| 3 wheat to 1 flour | 21 | 24 | 26 | 20 s |
| 1 flour to 2 bread | 24 | 26 | not ordered | 30 s |
| 3 milk to 1 cheese | 360 | 400 | not ordered | instant |
| 4 wool to 1 cloth | 160 | 170 | not ordered | instant |
| 2 cloth to 1 blanket | 340 | 380 | 425 | instant |
| 2 eggs, 1 milk, 1 flour to cake | 168 | 190 | not ordered | 45 s |
| stew | 14 | 14 | 17 | instant |

Processing adds 0 to 14% over selling the inputs. Machine time is seconds, so no machine is a bottleneck: the
inputs are. A machine's money case rests on unlocking seeds, recipes, energy food and kitchen dishes more than
on its own added value. The Bakery and Restaurant are where made goods earn real margins.

## Community and Grocery Supply Board

- **What it asks for:** flour, seven fresh-trade crops, three fish, stew, the pies, the fish dishes, venison stew
  and wool blankets. 19 goods in three sizes, 57 orders. Only goods the farm can produce are drawn.
- **First order:** the smallest size, preferring a crop already held, then any crop, then the commonest fish.
- **Pay:** 1.25 times the list value, rounded down once per order. For made goods the value is that of the raw
  inputs, so flour pays 26 against 24 sold. Land maintenance owed comes out of it first.
- **Against selling:** town prices for crops worth 10 or more move up to 12%, so the board's advantage over
  selling on the day runs from about 12% to about 42% for those.
- **Influence:** 10, 25 or 60 by size. One order is open at a time and one can be passed each UTC day.
- **Restoration:** four places, three stages each at 3,000, 8,000 and 20,000 Gold plus wood and stone, 124,000 Gold
  in all. The Market's stages need 20, 60 and 150 units delivered and the Shelter's 8, 25 and 60.

The board is the only route to those delivery counts, so it serves the town story as well as income. No change to
its premium is proposed.

## Long-term gaps

1. Nothing to save for after about a million Gold.
2. Money does not depend on skill or variety once beds are laid.
3. The same harvest and replant loop carries the whole late game.
4. Fishing and hunting never catch up, so they read as side activities. Hunting pays least of all, half of fishing for
   an expert: a tag is 50 Gold and an ordinary deer sells for 44.

No new mechanics are proposed here.
