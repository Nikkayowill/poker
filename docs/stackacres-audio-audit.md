# StackAcres audio audit

Read from the code and files on 30 December 2026. **Nothing was listened to**: this environment has no playback.
Judgements about how a sound sounds still need ears.

## Inventory

- **Music** (`public/audio/stackacres/`): `day.mp3` (06–18), `dusk.mp3` (18–21), `night.mp3`, with a 2 s crossfade.
  Loudness is baked into the files because iOS ignores `audio.volume`. Music is ducked indoors.
- **Recorded effects** (`sfx/`): tools (axe, hoe, pick), crops (berry pop, seed pat, leaf rustle), animals (cow,
  hen ×2, sheep), fishing (rod, line, reel ×2, splash, underwater), doors and travel (door, gate, whoosh, map,
  page), coins, crate, glass, refusal, windmill creak, and six footsteps each for grass, dirt, stone and wood.
- **Synthesised voices** (`lib/audio/stackacres-ambience.ts`): birds, pigeon, crow, owl, cricket, frog, water drop,
  farm bell, straw, fridge hum, shop chime and scanner, kitchen sounds, sowing, harvest pour, feed, muck, latch,
  coins, hammer, travel steps, tool tap, snort.
- **Rules** (`lib/stackacres/ambience-plan.ts`): each room and time of day has its own sparse cues. No continuous
  noise bed, which has read as wind every time it was tried.
- **Controls:** the farm's toggle mutes music and ambience; the app-wide sound setting mutes action effects.
  Ambience suspends in a hidden tab, music stops on leaving, and audio waits for a tap.

## Changed in this pass

- Rain is audible: two streams of separate drips replace birds, crickets, owls, crows and pigeons, with a slower
  drip indoors (none in the grocery). No noise bed.
- A storm drips at 0.6 of a shower's gaps, outdoors and in. Snow has no drip at all, and the birds stay in.
- Winter has no crickets and no insect hum, and the songbirds sing half as often. Nothing was added, only taken
  away, so there is no new level to check by ear.
- The same effect asked for twice within 45 ms plays once.
- A boot that lands in a puddle plays `water-splash` at 0.12, under the footstep itself (0.2 to 0.26) and well under
  the fishing plop (0.3). **The level was set from those numbers, not by ear**, so it is the first thing to check.

## Problems left

- The `pig` sample key plays the sheep bleat (the stored animal id `pig` is a sheep). Correct, but a trap.
- Rain has no body: drips say "wet", not "raining".
- Cow and hen have one or two takes each, so repeats will show.
- Footsteps do not change on wet ground, apart from the splash in a puddle.

## Briefs for original recordings

All mono, 44.1 kHz MP3, no lead-in silence, peak about −6 dBFS, made or licensed for this game.

| Sound | Length | Brief |
|---|---|---|
| Rain, roof | 4 takes, 1–2 s | Scattered heavy drops on wood shingles. Separate hits, no hiss, so it does not read as wind |
| Rain, leaves | 4 takes, 1–2 s | Drops tapping broad leaves |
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
