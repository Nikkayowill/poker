# Where StackAcres goods go

Read from the rules on 30 December 2026. The game reads the same tables for the Items guide (`resourceUses`) and the Workshop shelf (`itemPurposeLine`), both in `lib/stackacres/resource-guide.ts`. If this page and the game differ, the game is right.

**The farm has one store of goods.** The Workshop, kitchen, animals, town orders and shops all draw on it. Each business has its own, and goods go in one way: food put in a fridge, the Market or the Lounge does not come back.

## Made from

| Good | Takes | Made at |
|---|---|---|
| Flour | 3 Wheat | Feed Grinder, 20 seconds. It starts this by itself when idle |
| 4 Cattle Feed | 1 Corn | Feed Grinder, 20 seconds |
| Cheese | 3 Milk | Cream Separator |
| Cloth | 4 Fleeces | Loom |
| Wool Blanket | 2 Cloth | Loom |
| 2 Bread | 1 Flour | Oven |
| 4 Biscuits | 2 Flour, 1 Egg | Oven |
| Cake | 2 Eggs, 1 Milk, 1 Flour | Oven |
| Pot Pie | 1 Flour, 2 Potatoes, 1 Carrot, 1 Onion | Oven |
| Hearty Meat Pie | 1 Flour, 2 Game Meat, 1 Potato, 1 Onion | Oven |
| Hearty Stew | 2 Potatoes, 2 Carrots, 1 Onion | Stew Pot |
| Venison Stew | 1 Prime Venison, 1 Game Meat, 2 Potatoes, 2 Carrots, 1 Onion | Stew Pot |
| Fish Fry | 3 Bluegill, 1 Flour | Stew Pot |
| Fish Chowder | 2 Trout, 2 Potatoes, 1 Onion | Stew Pot |
| Catfish Stew | 1 Catfish, 2 Potatoes, 1 Onion, 1 Carrot | Stew Pot |
| Garden Salad | 2 Lettuce, 1 Spinach, 1 Radish | Kitchen Counter |
| Coleslaw | 2 Cabbages, 1 Carrot | Kitchen Counter |
| Cured Pelt | 1 Clean Pelt | Kitchen Counter |

## Who takes what

| | Takes | Does not take |
|---|---|---|
| Eating | All 12 cooked dishes | Raw goods |
| Town orders | Flour, broccoli, peppers, bell peppers, celery, green beans, tomatoes, eggplant, bluegill, trout, catfish, Fish Fry, Fish Chowder, Catfish Stew, Hearty Stew, Pot Pie, Meat Pie, Venison Stew, Wool Blanket | Bread, cake, biscuits, salad, coleslaw, cheese, cloth, eggs, milk, wool |
| Restaurant fridge | Raw ingredients for its 12 dishes | Cooked dishes |
| Bakery fridge | Raw ingredients for its five bakes | Cooked dishes |
| Market | Crops, eggs, milk, cheese, game meat, flour, all cooked and made goods | Fish, wool, raw pelts, wood, stone |
| Lounge | Bread, Meat Pie, Venison Stew, cake | Everything else |
| Grain elevator | Wheat, corn, flour, feed | The rest go to the General Store |

A paid shift uses the house's ingredients, never the farm's. An owner's kitchen uses only its fridge. The bakery's display case holds recipes already learned, made from its fridge.

## Paths worth knowing

- **Wheat to bread.** 3 Wheat, 1 Flour, 2 Bread. Bread can be eaten, sold, or stocked at the Market or Lounge. The town never orders it.
- **Fishing to supper.** Only bluegill, trout and catfish are cooked or ordered. The other 17 kinds are to sell or give away.
- **Hunting to the table.** Game meat goes into the Meat Pie and Venison Stew, and either can stock the Lounge.
- **Seven crops feed no recipe.** Broccoli, both peppers, celery, green beans, tomatoes and eggplant are for town orders, the Market and gifts.

## Thin connections

Facts, not proposals. New recipes are outside this work.

- Cheese has no recipe and no order. It is made to sell or give away.
- Cloth goes only into the Wool Blanket, or to a friend, or to a shop.
- A cured pelt goes into nothing. It sells for 16 Gold against 14 raw, and Gemma loves one as a gift.
