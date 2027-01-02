# The first thirty minutes of StackAcres

Work on `feat/stackacres-first-30-minutes`, 30 December. One fresh farm was played before any change and one after, both in a browser emulating a phone held sideways (844×390, touch), then the fixes were checked at other sizes. **No physical phone was used and no other person has played this.** Times under "after" come from scripted taps that never stop to read, so a person will be slower. They show what the game allows, not what it feels like.

## Before

The opening is good. The film, Ray and the farm look the way a cozy game should. The trouble began when the film ended. The letter on the step was a speck about 8 pixels wide. Once it was read, nothing on screen said what came next. The list lived two taps away behind an unlabelled button.

| Moment | First playthrough, before |
|---|---|
| First crop in | about 9:30 AM, day one |
| Reached town | 12:30 PM, after getting lost in the woods |
| First sale | 2:20 PM, 3 Carrots for 15 Gold |
| In bed | 7:10 PM, with one bed planted and two seeds never mentioned |
| First harvest | 6:40 AM, day two |

## Problems found

P0 stops a new farmer or loses something. P1 leaves them lost. P2 is friction. P3 is polish.

| | Problem | State |
|---|---|---|
| P1 | The Supply Truck and the farmer could hold each other at the west gate, the only road to town, from 7 AM on day one | Fixed |
| P1 | A double tap on "Sell all 3" also sold whatever moved up into its place, such as the Wood saved for building | Fixed |
| P1 | After the letter, nothing on screen said what to do next | Fixed |
| P1 | No way marked to town, to the shop that buys the first crop, or to the seed seller | Fixed |
| P1 | Ray's instructions sat below the fold of the letter, which could be put away unread | Fixed |
| P1 | The farmer could not leave a shop by tapping its doormat | Fixed |
| P2 | Two spare seeds, three Carrots and the wait for nightfall went unmentioned | Fixed |
| P2 | Since #1050 the first loaf needs a Workshop, listed sixth in the build menu below things a new farmer cannot afford | Fixed: listed first |
| P2 | A Workshop can be built out of sight, with nothing leading back to it | Fixed: a sign leads there |
| P2 | Town signs drew over the top bar, and the Map button was clipped | Fixed |
| P2 | A band of ground south of the yard looks bare but refuses buildings and beds (map rows 45 and 46, columns 16 to 35) | Open, for the map |
| P2 | About four real minutes on day one with nothing that must be done | Softened, see Pacing |
| P3 | The night summary counted 0 crops watered after a rainy first day on which three were. A dry day counted 3 | A 0 is no longer shown. Cause not confirmed |
| P3 | The night summary shows a day spent building the Workshop as a large red loss | Fixed |
| P1 | "Pull the weeds", the first job on the list, is off the screen from the front door, small, and green on green | Fixed: a sign leads there |
| P2 | An open note covers a sign that points up and to the left | Fixed: the sign waits below the note |
| P3 | "Pull the weeds" puts CHOP on the button | Fixed: it says PULL |
| P3 | Inside the house, the Oven step still says "Head to the House" | Fixed: it names the stove |
| P3 | Influence is not explained in the farm menu | Fixed: the Board tab says what it takes off town prices |
| P2 | The mornings while the wheat grows had little direction | Fixed: the tag also covers the other beds, selling what they grew, and a quick crop from Cora that is ripe before the wheat. No prices or grow times changed |
| P3 | A job to talk to Ray or catch a fish did not say where | Fixed: a sign leads to Ray wherever his day has taken him, and to the dock |
| P2 | Jobs come once a real day, so a player who finishes both has farm days with nothing suggested | Fixed: the tag names the next kitchen piece and what it opens, or the Gold still to save |
| P2 | A new building opens seeds at Cora's and nothing says so while other crops grow | Fixed: the tag suggests them once |
| P3 | Two finished jobs were announced one at a time, and the week's job not at all | Fixed: one line with the total |
| P3 | The "Country Road" sign stayed up after the road had been used, in the way of taps | Fixed: it goes, as the other gates' signs do |
| P3 | Inside the Workshop the tag said "Head to the Workshop" | Fixed: it names the workbench |
| P1 | A finished machine still read "grinding" or "baking" on the tag and in the farm menu until the farm was read again. The page's clock stopped with the beds empty and energy full | Fixed: machines follow the live clock, and a running one keeps it going |
| P2 | While the flour ground for two minutes the tag sent the farmer to stand at the bench, past ripe beds | Fixed: the beds come first until it is done |
| P3 | The night summary forgot what was done before the page was reloaded, and added days together when the farmer stayed up all night | Fixed: the tally is kept by farm and farm day in that browser |
| P3 | Ray's note lay over the stove and the workbench for eight seconds, and a tap on it did nothing | Fixed: a tap puts it away |
| P1 | At Cora's stall the Buy key was 36 pixels wide, on phones and desktop alike, with its words over the next card | Fixed: it takes its own line when the card is narrow |
| P2 | The seed Ray suggested was the quickest, which put Radish first. It sells for what its seed costs | Fixed: he names what earns most, and nothing that earns nothing |
| P2 | "Save for the Stew Pot" left the rest of the day empty | Fixed: it points to the dock while there is energy to fish |
| P2 | With beds bare after a harvest and no jobs left, the tag said to save up | Fixed: it sends the farmer to Cora for cheap seed first |
| P3 | Deleting a named farm asks about "Farm 1" | Fixed: it uses the name |

No P0 was found.

## What changed

- **Ray's tag.** One line beside the Map button says the next thing to do, with a short how-to that opens when the step changes and folds itself away. It reads the farm each time (`goal.ts`), saves nothing and uses the existing list, so it is not a second set of quests. It leaves once the first loaf is baked or the list is hidden.
- **Signs.** The existing gate signs now follow the next step: out of the farm, through town to the right door, home again, to the front door at bedtime, and to the player's Workshop wherever they built it. The same place is marked on the Map.
- **The wait.** While crops grow the tag names what the first loaf still needs, such as Wood for the Workshop.
- **The letter** has an arrow over it and a wider tap target. Ray’s short note fits on one screen and closes in one tap.
- **Selling.** For two thirds of a second after a card leaves the list, taps on Sell do nothing. Tapping "Sell 1" repeatedly is as quick as before.
- **The west gate.** A farmer headed out through a gate the truck is waiting in now squeezes past.
- **Doormats** work as doors.

One price changed, with Kayo's approval: the Stew Pot is 1,000 Gold, down from 1,500. No reward, growth time or save format changed.

## After

![The first view of the farm, before and after](screenshots/stackacres-first-30-minutes/first-view.png)

![Looking for town, before and after](screenshots/stackacres-first-30-minutes/way-to-town.png)

Left is before, right is after. One scripted run from a new save to the first Bread, on the merged code:

| Moment | Clock from the first view | Farm time | Gold |
|---|---|---|---|
| Letter read | 7 s | 6:10 AM, day one | 2,000 |
| First bed watered | 16 s | 6:20 AM | 2,000 |
| Three beds watered | 21 s | 6:30 AM | 2,000 |
| First sale, 3 Carrots | 52 s | 7:20 AM | 2,015 |
| Four Wheat seeds bought | 77 s | 8:00 AM | 2,003 |
| Wheat planted | 2 min 52 s | 10:30 AM | 2,003 |
| Workshop built (24 Wood, 12 Stone) | 7 min 4 s | 5:10 PM | 1,503 |
| Woke up | 8 min 7 s | 6:00 AM, day two | 1,503 |
| First harvest, list finished | 8 min 24 s | 6:20 AM | 1,503 |
| Feed Grinder built (15 Wood) | 10 min 42 s | 10:10 AM | 1,303 |
| Oven built | 11 min 17 s | 11:00 AM | 803 |
| Wheat ripe, 16 from four beds | 31 min | 6:00 AM, day five | 803 |
| Five Flour ground | 33 min 23 s | 9:50 AM | 803 |
| **First Bread** | **36 min 25 s** | **2:40 PM, day five** | **803** |

To the first Bread: 15 Gold earned and 1,212 spent. The script lost about a minute twice by walking off the farm, and more than a minute trying to place the Workshop on refused ground. The tracker put the first Bread on farm day six for about 700 Gold. The Workshop building added in #1050 accounts for the extra 500.

The run also turned up three faults in this work, all fixed: the tag asked for Wheat seed while the last Wheat was being ground, it repeated Ray's own words underneath him, and nothing led back to the house from a distant Workshop. The Supply Truck fault in the table above was found the same way.

## Pacing

The first five minutes are now full. The thin part comes after the town trip: a quick player has everything planted by mid-morning and cannot sleep until 6 PM, over four real minutes away. The Workshop's Wood and Stone fit that gap well, so the tag now offers them. The longer wait is the Wheat: four nights between sowing it and the first Flour, with the kitchen already built on day two.

| Checkpoint | What the player has |
|---|---|
| 30 seconds | The letter read and a first job by name |
| 2 minutes | Three beds planted, a first sale made or in sight |
| 5 minutes | Wheat in, materials for the Workshop on the way |
| 10 minutes | A night slept, a first harvest, the list finished |
| 15 minutes | Feed Grinder and Oven built, waiting for Wheat |
| 30 minutes | The Wheat ripens on day five. A slower player is still on day two or three |
| Coming back | The tag gives the same next step, worked out from the farm |

**Replay on 30 December, following the tag at every step.** Scripted taps on an emulated 844×390 phone. Most of what it turned up was fixed along the way, so it is one play through a farm being fixed, not a clean before and after.

| Farm day | What the tag led to | Gold at the end |
|---|---|---|
| 1 | Weeds, three beds, the first sale, four Wheat, the early bedtime at noon | 2,003 |
| 2 | First harvest, Workshop, Grinder and Oven by 1:20 PM, 240 Gold of job pay, Carrots planted | 1,040 |
| 3 | Kitchen Counter, then the Lettuce it opened | 237 |
| 4 | Carrots picked and sold for 60, Lettuce watered. Nothing more from 10 AM to 6 PM, about five real minutes. | 297 |
| 5 | Wheat ripe at 6 AM as promised, six Flour ground, the first Bread | 297 |

Bread came out at 5:10 PM rather than 12:50 PM last time: the script waited on the tag, which missed the finished flour and bread until the fix. The flour was done by about 10:30 AM. Without the Counter the farm would have held 1,097 Gold, against 983 last time.

**Day four again, with the new steps.** A farm set up through the game's own actions to match that morning (237 Gold, three ripe Carrots, three dry Lettuce, both jobs paid), then played by script from the tag. Pages reloaded for the fixes cost about three farm hours, so the last column leaves those out.

| Step the tag gave | Clock | Without the reloads |
|---|---|---|
| Pick the Carrots, water the Lettuce | 7:00 AM | 7:00 AM |
| Sell the Carrots in town | 8:30 AM | 8:10 AM |
| Fill your bare beds: three Carrot seeds from Cora | 12:40 PM | about 9:30 AM |
| Plant and water them | 1:50 PM | about 10:40 AM |
| Save for the Stew Pot: fish off the dock | to 6 PM | to 6 PM |
| Sleep | 6 PM | 6 PM |

Filling the beds uses about two farm hours, or a little over a minute. It earns, but it does not fill the afternoon. That is why the saving step now leads to the dock: one tap on the sign ended with the farmer ready to cast. A full bar is 20 casts and fish sell for 3 Gold and up; what an afternoon earns is measured below. The night summary counted the day correctly across the reloads.

**What an afternoon of fishing earns.** Simulated with the game's own bite odds and reel, 20,000 afternoons for each player: Homestead dock, daytime, no bait, fishing level 0. After day four's chores the farmer has 78 energy, which is 15 casts. The two players are assumptions, not people. The beginner reacts every 330 ms, aims loosely and throws at any strength. The steady one reacts every 180 ms and throws long.

| Player | 15 casts, average | Half of afternoons | One in ten under | Full bar, 20 casts |
|---|---|---|---|---|
| Beginner | 56 Gold | 42 to 65 | 36 | 74 Gold |
| Steady | 122 Gold | 95 to 142 | 80 | 162 Gold |

The beginner lands every common fish, about half the Trout and Bass, and a fifth to a third of the rare ones.

One afternoon was also played in the browser by a scripted steady player, from 90 energy to none: 18 casts, 18 fish, sold for 107 Gold at the General Store. The simulation averages 146 for 18 casts, and one afternoon in ten falls under 99. It took 5 minutes 21 seconds, about 18 seconds a cast with a short pause between. At that pace 15 casts last about seven farm hours, so an afternoon begun at 10:40 AM ends close to 6 PM.

**How far off the Stew Pot is.** With 1,179 Gold to go, and the same ten beds, a farm makes roughly 57 Gold a day from Carrots and Bread. Fishing every afternoon brings that to about 180 for the steady player and 113 for the beginner: 7 and 10 more farm days, or about 50 and 80 real minutes at 7.5 waking minutes a day. Farm Board pay, up to 240 Gold a real day, and extra beds shorten it. This is an estimate, not a playthrough.

The price was lowered to 1,000 Gold afterwards, with Kayo's approval. The figures above are for 1,500; `stackacres-stew-pot-price.md` has both.

**Selling the catch.** Only the catch card said where fish are sold. Ray's tag now says "Sell your fish in town" once the fishing is over (too tired for three more casts, or the next morning) and the catch is worth 30 Gold or more. It never comes up between casts. Played by script on the day-four farm: the tag offered 186 Gold, its signs led into the General Store, the counter paid 186, and the tag moved on to Cora's seed while the farmer was still in town.

That trip also showed the "Sell all" key squeezed to 36 pixels, caused by this branch's own fix to Cora's Buy key. Both keys now fit at 667, 844 and 1366 pixels wide.

**From the first loaf to the first stew.** The tag used to vanish with the first Bread, in the middle of day five, with the Flour unsold and days of saving ahead. It now stays until the first stew, which Ray asks for next. The steps are the ones it already had: pay, beds, town, the day's job, bare beds, fishing, then the pot, its seed and the bowl. Hiding the list still hides it.

A script then did only what the tag said, from day four on, through the game's own actions, with the farm page reopened before each step. The farm had ten beds and the two daily jobs were already paid.

| Farm day | What the tag led to | Gold |
|---|---|---|
| 4 | Carrots, bare beds, fishing | 309 |
| 5 | Wheat, the first Bread by mid-morning, spare Wheat sold for 94, fishing | 399 |
| 6 | Carrots and two afternoons of fish sold | 792 |
| 7 | Carrots sold, fishing | 888 |
| 8 | Fish sold for 307, the Stew Pot at 9:10 AM, Potato and Onion planted | 189 |
| 11 | The first stew at 7:20 AM | 787 |

- The pot came four farm days after day four, which fits the 3.8 estimated for a steady player at 1,000 Gold. The script landed every fish and fished until worn out, some days past 6 PM, so most players will be slower. Day six was lost to a mistake in the script, which never refilled its watering can.
- Faults it found, all fixed: the load for town left out the fish (it said 93 Gold and paid 399), Cora needed two trips on the day of the pot, nothing said to keep Carrots back for the stew, and each new bed of Carrots put the promised morning back. The last three fixes are covered by unit tests, not by a second run.

## Checks

- More than 5,360 unit tests, the save, access and payment tests (`pnpm test:acres`), the 17 save-integrity browser tests, type check, lint and production build all pass.
- 29 focused browser tests cover the opening, letter, list, town buyers, seed seller, signs and tour. The new ones (`stackacres-first-steps.spec.ts`) check the letter at three screen sizes, the sign to the first weed, the signs to a first sale with a double tap, and the signs into a player-built Workshop and back to the house.
- Opening, tour and tag checked at 667×375, 844×390, 932×430, 1366×768 and 1920×1080. Nothing overlapped or scrolled sideways. At 375×667, 390×844, 430×932 and 768×1024 held upright, the notice to turn the device shows.
- On desktop: Escape skips the film, D and the arrow keys walk, Enter folds the tag, and the mouse opens the letter. Reopening the save, and turning the window upright and back, kept the same step.
- Not checked: sound, the film's restart, a long spell in the background, a filled Supply Board order, and any real device.

## What is left

- Everything above was tested by emulation and scripts. Nobody has yet shown that it is fun or clear.
- A phone held upright still gets "Turn your phone sideways", by design.
- The tag ends with the first stew. After that the farm menu is the guide. The tag does not cover animals.

## Playtests to run

Five people who have never seen the game, each on their own phone, without help. Ask them to talk aloud.

1. Do they find and finish the letter? What do they think the tag is?
2. How long until the first sale? Do they follow the signs or open the Map?
3. At the end of day one, ask what they want to do tomorrow. Listen for a goal of their own.
4. Watch the hours after the town trip. Do they gather, wander or put it down?
5. Can they build the Workshop and find it again?
6. The next day, do they open it without being asked, and do they know where they were?

## For the other agents

- **Economy.** The first sale is 15 Gold against a starting 2,000, so it hardly registers. Building the Workshop, Feed Grinder and Oven costs 1,200 Gold, 39 Wood and 12 Stone before the first Bread. The general store buys the Wood that this needs. Radish, the starter crop, cannot be bought again until the 800 Gold Kitchen Counter. The Stew Pot's price is the only value changed here.
- **Mobile controls (Agent 6).** Town signs share a layer with the top bar. They were moved beneath it here, so new overlays should start above 2. The portrait notice is the whole experience for anyone who holds the phone upright.
- **Map and building.** See the band of ground above. When a tapped spot is refused, sliding the piece to the nearest spot that fits would save guessing: it already opens on one.

## The five changes this report asked for

Kayo asked for these, so they are built. No prices, rewards or growth times changed.

1. **A first sale that feels like one.** The first time a new farm sells at the General Store, Iris says something about Ray's old farm and the first Gold lands beside her.
2. **Something to do while the Wheat grows.** Once the Feed Grinder and Oven are up, the tag offers one of the day's Farm Board jobs that can be done that day, with its pay, sends the farmer for pay that is waiting, and counts the mornings until the Wheat is ripe. It uses the jobs that were already there. A visitor or a daytime event is still worth trying.
3. **One early bedtime.** When every bed is sown that day and needs nothing more, a new farm can sleep from noon. The server allows it once per farm (`early-night.ts`), marked in the same ledger as Ray's seeds.
4. **Ray, the morning after the first loaf.** He could smell it from his porch, and he names the Stew Pot next.
5. **A kinder night summary.** Buildings are listed by name, with their Gold as "put into the farm" and not as spending. "Crops watered 0" no longer shows: the count is kept only while the farm is open, so a reload zeroes it. That is the likely cause of the wrong 0 seen once, but it was not reproduced.

For the economy: the early bedtime comes at most six farm hours (under four minutes) sooner than the usual one, once per farm, and fills energy as any sleep does.

## A second pass

A new replay with those five in place found faults in this work, now fixed:

- After a noon sale the tag said "Turn in early" to a farmer standing in town with an empty pouch. Wheat sown that evening is a day sooner, so buying seed now comes first.
- While Wheat grew, the tag could offer a job the farm could not do, such as picking ten crops with none ripe. It now offers only jobs that can be done that day.
- It sent the farmer to "the Journal" for pay, a name the game never shows. The note's button now opens the Farm Board itself.
- On the morning the Wheat was ripe it still said to grow some. It now says "Pick your Wheat".

| Replay with everything in place | Farm time | Gold |
|---|---|---|
| First weed, one tap on its sign | 6:20 AM, day one | 2,000 |
| First sale | 2:00 PM | 2,015 |
| Wheat planted | 6:40 PM | 2,003 |
| First harvest, list finished | 6:20 AM, day two | 2,003 |
| Workshop | 9:50 AM | 1,503 |
| Oven | 3:10 PM | 803 |
| Farm Board job paid, 180 Gold | 3:50 PM | 983 |
| Wheat ripe | 6:00 AM, day five | 983 |
| **First Bread** | **12:50 PM, day five** | **983** |

The script stopped to look around, and some fixes went in while it ran, so compare the farm days and Gold, not the minutes. The early bedtime was not used in this run. The farm still reaches Bread on day five, with 180 Gold more from the job.

## The morning after the first stew

Played on from the first stew, which left the scripted farm 787 Gold: coop, fence, first hens and a pig, at 844 × 390 in an emulated phone browser.

| Before | Now |
| --- | --- |
| Ray's tip said to find hens at the Sale Barn, which refuses without a fenced Chicken Coop | The tip goes in order: Gold, materials, coop, fence, hen |
| Nothing marked the morning after the first stew | Ray says one line, once, on a farm with no coop or animals |
| With a fence in hand nothing showed which squares count. The coop is six squares wide and looks about four | The squares that count light up until the coop has its four pieces. It reuses the hoe's row highlight |
| The Arrange key covered Ray while he talked indoors | It steps aside while anyone is talking |
| A Feeder Pig's card said "Ready to sell in 2 hours" but not that it stops growing when hungry, every 30 minutes | It says so before you pay, as a hen's card does |
| Ray said an animal was hungry, but not that the farm had no feed | He says so and where to buy it. So does the Sale Barn when you buy a pig with no feed at home |

### A rented hen on bought feed lost Gold

Measured in the running game, one batch each, before the change below.

| | Paid out | Sold for | Result |
| --- | --- | --- | --- |
| Hen fed one serving from a Feed Sack | 35 rent + 16 feed | 4 eggs, 48 | loses 3 |
| Hen fed one Spinach (sells for 2) | 35 rent + 2 | 5 eggs, 60 | earns 23 |
| Feeder Pig, four sack servings, two hours | 250 + 64 | 600 | earns 286 |

A new player bought a 2,500 Gold coop and the obvious way to run it lost money. Ray's tip now names Spinach and suggests a
pig while saving, which still holds.

Kayo approved a rent of 25 on 30 December 2026, so the first row now earns 7. A hen
collected late used to want a second feed first; Kayo approved ending that the same day. See `stackacres-hen-rent.md`. Ray's
line read "Your coop is ready" again each time a rented hen left; it now says there is room for one, and that the rent is by the batch.

### From the first hen to the Feed Silo

With a rented hen in the coop and 446 Gold, Ray said "The Feed Silo still wants 16 more Stone". It costs 12,000 Gold, which he
left out, and he dropped the subject whenever the rented hen left. He now goes one step at a time: rent a hen, buy one to keep
(1,250), then the silo. Whenever a building is short of both, he names the Gold along with the material.

### After the first kept hen

Twelve days were played by script with one kept hen on bought feed and ten beds of Carrots, no fishing and no jobs. The farm
gained about 60 Gold a day, so 12,000 for the Silo is far out of reach on farming alone. Fishing and the jobs board pay much
more than that; they were not part of this run. While the Silo is unaffordable Ray now names the next goal on the Progress page
(new land, a first sheep, the Greenhouse, a first cow) and what is still missing for it. He goes back to the Silo when they are
done or the Gold is there. **For whoever owns prices:** 12,000 is nearly five times the coop, the next dearest thing on this path.

### From the first stew to the coop, played by script

Ten beds of Carrots, watered and sold every day, starting from 787 Gold. No fishing and no jobs.

| | Gold on day 8 | Reaches 2,500 |
| --- | --- | --- |
| Crops only | 1,916 | about day 14 |
| Crops and two pigs | 1,157, with both pigs ready to sell | day 10 |

Crops alone brought in about 128 Gold a farm day. Adding the measured fishing (56 a day for a beginner, 122 for a steady
player) puts crops alone at roughly day nine or day six. That last step is arithmetic, not play. Two pigs tie up about 600
Gold until day eight or nine, so they get a player who does not fish to the coop sooner, make no real difference to a
beginner who does, and slow down a steady one, who ends up with more Gold afterwards. An earlier version of this report
said pigs would bring it down to about seven days for everyone; that was wrong.

The coop, two of its four fence pieces, the hens and the pig's purchase were done by touch. The other two fence pieces, the
Gold and the passing of time were set by script.

## The opening on a small phone

The screens a new player meets were opened at 667 × 375, an emulated size. At Cora's stall, the General Store's Feed tab and
the Sale Barn the Buy key was below the edge or cut off; all three now show it without scrolling, and a browser test holds
them there. At 844 × 390 Cora's cards also show what each crop is for. The farm view, Farm menu, jobs board, Ray's letter,
build list, Workshop and kitchen needed nothing. The store's Tools and Hunting tabs still need a scroll to reach their keys.
