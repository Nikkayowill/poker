# StackAcres balance recommendations, 30 December 2026

Nothing below is applied. Each needs the owner's approval, and several would lower what honest players earn. Figures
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
  delivered (bread 33 against 46).
- **Proposed:** keep prices and see whether owners still lose money. If they do, warn when an order is placed.
- **Unintended:** none known.
- **Confidence:** high. **Approval:** owner, for the wording and layout.

## P2 · 4. Land maintenance counts a hen pen nobody has

- **Rule and value:** opening the crop field takes a farm from 3 to 6 plots and the fee from 0 to 130 a day.
- **Source:** `sectors.ts` (`unlockedPlotCount`), `upkeep.ts`.
- **Problem:** a new player's first sale is cut by 130, which can be all of it.
- **Reproduce:** open a fresh farm's crop field and sell one carrot bed.
- **Affects:** every player until they use the pen, most of all new ones.
- **Now:** new farmer 18,801 after 30 farm days.
- **Proposed:** `--set rule.feeEmptyHenPen=0`. **Outcome:** new farmer 21,053; 263,796 to 287,887 at 365.
- **Unintended:** removes a sink; a player could keep the fee off by never owning a hen.
- **Confidence:** high on the behaviour, low on whether it is intended. **Approval:** owner.

## P2 · 4b. An extra hen slot can cost more in land fee than the hen earns

- **Rule and value:** a slot costs 2,000 Gold and 5 Wood, and each one raises the daily fee: +70, +80, then +87 with the
  crop field open (130 to 200, 280, 367).
- **Source:** `sectors.ts` (`unlockedPlotCount`), `upkeep.ts`, `catalogue.ts`.
- **Problem:** an owned hen clears 32 a batch. With two 15-minute visits a day that is 64, less than the first slot's fee.
- **Reproduce:** `economy.test.ts`, "shows the same land fee rise for a hen slot as the server then charges".
- **Affects:** players who fill the hen pen. Herd animals' room does not raise the fee.
- **Now:** the rise is shown on the button (fixed here). The numbers are unchanged.
- **Proposed:** leave hen room out of the fee, as herd room already is. **Outcome:** a fourth hen earns its 64 or more.
  Arithmetic, not simulated.
- **Unintended:** removes a sink. **Confidence:** high on the figures. **Approval:** owner.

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
3. Stop charging maintenance for a pen with no hens.
4. Decide whether passive limits are per farm or per owner.
5. Add something worth saving for above 1M, or accept that the farm ends there (new content, out of scope now).

## To check later

Real daily sale totals per account, how many owners fill more than one slot, and how many order kitchen delivery.
