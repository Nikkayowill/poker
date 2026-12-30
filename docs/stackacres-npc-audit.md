# StackAcres townspeople: audit and first pass

30 December 2026 · `claude/lucid-rubin-af696e`. What the town's people are like, what was wrong, what this pull request changed, and what is left. New ideas that need approval are in [the living community plan](stackacres-living-community-expansion.md).

Each finding says how it was found: **seen** in a browser on a practice farm, **measured** by stepping the real town frame by frame, or **read** in the code.

## Who lives here

Thirty-three people keep a day in the world. Eighteen take gifts and have friendship points. Mr. Marlowe, his two guards and Earl the hired hand appear for one job each and have no conversation of their own.

Where someone stands changes when a repair opens a place for them. Where they talk does not depend on any building staying put.

| Person | Role | Where they are | Voice | Tied to | Loves (gifts) |
|---|---|---|---|---|---|
| Ray | Ageing homestead farmer and mentor, from Preston, Nova Scotia | Homestead: well, greenhouse, hens, porch. Church on Sundays | Few words at work, silly once the chores are done | Umar (choir), Dev, Vince | Stew, meat pie, venison stew, chowder, milk |
| Beara (`ivy`) | Civil engineering student, farmhand | Homestead greenhouse and hens. Town on market day | Kindest person in town, lights up at puzzles and how things are built | Elsie, Pierre, Vince | Cake, biscuits |
| Pierre | Old-school Italian chef, rebuilding after his restaurant failed | Homestead yard. Town on market day | Proud, wounded, blunt about food | Yusuf (spice), Bruno, Gemma | Tomato, bell pepper, prime venison, trout, cheese |
| Jonah | Country fisherman whose family lost their farm | Quay, bridge, inn | Loud, warm, unsure of himself | Ray, Yusuf, Bruno | Fish fry, chowder, meat pie, venison stew, biscuits |
| Ada | Seventeen, on her own since childhood, grieving | Hall, then the shelter once repaired | Prickly, watchful, kind in secret | Rhea, Kito, Mateo, Gemma, Umar | Pot pie, biscuits, cake, stew, wool blanket |
| Bruno | Left a wealthy family and office life for a slow one | Bakery, bridge, inn | Relaxed, honest | Pablo (cards), Mateo, Pierre | Cake, biscuits, bread, fish fry, chowder |
| Dev | Veteran and former farmer. Some days a fog comes over him | Bridge, playground, allotments | Drill sergeant, soft underneath | Ray, Luis, Vince, Elsie | Pot pie, stew, potato, corn, wool blanket |
| Elsie | Baker with a diploma, shy and literal, sits with Dev on his hard days | Churchyard, church, well | Precise, literal, quiet | Mateo, Dev, Biscuit the cat | Cake, biscuits, bread |
| Gemma | Tailor since a factory layoff, makes the shelter's coats | Stalls, tailor, inn | Bossy and tender | Pablo, Ada, Pierre, Ned | Cloth, wool blanket, cured pelt, wool |
| Kito (`kiko`) | Trainer starting over, who once ran a well-known gym back home | Green, playground, then the gym | Formal, generous, never mocks | Bruno, Ada | Venison, trout, fish fry, spinach, broccoli, bell pepper |
| Rhea | Beat officer who grew up here and protects people sleeping rough | Bridge, stalls, quay, then the station | Calm listener | Vince, Ada, Mateo | Biscuits, bread, cake, stew |
| Vince | Volunteer firefighter and safety inspector who lost his family home to a fire | Road, inn, then the firehall | Worrier who hides it as teasing | Ray, Dev, Beara | Meat pie, venison stew, pot pie, milk |
| Yusuf | Medic who cooks fish | Stalls, bridge, then the firehall | Gentle, always checking | Pierre, Jonah, Rhea, Vince | Fish fry, chowder, trout, peppers |
| Luis | Community garden coordinator, once a seasonal farm worker | Allotments, Market, inn | Slow, tender with plants | Umar, Dev, Ray | Tomato, broccoli, green bean, celery, eggplant, salad |
| Pablo | Out-of-work freight dispatcher | Road, tailor, inn | Talks in odds, lonely under it | Bruno, Gemma, Jonah | Meat pie, biscuits, cheese |
| Quinn | Runs the Market, after quitting a supermarket that wasted food | Notice board, hall, Market | Clipped, fair, no waste | The whole supply side | Tomato, bell pepper, broccoli, corn, eggs, cheese |
| Mateo (`maya`) | Town baker, up at four, mentor to Elsie | Bakery, bench | Loud, loving, sleepless | Elsie, Lena, Olive | Flour, eggs, milk |
| Umar (`uma`) | Church caretaker, retired history teacher, widower | Churchyard, beds, well | Soft, unhurried | Ray, Luis, Elsie, Winnie | Spinach, lettuce, radish, bread |
| Cora | Seed seller | Her stall, dawn to ten | Warm, funny about hope | Mabel, Luis | none |
| Hank | Livestock dealer | Sale barn rail, inn | Fast talker who loves animals | Gus | none |
| Iris | General Store keeper | Store, lunch, home | Curious, bright, tidy | Priya, Gemma, Hugo | none |
| Gus | Grain buyer | Quay | Near silent, secretly reads poems | Hank, Tilly | none |
| Mabel | Forty years at the stalls | Stalls, board | Gentle, nostalgic | Hugo, Lena, Cora | none |
| Priya | Plans big suppers | Stalls | Breathless, generous | Lena, Iris | none |
| Lena | Bread lover | Bakery | Cheerful, self-mocking | Mateo, Olive, Elsie | none |
| Tomas | Lives where nobody walks | His road, clothesline | Dry, private | Hugo, Sam | none |
| Sam | Innkeeper | Inn | Easy host, remembers orders | Pablo, Pierre, Tomas | none |
| Felix | Runs everyone's errands | Everywhere, quickly | All speed | Ned, Kito, Hugo | none |
| Ned | Mender | Tailor | Exacting, dry | Gemma, Felix | none |
| Olive | Loaf baker | Bakery | Early, motherly | Mateo, Lena, Tilly | none |
| Hugo | Old mill hand | West green | Blunt, observant | Mabel, Tomas, Felix | none |
| Winnie | Tends the churchyard | Churchyard | Tender, widowed | Umar, Elsie | none |
| Tilly | Miller | Mill | Bubbly, floury | Gus, Olive, Mateo | none |

The eighteen who take gifts come from **Kayo's persona list**, a private file that is not in this repository and must not be added to it. This page describes people only as far as the game itself does. The friendship lines and the first two stories were checked against it on 30 December and seasoned from it. Where anything differs, the list wins.

Everyone talks about their own work, the needs of the town, their past and the news. "Tied to" lists people they mention by name. The four shopkeepers buy from or sell to the farm. Ray, Beara and Pierre live on the Homestead. The restored institutions each involve somebody: Ada and Umar the shelter, Quinn the Market, Kito the gym, Rhea, Vince and Yusuf the station.

### Who was underdeveloped

- **Cora, Hank, Iris and Gus** are who a player deals with most, and they had no conversation. Tapping them gave a random line and a **Next** button.
- **The eleven neighbours** (Mabel to Tilly) had a full voice, but nothing they said changed with the town.
- **Pierre** speaks Italian on the Homestead porch ("Sì", "My nonna") and said "A bientot" in conversation. He is Italian in Kayo's persona list, so the French goodbye is gone.
- **Mateo, Olive and Elsie** all bake. They stay apart by trade: cakes, loaves, and a baker who is not ready to say she is one.

### From the persona list, and not in the game

- **The hardest parts of people's pasts are implied, never named.** Ada, for one, says only that she lost someone. This follows the earlier choice to keep the game right for younger players. It is Kayo's call. The list itself is private and stays out of this repository.
- **Dev's foggy days.** He and Elsie now talk about them, on good days. He is never shown confused. That needs its own design, and care.
- **Hiring Pierre** as Personal Chef and then Head Chef, **Gemma's wardrobe**, **Kito's training perks** and **Jonah helping Ray with the animals** are arcs in the list with no gameplay yet.
- **Gifts the game has no item for:** coffee, tea, berries, flowers, puzzles, herbs and cat trinkets.

## How friendship works

Points are unchanged by this work: one gift per person per UTC day. Loved is 3 points, liked 2, anything else 1. Only Beara has rewards, four keepsakes at 9, 24, 45 and 75 points. Points live on the server.

How often you have talked is kept on the device, not on the server. Clearing the browser or changing phone loses it.

## What was wrong

| # | Problem | How found | Now |
|---|---|---|---|
| 1 | Two people squeezed together made someone spin left and right on every frame, for up to several seconds | Measured | Fixed |
| 2 | Every gift got the same reply, in the third person, from their own mouth: "Luis is glad to have it." | Seen | Fixed |
| 3 | The × on the gift card could not be pressed. The speech covered it | Seen | Fixed |
| 4 | Giving a gift opened a second card for the same person, with an unrelated line | Seen | Fixed |
| 5 | Friendship changed nothing anyone said. For 17 of 18 people the only sign was a number | Read | Fixed |
| 6 | On a new phone a close friend introduced themselves again | Read, now tested | Fixed |
| 7 | People thanked you for things you had not done, or claimed things that had not happened: watered your beds, built shelter supports before any repair, ran a station that was shut | Read | Fixed |
| 8 | "Evening, farmer" in the morning. "Afternoon" at any hour | Read | Fixed |
| 9 | Passers-by asked "Have you seen the new farmer?" for ever | Read and seen | Fixed |
| 10 | Nobody noticed that you had bought the Market, the restaurant or the bakery | Read | Fixed |
| 11 | Tapping Hank after ten at night did nothing | Seen | Fixed |
| 12 | The Supply Board was "between your house and your barn", and players can now move the Barn | Read | Fixed |
| 13 | With someone standing below the Market door, tapping the door did not let the farmer in. Five people stood there on ordinary days | Seen | Fixed |
| 14 | Nobody noticed the later repairs. Not one line marked the Market's third stage or the station's second and third, each costing up to 20,000 Gold | Read, counted | Fixed |
| 15 | You can buy sixteen townspeople's homes and collect their rent. Not one of them mentioned it | Read | Fixed |
| 16 | Marlowe introduced himself on every visit to the restaurant and bakery, and asked their owner to "check in" like a new hire | Read | Fixed |
| 17 | Nowhere in the game showed who your friends were, how close, or whose story had more to tell | Seen | Fixed |

## What changed

**Friends talk like friends.** At 9 points someone greets you as a friend, at 24 as a close one. After a real day away, a friend welcomes you home. Each of the eighteen has their own words for all of this, and one more thing to tell you about themselves. The steps are the ones Beara's keepsakes already use. No points, prices or rewards moved.

**Gifts get an answer.** Each person has their own reply to something they love, something they like and something that misses. A miss hints at a real favourite, and a test holds the hint to the gift list. Two loved gifts in a row get different words. What they like best is listed first.

**The points mean something.** "2 friendship points with Luis" is now "Luis is getting to know you. 7 more friendship points until you're friends." The line stands out on the gift that crosses a step.

**People say only what is true.** Thanks for deliveries need deliveries. Lines about a repair need the repair. Lines about your Market, restaurant or bakery need you to own it.

**The shopkeepers are people.** Cora, Hank, Iris and Gus each have a voice, a past and opinions of each other. Cora's card still opens with **Buy seed**. Their lines name no building that players can move.

**Every repair is noticed.** Each of the twelve repair stages now has at least two new things said about it, by the people it matters to. A test keeps it so.

**They thank you for a repair.** In the week after you pay for one, the people it matters to say so, once each, and again for the next round. Sixteen people have their own words. It reads the date the game has always kept, so there is no database change.

**Your tenants know you.** Buy someone's home and they have something to say about their new landlord, each in their own way.

**Your businesses know their owner.** Marlowe introduces himself once. To the owner he reports what the till is really holding, and now and then has a word about the Market he sold you. The Market's speaker announces its owner once a farm day, with what the tills have taken.

**Friends come out to the farm.** On about one ordinary day in three, one friend from town walks out, stands inside the west gate from mid-morning to early afternoon, and calls to say so. Talk to them there and they talk about the farm, and about what you are carrying if it is something they care for. They never come on church day, market day or in the rain, and only friends come.

**Townspeople have friends of their own.** Ten pairs have their own running exchanges: Mateo and Elsie, Yusuf and Pierre, Dev and Elsie, Ray and Umar and six more. Each pair has a different exchange each real day, taken in turn, and picks up what a story you have heard has changed. You hear it by standing near them. A test checks that every pair really does cross paths, and Dev now stops at the well at midday, where Elsie sits.

**Umar keeps the town's book.** Ask him and he reads it a page at a time: each repair and when he wrote it down, what your farm has sent the shelter and the Market, what you own, how many friends you have, how many people have told you their whole story. Every page is worked out from the save, so it cannot say a thing that did not happen, and it needs nothing new stored. It comes forward again when there is a new page.

**The town gathers four times a farm year.** On the last day of each season the whole town comes to the square for a few hours: the planting supper in spring, river day in summer, the harvest supper in autumn, and the Long Night at winter's end. Ray, Beara and Pierre walk in from the farm. All thirty-three have their own line at each one, the forecast on the clock says which is next and when, the news mentions it the day before and on the day, and rain puts it off until next year. Nothing is earned and nothing is lost by missing one.

The square is set out for each one from first light, with pieces the yard-decor sheet already had: a row of tables for the two suppers, blankets and a cooking fire for river day, two campfires ringed with lanterns for the Long Night. People stand at the tables, on the blankets and round the fires. The pieces are solid, so nobody walks through a table, and they are cleared away half an hour after.

| The harvest supper | The Long Night |
|---|---|
| ![A row of tables with people either side](screenshots/stackacres-living-community/harvest-supper.webp) | ![Two campfires ringed with lanterns](screenshots/stackacres-living-community/long-night.webp) |

Measured over two hours of the harvest supper: 33 people in town, 1 rapid turn, 17 chats, and people hid each other for 11 seconds in all, against 17 over a whole ordinary morning. A test holds every gathering to the same limits.

A gathering moves nobody on any other day. Building them turned up one bug worth naming: the river gathering's spot for Sam was called `sam-river`, the name of the place he fishes, and replaced it. Gathering spots now have names nothing else can have, and a test checks that everyday spots are exactly where they were.

**People carry things where they are taking something.** Luis walks a crate from the beds to the Market at noon. Mateo takes one to the stalls, Pablo hauls one to the tailor, Felix runs a crate and a bucket about, Jonah brings a bucket up from the quay, Umar carries a watering can to the beds and Winnie a bucket of flowers to the church. They walk with both hands out, the walk the sheets already had for pushing a cart, with a piece from the yard-decor sheet drawn in their hands.

![Luis carrying a crate](screenshots/stackacres-living-community/carrying.webp)

**The town knows your farm.** Hank asks after an animal by its name. Ray notices one born on his old ground, and one you named yourself. Mabel and Winnie say a word for one you have lost. Jonah has heard how long your biggest fish was. Elsie's cat knows about yours, Vince approves of your dog, and Dev can tell your farming has come on. Fourteen people have lines like these, and the animals, ribbons and catches go in Umar's book. Every name and number is read from the save: a line that needs something the farm doesn't have is never said, and a test holds each one to that.

**Nobody talks over a conversation.** A visitor's call, the gathering welcome and Ray's call wait until you have finished talking or giving a gift.

**Customers mention what you sold.** Sell something at the general store or the grain elevator, and thirteen people may bring it up by name that farm day or the next: Mabel had it for supper, Gemma got to the wool first. Reloading the game clears it.

**There is a People page.** The farm menu had nowhere to see a friendship. It now lists all eighteen, closest first: where they stand with you, how far to the next step, where to find them, the last thing you brought that they loved, and how much of their story is told. A dot on the tab says someone has more to tell you, and out in the world that person shows an exclamation mark when you walk up.

![The People page of the farm menu](screenshots/stackacres-living-community/people-page.webp)

**Passers-by keep up.** Once you have filled an order or paid for a repair you are "our farmer", and they credit the repairs that really happened.

**Friends show a heart** when you walk up. Before, only Ray did.

**They remember what you gave them.** The server keeps the first gift and the latest one they loved. Each of the eighteen brings up a loved gift once, in the week after it, and the first one between one week and three. A friendship from before this has no first gift on record, so nobody mentions one.

**All eighteen who take gifts have a story.** Four short scenes each, at 9, 24, 45 and 75 points, at most one a day. Ray hands over the one job he kept for himself. Beara builds her first real thing and decides where she belongs. Pierre cooks his way back. Jonah finds his way to Ray's gate. Ada unpacks the bag she keeps ready. Dev, on his clear days, hands on what he knows. Kito finds he can carry two lives. Bruno learns it was the room he couldn't stand, not the work. Elsie finds her own way to bake for the town. Vince says why he checks every smoke alarm. Gemma, Rhea, Yusuf, Luis, Pablo, Quinn, Mateo and Umar have theirs too, and the stories cross: the lad Rhea feeds on the bridge ends up stacking shelves for Quinn. There is no keepsake, Gold or friendship for hearing one. The day after Elsie's last scene she works beside the bakery door, and Mateo, Dev and Lena talk about it. Ray, Rhea and Mabel notice the change in Vince, and some thirty more lines around town follow the other sixteen.

## Before and after

| Before | After |
|---|---|
| ![Two cards, a third-person reply and a bare number](screenshots/stackacres-living-community/gift-before.webp) | ![One card, his own words and what comes next](screenshots/stackacres-living-community/gift-after.webp) |

A friend's greeting, with Elsie's points set to 30 for the picture:

![Elsie says: Oh, good. It's you. You're on my list of easy people.](screenshots/stackacres-living-community/friend-after.webp)

### Movement, measured

The same twelve stretches of town life, 4.5 game hours each, across nine different days. All 33 people, 33 ms a frame, no farmer present.

| | Before | After |
|---|---|---|
| Turned while walking, less than a quarter second after the last turn | 2,071 | 2 |
| Stepped back over their last step | 2,315 | 439 |
| Time people hid each other | 17.5 s | 16.8 s |
| Time inside a wall | 5.4 s | 6.1 s |
| Longest single step, leaving out Pierre arriving on the town map | 6 px | 8 px |
| Chats started | 497 | 495 |

The totals add up every person over about 34 minutes of town time. Two other fixes were tried and dropped because people hid each other more. Routes, schedules and the time spent planning them are untouched. The fix is a few sums per person per frame.

**The Market door.** At 11:24 with Priya at her usual spot, a tap on the door left the farmer standing outside for the six seconds watched. With the spots moved a few steps along the wall, the same tap at the same hour gets in after 1.1 seconds, the same as with nobody about. A test now fails if anyone's spot is squarely below any door. Ray's porch has two spots beside his door. Walking in took about a second with him at the farther one. He was never at the nearer one while watched, so that one is unconfirmed.

## Found outside this department

**A StackDead test that fails on a busy machine.**

- **System:** the StackDead simulation's unit tests.
- **File:** `lib/stackdead/sim/run.test.ts`, "plays the same run for the same seed and inputs".
- **To reproduce:** run the whole unit suite on a machine with few cores. On its own the test takes about 3.5 seconds.
- **Expected:** it passes.
- **Actual:** it times out at the default 5 seconds. It took 5.1 seconds on GitHub's runner for one commit of this pull request, and 5.3 here. Its neighbour, "does not count a sleeping guardian as one of the horde", does the same less often.
- **Why now:** this pull request adds about twelve seconds of town simulation tests, which run alongside it.
- **Recommended owner:** whoever keeps StackDead. Giving that one test a longer limit would settle it. It was left alone here, being another department's test.

**A milling test that is wrong about lucky harvests.**

- **System:** the save and payment browser checks, `pnpm test:acres:integrity`.
- **File:** `tests/e2e/stackacres-launch-checks.spec.ts`, "double taps on sowing, harvesting and milling each land once".
- **To reproduce:** repeat it 60 times. It failed 4 of 60 here, each time with 6 wheat. The other 56 harvests gave 4.
- **Expected by the test:** 6 wheat makes two batches from two taps at once.
- **Actual:** one batch. Flour takes 20 seconds and there is one mill, so the second tap is refused and its wheat is kept. The game is right.
- **Recommended owner:** whoever keeps the integrity checks. `expect(made).toBe(1)` is both correct and stricter.

**A welcome home that asked for something.** Someone who had missed the farmer for a day could ask for repairs in the same breath. Being missed is now all they say, friends included.

## Still open

- **Tight squeezes are calmer, not gone.** Three people in a gap one person wide can still shuffle a little.
- **Elsie changes place at midnight UTC**, the day after her last scene, which can be mid-morning in the game.
- **Small talk follows the account.** How many days you have talked, the last one, and which lines you have heard are kept with the farm (`homestead_talk_memory`, `/api/stackacres/talk-memory`) as well as on the device, and the two are joined. Lines are kept as short keys, never the words. If two devices each add a day before they next meet, the larger count is kept, so a visit can go uncounted. Until `20261230150000_stackacres_talk_memory.sql` is applied each device keeps its own memory, as before.
- **Buying the Market, restaurant or bakery has no date kept**, so people know you own it but not when you bought it.
- **Repair thanks, tenant lines and the owner's welcome** have passed their automated checks and have not been seen in a browser. A visit was: Luis walked out, called from the gate and talked, with the visit forced for the check.
- **The pairs' exchanges** have passed their automated checks and have not been listened to in a browser.
- **River day has no boats**, though people talk about racing them. It is held on the paving beside the river.
- **At a gathering you are welcomed, and that is all there is to do.** Walk up and the host calls you in, and the people round about look up, one after another. There is no game to play there.
- **Ray, Beara and Pierre carry nothing.** Their sheets have no hands-out walk.
- **A carried thing is not set down** where it was taken. It is simply no longer in their hands.
- **A visitor stays by the gate.** They do not walk up to a crop or a building, because players can put those anywhere.
- **A finished story changes the day of everyone who has one.** Elsie works beside the bakery door, Jonah comes up to the farm of a morning, Ada helps with the children's class, Rhea looks in on the lad at the Market. It holds on market day, church day, at gatherings and in the rain, and beside whatever a repair changed. On the farm, Ray calls the animals in by the hens at six and they look up, Beara walks down to see her drain, and Pierre cooks at the hall at noon. Those three keep their own fixed days on Sundays, market days and in the rain.
- **Rain no longer undoes a repair.** Anyone who works market day used to get their first-day routine back whenever it rained, so Yusuf left the station you paid for.
- **The eleven neighbours and four shopkeepers have a small matter of their own instead of a story.** Hank's pig is loose, Olive can't get her mother's loaf right, Hugo isn't nodding at Tomas. It moves on every other visit, five steps in all, and at the third they ask the farmer what to do. Either answer turns out well. It changes how the rest goes and one thing they say ever after. Once the farmer has heard how it went, someone else in town talks about it too: Rhea on arresting the pig, Vince on the bench he didn't mend. It gives no points, goods or Gold, and is kept with what they remember of talking (`lib/stackacres/talk/matter.ts`). A mark shows over their head when they have the next part to tell, and the People page lists them with the days talked and the advice given. After ten days they greet the farmer as a regular, and after a real day away they say they were missed.
- **Seventeen friendships have no keepsake.** That is a design decision for Kayo.
- **The eleven neighbours and four shopkeepers take no gifts.**
- **Only Ray, Cora, Marlowe, Beara and Pierre have portraits.**
- **Earned for real:** Elsie's whole story, over 75 days of gifts through the server, and the first-gift memory. **Set by hand for the check:** friend greetings, the repair stages, and the scenes of everyone but Elsie. Ray's, Pierre's and Beara's were opened and played through on the farm. The other twelve have only been through the automated checks of their shape, so nobody has yet read them on a phone screen.
- **Rain, crowds and night** were seen on desktop. Nobody has tried this on a real phone.
