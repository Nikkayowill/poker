# StackAcres economy model

A local tool that answers "what does this price do" without touching the game. It reads the game's own rule
modules, so a changed price or yield shows up on the next run.

## Run it

```sh
pnpm install
pnpm run simulate:acres                                   # every scenario, 7 to 365 farm days
pnpm run simulate:acres -- --scenario mixed --days 100    # the diversified entrepreneur
pnpm run simulate:acres -- --set machine.barn=12000       # a hypothetical Bigger Barn price
pnpm run simulate:acres -- --list-prices                  # every name --set accepts
pnpm test lib/stackacres-economy                          # the model's tests
```

It writes `.stackacres-economy/` (not committed): `report.html` (open it in a browser, no server needed),
`report.json`, `summary.md` and CSV files. No database, network or credentials are used.

Options: `--scenario`, `--days`, `--seeds`, `--start-gold` (a list; the dashboard filters on it), `--set` (repeatable), `--out`. The same seed and
options give the same output.

One rule can be changed the same way as prices: `rule.sprinklerCap` (60).

## What comes from the game, and what is assumed

From the code: prices, yields, grow days, seasons, stress, hunger, herd caps, recipes, machine costs, Market,
kitchen and Lounge settlement, rent, fishing catches, hunting yields, board rewards.

Assumed (`lib/stackacres-economy/assumptions.ts` and `profiles.ts`): how long each action takes, how many minutes
and visits each of the ten scenarios plays, their skill, what they buy and in what order, and that sprinklers
cover 75% of their best shape.

## How it differs from the game

- One farm day is 10 played minutes, the other 5 slept through.
- A real day is one step. Visits within it are counted, not scheduled.
- Crops: each scenario grows its single most profitable crop that it can sow, water and afford. No mixed
  planting. A player with sprinklers ignores dry beds.
- Weather: rain is counted and severe weather takes one produce at random per planting. Heat and storms are not
  replayed bed by bed.
- Kitchens use the one best dish the farm can supply, and stay shut if it would lose.
- One Supply Board order is filled on each visit. It counts for deliveries and Influence only: the Gold it pays over a
  plain sale is small, and is left out. Gathering earns nothing, and nobody hires Earl. Stone for sprinklers is a fixed daily
  amount.
- Bought animals age by the batches they give, give one less when old and retire. One is replaced at full price only if another would earn it
  back. Breeding, the visiting sire and the fair are not modelled.
- Sheep and cows need straw, so their wheat beds are planted first.
- Region is not a choice: a farm sits in one region and the other two are its suppliers, so there is no region filter.
- Nobody buys an acre, so land upkeep is never charged.
- The chapel's first repair comes before the first city home, as in the game. It waits for eight cooked meals, so for a
  Stew Pot. The other eleven repairs give no Gold back, so nobody buys them; the report lists what they cost.
- The Influence discount is worked out in the report but not taken off the scenarios' feed.
- The town truck is priced in the report but not added to the scenarios: how often a player fills it is not known.
- Bloodlines, breeding, energy food and dice are not modelled.
- Wealth counts lasting purchases at cost. Nothing is assumed to be resaleable.

So treat totals as the right size, not the right figure. Ratios between choices are more reliable than totals.

## Checks

`economy.test.ts` plays real server actions against the in-memory stores and compares the payout with the model
(carrot, eggplant, hog, steer), and checks that every run's end Gold equals start plus income less spending. The
farm-action comparisons turn weather off. Kitchens, Market, Lounge and rent are computed by the game's own pure
functions but have no separate end-to-end comparison.

## Files

| File | Holds |
|---|---|
| `lib/stackacres-economy/prices.ts` | Every price the model reads, and hypothetical overrides |
| `farm.ts`, `making.ts`, `businesses.ts`, `professions.ts`, `town.ts`, `investments.ts` | The comparison tables |
| `simulate.ts`, `profiles.ts` | Day-by-day scenarios |
| `run.ts` | One report object |
| `scripts/stackacres-economy/` | Command line and dashboard |
