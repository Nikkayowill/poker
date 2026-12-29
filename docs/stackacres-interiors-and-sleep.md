# StackAcres rooms, the 15-minute day, and sleeping

Written 2026-09-23 with the change that redrew the house, barn and workshop and added the bed.

## What Kayo asked for

Better rooms inside the house, the barn and the workshop, with Stardew Valley's farmhouse as the bar. A bed
you can actually sleep in so time passes. A full day lasts 15 real minutes.

## The rooms

### How Stardew builds a room (research)

- Tiles are 16x16. Wallpaper is 16x48, so a back wall is three tiles tall. Floors come in 32x32 blocks
  (stardewvalleywiki.com Modding:Wallpaper_and_flooring). The starter farmhouse hangs its window at tile row 1
  and stands its first furniture at row 4 (decompiled `FarmHouse.cs`).
- The space outside a room is near-black, (5,3,4) (`Game1.bgColor`). A warm band runs round the room's edge.
  Sampled on Kayo's screenshot it has a plum outline, an orange band, a pale lip inside and a brown shadow line.
- Windows are 1x2 tiles. They throw a patch of daylight on the floor by day. That light goes out at dusk and
  lamps take over (`Game1.cs`: window lights only when it is not dark).
- A double bed is 3x4 tiles. Lamps are 1x3, rugs 3x2, house plants 1x2.
- Furniture casts a 40% black drop shadow.

### What we built

`art/stackacres-td/limezu/interiors.py` builds the farmhouse, barn, workshop and lounge from LimeZu's Modern
Interiors and Modern Farm packs. Its docstring says how the rooms are laid out and how to rebuild them.

The tap targets are the same kinds as before:

| Tag | Where | What it does |
|---|---|---|
| `farmhouse` | kitchen counter, cookstove, larder chest | opens the house panel |
| `bed` | the bed | sleep (new) |
| `barn` | Ray's counter | opens the store |
| `workshop` | the carpenter's bench | opens the Workshop |

Each target stands on or beside a rug so a young player can find it.

## Time and sleep

### Precedent (research)

- Stardew runs 6am to 2am in 14 min 20 s of real time (7 s per 10 game minutes). You can sleep at any hour, and
  the farm advances overnight because it is single-player.
- Fields of Mistria's default day is about 12.5 minutes. Sun Haven won't let you end the day before 6pm.
- Palia is always online. Its day is one real hour, it keeps running offline, and beds are decoration.
- Minecraft sleep skips to morning but "does not accelerate processes that take place over time such as the
  growth of crops". This is the only precedent that fits an always-online, server-authoritative game.

### What we built

- One game day, all 24 hours of it, lasts 15 real minutes, so a game hour is 37.5 seconds. The clock is shared
  world time: `(server now + the player's offset) mod 15 min`. See `lib/stackacres/clock.ts`.
- You can sleep from 6 PM to 6 AM. By day the bed says "Not sleepy yet. You can sleep from 6 PM."
- Sleeping moves only that player's clock offset, so it is 6:00 AM right away. It fills energy to 100 and does not touch crop,
  animal or machine timers, the daily limits or Gold. The farm economy stays on real time, as it was.
  This follows the Minecraft precedent above. The server checks the hour itself and writes the new offset with
  a compare-and-set, so a double tap can't move it twice.
- Daylight outside and inside follows the game clock. Indoors, by day the room is bright and the windows lay
  patches of sun on the floor (area.json `lights` of kind `sun`). At night the sun patches fade out and the
  lamps, lanterns, stove and fireplace glow.
- The time shows under the right end of the top bar, like "6:40 PM", in 10-minute steps, with a sun or a moon.
  It sits under the bar because inside it, the bar pushed the More button off a 736px-wide phone.
- The offset lives in `homestead_clock` (migration `20260924045748_stackacres_clock.sql`), which also adds a
  `clock` key to `stackacres_read_batch`. Apply it with the PR. If the code ships without it, sleeping fails.

### Open questions for Kayo

- Sleeping refills energy (decided 2026-12-13, was open). Energy is the day's budget: 100 is about 50 swings or 20
  casts, one stretch of daylight (7.5 real minutes) before bedtime. Food is how you keep going when you run dry
  before 6 PM, and it is the only way to get a second tank in one day. Waiting still refills 1 point per 6 minutes up
  to 50.
- Should sleeping fast-forward the farm? Not built, because it would change the economy, and a nightly skip
  would be worth about 6 minutes of growth every 20 minutes.
