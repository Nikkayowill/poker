# StackAcres agricultural simulation

Run on 30 December 2026 (UTC) against the branch `feat/stackacres-agricultural-depth`. This is a model of a
player calling the real server actions. It is not playtesting and says nothing about how the farm feels.

## Reproduce

```
pnpm exec vitest run lib/server/stackacres-farm-days.sim.test.ts                   # 14-day smoke run, about 2s
STACKACRES_SIM=1 pnpm exec vitest run lib/server/stackacres-farm-days.sim.test.ts  # full run
```

The full run writes [the data file](stackacres-agricultural-simulation-data.json). Ids, random rolls and the
clock are seeded, and two runs of one build give byte-identical files.

## What the model assumes

- Every action goes through `runStackAcresAction` and the real services on the in-memory stores. No rule is
  copied into the test. Postgres functions are not exercised.
- A session is two farm days (30 minutes of play) once a real day, looked over every five minutes. So 100 farm
  days is 50 real days.
- The player harvests whatever is ready, refills beds in a fixed crop rotation, waters once a farm day, feeds
  what is hungry, tends once a real day and sells the surplus once a farm day.
- Each farm starts with 500,000 Gold, 200 Wood, 200 Stone and 6 Straw, so building is not gated on gathering.
  Both land sectors and the crop fields are open.
- Hens arrive without the coop and fences being placed. Walking, tapping and menu time are not modelled.
- Lucky-harvest extras are off. Town orders, the supply bus, gifts, restaurants and Earl are not played.

## Results

Net Gold is money in minus money out since day 0, including animals and buildings bought.

| Farm | Day 7 | Day 14 | Day 30 | Day 60 | Day 100 |
|---|---|---|---|---|---|
| Starter: 6 beds, carrot and wheat | 2 | 68 | 204 | 366 | 686 |
| Crop: 16 beds, five crops, stew pot and grinder | -2,145 | -148 | 146 | 5,769 | 9,488 |
| Mixed: 12 beds, 2 hens, 2 sheep, 2 cows | -98,673 | -94,618 | -86,366 | -65,390 | -29,383 |
| Mixed, with Feed Silo and Bigger Barn | -123,938 | -115,902 | -108,371 | -66,777 | 55,973 |

| Five farm years of breeding (silo and barn, new blood each year) | Day 100 | 168 | 224 | 280 |
|---|---|---|---|---|
| Net Gold | -41,656 | 136,470 | 232,707 | 369,969 |
| Young born | 11 | 14 | 17 | 20 |
| Deepest generation | 3 | 3 | 4 | 4 |

### Workload over 100 farm days (service calls; a row or batch action counts one per bed)

| Farm | Sow | Water | Harvest | Feed by hand | Tend | Sell |
|---|---|---|---|---|---|---|
| Starter | 300 | 294 | 294 | 0 | 0 | 49 |
| Crop | 444 | 1,359 | 428 | 0 | 0 | 86 |
| Mixed | 600 | 243 | 831 | 665 | 422 | 197 |
| Mixed with silo and barn | 600 | 240 | 1,189 | 515 | 603 | 294 |

Watering is the largest chore on a crop farm (about 14 beds a farm day at 16 beds). Sprinklers were left out
of the model and remove it. Feeding by hand is the largest chore with animals. The Silo only feeds when the
player returns or does something else first, so in the model it cuts hand feeding but does not end it.

### The Silo when the player returns

The browser now asks the Silo for what it owes as the farm opens (`run-silo`). The model plays about the same as
on `main`: looks that found a hungry animal on the Silo farm were 175 of 300 there and 167 here, and net Gold
at day 100 was 55,973 on both. The gain is the first look of a session, not the rest of it. An earlier draft of
this document claimed far more, from a version that ran the Silo before every meal by hand; that was dropped
because it took away feeding a bonus crop.

## Findings

1. **Two founders end a bloodline.** Children of one pair are siblings, and siblings and parent/child cannot
   pair. A third generation always needs an unrelated animal bought in, or a visit from the sire added after
   this run, which the model does not use. The pairing screen now says when everyone is family.
2. **A line is slow but it arrives.** With a new animal of each kind every farm year, great-grandchildren
   (generation 4) appear in the fourth farm year, about 112 real days at 30 minutes a day.
3. **A full pen is the normal state of a breeding farm.** Pens hold three of a kind, five with the Barn, and
   the model was told there was no room for a young one 370 times. Up to three more places can be bought for
   each kind (this model buys none). After that an animal has to go: kept animals cannot be sold. The animal's page now says all of this.
4. **Early crops barely pay.** See the table below.

## For the economy owner (Agent 5)

Nothing here was changed. Catalogue values per bed, no sprinkler, fertiliser or bonus, sold raw:

| Crop | Seed | Farm days | Yield × price | Gold per bed per farm day |
|---|---|---|---|---|
| Radish (starter) | 2 | 1 | 1 × 2 | 0 |
| Lettuce, spinach | 1 | 2 | 1 × 2 | 0.5 |
| Onion, cabbage | 1 | 3 | 1 × 2 | 0.3 |
| Potato | 1 | 3 | 3 × 1 | 0.7 |
| Wheat | 3 | 4 | 4 × 7, plus Straw | 6.3 |
| Carrot | 1 | 2 | 3 × 5 | 7 |
| Broccoli, peppers, celery, beans, tomato | 55 | 6 | 4 × 25 | 7.5 |
| Corn | 75 | 7 | 5 × 30 | 10.7 |
| Eggplant | 120 | 8 | 5 × 44 | 12.5 |

- Radish returns exactly its seed price. Several low crops exist mainly as ingredients or feed, which may be
  intended.
- Animals dwarf crops. In the model the Silo-and-barn herd averaged about 2,400 Gold of sales a farm day over
  100 days, the 16-bed crop farm about 185.
- The farm with Silo (12,000) and Barn (18,000) drew level with the same farm without them around farm day
  60 and was about 85,000 ahead at day 100. It also had more animals, thanks to the Barn.
- A newcomer's 2,000 Gold does not cover buying a hen and its coop, and their six beds earn about 7 Gold a
  farm day from raw crops in this model. Gathering, town orders and fishing were not modelled and may carry the early game.

## Limits

One seed per scenario, one play pattern, memory stores. Treat differences of a few percent as noise from the
pattern, and check any balance decision against a varied pattern first.
