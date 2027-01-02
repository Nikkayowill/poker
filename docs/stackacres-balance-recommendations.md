# StackAcres balance recommendations, 30 December 2026

Nothing below is applied unless its heading says Applied. Each needs the owner's approval, and several would lower what honest players earn. Figures
are model results ([method](stackacres-economic-simulation.md)), not measured play.

No P0 (Gold created wrongly or lost) and no P1 (a blocker or a wrong calculation still standing) was found. The
wrong figures that were found are fixed and listed in the [audit](stackacres-economic-audit.md#corrected-in-this-change).

## Applied · 1. Crops pay less after 50,000 Gold a day

Approved by Kayo on 30 December. The town counters pay a player full price for the first 50,000 Gold of crops each real day (UTC),
counted across their farms, then 60% (`crop-pay.ts`, `record_stackacres_sale_v2`). The counter says so once the line is near.
Only crops sold at a counter count: animal goods, cooked food, orders, the truck and the Market are untouched. Cooking crops is a way
round it, but a slow one: 200 greens make 450 Gold of salad. The rest of this section is the case as it was put, with the old figures.


- **Rule and value:** beds are free, sprinklers cost stone only, cap 60 (up to 1,440 beds), one tap harvests, town
  buyers take any quantity.
- **Source:** `sprinklers.ts` (`SPRINKLER_CAP`), `catalogue.ts`, `items.ts`.
- **Problem:** farm Gold dwarfs every other StackChips source. A new player starts with 2,000, the daily grant is
  1,000, the largest Gold pack is 500,000.
- **Reproduce:** `pnpm run simulate:acres -- --scenario dedicated --days 365`.
- **Affects:** every farming scenario, and all of StackChips since the wallet is shared.
- **Now:** after 365 farm days (31 real days) dedicated 9.4M, optimizer 13.8M, casual 3.2M.

| Proposed alternative | Outcome |
|---|---|
| `--set rule.sprinklerCap=20` | Dedicated 5.6M, optimizer 9.4M, casual unchanged |
| `--set rule.sprinklerCap=10` | Dedicated 2.6M, optimizer 5.4M, casual unchanged |
| `--set seed.eggplant=170 --set seed.corn=120` and tier 2 seeds to 80 | Dedicated 5.6M, casual 2.1M, optimizer 8.5M |
| Hard stop at 50,000 crop Gold a real day | Dedicated 0.5M, optimizer 1.6M, casual unchanged |
| **Recommended:** first 50,000 a real day in full, then 60% (`--set rule.cropFullGold=50000 --set rule.cropShareAfter=0.6`) | Dedicated 2.8M, optimizer 4.7M, entrepreneur 2.4M (from 3.7M), casual and the rest unchanged |
| Same, then 75% | Dedicated 5.0M, optimizer 8.1M |
| Same, then 50% | Dedicated 1.4M, optimizer 2.7M. Corn and eggplant stop paying for their seed |

- **What other games do:** EVE Online had the same unlimited pay for repeat work and made it
  [fall with use and recover](https://www.eveonline.com/article/qins3g/concord-introduces-the-dynamic-bounty-system) rather than stop.
  Farming Simulator's prices [drop at the place you sell and come back](https://www.gamepressure.com/farmingsimulator17/market-mechanisms/zf930c).
  Hypixel SkyBlock has a [hard daily limit](https://hypixelskyblock.minecraft.wiki/w/Shop), set so high few reach it, and raised it in 2025.
  Hidden or tight limits draw the anger: [Diablo Immortal](https://www.techradar.com/news/diablo-immortals-hidden-progression-caps-punish-free-to-play-players),
  and [Guild Wars 2](https://www.pcgamer.com/arenanet-guild-wars-2-diminishing-rewards), which loosened its own.
- **Our own history:** Kayo removed a flat 15,000 a day stop on 12 September 2026.
- **If built:** count it per player, not per farm, and show the price and when it recovers at the counter.

- **Unintended:** a cap takes away ground players have already watered and would need a plan for existing farms.
  Seed prices also slow early and casual players. Every option still leaves millions.
- **Confidence:** high that income is very large, medium on totals (they depend on assumed play).
- **Approval:** owner. Read real daily sale totals per account first.

## Applied · 2. Seventeen homes a player, not a farm

Approved by Kayo on 30 December (`HOME_LIMIT`). Anyone already over it keeps every home and its rent. Market tills stay per farm.


- **Rule and value:** 17 homes pay up to 10,200 a day, an empty Market 1,578; three save slots, one wallet.
- **Source:** `housing.ts`, `grocery-economy.ts`, `stackacres-save-slot-context.ts`.
- **Problem:** the direction document asks for capped passive income.
- **Reproduce:** compare the Market and home rows of `pnpm run simulate:acres`, times three.
- **Affects:** players who fill more than one slot.
- **Now:** up to about 35,000 a day for no work after roughly 1.3M spent.
- **Proposed:** count homes and tills across an owner's farms. **Outcome:** about 11,800 a day. Arithmetic, not
  simulated.
- **Recommended:** 17 homes per player instead of per farm, and leave the Market tills alone. Anyone over it keeps what they own.
  **Outcome:** about 14,900 a day. Small beside crops, but three full farms would pay more for no work than the casual player's
  26,000 a day, and it is easier to set before many players own homes.
- **What other games do:** Lost Ark shares one gold wallet across characters, as we do across farms, and
  [limits how many can earn](https://www.gamemeca.com/en/view.php?gid=1783170) per account; it plans to change that limit. GTA Online's
  business safes [stop at 250,000](https://www.ginx.tv/en/nightclub-safe-max-capacity-location) until emptied.
- **Unintended:** takes income from anyone who already built several farms.
- **Confidence:** medium. **Approval:** owner.

## P2 · 3. A kitchen on Market delivery loses money while unattended

- **Rule and value:** delivery costs 1.9 times sale value; unattended meals pay 1.25 times.
- **Source:** `restaurant-menu.ts` (`deliveryPrice`, `dishPrice`).
- **Problem:** an owner can lose money every day without seeing why.
- **Reproduce:** the Businesses table in the dashboard, "delivery" rows.
- **Affects:** business owners without a herd or crops for the menu.
- **Now:** -1,836 a day at the Bakery, -1,200 at the Restaurant.
- **Now shown:** each dish on the Menu tab lists what a plate sells for and, added here, what its ingredients cost
  delivered (bread 33 against 46), and the Till and Hiring tabs show what the food on hand will earn.
- **Proposed:** keep prices and see whether owners still lose money. If they do, warn when an order is placed.
- **Unintended:** none known.
- **Confidence:** high. **Approval:** owner, for the wording and layout.

## Applied · Animals age by batches

A grown animal now ages by one with each batch it gives, and by nothing else. Kayo approved the rule on 30 December
2026. The spans below were chosen by the engineer on the work: `LIVES` in `bloodlines.ts`, one number each.

- **Why:** age followed play and batches followed real time. One two-hour sitting aged a cow by many days for one
  batch, so the same 33,500 paid a casual owner and lost a keen one about 20,700.
- **Spans:** what each gave under the old rule at two 15-minute visits a day, the routine it paid best, rounded.
  Nobody's animal is worth less than before by more than the rounding.

| Bought to keep | Price | Batches it gives | Pays for itself in | Gold over its life, however played |
|---|--:|--:|--:|--:|
| Hen | 1,750 | 140 | 55 | 2,310 |
| Sheep | 8,500 | 120 | 41 | 15,260 |
| Cow | 33,500 | 96 | 37 | 51,172 |

- **Before**, for one two-hour sitting a day: sheep -3,199, cow -20,667.
- **Unchanged:** the last quarter gives one less a batch, Hardy adds 5% a point, and growing up and carrying young
  still count days on the farm.
- **Animals already owned** start their working life again from nothing given. Nobody loses any.
- **Accepted:** an animal that is never fed gives no batches, so it never ages. It earns nothing either.
- **Left out of the table:** a care streak, up to 2 more a batch, and raising a calf for 13,400.

## Applied · Land upkeep is per acre only

On 30 December 2026 Kayo dropped the hen room fee, then the empty pen fee, then left the remaining
hen and crop field fee to the engineer on the work, who removed it. Upkeep is now 40 Gold a real day for each bought acre (`upkeep.ts`). Hens, hen room and the crop field are
free to keep.

- **Why:** a hen visited twice a day clears 64, and the first one on a crop farm started a fee of 130, so one or two
  hens lost Gold. No other animal added to it. An acre is a choice whose cost is shown before it is bought.
- **Outcome:** the new farmer goes from 18,801 to 21,053 after 30 farm days and from 263,796 to 287,887 after 365.
  Nobody else moves by more than a few percent over 365, except the fisherman, up from 179,270 to 197,314.
- **What it removes:** 130 a day from a farm with a hen and an open crop field, or 367 if it had also bought every hen slot. That sink was small beside income.

## Applied · 5. Radish seed costs 1

Approved by Kayo on 2 January 2027 (`catalogue.ts`). A sprinkled radish now earns 1 a day, and 3 watered by hand. Ray's
tag offers radish seed for a bare bed once it is open, after carrot. The case as it was put:

- **Rule and value:** seed 2, sells 2, yields 1.
- **Source:** `catalogue.ts`, `items.ts`.
- **Problem and reproduce:** sow radish under a sprinkler, sell it: no profit. A day-one crop.
- **Affects:** new players with sprinklers. **Now:** 0 a bed.
- **Proposed:** seed 1. **Outcome:** 1 sprinkled, 3 by hand (`--set seed.radish=1`).
- **Unintended:** negligible. **Confidence:** high. **Approval:** owner.

## P3 · 6. Some purchases rarely pay

- **Source:** `machines.ts`, `equipment.ts`, `greenhouse.ts`, `catalogue.ts`.
- **Reproduce:** the Investments and Machines tables in the dashboard.

| Item and value | Now | Possible change |
|---|---|---|
| Stew Pot, 1,500 | Best batch adds 5, about 300 batches. Its value is energy | None. Each recipe now shows what it adds |
| Kitchen Counter, 800 | 400 batches of its best recipe | Same |
| Golden Spade 250,000, Iron Shovel 45,000 | 909 and 273 days at 2,000 Gold of harvest a day, each over the tool before it. The Workshop now says how many rounds of the player's own farm pay for it | None if they are meant for heavy farmers |
| Greenhouse | No gain over free open beds for two visits a day, in season | None; it matters out of season |
| Hunting Tag, was 50 | An ordinary deer sells for 44, and Easy aim never gives the prime cut that makes it 68 | Done: 40, approved 2026-12-30. Hunting pays at most 0.9 Gold a minute more |
| Rented hen, 35 | Loses 3 a batch with shop feed | Rent of 32 would break even |

- **Affects:** light players. **Unintended:** cheaper items drain less Gold. **Confidence:** medium.
  **Approval:** owner. Only the tag was simulated as an alternative.

## Applied · The Bigger Barn leaves hogs and steers on their usual meals

Approved by Kayo on 30 December. The Barn stretches the time between meals by half, which saves feed for hens, sheep and
cows. A hog or steer gains one weight for each fattening meal, so it only made them lighter when grown: a hog 800 Gold
instead of 1,000, a steer 3,000 instead of 3,400. They now eat as often with the Barn as without it, and reach full
weight on time. The most either can sell for has not changed.

## P3 · 7. Market price barely matters

- **Rule and value:** 100,000 (`market-deal.ts`), or nothing down on a loan.
- **Problem:** it is not a real sink.
- **Reproduce:** `--set price.market=200000`.
- **Affects:** market owners. **Now:** doubling it changes the casual player's 365-day Gold by 5%.
- **Proposed:** leave it; the loan is what makes the Market reachable. **Confidence:** medium. **Approval:** owner.

## Looked at again, 2 January 2027

The crop and recipe tables were rebuilt from the code and read against this page. The order of the paying crops
still holds (sprinkled, a bed a day: wheat 6.25, carrot 7, the six middle crops 7.5, corn 10.7, eggplant 12.5).

Two changes were tried and taken back, because each breaks a rule the tests hold on purpose:

- **Dishes worth 25 to 40% more than what goes in.** `recipes.test.ts` keeps every made good at or under 1.15 times
  its inputs, "so raw goods stay the income". Supply Board orders pay 1.25 times the inputs, so a dearer dish would
  sell for more than its own order pays. A kitchen on Market delivery pays 1.9 times for ingredients, and a dearer
  dish would let it earn unattended.
- **One building for Tomato, both peppers and Celery.** Needing the Stew Pot and the Kitchen Counter together is
  built and worded as its own step ("completing the pair"), and the two cost 1,800 between them.

What is still true: Lettuce, Spinach, Onion, Cabbage and Potato earn 0.3 to 0.7 a bed a day sprinkled, and cooking
adds 0 to 1 Gold a dish, so the Kitchen Counter's four crops pay in energy and orders only.

**Proposed, not applied:** raise what those beds give, as carrots were on 26 December, and leave every price alone.
No rule above is touched, because they are all set per item.

| Sprinkled, a bed a day | Now | 2 a harvest | 3 a harvest |
|---|--:|--:|--:|
| Lettuce, Spinach | 0.5 | 1.5 | 2.5 |
| Onion, Cabbage | 0.33 | 1.0 | 1.67 |
| Radish | 1.0 | 3.0 | 5.0 |

All stay under wheat and carrot. **Approval:** owner.

## The four that matter most

1. Read real daily crop sales (`stackacres_crop_sale_days`) and move the 50,000 line if it is in the wrong place.
2. Watch whether owners still lose money on delivery now both figures are shown.
3. Done: homes are per player.
4. Add something worth saving for above 1M, or accept that the farm ends there (new content, out of scope now).

## To check later

Real daily sale totals per account, how many owners fill more than one slot, and how many order kitchen delivery.
