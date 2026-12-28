# Would players choose StackAcres again?

**Decision for Kayo.** Give players a reason to care about the second thing they do. Start with a bake, then test the route from a first harvest to a town that knows who supplied it. Keep the next expansion on hold until a player can explain a choice they enjoyed and make another one without a prompt.

[Launch tracker](stackacres-sprints.md) · [Playtest kit](stackacres-choice-test.md) · [Work assignments](#work-assignments) · [Farm direction](stackacres-direction.md)

## What would earn a place on someone's home screen?

A player grows wheat. They can use their flour for their first loaf, save it for the bakery they own, or fill a posted flour order for the community. On the next visit the player can see what the decision changed. **The bet is that the same harvest having several meaningful uses is worth coming back for.** Ray's reason for restoring the farm gives those decisions a human consequence.

This is a hypothesis. The earlier 7/10 was a design opinion. We have no independent preference result. The [December farm check](stackacres-playtest-2026-12-27.md) exercised the API. The new bakery checks exercise a browser. Neither tells us what a stranger would pick with ten free minutes.

Test three things separately.

| Question | What counts | What could fool us |
|---|---|---|
| Can someone play independently? | A fresh player makes a sale and reopens the right farm without help. Record the first point of confusion. | A developer who knows the path, an equipped save, or a scripted browser |
| Is one activity worth repeating? | After serving an order, a player voluntarily takes **and finishes** another. Record who chose to collect, leave, or do something else. | A bigger button, a higher wage, an accidental tap, or assuming a second order is compulsory |
| Is the whole game competitive? | After equal exposure, which game does a genre player actually open for free play? On a later day, which do they choose again? | Novelty, a better device, a familiar save, a host watching, or conflating minutes played with enjoyment |

## Why these bets

| Evidence | Design decision and a way it could fail |
|---|---|
| [Ryan, Rigby and Przybylski, four game studies](https://www.rochester.edu/warner/lida/wp-content/uploads/2022/11/02bfe513dd59366750000000.pdf) link perceived competence and autonomy with enjoyment and preference. [PENS](https://selfdeterminationtheory.org/player-experience-of-needs-satisfaction-pens/) also addresses social connection. | Make the effect of a skill visible. Give collecting wages and continuing equal room. Ask who a player remembers. A scripted customer might feel repetitive. NPC recall is a separate hypothesis from human social connection. |
| [Kao et al., CHI 2024](https://hcirxiv.org/2024.chi.757/) varied feedback in an action RPG experiment with 1,699 participants. Feedback tied to performance helped, and amplifying effects had downsides. | Let a guest react to the mistake the player can fix. If players see “too pale” but cannot point to the oven control, change the timing cue before adding more dialogue. Test transfer to a cooking game. |
| [Andersen et al., CHI 2012](https://grail.cs.washington.edu/projects/game-abtesting/chi2012/) tested tutorials across three games with over 45,000 players. The clearest gains came in the complex game. | Let a player try a simple pour. Offer help where choosing equipment or finding supplies actually stalls them. Remove the prompt if it slows independent players. |
| [Kivetz, Urminsky and Zheng](https://journals.sagepub.com/doi/10.1509/jmkr.43.1.39) observed faster activity near rewards in a café and online task. | Show the actual recipe count and what the next tool changes. Check whether players still enjoy a bake after unlocking it. The paper cannot establish game enjoyment or retention. |
| [Mekler et al.](https://glassmanlab.seas.harvard.edu/annotated_works/mekler17.pdf) found higher output without a corresponding intrinsic motivation gain in an image-tagging experiment. | Keep rewards fixed during comparisons. Track whether players wanted another turn and felt free to stop. A player can complete six tickets just for Gold. |

No daily loss for taking time off, automated opt-in, inflated progress, manufactured scarcity or reward for picking StackAcres in a test. The end of a shift should feel complete.

## What to study in other games

These are comparisons of public design descriptions. They establish features, not evidence of market preference. Use the games people already play as the actual benchmarks.

| Reference | Question for StackAcres |
|---|---|
| [Papa’s Bakeria](https://www.flipline.com/games/papasbakeria/info.html) gives the player several hands-on decisions about a single pastry. | Can a first-time baker tell which decision went wrong by looking at the result? |
| [Build a Bakery](https://www.roblox.com/games/113450637321433/Build-a-Bakery) connects recipe discovery, machine improvements and selling from a case. | Can someone explain why a second recipe is useful, then see the wider target and use it? |
| [Good Pizza, Great Pizza](https://play.google.com/store/apps/details?id=com.tapblaze.pizzabusiness) gives customers different personalities and orders. | Does Mabel feel like the person from the market even when her order changes? |
| [Hay Day production](https://support.supercell.com/hay-day/en/articles/products.html) shows how ingredients move into machines and mastery. | Can a player standing at an empty oven find the next useful step and decide whether to spend the flour? |
| [Stardew Valley](https://www.stardewvalley.net/about/) combines individual routines, relationships and community restoration. | Can someone name a town resident who benefited from their farm and tell us what happened? |

## Sprint sequence

Each row is a small, independently reviewable change or a playtest. Use the numbered [launch tracker](stackacres-sprints.md) for status. These are proposed priorities within the existing game. Device, save and currency failures take precedence. At each review, use the most frequent **observed** blocker to choose the next row. Skip a proposed change if the problem is absent.

### 1. Bakery — make a second order a real choice

**Implemented in this branch.** A guest remembers the actual mix from the player's last personal delivery. Each of the 30 existing shoppers has a line for a perfect bake. Otherwise the guest comments on the weakest scored step. A paid receipt previews the next guest and pastry alongside the total available to collect. The progress bar names the next tool's benefit. The visit count and latest dish and mix survive collection and purchase. A case sale or an abandoned ticket adds no personal visit.

![Bakery receipt with a choice between wages and the next guest](screenshots/stackacres-kitchen/bakery-next-order.png)

The server still issues the ticket and controls the cap of six per farm day. Previewing starts no timer. A paid order still earns 35–60 Gold. The house supplies the ingredients. An **owner** uses their own fridge, staff and till. A paid shift never consumes the player's harvest. See [the shop rules](stackacres-kitchen-expansion.md#bakery).

**Review.** Compare a first paid delivery with the preceding build. Record the quote recalled, correction attempted and voluntary second completion. Check the player can leave and recover uncollected wages. If the button gets more taps but people abandon the bake, work on the station that lost them. Don't add a rush timer.

### 2. Farm — find the first independent goal

Use fresh saves. Watch the letter, first crop, sleep, sale and reopening. The [first-days list](../lib/stackacres/first-days.ts) already exists and Ray already points toward bread. Record the first missed action **before** changing it. If locating equipment stalls people, use the existing Journal step and resource guide to show one next action at the point of confusion. Keep dismiss and free exploration.

**Review.** A new player can tell where to get flour and where to use it, or explain a different goal they chose. Check on touch and mouse. A save or inventory mismatch blocks further playtesting. Do not require a first loaf inside a short fresh-farm test. Use a separate prepared save for equipment.

**Before the change.** In Chromium, on fresh farms at 812 × 375 with touch and 1280 × 720 with a mouse, the first gap came after watering the radish. There was no clue on the field. Ray's tip asked for 11 more Wood for a Feed Grinder. The sleep hint was below the fold on the smaller screen. After harvesting on the touch save, the tip suggested sowing again. Selling the radishes started Ray's bread advice behind the General Store window. It expired there. The reopened farm suggested sowing again.

**What changed.** A [short field hint](screenshots/stackacres-first-days/first-bed.png) explains dawn growth and bedtime. Ray and the Farm menu use the live bed, then [name a buyer](screenshots/stackacres-first-days/first-harvest.png) for produce still in the barn. Rain can cover watering. A fast tour dismissal survives reopening. Finishing the list at a shop lets the player read the receipt before Ray speaks. His optional first-loaf tip opens the [Flour guide](screenshots/stackacres-first-days/flour.png) even at zero stock. Players can put the list away and bring it back. Urgent farm work still comes first.

**Developer check, 28 December.** Used the in-memory server and Chromium. Skipped the film, read the letter and played through the first crop. Used the development clock to reach bedtime and placed the farmer near the bed and counters. Those shortcuts leave unaided navigation untested.

| Save | What happened | After reopening |
|---|---|---|
| Fresh, touch emulation | Slept, picked two radishes, sold the three starter carrots for 15 Gold and bought a wheat seed for 3. Left the receipt open for over ten seconds. | Ray spoke after the receipt closed. Saved 2,012 Gold, two radishes, four Wood, two radish seeds, one wheat seed and an empty bed. |
| Fresh, mouse | Slept, sold two radishes for 4 Gold and bought a wheat seed for 3. Hid the list, reopened and showed it again. | Saved 2,001 Gold, three carrots, four Wood, two radish seeds, one wheat seed and an empty bed. The hidden list stayed hidden until requested. |
| Separate equipment check | Prepared the earlier baseline farm with 11 extra Wood and advanced the wheat harvest. Built the Feed Grinder in the Workshop and the Oven in the House for 700 Gold and 15 Wood. Ground three wheat into one flour and baked it. | Two bread, one wheat, zero flour and 1,303 Gold remained. The first-loaf suggestion cleared. |

At 667 × 375 the shortcut and the full flour directions each fit without scrolling. The remaining test is whether a new player on a real device chooses a goal and can find it unaided.

### 3. Farm to town — let one harvest lead to a decision

The Feed Grinder now compares one batch of bread with the current flour order and, for owners, stocking the bakery. The [oven](screenshots/stackacres-flour/oven.png), Grain Elevator and [fridge](screenshots/stackacres-flour/fridge.png) show what the selected action will leave in the barn. Players can still spend every bag. Bread and fridge contents cannot fill a flour order.

![The Feed Grinder shows two flour in the barn, one in the fridge and a town order for two](screenshots/stackacres-flour/choices.png)

**What changed on the board.** On a prepared farm the [posted order](screenshots/stackacres-flour/board.png) paid 60 Gold and 2 Influence. The board used to show the catalogue values of 52 and 10. The current post now comes first and supplies its own amount and rewards. A tap on an order that has since changed refreshes the board and leaves its replacement alone.

**Local check, 28 December.** We used Chromium with a mouse and emulated touch, the in-memory server, a test clock and shortcuts to reach counters. Each path started with two flour, an idle oven and a two-flour order.

| Choice | Result after reopening |
|---|---|
| Bake once and collect | One flour and two bread. The board still needed one more flour. |
| Bake all and collect | Four bread and zero flour in the barn. The bakery kept its one bag. The board still needed both bags. |
| Deliver both | Zero flour. Gold rose from 1,294 to 1,354, Influence rose by two and the order closed. |
| Bring one to the bakery with one already stored | One flour in the barn and two in the fridge. Buying from the Market and bringing farm stock have separate controls. |

Open orders last until passed or filled. To check an obsolete post, we passed the order through the API before tapping Deliver. The original two flour stayed in the barn. A second attempt to transfer the last bag after it was already moved also refreshed the count without moving it twice.

**Balance check.** For two flour, the [standard order](../lib/stackacres/contracts.ts) pays 52 Gold plus 10 Influence. The Grain Elevator pays 48 Gold. Two [bread batches](../lib/stackacres/recipes.ts) take 60 seconds and give four loaves worth 52 Gold together or 20 energy apiece. Delivery has an advantage for immediate income and Influence. A bakery owner could gross 66 Gold if both [bread orders](../lib/stackacres/restaurant-menu.ts) sell from the case, before costs. Sales depend on demand. Prices and yields are unchanged.

**Player review still open.** Give each player the same prepared farm. Ask “What do you want to do with this flour? How much will be left in the barn?” Record the prediction, the unprompted action, the reason and the result on reopening. Try a second round with an owned bakery and one bag already stored. Look for different choices that players understand. Independent players and physical phones are still needed.

### 4. Fishing — teach a recovery the player can use

**Before the change.** A rod held too high, a rod left too low and six quick net taps all ended with “It got away” and a five-second Try again button. The next cast needed a different action in each case.

**What changed.** The [fishing result](stackacres-fishing.md#reading-the-result) stays until the player dismisses it, moves or casts again. It gives one cue from the [rod position](screenshots/stackacres-fishing/rod.png) or the last [net release](screenshots/stackacres-fishing/net.png). A [landed catch](screenshots/stackacres-fishing/depth.png) can suggest a depth for the feeding bonus when distance was right. The server still decides the catch. Odds, energy, scoring and rewards are unchanged.

**Developer check, 28 December.** Used local Chromium with the in-memory server, shortcuts to the dock and scripted input. We read the gauge to time successful attempts. These checks show what the game does. Whether a new player understands the cue remains open.

| Input | Observation | Next action and result |
|---|---|---|
| Touch, net | Five short pulls missed. | Released on gold twice and caught a bluegill. The sign suggested Bottom. Matching it on the next cast cleared the tip. |
| Desktop, rod | Holding continuously left the box above the fish. | Alternated hold and release with Space and landed a trout. |
| Desktop, net | A late release was above the fish. By the end the net was at the bottom. | The card reported the high release. Try again retained the net and Bottom. Three releases on gold landed a bass. |
| Touch, rod | The box fell below the fish. | The card suggested holding to lift it. Done returned to the map. |

**Timing checks.** In one normal touch attempt the down and up events each arrived 35 ms after their timestamp. The longest frame gap was 27 ms. A deliberately delayed press measured 372 ms with a 28 ms maximum frame gap. A separate forced stall produced one 368 ms frame gap with 34–35 ms input delay. The last two attempts showed different interruption messages. These measurements apply only to this Chromium session.

At 568 × 320, 667 × 375 and 812 × 375, a catch with a long name, derby score and depth tip fit without scrolling. Both actions stayed visible and the farmer holding the fish remained clear.

**Player review still open.** On physical phones and desktop, watch players using both tools. After an escape ask “What would you change?” Record the next action and whether it matched their explanation. Record delayed input, a dropped frame and a skill miss separately.

### 5. Animals and hunting — test whether the world is readable

Use two separate tests. In the pen, have a player recover a named stray and care for it. In the woods, have them explain what revealed them or why the shot missed. Choose **one** repeated confusion to fix first. Use existing animal names, movement, tracks and shot results. Preserve the [living world sequence](stackacres-living-world-roadmap.md).

**Review.** A second attempt shows a better approach without coaching. Stop, leave and reopen without losing an animal, duplicating a cost or changing a result. Future fairs and wildlife systems wait for this evidence.

**Developer check, 28 December.** Separate prepared farms in Chromium on an in-memory server. Repeated the pen and touch practice checks after #1000 merged. Used the development clock for the open pen and placed the farmer near each activity. A script read the animals' positions and timed the shots. Independent navigation and learning are still open.

| Test | Observed result | After reopening |
|---|---|---|
| Pen · 812 × 375 touch emulation | [Pip wandered off](screenshots/stackacres-field-signs/stray.png) after four nights on the first farm and 15 on the repeat. The updated barn note named the question mark to look for. Closing the last gap brought the sheep straight home. Wood went from 24 to 22. Tapped Tend once. | [Pip was tended](screenshots/stackacres-field-signs/back.png) with a one-day streak. Same animal ID and tile, four fences, 22 wood and 33,500 Gold. Feeding is separate and Pip was still hungry. |
| Far Field · 1280 × 720 mouse and keyboard | Three starts used 10 energy each. One timed out, the rabbits escaped on the next, and stopping when heads came up brought the bow into reach on the third. The [last arrow arrived late](screenshots/stackacres-field-signs/actual.png). Stalk 48%, shot 0%, no XP or harvest. | Retrying the same request returned the same miss. The quiet period counted down. The bow, 70 energy, 30 wood and 41,750 Gold remained. Free practice, leaving and reopening kept those balances. |

**One change.** On the original build (`8754c011`), at 29 and 31 yards, a follow-up arrow arrived after the practice deer bolted. Both times the game said [“Behind it. Lead it a little.”](screenshots/stackacres-field-signs/before.png) Even perfect aim would have missed. The shared shot rules now report [“Too late”](screenshots/stackacres-field-signs/small.png) when the animal has moved off by arrival. The card shows the animal leaving without a hit marker. Aimed misses while the animal is still there keep their direction. No changes to shot windows, stalking, costs or rewards.

**Retry.** An earlier, re-aimed practice shot scored 61% while the deer was listening. Bow and rifle tests isolate timing on both sides of departure. On touch, the card and both buttons fit at 812 × 375 and 568 × 320. Again started a fresh round and Done left it.

**Player review still open.** On a physical phone, let someone find and tend Pip. Separately, ask what happened after a miss and observe the next attempt without a hint. If people still adjust only their aim after a late shot, revisit the cue before expanding the hunt.

#### Leaving a hunt after firing

On `738fa485`, pressing Escape while an arrow flew or Leave during the second chance sent `abandon-hunt`. Both said “You let them be.” The server never received the shot and the woods stayed open. A delayed Leave from another tab could also erase a newer hunt.

The exit now sends the shots already fired through the existing server replay once. Leaving with the bow still drawn cancels the matching attempt. The energy for starting the stalk still counts. Old pages that send no attempt ID cannot cancel another trail.

**Developer checks, 28 December.** On the in-memory server in Chromium, a [touch exit after a miss](screenshots/stackacres-field-signs/exit.png) kept the 64% stalk and 0% shot. Reopening and replaying the same request kept 90 energy and 41,750 Gold, with the one-minute quiet period counting down. On desktop, Escape during flight recorded one shot. With a 3.6-second request delay, free practice opened immediately and the previous verdict stayed out of it. Starting a new paid stalk waited for the save. A delayed cancellation left the new attempt playable.

### 6. Ownership — see what the business did while away

Use an owned bakery with a learned recipe, the menu active and measured flour. Test stocking one item, leaving, returning and reading the till. If people cannot explain the result, start with a visible stock comparison. Only claim a case sale when the server can distinguish it from staff production. If a new breakdown needs saved counters, propose the data contract and tests first.

**Review.** An owner can reconcile ingredients, case stock, wages and takings through a reload. A paid worker can explain what changes on purchase. Test staffed, unstaffed, off-menu and duplicate requests. Keep payouts unchanged.

**What changed.** On `738fa485`, the [till](screenshots/stackacres-ownership/old-till.png) showed 33 Gold and advised hiring a cook after the case made a sale without one. When the fridge ran dry, the greeting hid the desk. Bakery owners can now check the till from either greeting, see what sold alongside the remaining stock, and open the recipe book or fridge directly. The [shift board](screenshots/stackacres-ownership/worker.png) explains what carries over when buying and who supplies ingredients and pays wages.

**Developer check, 28 December.** Two prepared saves in Chromium with the in-memory server. Used paid orders to learn Honey Bread and advanced the farm clock while away. Each check reopened the same save.

| Test | Before leaving | After reopening |
|---|---|---|
| No cook · 812 × 375 touch emulation | [Previewed one batch](screenshots/stackacres-ownership/touch-book.png). Four flour became [three flour and one pickup](screenshots/stackacres-ownership/touch-case.png). | [One case sale](screenshots/stackacres-ownership/touch-receipt.png), zero kitchen orders, three flour. Collected 33 Gold once. |
| One cook · 1280 × 720 desktop | Started with four flour and stocked one batch. | [One pickup for 33 Gold and three kitchen orders for 111](screenshots/stackacres-ownership/final-staff.png). Zero flour left. Wages of 2.25 made the whole-Gold deduction 3. The wallet rose from 11,565 to 11,706. |
| Menu change · 667 × 375 touch emulation | Took bread off both menus after stocking it. The server refused a stale stock request. | [One item stayed in the case](screenshots/stackacres-ownership/off.png) through breakfast. Added bread to Tea and [sold it for 33 Gold](screenshots/stackacres-ownership/relisted.png). Two flour remained throughout. |

**Receipt contract.** The optional `shift.caseSales` holds a count and Gold takings since collection. Only a pickup that removes a prepared item adds to it. Kitchen sales include personal and staff orders. The versioned till write clears both counters. Older tills with unattributed sales show totals until emptied. The existing payout calculation is unchanged. Tests cover live and away sales, older saves, a repeated stock request and a repeated collection.

**Player review still open.** Before buying, ask a paid worker what they would keep and what they would need to supply. On a physical phone, ask an owner to predict how much flour will remain, then explain the till after returning without hints.

### 7. Community — show who the farm supports

Test a real supply order. Where the existing order identifies a recipient, give them a short acknowledgment based on the item actually accepted. If it only identifies the board, show a board receipt. Keep the character voice consistent with [town conversations](../lib/stackacres/talk/people). No invented beneficiary or unsaved town transformation.

**Review.** On a later visit, can the player recall what they supplied and why it mattered? If players only remember the money, test a visible consequence before planning more dialogue or friend visits.

**What changed.** On `93f6e17a`, [the board showed the Gold twice](screenshots/stackacres-town-delivery/before.png) and the goods disappeared from view. Orders identify the Market or Town Shelter through the supplied item. The receipt now names the goods, quantity and destination and shows how close that institution is to its next supply goal. The last delivery comes from the existing fulfilled orders. It stays in the Progress tab even with another order open. Neither a pass nor a failed delivery replaces it.

**Developer check, 28 December.** Used local Chromium with in-memory saves. Prepared fish inventory through the test admin route and grew and milled wheat for a fixture order. Delivered through the board.

| Check | Result |
|---|---|
| Fresh farm · 1280 × 720 | The first order took [four Bluegill to the Market](screenshots/stackacres-town-delivery/desktop.png), paid 15 Gold and 10 Influence and showed 4 of 20 supplies. Reopening showed the same count without another payment. |
| Touch emulation · 812 × 375 | [Two Flour](screenshots/stackacres-town-delivery/flour.png) brought the Market to 6 of 20. After reopening, the [journal](screenshots/stackacres-town-delivery/journal.png) and [board](screenshots/stackacres-town-delivery/small.png) recalled the same delivery. |
| Touch emulation · 568 × 320 | The sheet originally kept its scroll position after delivery and hid the result. On retest, eight Trout took the total from 18 to 26. The [receipt and discount](screenshots/stackacres-town-delivery/goal.png) were both visible. Market repairs remained at stage zero. |

**Player review still open.** On a physical phone, ask a returning player what they sent, where it went and what still needs doing. Record their answer before opening the board or journal.

### 8. Preference review — choose the next investment

Run the [comparison session](stackacres-choice-test.md#whole-game-comparison). Separate farming players from cooking and shop players. If the bakery wins a short session but the farm loses the free-choice test, inspect the route between the two. If players choose another game, record what they went there to do. Use that reason to revise a specific sprint. Publish the counts, counterexamples and unfinished checks with the decision.

## Work assignments

Up to ten contributors can use these briefs. Start with 1, 2, 3 and 10. The remaining assignments begin as read-only investigations. Promote one observed issue at a time to implementation. One person owns integration, shared files and the final report. This avoids ten separate changes to the same farm screen.

| # | Owner and starting point | First deliverable and handoff |
|---|---|---|
| 1 | Lead and integration · [tracker](stackacres-sprints.md) | Pin both builds, inspect open PRs, allocate files, keep one decision log. Own changes to the farm shell, shared action route and service. |
| 2 | Player research · [kit](stackacres-choice-test.md) | Run neutral sessions with consenting players. Return anonymised rows, missing results and contrary examples to 1. No invitations sent by agents. |
| 3 | Bakery · [game](../components/arcade/stackacres/bakery-game.tsx) | Check a first visit, a returning guest, a seated order and the daily cap. Give 10 the smallest repro and expected visible result. |
| 4 | First days · [checklist](../lib/stackacres/first-days.ts), [journal](../lib/stackacres/journal.ts) | Map the first blocked action to the exact current hint. Propose one contextual change with a dismiss and reload test. |
| 5 | Production and economy · [recipes](../lib/stackacres/recipes.ts), [contracts](../lib/stackacres/contracts.ts) | Trace one batch from field to each valid use. Give 4 and 8 a before/after inventory and Gold table, including an unavailable branch. |
| 6 | Fishing · [catch card](../components/arcade/stackacres/stackacres-catch-card.tsx) | List which failure causes the game actually knows. Pair a reproducible miss with one usable cue. |
| 7 | Living world · [animals](../components/arcade/stackacres/animal-page.tsx), [hunt](../components/arcade/stackacres/hunt-game.tsx) | Return two short traces of perceived and actual outcomes. Recommend the single highest-impact fix. |
| 8 | Business · [desk](../components/arcade/stackacres/restaurant-desk.tsx), [shift](../lib/stackacres/restaurant-shift.ts) | Reconcile the prepared case sale with 5's table. Propose a read-only presentation or specify the missing data for 1. |
| 9 | Town writing · [board](../components/arcade/stackacres/TownContractsModal.tsx), [cast](../lib/stackacres/display-names.ts) | Verify speaker, item and destination. Return three grounded acknowledgments and the neutral fallback. |
| 10 | Independent QA · [launch checks](launch-checklist.md#stackacres) | Reproduce on fresh and existing saves. Record input method, viewport, real device or emulation, exact failure, and pass after fix. Escalate save or payment errors immediately. |

**Brief to give any contributor.** Take assignment number __ on build __. Read AGENTS.md and the launch tracker first. Work in your own isolated branch from current origin/main. Report one player problem, evidence, proposed smallest fix, files touched, tests, remaining uncertainty and a condition for dropping the idea. Follow the repository's opt-in browser and review rules. Coordinate shared changes with 1. Do not contact players, publish, change live data or adjust payouts as part of this assignment.
