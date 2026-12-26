# StackAcres kitchen and business expansion

Players can take a paid kitchen shift before they can afford a business. After buying one, they can work the floor, cook with a crew, or run the business through hired staff. The same cooking skills follow them home, where they can practice and turn their own harvest into meals.

## What Chef RPG does

In Chef RPG, a recipe sends the player to a particular appliance, and appliances have different interactions. The oven asks players to manage heat, while the grill has ingredients the player can target with tongs. Restaurant service connects the fridge and menu to the cooking queue, with chefs able to work alongside the player. Quality and wait times affect the results of a shift. Later updates added manual delivery, counter pickup, and table cleaning. The developers also included an automatic cooking option for repeated service. [Cooking guide](https://www.neoseeker.com/chef-rpg/guides/Cooking) · [Developer update on service and automatic cooking](https://chef-rpg.backerkit.com/hosted_preorders/project_updates?page=4) · [Manual service patch notes](https://steamdb.info/patchnotes/16806637/)

## What StackAcres already has

- The restaurant has ownership, furnishing, a fridge, lunch and dinner shifts, seated guests, tickets, and host, cook, and server roles. The shift model already handles staffed operation while the player is away. See [restaurant shifts](../lib/stackacres/restaurant-shift.ts) and the [restaurant desk](../components/arcade/stackacres/restaurant-desk.tsx).
- Manual cooking takes three short rounds for prep, heat, and plating. The player claims a station step and submits inputs for the server to score. The current service can assign guests to collect their own plates. See [cooking rules](../lib/stackacres/restaurant-cooking.ts) and [restaurant controls](../components/arcade/stackacres/use-restaurant.tsx).
- The town bakery has an existing shop interaction. The grocery's bakery counter is a display fixture. A walk-in bakehouse needs its own interior, stations, and service. Bread and stew already have production recipes, which gives the kitchen a starting point for ingredient and output definitions. See [town shop labels](../lib/stackacres/smart-action.test.ts), [grocery fixtures](../lib/stackacres/grocery-layout.ts), and [recipes](../lib/stackacres/recipes.ts).

## A shift you can play

1. A guest walks in, sits, and orders. The ticket shows the dish, table, and remaining patience. A small number of tables are active on a starter shift so one player can run the room.
2. Claim the ticket at the kitchen pass. Ingredients are allocated once. Staff can work other tickets, and the player can take an available station or let a cook finish the dish.
3. Prepare and cook using the recipe's stages. Keep the order rail visible during close-ups so the player can see another ticket waiting. When the dish is ready, it appears at the pass.
4. Pick up the plate, walk it to the table, and serve. The carried plate and destination are visible. A server can do the same job, including for a dish the player made. Clear the table so the next party can sit.
5. At the end of the shift, see dishes served, walkouts, food quality, and earnings. Employees get a wage and a bounded performance bonus. Owners see sales and tips alongside ingredient use and staff wages.

Solo owners can limit open tables and pick up every task. Working owners can cook alongside staff or handle the floor. Managers can schedule a crew and use the existing away-shift model. The hiring screen should show who is available for the shift, their rate, their strongest role, and which task a hire would take off the player's hands. Players can change roles between shifts and see the next shift's estimated payroll before opening.

## Cooking on screen

Use original illustrated close-ups of the player's hands, the work surface, and the food. Show actual changes as the player works, such as chopped vegetables collecting on the board, a pan changing color, or dough rising in its tray. A short plated-dish reveal and a customer reaction carry the result back to the room. Keep the same recipe and feedback legible on a phone, with touch and keyboard controls and a wider timing window option.

- **Restaurant example — market vegetable skillet.** Cut ingredients into the requested sizes. Add ingredients in a heat-dependent order and turn pieces as they brown. Choose a finish based on the order, then plate it. If the pan runs hot, pulling it off the burner gives the player a chance to save the dish. Cut consistency, doneness, and the requested finish give distinct feedback.
- **Bakery example — glazed buns.** Fold and portion a dough batch, pull it when the rise is ready, then rotate the tray as the buns color. Buns in the same batch can come out differently. Put the finished batch on the rack, then box a counter order or carry a plate to a café table.
- **Home example — stew.** Cook with the same station controls using ingredients from the player's pantry. Home play gives time to learn a new recipe without a customer waiting. Eat the result or pack it for later, using the existing food behavior where it fits.

Recipe mastery can shorten familiar work and let advanced players handle overlapping tasks. A practiced cook can run a familiar recipe in a simpler mode. The largest quality gains come from reading what the food is doing and recovering from mistakes. Use the skillet to test whether that holds up over repeated orders before expanding the menu.

## Farming and business ownership

Wheat can be milled into flour, and eggs and milk can go into the bakery. Produce can go to the restaurant, the home pantry, or the grocery shelf. Buying ingredients keeps shifts accessible before the farm can supply them. Let players decide how much of each harvest to sell, keep, or transfer. Use the existing regional planting calendar and grocery supply orders as the starting point for seasonal planning and kitchen demand. A growing farm can add field and storage upgrades, deeper livestock routines, and more jobs for the existing hired hand to cover during service. [Regional agriculture](regional-agriculture.md) Seasonal menus and weekly ingredient demand give those choices a destination.

Build toward owning multiple local businesses through a common view of stock, staffing, opening hours, and profit. Start with the restaurant, bakery, and existing grocery. Each place earns through its own customer loop. A player with several properties can supply them from one farm, use different crews and schedules, and work the venue they feel like playing that day.

## Build order and playtest gates

The restaurant now supports manual pickup and service for owned restaurants. Use the pass-through counter when a plate is ready, then deliver to the marked seat. The carrying claim expires if the player stops partway, and the existing staff and self-service routines can take over. Paid shifts and the deeper cooking rounds belong to the remainder of the first pass.

| Pass | Playable outcome | Verify before expanding |
|---|---|---|
| 1. Restaurant | One original recipe from order to hand delivery, available as a paid shift before purchase and as working service after purchase. Reuse the restaurant room and tickets. | On desktop and phone, complete a solo shift and a mixed shift where a hired cook prepares a plate the player delivers. Reload while carrying a plate and finish the order once. |
| 2. Bakery and staff | Walk through the bakery door, work a paid morning shift, and buy the business. Share the ticket, station, and delivery rules. Add batch production and counter orders alongside seated orders. Add shift-based hiring and payroll previews. | A batch produces distinct servings, a counter handoff and table delivery each consume one serving, and staff can run a shift with the owner away. |
| 3. Home and farm supply | Cook at home, grow and process ingredients for both kitchens, and plan production around demand. | Cook with a harvest, trace where the ingredients went, and complete a shift using bought stock when the farm runs short. |
| 4. Business portfolio | Manage several owned venues and move goods between farm, kitchens, and grocery. | Competing stock transfers cannot allocate the same goods twice, and staffing and profits reconcile when returning after an absence. |

Reuse the existing server-authoritative farm action path and lease model. Track the active shift and the holder of a plated order server-side. Validate delivery against the current ticket and destination. Make completion and wage settlement safe to retry. Older saves should load their current ownership, staff, recipes, and inventory before any new kitchen activity is added. Keep recipes usable after a cook disconnects by releasing the claim and resolving the allocated ingredients once. Test this with two tabs, missed shifts, and a full staff handoff.

Opening prices, wages, mastery rewards, and new property costs are playtest decisions. Start by comparing a complete paid kitchen shift to an existing town job at similar effort, then tune the extra earnings on completed service and quality.
