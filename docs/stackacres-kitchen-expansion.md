# StackAcres kitchen and business expansion

Players can take a paid kitchen shift before they can afford a business. After buying one, they can work the floor, cook with a crew, or run the business through hired staff. Restaurant cooking skills follow them home, where they can practice and turn their own harvest into meals.

[View gameplay screenshots](#gameplay-screenshots)

## What Chef RPG does

In Chef RPG, a recipe sends the player to a particular appliance, and appliances have different interactions. The oven asks players to manage heat, while the grill has ingredients the player can target with tongs. Restaurant service connects the fridge and menu to the cooking queue, with chefs able to work alongside the player. Quality and wait times affect the results of a shift. Later updates added manual delivery, counter pickup, and table cleaning. The developers also included an automatic cooking option for repeated service. [Cooking guide](https://www.neoseeker.com/chef-rpg/guides/Cooking) · [Developer update on service and automatic cooking](https://chef-rpg.backerkit.com/hosted_preorders/project_updates?page=4) · [Manual service patch notes](https://steamdb.info/patchnotes/16806637/)

## Playing a shift

Go to either kitchen in the City and choose **Work a shift**. The house supplies the ingredients for one guest. An unfinished order can be resumed for three minutes from the time it was accepted. Each venue offers six paid orders per farm day. Each delivery pays 35 Gold plus up to 25 Gold for quality. Collect from the shift board before buying the business.

### Bakery

Check in with Marlowe and tap the prep board. The order slip shows the guest, finished pastry, mix, fill level, browning and topping. Each station gives you 30 seconds. On a paid shift, continue directly from the results or return to the room and tap the next station. Owners can hand off steps to hired cooks.

1. **Mix** by choosing the flavour and holding the pour button until the marker reaches the green stripe. Release to stop. Space and Enter also work.
2. **Bake** at the oven. Start the oven, turn the tray on the first stripe and take it out on the second. Watch the crust darken.
3. **Decorate** at the counter. Pick a topping, tap the rings and box the finished bake. Undo removes the last topping. Keyboard players can tab to a guide and press Enter.
4. **Deliver** the order at the marked spot. Guests remember the last mix you handed them. A missed step changes their reaction. A perfect bake gets a line in that guest's own voice.
5. **Choose** whether to collect the whole till, take the next paid order or close the receipt. Previewing the next guest starts no timer. Uncollected wages stay on the shift board. A seated guest may take a few seconds to finish.

The [station rules](../lib/stackacres/bakery.ts) use the same recipe after a retry. The server validates the amounts, timing and topping positions and scores each guide once. A completed handmade bake records the dish and flavour in the recipe book, even if the guest asked for something different. Flavours are part of the station game and use the base dish’s ingredients.

Open **Recipe book** on the shift board or in the owner's **Menu** tab. Learn two of the 15 combinations for a wider pour target, four for wider oven targets and six for a six-slot display case. Buying the bakery keeps these discoveries.

Owners can stock a learned recipe from the book using one batch of fridge ingredients. The case starts with three slots. Pickup guests buy one displayed item from the active menu at its regular price, even when the owner is away. This replaces that guest's kitchen order. There is no second ingredient charge. The first two stocked items appear on the counter.

[Flipline's description of Papa’s Bakeria](https://www.flipline.com/games/papasbakeria/info.html) informed the hands-on steps. [Build a Bakery on Roblox](https://www.roblox.com/games/113450637321433/Build-a-Bakery) inspired discoveries, equipment upgrades and display sales.

### Restaurant

1. Tap the prep board. Chop ingredients to the beat with Space, or fold dough with the left and right arrows. Touch players use the matching buttons.
2. Tap the stove. Hold and release Heat or Mix to follow the moving green band. Press F or tap the second button when a cue lights up to stir, flip, toss or rotate the tray. Staying in the band supplies 65% of this score and the three timed actions supply 35%.
3. Tap the pass-through counter. Watch the four parts light up, then repeat their order.
4. Tap the pass again to pick up the plate. The dish travels with the farmer. Tap the marker at the pickup counter or the guest's table to walk over and serve. Only the guest on that ticket can accept the plate.

A restaurant station claim lasts 14 seconds. Closing a round gives the station back. The 25-second carry timer lets an abandoned plate return to service. Guests at an owned business can collect their own plates if there is no server. The owner can intercept those plates at the pass.

## Ownership and supplies

| Business | Purchase | Service | Starting menus |
|---|---:|---|---|
| Bakery | 40,000 Gold | Breakfast 6–10 AM and tea noon–4 PM | Bread and biscuits, then cake, pot pie and bread |
| Restaurant | 60,000 Gold | Lunch 11 AM–2 PM and dinner 5–10 PM | Salad, coleslaw and bread, then stew, pot pie and bread |

The two kitchens share furniture, [shift engine](../lib/stackacres/restaurant-shift.ts) and [minimum cooking times](../lib/stackacres/restaurant-cooking.ts). Each has its own decor, hours, menu, fridge, staff and till. An owner can work alone, take over cooking from staff, serve a cook's plates, or leave a crew to run service. A cook is required for unattended production. Hosts seat guests and servers deliver and clear plates. Hires cover both daily services. The hiring board previews role fit, payroll and service capacity. Workers can hold one job across the kitchens and grocery.

Use the fridge between services to transfer 1, 5, 10 or as many items as fit. It shows the ingredients needed for one order of each menu entry across both services. The same recipe on both menus counts twice. For example, grow wheat and mill it into flour, then reserve flour for bread before selling the rest. The Market can deliver staples. Fish and game still come from the player. A biscuit order uses and sells one recipe batch. The [regional farming calendar](regional-agriculture.md) and existing processing recipes determine what can be grown and made.

Open **My businesses** on the till tab for a snapshot of the other kitchen and owned grocery and lounge. Visit each business for changes and collection.

## The rooms

The restaurant is 34 by 22 squares, with a kitchen in the back right corner. The bakery is 20 by 14. Its pastry counter faces the door, with a register on the left and two pickup mats in front. Staff hand over orders from behind the counter. Three out of four arrivals queue for pickup. The others can stay for tea at a two-seat table. The bakery can open with the table in storage.

[The room builder](../art/stackacres-td/limezu/interiors.py) exports separate walls, kitchen zones, entrances and service points for the [placement rules](../lib/stackacres/restaurant-layout.ts). Older bakery saves move starter pieces to the smaller floor. Extra furniture that no longer fits goes into storage.

![A furnished restaurant](screenshots/stackacres-kitchen/room-restaurant.png)

![A customer waiting at the bakery pickup counter](screenshots/stackacres-kitchen/room-bakery.png)

The furniture list has five tables, four kinds of seat and a wider run of plants, stands, wall pieces and centrepieces. Anything two squares wide on the floor blocks the way. One-square plants and lamps can be walked past. A room takes 32 seats.

Each spot past the starting four brings one more guest to every shift, up to 32 spots. The bakery counts its two pickup spots toward that total.

| Spots | Restaurant lunch and dinner | Bakery breakfast and tea |
|---:|---|---|
| 4 | 10 and 18 | 12 and 14 |
| 16 | 22 and 30 | 24 and 26 |
| 32 | 38 and 46 | 40 and 42 |

Gold leaves through furniture, bought once. Gold enters through the till. More seats mean more plates a day, and each plate still has to come out of the fridge, which holds 300 ingredients.

## At home

Open the kitchen counter in the house. Free practice is available before building a station and when a recipe lacks ingredients or the machine is busy. Cooking by hand plays the three restaurant rounds, then sends one ordinary recipe request. Existing ingredient, equipment, processing time and collection rules still apply. Home scores are feedback only. Quick and batch production remain available.

## Deploying and testing

Apply [20261226081000_stackacres_bakery.sql](../supabase/migrations/20261226081000_stackacres_bakery.sql) before deploying the application. It creates a service-only bakery table, prevents concurrent hires and extends the existing payout receipt function. The restaurant remains the default venue for old saves and clients. An employer ticket never grants ownership. Only the server scores paid orders, settles the till and credits the wallet.

- [Bakery tests](../lib/stackacres/bakery.test.ts) cover all five dishes, invalid inputs, tool upgrades and display sales.
- [Kitchen rules](../lib/stackacres/restaurant.test.ts) cover directional folds, heat and secondary timing, shifts and staffed production.
- [Service tests](../lib/server/stackacres-restaurant.test.ts) exercise wage collection, ownership guards, delivery races and stock isolation.
- [PostgreSQL tests](../lib/server/stackacres-payout.sql.test.ts) run with `STACKACRES_PG_MIGRATED_CONTAINER` pointing to a disposable migrated Supabase database.
- [Venue tests](../tests/e2e/stackacres-restaurant.spec.ts) and [home tests](../tests/e2e/stackacres-house.spec.ts) use Playwright. If requested, select the lunch test with `STACKACRES_BROWSER=1 CHRONO_DELOREAN_MODE=1 pnpm exec playwright test stackacres-restaurant.spec.ts -g "lunch"`.

The opening prices, paid-order limit and quality bonus are starting values for playtesting. Compare beginner earnings against town jobs and check that a player can keep up with a solo lunch on a phone.

## Gameplay screenshots

These captures use local test farms. The bakery cooking and delivery screens show the game on an 812 × 375 landscape viewport.

| Work a bakery shift | Serve a pickup order |
|---|---|
| ![Bakery wages and purchase price](screenshots/stackacres-kitchen/bakery-door.png) | ![A perfect order earns 60 Gold and previews the next guest](screenshots/stackacres-kitchen/bakery-next-order.png) |
| ![Pouring cocoa for a loaf](screenshots/stackacres-kitchen/bakehouse-pour.png) | ![Managing the oven and rotating the tray](screenshots/stackacres-kitchen/bakehouse-oven.png) |
| ![Placing chocolate chips](screenshots/stackacres-kitchen/bakehouse-decorate.png) | ![Carrying bread to the marked pickup spot](screenshots/stackacres-kitchen/bakery-carry.png) |

![The first discovery in the recipe book](screenshots/stackacres-kitchen/bakehouse-book.png)

| Restaurant lunch | Home kitchen and restaurant service |
|---|---|
| ![Chopping cabbage and carrot for coleslaw](screenshots/stackacres-kitchen/restaurant-prep.png) | ![Building kitchen stations or practicing recipes](screenshots/stackacres-kitchen/home.png) |
| ![Mixing and tossing coleslaw](screenshots/stackacres-kitchen/restaurant-cooking.png) | ![Lunch tickets and table service at the restaurant](screenshots/stackacres-kitchen/restaurant-service.png) |

| Manage the bakery | Supply the kitchen |
|---|---|
| ![Hiring applicants and role fit](screenshots/stackacres-kitchen/hiring.png) | ![Choosing farm transfers and market orders](screenshots/stackacres-kitchen/farm-supplies.png) |

![Breakfast and tea menu editor](screenshots/stackacres-kitchen/bakery-menu.png)
