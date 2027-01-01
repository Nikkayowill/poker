# StackAcres audio audit

Updated 1 January 2027 for the Seasons soundtrack. Levels were measured from the files. Check the balance by ear on a phone.

## Inventory

- **Music** comes from Micah Fischer’s Seasons Music Pack. Run `bash art/stackacres-td/audio/seasons.sh "/path/to/Seasons Music Pack/WAV"` from the repository root to rebuild the game mixes. Keep the source pack outside the repository.
- The title, saves, creator and dusk play Waiting. Early Morning starts at 06:00, Sunny Day or Beach Day at 10:00, dusk at 18:00 and Late Night at 21:00. Winter days and snow use Wintry Forest. Its intro plays once. Shops, the restaurant and bakery use Cozy Store.
- Rain and storms take precedence over the clock. Outdoors they play Rainy Day + FX. Other rooms use the clean mix unless playing Cozy Store. The game adds no separate rain drops or continuous noise.
- Web Audio loads only the requested track from `public/audio/stackacres/seasons/` and crossfades over two seconds. The film uses its own timed mix of Early Morning, bells, door and steps.
- **Every other sound** (`sfx/cozy/`) is from the Cute & Cozy Farming SFX Pack by Case Portman Audio, and every recording
  in the pack is used. `art/stackacres-td/audio/cozy.py` cuts them, and builds the reel, the underwater loop and the rifle
  out of the pack's own sounds. Nothing is synthesised in the browser any more. The pack is royalty-free in a game and
  needs no credit. Do not add its original files to this public repo.
- **Rules** (`lib/stackacres/ambience-plan.ts`): each room and time of day has its own sparse cues. No continuous
  noise bed, which has read as wind every time it was tried.
- **Controls:** the farm's toggle mutes music and ambience; the app-wide sound setting mutes action effects.
  Ambience suspends in a hidden tab, music stops on leaving, and audio waits for a tap.

## Changed in this pass

- Winter has no bees.
- The same effect asked for twice within 45 ms plays once.
- A boot that lands in a puddle plays `place-water` at 0.1, under the footstep itself (0.2 to 0.26) and well under
  the fishing plop (0.7). **The level was set from those numbers, not by ear**, so it is the first thing to check.

## Problems left

- The `pig` sample key plays the sheep (the stored animal id `pig` is a sheep). Correct, but a trap.
- Footsteps do not change on wet ground, apart from the splash in a puddle.

## Briefs for original recordings

All mono, 44.1 kHz MP3, no lead-in silence, peak about −6 dBFS, made or licensed for this game.

| Sound | Length | Brief |
|---|---|---|
| Wet footsteps | 6 takes, 0.2 s | Soft boot in shallow water |
| Thunder, far | 3 takes, 3 s | Low and soft, no crack |
| Storm gusts | 3 takes, 2 s | Wind through trees in single gusts, to play only in a storm |
| Snow underfoot | 6 takes, 0.25 s | A boot compressing fresh snow, for steps on a drift |
| Fire | 3 takes, 1 s | Single crackles for placed campfires and the hearth |
| Shop door bell | 0.6 s | A small brass bell for town shops |
| Night insects | 4 takes, 0.5 s | Single chirps, since the pack has no crickets |

## Ambience by place

| Place | Wanted |
|---|---|
| Homestead | Bell, hens, drips from the well; fire near a placed campfire |
| Town | Door bells, pigeons, a passing engine |
| Deep Woods | Sparser birds by day, owl and twig snaps at night |
| Country Road | A distant bus, crows |
| Farmhouse | Hearth crackle, clock tick |
| Shops and lounge | What is there now, plus a murmur made of separate cups and chairs |
