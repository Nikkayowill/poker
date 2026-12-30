# StackAcres professions, audited by playing them

30 December 2026. Covers fishing, hunting, the bakery, the restaurant, home cooking, and the Market and Lounge as businesses. Where goods go is in [profession connections](stackacres-profession-connections.md). How to test with people is in [profession playtests](stackacres-profession-playtests.md).

Nothing here changes a Gold value, score, chance, timing window, energy cost or unlock. Findings that would are listed as decisions for Kayo.

**How it was played.** Scripts drove the real game in Chromium with real pointer and key input, on a local server with no database. That measures time, wording and correctness. It cannot say what is fun or clear to a person: no human played, and no physical phone was used. Statements about feel are judgement.

| | On the old build | On this change |
|---|---|---|
| Rod | 10 casts: 8 landed, 2 lost on purpose | 5 in a derby |
| Net | 10 casts: 8 landed, 2 lost on purpose | Existing browser tests |
| Bow hunts | 8: 3 clean, 4 misses or wounds, 1 walked away | 4, one with the shot refused by the server |
| Bakery | 12 paid orders, all five doughs | 6 paid orders, plus one left to expire |
| Restaurant | 12 paid orders, all 12 dishes | 18 paid orders, 6 at 667×375 |
| Home kitchen | Read only | 1 hand-cooked bread, 1 stew |
| Market, Lounge, Workshop | Read only | Bought, stocked and refused at 667×375, 932×430, 1024×768 and 1366×768 |

**Not played:** the rifle, big game, hunts in rain or at night, harbour fishing, legends, a business run by hired staff for a full day. Owning the restaurant and cooking a lunch order is covered by the existing browser test, which passes.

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
| P2 | Home cooking | Gave a score that does nothing | Says a home dish is as good at any score |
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
| Hunting | About 25 seconds with the walk skipped | Approach, then the moment and the lead | Field journal, on this device only | A miss costs energy and a minute's wait |
| Bakery | 17 to 24 seconds, 22 to 31 presses | Pour, dough, two oven stripes, placing | 15 recipes, stars, a picture of the best | One tap per scoop on recipes you have mastered |
| Restaurant | 23 to 31 seconds, no wait between orders | Beat, heat, memory, a gamble | Stars for 12 dishes, streak, clues | The same three rounds for every dish |
| Home cooking | One tap, or three short rounds | None that counts | None | Cooking by hand earns nothing extra |
| Market, Lounge | A visit | Choosing what to stock | Totals only | No list of what sold while you were away |

Times are a script's. A person will be slower.

## For Kayo to decide

These change rules, rewards or scope, so none was done.

1. **Cooking by hand at home does nothing.** Either the score should matter a little or the button should say it is for practice.
2. **Leaving a hunt costs the same as missing.** The server cannot tell a careful hunter from one hiding a bad shot. It is now said plainly, but it still discourages patience.
3. **An expired paid order uses one of the day's six.** It may be kinder to hand it back once.
4. **Scooping mastered recipes.** A "same as last time" button would remove up to six taps an order.
5. **A record of sales while away**, for the Market and Lounge.

The hunting journal is kept on the device while fishing is kept with the account. Changing phones loses it.
