# StackAcres fishing

An exception to the no new gameplay rule, asked for by Kayo on 27 December 2026.

## What there is

- Twenty fish share two pools. Eleven live in inland water on the Homestead and in the Far Field. Nine live in the City river and harbour. Four rarities. Some only bite
  by day or by night. The list is `lib/stackacres/fishing.ts`.
- Walk up to a clear bank of any substantial body of water. Tap the water or pick the rod or net from the bag and press Use. If you can cast from where you stand, you stay there. You can still tap the Homestead dock or a City pier to use its casting spot.
- The dock starts facing north. Hold on the water to aim and charge, then release to cast. On touchscreens, the usual Smart Action key casts in the chosen direction. On desktop, movement keys aim and holding Use charges the cast. Escape leaves aiming.
- Open the bag beside Cast to change rod, net, bait, direction or depth. On desktop the bag sits alone in the lower right. The default shortcuts for rod and net are 8 and 9. The kit lists directions with room for that tool and tells you which fish feed at that depth.
- Watch the landing ring move outward. Release near the end of the first sweep for distance. The meter takes a second to fill, then comes back down.
- The rod uses a hook and a moving depth band. Hold to lift it and release to let it fall. Follow the fish until the tube fills.
- The net opens in flight. Hold to lift, then release when the mesh turns gold. Make two to five pulls depending on rarity. A miss costs a second.
- The catch card stays open to show size, records and points. Choose Done, tap the map or select Cast again. An escape ends the streak. Choose Try again to return to aim with the same gear and depth, or Done to leave. The best run score stays on this device.
- Jonah's notebook in the Fish Log groups catches into four sets. The log shows time, preferred depth and trophy sizes. Old catches count.

## Daily fishing target

The Fish Log and **Fishing kit → Trips & records** show the same target. It rotates through Bluegill, Herring, Yellow Perch and Mackerel at midnight UTC. Sleeping on the farm leaves it alone. The preferred depth is a hint. Any depth counts.

Land the target with either tool during ordinary fishing, including a derby. The day is taken from the server clock when the landing is confirmed. The catch card acknowledges a match. Cast again to improve today’s longest catch. Escapes, refused catches, practice, tags and skiff trips leave it unchanged.

Only the latest day with a match, its species and the best length in millimetres go into the fishing book. The newer day wins on sync and the longer fish wins on the same day. A previous day's record stops showing at midnight. The server Fish Log still supplies each species’ lifetime best. There is no entry step, extra charge, reward or change to scoring.

## Reading the result

- **Rod.** When the fish escapes, the card compares the fish and the gold box at that moment. Hold to lift the box if the fish is higher. Let go if the fish is lower.
- **Net.** The card counts successful pulls and distinguishes a quick tap from a release above or below the fish. Each successful pull clears the previous miss. If time runs out without a missed release, the card explains how to keep lifting and releasing.
- **Depth.** A catch in the blue window at a different depth gives a tip about the sign at that bank. The tip concerns the feeding bonus. A long cast for rarity is still a valid choice.
- **Interruptions.** Leaving a fight gives no timing advice. A cancelled hold, a control event delayed by more than 250 ms or a frame gap over 250 ms gets a neutral message if the fish escapes. The first interruption stays in memory for that fight only. It never changes a pull, the clock or a catch.

## How the landing works

The fishing mask keeps patches of at least 16 edge-connected tiles in each map’s `ambient.pond`. It removes the Homestead dock and the Far Field bridges and pier. The City map already excludes its pier. That leaves four stretches on the Homestead, five in the City and three in the Far Field. The smallest has 35 open tiles.

Walking still uses the map’s collision and route checks. A tap on distant water from a legal stance picks a direction. Power and the available water beside the farmer determine where the cast lands. At aim time the game checks the entire tool footprint, including the float bob and the bite dip, against open water and moored boats. A place too small for the net can still fit a rod. A blocked direction has no throw.

The landing ring and splash use the same list of clear positions. A full north throw from the dock reaches the farthest valid point along the centre of the throw. The camera accounts for the actual height of the bottom controls. Check the near and far ends of the power bar with both tools in portrait and landscape.

## Local playtest

- `cast-water.test.ts` checks paths from fresh spawns and legal rod and net landings on all twelve stretches.
- `stackacres-shore-fishing.spec.ts` places a farmer at map pixels (808, 760) on the Homestead, (488, 248) in the City and (696, 376) in the Far Field. Tap the water north, east and west respectively. The City checks also approach from (456, 248), aim both ways at the pier from (792, 920) and use the keyboard to retry a net cast from (648, 296).
- `stackacres-daily-fishing.spec.ts` uses a local farm and book route. It controls the UTC clock and lifetime log for the saved-book check. For the derby it plays the net gauge and supplies different bite and landing responses to verify that only the confirmed fish counts.
- On a physical phone, try both orientations. Land the target twice without fixtures, reopen the farm on another device and check the longer record. Leave the log open through midnight UTC and check the next species. Check a refused landing and a tag leave today’s record alone.

## Plan an outing

- Watch the water on approach. Rising fish feed at the surface, diving gulls mark midwater schools and clouds of silt point to bottom feeders. Select that depth and release the cast in the blue window for a faster bite, wider capture zone and 75 extra base points. For a rare fish, consider casting farther instead.
- Open **Trips** in the fishing kit. Start a personal derby for the next three normal fights. Size and accuracy score, with a rotating farm-day bonus. Escapes use a turn. Coming back another day preserves the rule of an unfinished derby.
- Log three species in one water to track a named fish there. Release in the gold window. Old Ironback dives and Blue Lantern rises. A first tag records the season and day. Return with the other tool to earn a second accuracy record.
- Land five species across both waters to inherit Jonah’s cane rod. It automatically widens the rod band. Old entries count.
- In the City fishing kit, select **Skiff** to sail between two survey sites on a chart. The flats hold rock crab and the reef holds lobster. Leave a pot for 37.5 real seconds. It keeps soaking ashore. Return and pull when the marker crosses gold. A missed pull loses a section of line.
- Choose **Pin at home** in the Fish Log. **House → Trophies** displays the record and, when available, the conditions of the catch. The chowder checklist uses the farm inventory. Cook two trout, two potatoes and an onion in the stew pot. Ray and Jonah love chowder as a gift.

## What travels with a save

The server keeps ordinary fish, lengths, inventory, skills and cooking results. It decides the species and length on settlement. The fishing book uses browser storage per farm profile and save generation and syncs a copy with the farm. It includes the daily record, derby, tags, pot timers, display choice, cooking tally and trip notes. The current derby and display choice follow the local book when copies merge. An older best or a larger catch on another device can have no matching notes.

Tracking named fish and surveying shellfish are release activities. They use no energy or bait and award no sellable catch, XP or Gold. A tagged marlin does not complete the ordinary marlin entry in the Fish Log. The derby is a personal challenge without a public leaderboard.

See the [design research and playtest guide](stackacres-fishing-design.md) for scoring, sources and proposed follow-ups.

## Gold

Gold enters only when a fish is sold, as before. Nothing in fishing costs Gold. Prices and odds are set so an average
cast is worth within 10% of what it was with three fish, and a test holds that (`lib/stackacres/fishing.test.ts`).

## Who decides the fish

The server chooses rarity from cast quality and bait. Depth weights species within that rarity. A matching depth triples a common species’ weight and multiplies other weights by 1.5. Older clients can omit it.

`POST /api/stackacres/bite` says what is under the float so the fight can draw it, and takes the cast's energy:
seeing the fish is the cast. The browser makes up a `castId` for each cast and sends it with the bite and with
`catch-fish`. The server takes the energy once under that id, whichever of the two arrives first, and holds the
landing to the water, depth, bait, power and minute the cast was paid for. Day or night comes from the farm's own
clock. A fish that gets away has still cost its cast.

It was free to ask before 2026-12-29, and a script could ask until a rare fish came up and land only that one.

The bait, the fish and the XP are saved together under the cast's id (`land_homestead_fish`), so a cast lands one fish
even when its answer was lost and it is sent again.

`catch-fish` works out the same fish again when it is landed. The roll depends on the farm, its fishing XP and a
two-minute window, so asking again does not give another roll. If the first answer never arrives, the fight still
runs, the landing pays for the cast, and the fish on the card can differ from the one in the fight. A page opened
before casts had ids sends none, and pays at the landing as it always did.

## Deployment

The fish and Fish Log migration `20261227164815` is already live, as recorded in the sprint tracker. The gear and depth update needs no new migration.

## Art and sound

All drawn by scripts, so they can be changed and run again:

- `art/stackacres-td/fishing/fish_art.py`: the fish, their icons and `public/stackacres-td/common/fish.png`. It replaces
  `art/stackacres-td/rich/fish.py`.
- `art/stackacres-td/fishing/scene_art.py`: the underwater scene.
- `art/stackacres-td/fishing/water_mask.py`: where the lake and harbour shimmer. Run it after `limezu/homestead.py`,
  `limezu/city.py` or `limezu/civic.py`.
- `art/stackacres-td/audio/underwater.py`: the sound under the water.
