# StackAcres professions, audited by playing them

30 December 2026. Covers fishing, hunting, the bakery, the restaurant, home cooking, and the Market and Lounge as businesses. Where goods go is in [profession connections](stackacres-profession-connections.md). How to test with people is in [profession playtests](stackacres-profession-playtests.md).

No Gold value, score, chance, timing window, energy cost or unlock changes. Kayo then asked for more in line with the genre and what is fun, and the rules that did change are listed under [What changed after the audit](#what-changed-after-the-audit).

**How it was played.** Scripts drove the real game in Chromium with real pointer and key input, on a local server with no database. That measures time, wording and correctness. It cannot say what is fun or clear to a person: no human played, and no physical phone was used. Statements about feel are judgement.

| | On the old build | On this change |
|---|---|---|
| Rod | 10 casts: 8 landed, 2 lost on purpose | 5 in a derby |
| Net | 10 casts: 8 landed, 2 lost on purpose | Existing browser tests |
| Bow hunts | 8: 3 clean, 4 misses or wounds, 1 walked away | 4, one with the shot refused by the server |
| Bakery | 12 paid orders, all five doughs | 6 paid orders, plus one left to expire |
| Restaurant | 12 paid orders, all 12 dishes | 18 paid orders, 6 at 667×375 |
| Rifle hunts | Not played | 9, by day, at night and in rain: 6 brought home (a bear, 2 boar, an elk, a deer, a raccoon), 1 wounded, 2 missed. A boar's charge as well. Boar and bear were made common for the test, then put back |
| Harbour | Not played | Net and rod casts from the pier, 2 crab pots set, soaked and tagged. Blue Lantern tagged, lost and missed. Old Ironback, in the lake, tagged |
| Staffed business | Not played | The restaurant and the bakery, each left to hired staff for one farm day |
| Home kitchen | Read only | 1 hand-cooked bread, 1 stew |
| Market, Lounge, Workshop | Read only | Bought, stocked and refused at 667×375, 932×430, 1024×768 and 1366×768 |

Owning the restaurant and cooking a lunch order is covered by the existing browser test, which passes.

The game asks an upright phone to turn sideways, so 375×667, 390×844 and 430×932 show that request and not the activities.

## What was wrong, and what changed

P1 means a player is told something false or loses something with no explanation. P2 means a result or a choice is hard to understand. P3 is polish.

| | Where | Before | Now |
|---|---|---|---|
| P1 | Hunting | If the server refused a shot, the review still said "Clean shot" and played the Gold sound. The pack stayed empty | "Nothing was brought home." and the reason, with no fanfare. "Saving…" until the server answers. If the connection drops, it says the shot will be sent again, because it may still count |
| P1 | Bakery | A dough with one mark worked scored 65 to 70% and was told "Measured and worked by hand!" | "Cut the biscuits: only 1 of 4 marks worked." A bad pour says longer or less |
| P1 | Paid shifts | An order that ran past three minutes disappeared without a word, and used one of the day's six | The shift card names the guest, and says the order still counts |
| P1 | Workshop shelf | Cheese, cake, bread, biscuits, salad, coleslaw and cured pelts promised recipes or town orders that do not exist | Each line is read from the recipes, orders and food tables |
| P2 | Restaurant | A round scored 45% with no reason | "1 of 4 in order. The finish hit green." The owner sees it on the kitchen card |
| P2 | Restaurant review | Showed the goals and not what you got | Time, average and station score, each above its goal |
| P2 | Bakery receipt | Collecting wages closed it, so the next order was a trip to the shift board | It stays open with "Take order" ready |
| P2 | Bakery oven | One button starts, turns and takes out. A double tap or a held key ran through all three | Repeats and taps within 0.3 seconds are ignored. The earliest stripe is two seconds in |
| P2 | Bakery pour | Brushing the button poured nothing, scored nothing and could not be undone | A press under 0.2 seconds is not a pour |
| P2 | Bakery scoops | A wrong scoop disabled the button with no reason | "One scoop of flour too many. Undo it." |
| P2 | Bakery | After a station timed out, "That cooking round has ended." also appeared | Gone |
| P2 | Plating | Holding Enter on the last part also took the risky finish | Held keys are ignored there |
| P2 | Hunting | "The woods are still. Give it a moment." for one to five minutes | "Fresh tracks in about 45 seconds." Leaving a trail says the woods need a minute |
| P2 | Derby | Losing the third fish hid the final score | The score is on the miss card |
| P2 | Fishing | The derby rewards accuracy, which was never shown | "On the fish 84%" on each catch |
| P2 | Fishing | Only the kit said the depth was wrong | "North · Midwater · Try Surface" beside the cast button |
| P2 | Lounge | Did not say serving had stopped, or how much was collected | Says the kitchen is empty or the till is full, and the amount |
| P2 | Workshop | The Feed Grinder takes 3 Wheat by itself, unannounced | Said on its card |
| P2 | Items guide | Left out the fridges, Market and Lounge | "Stock a business you own", and that goods stay there |
| P2 | Home cooking | Gave a score that does nothing | A good score earns energy. See below |
| P2 | Home kitchen | A missing crop had no source | "Grow it in a bed" |
| P3 | Fishing | Selling directions on every catch | On a new kind only |
| P3 | Bakery | Mastery stars unexplained. Marlowe greeted a paid worker at every return. The guest could blame the turn for an early pull | Explained in the book. Once per visit to the farm. Names the part that was further off |
| P3 | Restaurant | Early chops ignored in silence | "Get ready…" |
| P3 | Fish log | Raw gear names, and a button label that does not exist | Fixed |

One suspected fault was not one. A refused Market delivery looked silent in the code. Played, the farm's red banner says it. Only a confirmation was added.

Before is on the left of each pair: [mixing](screenshots/stackacres-professions/bakery-mix.webp), [collecting wages](screenshots/stackacres-professions/bakery-collect.webp), [a cooking round](screenshots/stackacres-professions/restaurant-round.webp), [the guest review](screenshots/stackacres-professions/restaurant-review.webp). After only: [expired order](screenshots/stackacres-professions/bakery-expired.webp), [derby miss](screenshots/stackacres-professions/derby-miss.webp), [refused shot](screenshots/stackacres-professions/hunt-refused.webp), [Workshop shelf](screenshots/stackacres-professions/workshop-uses.webp), [empty Lounge](screenshots/stackacres-professions/lounge-empty.webp).

## Each profession

| | One round | Where skill shows | Records | What still drags |
|---|---|---|---|---|
| Fishing | 12 to 20 seconds. The bite takes 5 to 7 | Depth, distance, holding the box | Fish log, best run, derby, tags | The wait for the bite is most of a short fight |
| Hunting | About 25 seconds with the walk skipped | Approach, then the moment and the lead | Field journal, on this device only | A miss costs energy and a minute's wait. Leaving costs 20 seconds |
| Bakery | 17 to 24 seconds, 22 to 31 presses | Pour, dough, two oven stripes, placing | 15 recipes, stars, a picture of the best | The dough and oven are the same length however good you are |
| Restaurant | 23 to 31 seconds, no wait between orders | Beat, heat, memory, a gamble | Stars for 12 dishes, streak, clues | The same three rounds for every dish |
| Home cooking | One tap, or three short rounds | Score earns a taste | None | The three rounds repeat |
| Market, Lounge | A visit | Choosing what to stock | Totals, and what each sold while you were out | Nothing found |

Times are a script's. A person will be slower.

## What changed after the audit

| | Rule | Why, and its limit |
|---|---|---|
| Home cooking | A dish cooked by hand at 65% or better gives 5 energy, and at 90% gives 10 | Playing well should beat pressing a button. It is one or two casts' worth, never Gold or extra food. It uses up ingredients, one dish at a time, and the server scores the presses again |
| Hunting | Leaving, or losing the animals, quiets the woods for 20 seconds. It was 60, the same as a miss | Letting an animal go is part of hunting and should not be punished like a bad shot. The energy is still spent. A changed browser could hide a bad shot this way, but it still pays the energy |
| Hunting guide | Says how the rifle works, as it already did for the bow. The start button stays in view on a sideways phone | On a 430-pixel-tall phone the panel hid Track game below the fold |
| Harbour pot | "Ready to haul. Pull while the marker is in the gold." | It still said the pot was soaking when it was ready |
| Legends | A release gets a card with the portrait, the count and your best. "Try again" after losing one stays on its trail, and so does a cast that misses the gold | A herring got a card and the rarest fight got half a second of small text. "Try again" cast for an ordinary fish and charged energy |
| Restaurant and bakery | The owner is told why guests left: an empty fridge or a long wait. The desk and Marlowe warn when the fridge will not last a farm day | The desk said the crew could feed everyone with three plates left. The warning plays the next day with the real rules, so it is exact unless something changes. No rule or price moved |
| Market | A bare produce counter is the first thing the desk says, with a button to the Stock tab. Stock is counted as it stands now, with the hours each kind will last. Farm goods come first and are delivered 1, 10, 50 or all at a time | A new shop sold no fruit or veg and could say "Every shopper is getting what they came for". The Stock tab showed the count from the last save. Goods never come back, yet all of a kind had to go at once |
| Lounge | The kitchen says how long its meals will last and how many more would see the till full | It gave the rate and left the sums to the player |
| Field journal | Each animal lists what it gives, and that a heart shot on big game brings Prime Venison | It gave the hour and the tag, but not whether the stalk was for meat or a pelt |
| Supply Board | An open order lists the ingredients still missing for a dish, and where and when a fish bites | It named the machine or the water, but not what was still missing |
| Fish, hunt, Cook and Market stock cards | A good the open town order needs says so, with the count held | A catch that finished an order looked like any other, and the Market took goods the town was waiting on without a word |
| Easy aim | The journal, the item guide and a big-game heart shot say that Easy aim gives no Prime Venison | The review said "Through the heart." and handed over plain meat with no reason |
| Restaurant and bakery menus | Each dish says how many plates the farm's own food would add, or what is still missing | "None in the fridge" was all it said, so a menu could ask for lettuce while the barn held four stews |
| General Store and town truck | A good the open town order needs says so before it is sold or loaded, and the truck says where to get what it is short of | Only flour had a warning at the store, and the truck said "None in the barn" |
| Home kitchen | A dish's card says the energy it gives | You had to cook it, then look under Eat |
| Fridge | Each ingredient says how many more it needs to last a farm day, the short ones first. "Bring a day's food from the farm" fetches them all, and "A day" sets every button to the exact amount | It gave what one plate of each dish takes and left the sums to the player. Flour the town has ordered stays in the barn. Nothing is bought unless the player presses Buy |
| Marlowe | "Welcome back. Since you last emptied the till: 24 guests served, and 4 left without eating." | An owner coming back learns what the staff did. Marlowe also reads the room as it is this second. Before, a shift could be offered while the fridge was empty |
| Bakery | "Add it all" once you know any flavour of that bake | Repeats of a solved step should get shorter. The scoops never scored |
| Lounge | "Served since you last looked: 4 Bread and 2 Cakes." | Coming back should show what happened. Kept on this device |

**Gold:** none enters or leaves through any of these.

**Left alone on purpose.** An expired paid order still uses one of the day's six. In shop games a guest you miss is gone, and that is the pressure that makes serving one feel good. The game now says so when it happens.

**Corrected.** An earlier version said the Market could not list what sold without a change to what is saved. It keeps stock by kind, so the desk now compares it with your last look, as the Lounge does. A crop on automatic reorder is left out.

**Still open.** The hunting journal is kept on the device while fishing is kept with the account. Changing phones loses it.
