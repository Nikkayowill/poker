# StackAcres audio audit

Updated 1 January 2027 for the Seasons soundtrack. Levels were measured from the files. Check the balance by ear on a phone.

## Inventory

- **Music** comes from Micah Fischer’s Seasons Music Pack. Run `bash art/stackacres-td/audio/seasons.sh "/path/to/Seasons Music Pack/WAV"` from the repository root to rebuild the game mixes. Keep the source pack outside the repository.
- The title, saves, creator and dusk play Waiting. Early Morning starts at 06:00, Sunny Day or Beach Day at 10:00, dusk at 18:00 and Late Night at 21:00. Winter days and snow use Wintry Forest. Its intro plays once. Shops, the restaurant and bakery use Cozy Store.
- Rain and storms take precedence over the clock. Outdoors they play Rainy Day + FX. Other rooms use the clean mix unless playing Cozy Store. The game adds no separate rain drops or continuous noise.
- Web Audio loads only the requested track from `public/audio/stackacres/seasons/` and crossfades over two seconds. The film uses its own timed mix of Early Morning, bells, door and steps.
- **Recorded effects** (`sfx/`): tools (axe, hoe, pick), crops (berry pop, seed pat, leaf rustle), animals (cow,
  hen ×2, sheep), fishing (rod, line, reel ×2, splash, underwater), doors and travel (door, gate, whoosh, map,
  page), coins, crate, glass, refusal, windmill creak, and six footsteps each for grass, dirt, stone and wood.
- **Dialog typing** (`sfx/keys/`, made by `art/stackacres-td/audio/soft.py`): six keystrokes, pitched to the speaker by
  `lib/audio/dialog-audio.ts`.
- **Harvest** (`sfx/harvest-*.wav`, same script): a tug, a pop and a catch, timed to the pull in `lib/stackacres-td/pull.ts`.
- **Synthesised voices** (`lib/audio/stackacres-ambience.ts`): birds, pigeon, crow, owl, cricket, frog, water drop,
  farm bell, straw, fridge hum, shop chime and scanner, kitchen sounds, sowing, feed, muck, latch,
  coins, hammer, travel steps, tool tap, snort.
- **Rules** (`lib/stackacres/ambience-plan.ts`): each room and time of day has its own sparse cues. No continuous
  noise bed, which has read as wind every time it was tried.
- **Controls:** the farm's toggle mutes music and ambience; the app-wide sound setting mutes action effects.
  Ambience suspends in a hidden tab, music stops on leaving, and audio waits for a tap.

## Changed in this pass

- Winter has no crickets and no insect hum, and the songbirds sing half as often. Nothing was added, only taken
  away, so there is no new level to check by ear.
- The same effect asked for twice within 45 ms plays once.
- A boot that lands in a puddle plays `water-splash` at 0.12, under the footstep itself (0.2 to 0.26) and well under
  the fishing plop (0.3). **The level was set from those numbers, not by ear**, so it is the first thing to check.

## Problems left

- The `pig` sample key plays the sheep bleat (the stored animal id `pig` is a sheep). Correct, but a trap.
- Cow and hen have one or two takes each, so repeats will show.
- Footsteps do not change on wet ground, apart from the splash in a puddle.

## Briefs for original recordings

All mono, 44.1 kHz MP3, no lead-in silence, peak about −6 dBFS, made or licensed for this game.

| Sound | Length | Brief |
|---|---|---|
| Wet footsteps | 6 takes, 0.2 s | Soft boot in shallow water |
| Thunder, far | 3 takes, 3 s | Low and soft, no crack |
| Storm gusts | 3 takes, 2 s | Wind through trees in single gusts, to play only in a storm |
| Snow underfoot | 6 takes, 0.25 s | A boot compressing fresh snow, for steps on a drift |
| Cow, hen, sheep | 3 more each | Calm, close |
| Fire | 3 takes, 1 s | Single crackles for placed campfires and the hearth |
| Shop door bell | 0.6 s | A small brass bell for town shops |
| Night insects | 4 takes, 0.5 s | Single chirps, to vary the synth cricket |

## Ambience by place

| Place | Wanted |
|---|---|
| Homestead | Bell, hens, drips from the well; fire near a placed campfire |
| Town | Door bells, pigeons, a passing engine |
| Deep Woods | Sparser birds by day, owl and twig snaps at night |
| Country Road | A distant bus, crows |
| Farmhouse | Hearth crackle, clock tick |
| Shops and lounge | What is there now, plus a murmur made of separate cups and chairs |
