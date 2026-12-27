# Regional agriculture audit

Static audit of f72dffe7 and its migration history. No production data queried.

* Working — clock.ts rolls growth at 06:00 including sleep. crop-days.ts projects integer days from settled and watered days. units.ts also projects on the client. stackacres-service.ts sows through seed bags, building gates and atomic hoe/sow, waters on wake, and credits harvest to inventory. Wheat and sprinklers bypass watering. Greenhouse speeds growth. Soil enrichment rewards beans. Moisture tint follows dry state. Missing — seasons, persistent stress and thermal development. weather.ts seeds rain per profile/day and feeds NPC routines. The banner's lifetime equals rainfall. Other status elements are timed place and action cues or ongoing offline and orientation warnings.
* Working — stored goods can wait for town buyers, community board ladders at 125%, a three-day outgoing supply bus, or grocery bins. Seed unlocks, built machines and available inputs filter orders. Chapters and first-days prompts track progress separately. Keep existing saves and posted terms. Bread/stew goal timing is already tracked in the launch backlog. Missing — recurring shortage signals in planting and order selection.
* All 16 crops have sale/storage routes. Lettuce, spinach and radish make salad. Potato, carrot and onion support stew and pies, cabbage and carrot make slaw. Potato and onion also support chowder and catfish stew, with carrot for catfish and venison stew. Wheat mills to flour for bread, cake, biscuits, both pies and fish fry. Corn feeds hogs or makes cattle feed. Broccoli, both peppers, celery, beans, tomato and eggplant rely heavily on fresh trade. Other machine paths are milk to cheese, wool to cloth to blankets and pelt to cured pelt. Preserve recipe quantities and existing building gates.
* Partial — empire_grocery stores owned layout, staff, stock, wages, loan and till under optimistic version checks. Before purchase groceryView synthesizes an empty shop. No inbound procurement. Cora sells unlocked seeds independently. Keep that essential channel open. Extend existing bins and capped till. Gold enters through existing sale, board and till receipts. Deduct freight and wholesale from business proceeds alongside wages. Keep service-only writes, save slots and generation checks.

## Verification

0. Baseline 3,382 tests passed, 65 skipped. Weather, crop and service subset 373 passed. The reduced-motion rule disabled the action toast fade and left it visible forever. A 2.1 second cleanup now covers that path. The 3.2 second rain notice stays expired across interior transitions while irrigation continues.
Chromium verified dismissal and actual watering at 06:00.
1. 425 focused tests and Chromium seed purchase passed. Four 14-day seasons use growing days. Planting advice is soft. Stored durations stay intact. Three autumn and four winter days now give the corn fixture a nine-day cycle.
2. 441 tests and Chromium forecast/purchase passed. Three-day air masses, per-farm rain and daily variation. Stress accumulates and recovers over the forecast cycle at sowing. Maximum loss one, never below one. Permanent beds are exempt from yield loss. Cool cabbage, broccoli, potato and celery beds retain one extra day.
3. 451 tests, TypeScript and Chromium freight display and seed purchase passed. NPC stock replays deliveries and consumption from the saved clock. New fresh lots replace leftovers every three mornings, subject to a one-day road delay. This is per farm, with no shared global exchange.
4. 498 focused checks, TypeScript, and Chromium seed purchase with the delivery disclosure open passed. Daily household baskets and business needs consume each fresh lot. Spot prices move up to 12% for crops worth 10 Gold or more. The board retains its progression gates and 125% rungs. Fresh shortages affect item and quantity. Plentiful ingredients favor kitchen orders. No new per-action energy fee.
5. Owner tests cover permission checks, insufficient funds, supplier caps, duplicate requests, JSONB round trips, arrival, collection and stopping a standing order. The manager’s desk now routes to the reserved shop-side squares. Final regression run passed 3,574 StackAcres and stylesheet tests with 65 skipped. All four targeted Chromium flows passed on the in-memory server. They exercise the rain transition, buying the Market on a loan, buying seed, and opening the forecast and ordering produce on a phone-sized viewport.

## Playing and operating the market

Open the clock for a three-day outlook. The Valley is the farm. High Meadows specializes in cool vegetables and Sun Coast in warm fruiting crops. The 56-day calendar repeats. Cora shows the normal bed time across season boundaries, weather risk over that window and the expected gross harvest less seed. A missed watering can move the actual sale to a different price day. Greenhouse and enriched beds may finish sooner.

The NPC buys a fresh lot of each crop from its specialist every third morning on a staggered schedule. Stock is the last delivery less household and business use through this morning. The schedule and quantities are deterministic given the farm and growing day. The farmer cannot change procurement before purchase. After purchase the regional trading benchmark continues independently so moving stock around one's own store cannot manipulate a buyer's quote. Direct sales remain terminal sales to town buyers. They do not restock the owner's grocery. Use the farm truck or deposit for that.

Open Stock from either the desk or the job board. Order any combination of crops as individual consignments, each with its own freight. One paid shipment per crop can travel at once. Automatic orders repeat at 6 AM when empty, funded and staffed, if the supplier can fill the requested quantity. Stopping one leaves paid goods in transit. Automatic spending pauses when the till is full. It never debits the wallet. Retail starts on arrival, stops at zero produce, and remains limited by counters, staff and cashiers. Packaged staples retain their base margin. A loss-making order is allowed and its margin is shown before confirmation.

## Persistence

The existing JSONB stock object in empire_grocery accepts a reserved _supply member. The store adapter separates it from sellable counts. This keeps orders, costs, settings, receipts and bins under the same version check and the existing payout RPC. Older stock objects need no conversion. Deploy readers and writers together. An older server that only serializes numeric stock counts would drop outstanding orders on write. The 24-hour till cap bounds replay. Tests use memory and a database-row round trip. No schema migration or live database operation was performed.

## Balance reference

Normal beds at catalogue prices, before weather, care, upkeep or processing. The seed cost buys one bed. The margin column is the base yield times the town price less the seed. Existing energy and action costs remain in force. Rain, sprinklers and moisture retention reduce work, while manual watering can earn up to two extra units.

| Crop | Seed unlock | Days | Seed G | Yield × price G | Margin G | Additional uses |
|---|---|---|---|---|---|---|
| Carrot | Start | 2 | 1 | 3 × 5 | 14 | Stews, slaw, pot pie |
| Wheat | Start | 4 | 3 | 4 × 7 | 25 | No watering, feed hens, mill flour |
| Lettuce, spinach | Counter | 2 | 1 | 1 × 2 | 1 | Salad |
| Radish | Counter or starter pouch | 1 | 2 | 1 × 2 | 0 | Bait, gifts, salad |
| Cabbage | Counter | 3 | 1 | 1 × 2 | 1 | Slaw |
| Onion | Stew pot | 3 | 1 | 1 × 2 | 1 | Stews, chowder and pies |
| Potato | Stew pot | 3 | 1 | 3 × 1 | 2 | Stews, chowder and pies |
| Corn | Mill | 7 | 75 | 5 × 30 | 75 | Hogs, four feed per ear |
| Green bean | Mill | 6 | 55 | 4 × 25 | 45 | Enrich next planting, fresh orders |
| Tomato, hot pepper, bell pepper, celery | Stew pot and counter | 6 | 55 | 4 × 25 | 45 | Fresh orders and retail |
| Broccoli | Oven | 6 | 55 | 4 × 25 | 45 | Fresh orders and retail |
| Eggplant | Oven | 8 | 120 | 5 × 44 | 100 | Fresh orders and retail |

These are direct sale comparisons. For example, one onion and two potatoes can wait in storage for two trout to make chowder. One corn makes four units of feed worth 32 Gold together. A high regional bid can beat processing, while a glut favors feed. The outgoing bus retains its original three-day timetable. It begins for owners and stays separate from incoming produce deliveries.

| Building | Existing production routes |
|---|---|
| Mill | Three wheat to flour, one corn to four feed |
| Dairy | Three milk to cheese |
| Loom | Four fleece to cloth, two cloth to a blanket |
| Counter | Salad, coleslaw, cured pelt |
| Oven | Cake, bread, four biscuits, pot pie, meat pie |
| Stew pot | Hearty stew, venison stew, fish fry, fish chowder, catfish stew |
