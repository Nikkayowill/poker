# StackAcres balance recommendations, 30 December 2026

Nothing below is applied, except the two land fee changes, marked as such. Each needs the owner's approval, and several would lower what honest players earn. Figures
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

## Approved and applied · The land fee and hens

Kayo approved both on 30 December 2026. The fee now counts the crop field once it is open and the hen pen once a hen
lives there (`unlockedPlotCount` in `sectors.ts`). It is unchanged for a farm with both: 130 a day, plus any acres.

- **Hen room** no longer raises the fee. Each extra slot used to add 70, 80, then 87 a day, while an owned hen clears
  32 a batch.
- **An empty hen pen** no longer counts, so a crop farm with no hens and no acres pays nothing. It used to pay 130 from
  the first carrot bed. In the model the new farmer goes from 18,801 to 21,053 after 30 farm days and from 263,796 to
  287,887 after 365. Players who buy hens early barely change. The chef is within 5% over 100 and 365 farm days, a
  little lower, because the extra Gold changes when it buys things.
- **What follows from it:** with a crop field open, the first hen now starts the 130 a day. One hen visited twice a day
  clears 64, so a single hen on a crop farm loses Gold, and three clear 192. The shop says so before the hen is bought.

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

## The four that matter most

1. Decide a ceiling for crop Gold.
2. Watch whether owners still lose money on delivery now both figures are shown.
3. Decide whether passive limits are per farm or per owner.
4. Add something worth saving for above 1M, or accept that the farm ends there (new content, out of scope now).

## To check later

Real daily sale totals per account, how many owners fill more than one slot, and how many order kitchen delivery.
