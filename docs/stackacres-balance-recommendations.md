# StackAcres balance recommendations, 30 December 2026

Nothing below is applied. Each needs the owner's yes, and several would lower what honest players earn. "Current"
and "alternative" are model results ([method](stackacres-economic-simulation.md)); try any price with `--set`.

No P0 (Gold created wrongly or lost) was found.

## P2 · Crop income has no ceiling

- **Rule:** beds are free, sprinklers cost stone and no Gold, 60 of them cover up to 1,440 beds, harvest is one
  tap, and town buyers take any quantity (`sprinklers.ts`, `catalogue.ts`, `items.ts`).
- **Effect:** 1,440 sprinkled eggplant beds earn about 144,000 Gold per harvest, every 2 real hours of game
  clock. The dedicated scenario ends 365 farm days (31 real days) with 9.4M. A new StackChips player starts with
  2,000 and the daily grant is 1,000. The largest Gold pack is 500,000.
- **Affects:** every profile that farms, and the whole StackChips economy, since it is one wallet.
- **Alternatives**

| Change | Effect |
|---|---|
| Lower the sprinkler cap from 60 to 20 | Sprinkled beds fall to about 480, roughly a third of sprinkled crop income. Arithmetic, not simulated |
| Raise eggplant seed to 170, corn to 120, tier 2 to 80 | Dedicated 9.4M to 5.6M, casual 3.2M to 2.1M, optimizer 13.8M to 8.5M at 365 farm days |
| A daily ceiling on town-buyer Gold | Bounds it directly. It is a new rule, so it is named, not designed, here |

- **Consequences:** all three slow honest players. A cap leaves early play untouched; seed prices also hit it.
- **Confidence:** high that income is very large, medium on the totals (they depend on assumed play).
- **Check later:** read real daily sale totals per account before choosing.

## P2 · Passive limits are per farm, the wallet is per owner

- **Rule:** 17 homes pay up to 10,200 a day and an empty Market 1,578, per farm. Three save slots share a wallet.
- **Effect:** up to about 35,000 a day for no work after roughly 1.3M spent. The direction doc asks for capped
  passive income.
- **Alternative:** count homes and tills across an owner's farms. Confidence: medium; three full farms is a
  long way off for most players. Not simulated.

## P2 · Kitchen delivery loses money when nobody works the kitchen

- **Rule:** delivered ingredients cost 1.9 times their sale value; unattended meals pay 1.25 times
  (`restaurant-menu.ts`).
- **Effect:** a full fridge of delivery pot pies costs 3,840 and pays 2,004. An owner can lose 1,200 to 1,836 a
  day without knowing why.
- **Alternative:** the kitchen already says delivery costs more than the food sells for. Also show, on the order
  button, what the plates will pay. Lowering the markup does not help: delivery cannot profit unattended at any
  markup from 1 up. Confidence: high.

## P2 · Land maintenance counts a hen pen nobody has

- **Rule:** the hen house is always "unlocked", so opening the crop field takes a farm from 3 plots to 6 and the
  fee from 0 to 130 a day (`sectors.ts` `unlockedPlotCount`, `upkeep.ts`).
- **Effect:** the first sale of a new farm is reduced by 130. A new farmer's whole first harvest can be taken.
- **Alternative:** count the hen pen only once there is a hen or a coop. This raises new players' income.
  Confidence: high on the behaviour, low on whether it is intended.

## P3 · Sprinkled radish earns nothing

Seed 2, sells 2, yields 1. With seed 1 it earns 1 sprinkled and 3 by hand (`--set seed.radish=1`). Radish is a
day-one crop.

## P3 · Some purchases rarely pay

| Item | Note |
|---|---|
| Stew Pot | Best batch adds 5: about 300 batches. Stew itself adds 0. Its value is energy |
| Kitchen Counter | 400 batches of its best recipe |
| Golden Spade, Iron Shovel | 500 and 200 days at 2,000 Gold of harvest a day, a week or so for a heavy farmer. The price suits only the second |
| Greenhouse | No gain over free open beds for two visits a day, in season |
| Rented hen | Loses 3 a batch with shop feed |

## P3 · Market price barely matters

Doubling it to 200,000 changes the casual player's 365-day Gold by 5%. It is not a real sink while its loan needs
nothing down.

## The five that matter most

1. Decide a ceiling for crop Gold.
2. Show kitchen delivery cost against what the meals will pay.
3. Stop charging maintenance for a pen with no hens.
4. Decide whether passive limits are per farm or per owner.
5. Add something worth saving for above 1M, or accept that the farm ends there (new content, out of scope now).
