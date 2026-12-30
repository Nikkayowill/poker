# StackAcres balance recommendations, 30 December 2026

Nothing below is applied, except the land upkeep change, marked as such. Each needs the owner's approval, and several would lower what honest players earn. Figures
are model results ([method](stackacres-economic-simulation.md)), not measured play.

No P0 (Gold created wrongly or lost) and no P1 (a blocker or a wrong calculation still standing) was found. The
wrong figures that were found are fixed and listed in the [audit](stackacres-economic-audit.md#corrected-in-this-change).

## P2 · 1. Crop income has no ceiling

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
| A daily ceiling on town-buyer Gold | Not simulated; it would be a new rule |

- **Unintended:** a cap takes away ground players have already watered and would need a plan for existing farms.
  Seed prices also slow early and casual players. Every option still leaves millions.
- **Confidence:** high that income is very large, medium on totals (they depend on assumed play).
- **Approval:** owner. Read real daily sale totals per account first.

## P2 · 2. Passive limits are per farm, the wallet is per owner

- **Rule and value:** 17 homes pay up to 10,200 a day, an empty Market 1,578; three save slots, one wallet.
- **Source:** `housing.ts`, `grocery-economy.ts`, `stackacres-save-slot-context.ts`.
- **Problem:** the direction document asks for capped passive income.
- **Reproduce:** compare the Market and home rows of `pnpm run simulate:acres`, times three.
- **Affects:** players who fill more than one slot.
- **Now:** up to about 35,000 a day for no work after roughly 1.3M spent.
- **Proposed:** count homes and tills across an owner's farms. **Outcome:** about 11,800 a day. Arithmetic, not
  simulated.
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

## P2 · 4. A cow loses Gold for the players who play most

- **Rule and value:** a bought animal ages one day for each farm day played, and retires after 210 (hen), 322 (sheep)
  or 420 (cow). A cow's batch takes 24 real hours. A farm day is 15 real minutes, or less with sleep.
- **Source:** `bloodlines.ts` (`LIVES`, `AT_THE_END`), `catalogue.ts`. Retiring is Kayo's choice; the spans are marked
  there as proposals.
- **Problem:** age follows play and batches follow real time. A long sitting ages a cow by many days and collects one
  batch, so the same 33,500 returns a profit to a casual owner and a loss to a keen one.
- **Reproduce:** `pnpm run simulate:acres`, last table. Gold over the animal's life, after feed and its price:

| | 2 visits of 15 min | 4 of 15 min | 4 of 30 min | 1 of 2 hours |
|---|--:|--:|--:|--:|
| Hen (1,750) | 2,282 | 2,282 | 2,282 | 2,282 |
| Sheep (8,500) | 15,356 | 15,356 | 4,753 | -3,199 |
| Cow (33,500) | 51,200 | 28,100 | -2,700 | -20,667 |

- **Left out:** a care streak adds up to 2 a batch, 240 for a cow. It turns 4 visits of 30 minutes into a gain of about
  5,700 and still leaves 1 visit of 2 hours about 17,000 behind. Raising a calf (13,400) costs less than buying.
- **Proposed:** age an animal by the batches it gives, so a cow is worth the same however her owner plays. Longer spans
  would also help, but keep the difference between players.
- **Unintended:** counting batches means an unfed animal never ages, and breeding ages would need the same count.
- **Done already:** the shop says how many batches pay for one and how long it works. Nothing else changed.
- **Confidence:** high on the rule, medium on the totals, which assume 10 minutes of play a farm day.
- **Approval:** owner.

## Applied · Land upkeep is per acre only

On 30 December 2026 Kayo dropped the hen room fee, then the empty pen fee, then left the remaining
hen and crop field fee to the engineer on the work, who removed it. Upkeep is now 40 Gold a real day for each bought acre (`upkeep.ts`). Hens, hen room and the crop field are
free to keep.

- **Why:** a hen visited twice a day clears 64, and the first one on a crop farm started a fee of 130, so one or two
  hens lost Gold. No other animal added to it. An acre is a choice whose cost is shown before it is bought.
- **Outcome:** the new farmer goes from 18,801 to 21,053 after 30 farm days and from 263,796 to 287,887 after 365.
  Nobody else moves by more than a few percent over 365, except the fisherman, up from 179,270 to 197,314.
- **What it removes:** 130 a day from a farm with a hen and an open crop field, or 367 if it had also bought every hen slot. That sink was small beside income.

## P3 · 5. Sprinkled radish earns nothing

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
| Stew Pot, 1,500 | Best batch adds 5, about 300 batches. Its value is energy | None, or say so where it is sold |
| Kitchen Counter, 800 | 400 batches of its best recipe | Same |
| Golden Spade 250,000, Iron Shovel 45,000 | 500 and 200 days at 2,000 Gold of harvest a day; about a week for a heavy farmer | None if they are meant for heavy farmers |
| Greenhouse | No gain over free open beds for two visits a day, in season | None; it matters out of season |
| Rented hen, 35 | Loses 3 a batch with shop feed | Rent of 32 would break even |

- **Affects:** light players. **Unintended:** cheaper items drain less Gold. **Confidence:** medium.
  **Approval:** owner. None of these was simulated as an alternative.

## P3 · 7. Market price barely matters

- **Rule and value:** 100,000 (`market-deal.ts`), or nothing down on a loan.
- **Problem:** it is not a real sink.
- **Reproduce:** `--set price.market=200000`.
- **Affects:** market owners. **Now:** doubling it changes the casual player's 365-day Gold by 5%.
- **Proposed:** leave it; the loan is what makes the Market reachable. **Confidence:** medium. **Approval:** owner.

## The five that matter most

1. Decide a ceiling for crop Gold.
2. Watch whether owners still lose money on delivery now both figures are shown.
3. Decide how animals age, since a cow loses Gold for the keenest owners.
4. Decide whether passive limits are per farm or per owner.
5. Add something worth saving for above 1M, or accept that the farm ends there (new content, out of scope now).

## To check later

Real daily sale totals per account, how many owners fill more than one slot, and how many order kitchen delivery.
