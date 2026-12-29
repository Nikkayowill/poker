# StackDead audio sources

Everything here is CC0 (public domain). Credit is not required; it is listed so anyone can check where a
sound came from. Licenses were read from each page's license field on 2026-11-18.
Which script builds what:

| Script | Builds |
| --- | --- |
| `scripts/stackdead-core-audio.py` | reloads, hits, kills, ricochets, heartbeats, alarm, menu clicks, footsteps, pickups |
| `scripts/stackdead-sound-revamp.py` | gun shots, knife, gore |
| `scripts/stackdead-gun-foley.py` | shell casings, shot echoes, draw sounds (run after the shots exist) |
| `scripts/stackdead-special-guns-audio.py` | laser, Mr. Freeze, Flamethrower |
| `scripts/stackdead-audio.py` | zombie voices, music, planks, round stings, wind |

## Guns

[The Free Firearm Sound Library](https://opengameart.org/content/the-free-firearm-sound-library) by Ylmir, CC0.
Real recordings, near-distance takes, cut into single shots.

| Sound here | Recording |
| --- | --- |
| `shot-pistol-*` (your pistol) | Walther PPQ 9mm, `X_39P` |
| `shot-smg-*` (your SMG) | Carl Gustav M45 9mm, `G_31P` |
| `shot-shotgun-*` (your shotgun) | Benelli Nova 12 gauge, `O_21P` |

StackDead's versions are rebuilt by `scripts/stackdead-sound-revamp.py`: kept bright, gently compressed, with a short low thump
under each shot and a short synthetic slap on the front (the close recordings have little crack of their own).

## Music

[Post-Apocalyptic Morning, Afternoon and Night](https://opengameart.org/content/post-apocalyptic-morning-afternoon-and-night) by MintoDog, CC0.
The morning track is the calm one between rounds (`music-calm.mp3`) and the night track plays while zombies are alive
(`music-fight.mp3`). Both are bar-aligned loops, leveled with ffmpeg `loudnorm` (the fight track is louder on purpose)
and encoded as 112 kbps MP3.

## The dead

[Zombies Sound Pack](https://opengameart.org/content/zombies-sound-pack) by artisticdude, CC0, and
[Zomby sfx pack](https://opengameart.org/content/zomby-sfx-pack) by saturn91, CC0. The voices are sorted by length and
attack into idle groans (`zombie-groan-*`), snarls when one bites or tears a board (`zombie-snarl-*`), cries when shot
(`zombie-pain-*`) and a last breath (`zombie-die-*`). The game pitches them by zombie size.

Made in code, so nothing to credit: the shell casings, the echo of each shot off the farm (`tail-*`, the recorded shot run through an echo pattern), the draw sounds (`casing-*`, `tail-*`, `draw-*`, `scripts/stackdead-gun-foley.py`), the planks (`plank-knock-*`, `plank-crack-*`), the round stings (`round-start`,
`round-end`) and the wind loop (`ambient-night`, no crickets), the knife swish and hit (`knife-swing-*`, `knife-hit-*`) and the wet bullet hits (`gore-*`). `scripts/stackdead-audio.py` and `scripts/stackdead-sound-revamp.py` build all of the above.

## Footsteps, hits and menu sounds

[Kenney](https://kenney.nl) sound packs, CC0, taken from the public GitHub mirrors
[kenney-impact-sounds-for-godot](https://github.com/Boyquotes/kenney-impact-sounds-for-godot) and
[kenney-interface-sounds](https://github.com/Calinou/kenney-interface-sounds).

- `hit-enemy-*`: `impact_punch_medium`. `hit-player-*`: `impact_punch_heavy`. `kill-*`: `impact_soft_heavy`.
- `ricochet-*`: `impact_metal_light`, high-passed.
- `ui-click`, `ui-confirm`, `ui-back`: `click_002`, `confirmation_002`, `back_002`.

## Reloads, heartbeat, alarm

- `reload-pistol`: [Handgun Reload Sound Effect](https://opengameart.org/content/handgun-reload-sound-effect), CC0.
- `reload-smg`: `assaultriflereload1` from [Gun reload sounds](https://opengameart.org/content/gun-reload-sounds) by Joaken, CC0.
- `reload-shotgun`, `shotgun-rack`: `Shell in Chamber` and `Rack` from [Shotgun Reload Sound effects](https://opengameart.org/content/shotgun-reload-sound-effects), CC0.
- `heart-slow`, `heart-fast`: [Heartbeat sounds](https://opengameart.org/content/heartbeat-sounds) by estevinho, CC0 (seamless loops).
- `alarm`: [Short alarm](https://opengameart.org/content/short-alarm) by qubodup, CC0.

## Made in code

`step-soft-*`, `step-boot-*`, `pickup-small`, `pickup-main` (`scripts/stackdead_foley.py`), `dead`, `empty-click` and `swap`
are synthesized by `scripts/stackdead-core-audio.py`, so they have no source file.

## Looked at and not used

Other CC0 tracks found on OpenGameArt that could be swapped in later (not in the game): EmptyCity (TinyWorlds),
Infiltration, Spy Loop, Covert Action, Tense Drive, Chase! (TheGrovesy), The Hunt, Panic mode, Spy running theme.
Some good stealth tracks are CC-BY or OGA-BY (for example Espionage and Midnight Creeping) and would need credit,
so they were left out.
