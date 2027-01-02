# StackAcres economic audit, 30 December 2026

Where Gold comes from, where it goes, what was wrong and what is risky. Read from the code on main at `eac387bb`.
Figures come from `pnpm run simulate:acres` ([how it works](stackacres-economic-simulation.md)). Nothing here was
measured on live players, and no production data was read or changed.

## Where Gold moves

```
StackChips wallet (one per owner, shared by up to 3 farm save slots)
   |
   |-- spend (ledgered) --> seed, rented animals, feed            [destroyed]
   |                        animals bought outright, capacity     [destroyed, asset kept]
   |                        machines, buildings, tools, land      [destroyed, asset kept]
   |                        Market, Bakery, Restaurant, Lounge    [destroyed, asset kept]
   |                        city homes, staff hiring, wages       [destroyed]
   |                        revival projects                      [destroyed]
   |                        land maintenance (taken off payouts)  [destroyed]
   |
   '<- credit (receipts) -- produce and animal sales              [created]
                            Market, kitchen and Lounge tills      [created, held until collected]
                            Market produce sales                  [created]
                            paid kitchen shifts                   [created]
                            city home rent                        [created, held up to 24h]
                            Supply Board, farm board, supply bus  [created]
```

Almost nothing is a transfer between players. A farm sale creates Gold and a farm purchase destroys it. A refund
returns what was spent. A till or unpaid rent is not Gold yet: it is owed, and capped.

## Sources

| Source | Needs the player | Limit |
|---|---|---|
| Crop sales | Sow and harvest | None on quantity. Beds are free and unlimited |
| Hogs and steers | Buy, feed, sell | Herd cap (6 each) |
| Owned hens, sheep, cows | Feed, collect | Herd cap, plus 2 with the Bigger Barn |
| Fishing, hunting | Every action | Energy |
| Paid kitchen shifts | Every order | 6 a farm day per venue not owned |
| Farm board | Do the job | Once a day each, weekly for the long job |
| Supply Board | Deliver | None found: a new contract can be taken straight away |
| Market | Restock, or nothing | Till holds 24 hours |
| Bakery, Restaurant | Fill the fridge | Fridge 300, till holds 96 farm days (one real day) |
| Lantern Lounge | Stock meals | 48 serves a day |
| City homes | Nothing | 17 homes a player at 600 a day each, 24 hour cap |

## Sinks

One-off: buildings, machines, tools, land, businesses, homes, owned animals, capacity. Repeating: seed, rented
animals, feed, wages, market animals, land maintenance. Every repeating sink is small beside the income it
supports, apart from seed. There is no sink that grows with wealth.

## Is it consistent?

The arithmetic is. The model reproduces the server's figures for a hand-watered carrot from sowing to sale, a
sprinkled eggplant, and a fed hog and steer through the sale barn (`lib/stackacres-economy/economy.test.ts`).
The uniform 1.25x Supply Board premium matches the code (`lib/stackacres/contracts.ts`), rounded down once per
contract. The balance is not: see the [recommendations](stackacres-balance-recommendations.md).

## Inconsistencies and risks

| # | What | Where | Kind |
|---|---|---|---|
| 1 | A sprinkled crop farm can create hundreds of thousands of Gold a real day, far above every other StackChips source | `catalogue.ts`, `sprinklers.ts` | Balance, high |
| 2 | An empty Market with its opening crew pays 1,578 a real day with no stock | `grocery-economy.ts` | Intended ("Packaged staples keep earning"), but a pure faucet |
| 3 | Passive limits are per farm, and one wallet owns three farms | `stackacres-save-slot-context.ts` | Decided: homes are per player, tills per farm |
| 4 | A kitchen supplied by Market delivery and left unattended loses 1,200 to 1,836 a day | `restaurant-menu.ts` markups | Balance and information |
| 5 | A farm with an open crop field was charged land maintenance for the hen pen even with no hens, 130 a day | `upkeep.ts` | Removed with the rest of the hen and crop field fee |
| 6 | Hand-watering a bed on a rainy day can still earn the care bonus if rain has not been stamped on it yet | `server/stackacres/watering.ts` | Minor, order dependent |
| 7 | Wallow (45,000) and Ox Fields (100,000) clear costs are never charged or shown | `sectors.ts` | Dead values |
| 8 | A sprinkled radish sold for exactly its seed price. Fixed 2 January 2027: seed is 1 | `catalogue.ts`, `items.ts` | Balance, low |
| 9 | When hunger runs out at the moment a batch finishes, one more feed is needed (cow 3, not 2) | `units.ts` | Correct behaviour, easy to mis-plan |

Items 4 and 6 are worth a look by whoever owns persistence or kitchens. Nothing found lets a player spend Gold
they do not have or be paid twice; this audit did not test transaction safety, which belongs to the reliability
work.

## Corrected in this change

Display only, apart from the land fee change noted below, which Kayo approved in part and delegated for the rest.

| Where | Said | Now |
|---|---|---|
| Market till, "Hourly estimate at full stock" | Every item at 6 Gold. With opening staff it showed +151 an hour. Empty shelves make about 66, eggplant about 1,160 | What the next hour rings up with the current shelves, using the till's own settlement |
| Sale barn message | The full price, though land upkeep had been taken from it | Also says how much went to upkeep, as item sales do |
| Town order receipt | The full reward, same | Also says how much went to upkeep |
| Uncleared land sheet | "Settle N Gold of land maintenance" as an unmet requirement | Removed. Clearing never checked it |
| Journal resource guide | "Sell for 25 Gold each" for crops whose town price moves up to 12% | "Sell for about 25 Gold each" |

The till, sale barn, order receipt and guide wording were checked on screen in a local build at 932 by 430. The
sale and order replies there were stand-ins, because a ready hog and a stocked order take hours to reach. The
removed requirement was not screenshotted; the clearing browser test passed.

Later passes:

- Land upkeep is now 40 Gold a real day per bought acre and nothing else. Hens and the crop field used to add a fee
  that no screen explained.
- The "Land upkeep paid" notice says how often it is charged.
- Each kitchen dish shows its delivered ingredient cost beside its selling price.
- The kitchen Till says how many more guests the food will feed, when it runs out and what the till holds then
  (`restaurant-forecast.ts`, which runs the till's own settlement forward). It used to suggest more staff or say the
  crew could feed everyone, though a full fridge can be gone in under an hour and wages carry on after it.
- Kitchen applicants show what a full till would pay with and without them. Fed 300 flour, a cook alone and a crew of
  three serve the same 300 guests, and the crew ends 703 Gold behind.
- Market applicants show what they add or cost over a real day with the current shelves. A new Market was told to hire a
  produce clerk, which takes 216 to 480 a day off its 1,578 while the islands are bare. It now says to stock up first.
- The Lounge kitchen says how many meals it will serve, by when, for how much, and what is left. It serves bread before
  cake, so 48 cakes behind 48 loaves earn nothing until the next till. That was never shown.
- A cow lost Gold for an owner who plays in long sittings, because she aged with play and gave by the real clock.
  Animals now age by the batches they give ([figures](stackacres-balance-recommendations.md)). The shop says how many
  batches pay for one and how many it gives.
- Earl the hired hand was "45 G/day", but he is paid every farm day, so up to 180 Gold a real hour. Ray's card now says
  so before he is hired, beside what the crops in the player's own beds earn. Six carrot beds, the fewest he signs on
  for, earn about 42 a farm day.
- Watering by hand adds one to a crop each time, up to two, and rain, sprinklers and Earl add none. That is 3 carrots or
  5. The seed stall, the watering can, the sprinkler and Ray's card now say it. Only a line after the harvest did.
- The Workshop and Kitchen listed what goes into a batch and what comes out, never what either sells for. Making adds 0
  to 14%, so a player could not see that a 1,500 Gold Stew Pot does not pay by selling stew. Each recipe now says both.
- The Iron Shovel (45,000) and Golden Spade (250,000) gave odds, never Gold. Each now says what it would add to one
  round of picking the player's own farm, over the tool in hand, and how many rounds pay for it. The model had credited
  each with its whole bonus and not just what it adds, so it called them 200 and 500 days; they are 273 and 909.
- The town truck gave only the pay for a full load. A short one pays list price with no bonus, so the sheet now says what
  it pays as loaded, what filling it adds, and what each good is worth. Order cards say what the same goods sell for.
- Purchases from 10,000 Gold up went through on one tap: the cat, the best can and hoe, the two best shovels, a cow
  bought to keep, the Silo, the Bigger Barn, pairing and siring cows, later acres, the last town repairs, the Market in cash
  and a big kitchen order. They take a swipe now, as the restaurant, Lounge and homes did. "Max" Milk for a kitchen was
  the worst, about 68,000 Gold in one tap. The Pets sheet also says a cat earns nothing and what a dog guards.
- The kitchen Fridge names each plate on the menu that loses Gold when its food is delivered, with both figures.
- Ground Cattle Feed costs about half what a sack does and only it (or Corn, for hogs) adds sale weight. The Feed shelf
  now says so.
- A Hunting Tag cost 50 Gold and an ordinary deer sells for 44. Kayo approved a tag at 40 on 2026-12-30, and the Store
  says what each kind of game sells for. The model never charged for tags or stopped at three a week, so it had hunting at up to 65 Gold a minute.
  It was 10 to 19 with the tag at 50 and is 11 to 20 at 40.
- A city home costs 20,000 and now says rent pays it back in about 34 real days.
- The Fridge tab said "guests a day" for a farm day of 15 real minutes. It now says so.
- Rent, wages, tills, Lounge servings, silo feeds, acre upkeep and order passes say "real hour" or "real day". They
  follow the calendar, but a farm hour is about 37 seconds, so "25 Gold per hour" could be read 96 times too high. The
  spent pass said "Pass again tomorrow", which sleeping did not bring; it now counts the hours left.

Gifts, time with animals, new job applicants and Lounge snacks also turn over on the real day. They said "tomorrow" or
"today" and now give the hours left.

### Second pass over every business and farm screen

- **Money bug.** A Market with a standing order sold no milk, cheese, eggs, bread or flour. Orders settle the till every
  farm dawn, a quarter of a real hour, and each settlement rounded down on its own: a fridge sells 2.4 an hour, so 0.6
  became 0 every time. In the worked example (50 Milk, 400 Carrots, 23 real hours) the till took 5,175 Gold instead of
  15,962. Whole goods are now counted from when the till opened, so settling often or once sells the same.
- **Hand watering on a rainy day** paid +1 crop if the tap beat the rain to the server, and nothing a moment later. The
  rain now lands first.
- The Market's hiring figures ignored goods on order, and said a clerk loses Gold when they earn it.
- Market Service said 100% with bare produce islands. It now counts the sales that are lost.
- "Needs a Produce Island" showed when the island was there and the clerk was not.
- Deliveries to the Market say how long they take to sell. The Market, kitchens and Lounge say goods can't be taken back.
- The Market can be had for nothing down. The journal and the desk told players to save 100,000 Gold first. The loan says
  that paying early saves no interest, and signing it takes a swipe.
- Buying a kitchen ends its paid shifts. The sale sheet now says so, with what they were worth.
- Kitchens run on farm time, so sleeping skips wages and the till ahead too. The desk says so.
- The Influence discount covers shovels and feed, not hoes, cans or axes.
- Tending a hog or steer showed a bonus that is never paid, and "Tend (+2)" showed when the batch was already full.
- The Bigger Barn made a hog or steer lighter when grown. Kayo approved leaving their meal times alone, so it no longer does.
- The Feed Silo card says which animals it feeds and its daily limit before it is built.
- The Greenhouse promised 30% on every crop. Days are whole, so it is a day or two, and nothing on a one-day crop.
- Pairing and the visiting sire say how long the wait is and the 10% chance of a worse trait.
- The axe card counts Forestry and Fitness, and says when a Steel Axe is no faster.
- A second stove is not needed for a second cook, and "tomorrow" on paid shifts was the next farm day.
- A crowded pen is not helped by a dog or a fence. The dog, placing and "wandered off" lines say what is.

- The Farm Board handed out jobs a farm could not do: bread without a Feed Grinder, collecting from hogs and steers, which
  only ship, and feeding by hand where the Feed Silo does it all. It checks first now.
- A finished Farm Board job loses its Gold when the board changes. The board now says when that is.
- The item guide left out the Greenhouse, sprinklers, fences, paths, animal room, town repairs and the player's own
  businesses. It lists them all with what each takes.
- Skills said how they are learned but not what they do. Farming and Husbandry change nothing, and now say so.

One audit claim was checked and thrown out: hogs and steers are not locked on a new farm. The screens for clearing
the Wallow and Ox Fields could never open and are gone.

## Not checked

- Live data: what real players earn, own or abandon.
- Lounge, Market and kitchen tills against the database (only the pure rules and the memory store).
- Town repairs cost 124,000 Gold in all, 31,000 a place. Only the shelter's first one leads to income: it opens city homes.
  A first home really costs 23,000 Gold plus materials, and rent takes about 38 real days to return it, not 33.
- Only cooked meals and blankets count for the shelter, so a farm with neither a Stew Pot nor a Loom and sheep stays at 0
  deliveries. The repair sheet did not say so. It does now.
- Every Supply Board order pays more than a town buyer would.
- The town truck, for Market owners, adds a quarter to a full load: about 110 to 1,130 Gold a truck, one every 45 played minutes.
- At the top Influence tier, 15% off saves about 91 Gold a real day on feed for a full herd.
- Gold per real hour: the model works in active minutes and real days.
- Bloodlines and breeding results are not modelled; they change which animals a player has, not their sale rules.
