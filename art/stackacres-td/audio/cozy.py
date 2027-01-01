"""Every StackAcres sound effect, cut from Case Portman Audio's "Cute & Cozy Farming SFX Pack".

    python3 -I art/stackacres-td/audio/cozy.py <the pack's WAV folder> <repo root>

Keep the pack itself out of the repo: its license lets a game include the sounds but not pass on the original files.
Every take of a sound is trimmed to start at once and brought to the same loudness (the loudest 30 ms, in dBFS).
It ends by naming any recording in the pack that the game does not use.
"""
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np

PACK, OUT = Path(sys.argv[1]), Path(sys.argv[2]) / "public/audio/stackacres/sfx/cozy"
RATE = 44100
# When a felled trunk meets the ground: FELL_MS in lib/stackacres-td/chunks.ts.
FELL_S = 0.72
used = set()


def of(name, *takes):
    return [f"{name}_{take:02d}" for take in takes] if takes else [name]


HARVEST, DIRT, WATER, TREE = "Harvesting/Crop", "Dirt/Dirt", "Water/Water", "Tree Interaction/Tree"
THINGS, PLACE, STEP, FOOD = "Object Interaction", "Material Placing/Place", "Footsteps", "Eat & Drink"
SOUNDS = {
    "harvest-pop": (-20, of(f"{HARVEST}_Harvest_Pop", 1, 2, 3, 4, 5)),
    # One pure note, so it can climb in tune over a run of picks.
    "pick-note": (-24, of("Item Collection/Item_Collect", 7)),
    "item-collect": (-25, of("Item Collection/Item_Collect", 1, 2, 3, 4, 5, 6)),
    "crop-chop": (-26, of(f"{HARVEST}_Harvest_Chop", 1, 2, 3, 4, 5)),
    "rustle": (-25, of(f"{HARVEST}_Harvest_Unearth", 1, 2, 3, 4, 5)),
    "grow": (-31, of("Plant Growing/Plant_Growning_Loop", 1, 2, 3)),
    "till": (-25, of(f"{DIRT}_Till", 1, 2, 3, 4, 5)),
    "dig": (-25, of(f"{DIRT}_Dig_Small", 1, 2, 3) + of(f"{DIRT}_Dig_Large", 1, 2, 3)),
    "pat": (-25, of(f"{DIRT}_Pat_Small", 1, 2, 3) + of(f"{DIRT}_Pat_Small_Large", 1, 2, 3)),
    "pat-row": (-25, of(f"{DIRT}_Pat_3_times", 1, 2, 3)),
    "pour": (-27, of(f"{WATER}_Pour", 1, 2, 3)),
    "scoop": (-25, of(f"{WATER}_Scoop", 1, 2, 3)),
    "sauce": (-27, of(f"{WATER}_Pour_Loop_Start") + of(f"{WATER}_Pour_Loop_Stop")),
    "bubble": (-28, of(f"{WATER}_Pour_Loop", 2, 3)),
    "sizzle": (-31, of(f"{WATER}_Sprinkler_Loop")),
    "spray": (-29, of(f"{WATER}_Sprinkler_Loop_Start") + of(f"{WATER}_Sprinkler_Loop_Stop")),
    "chop": (-24, of(f"{TREE}_Chop", 1, 2, 3, 4, 5)),
    "timber": (-24, of(f"{TREE}_Creak_And_Fell", 1, 2, 3)),
    "tree-fell": (-24, of(f"{TREE}_Fell", 1, 2, 3)),
    "windmill": (-18, of(f"{TREE}_Creek_Loop")),
    "stone-hit": (-24, of("Stone/Stone_Hit", 1, 2, 3)),
    "stone-break": (-23, of("Stone/Stone_Break", 1, 2, 3)),
    "swing": (-27, of("Tool Swings/Tool_Swing", *range(1, 11))),
    "place-wood": (-24, of(f"{PLACE}_Wood", 1, 2, 3)),
    "place-stone": (-24, of(f"{PLACE}_Stone", 1, 2, 3)),
    "place-dirt": (-25, of(f"{PLACE}_Dirt", 1, 2, 3)),
    "place-water": (-26, of(f"{PLACE}_Water", 1, 2, 3)),
    "drop": (-25, of(f"{THINGS}/Object_Drop", 1, 2, 3)),
    "pick-up": (-25, of(f"{THINGS}/Object_Pick_Up", 1, 2, 3)),
    "break": (-24, of(f"{THINGS}/Object_Break", 1, 2, 3)),
    "door-open": (-25, of(f"{THINGS}/Open_Door_Hatch_Container", 1, 2, 3)),
    "door-close": (-25, of(f"{THINGS}/Close_Door_Hatch_Container", 1, 2, 3)),
    "crunch": (-23, of(f"{FOOD}/Food_Crunch", 1, 2, 3, 4)),
    "chew": (-23, of(f"{FOOD}/Food_Chewing", 1, 2, 3)),
    "sip": (-24, of(f"{FOOD}/Drink_Liquid", 1, 2, 3)),
    "swallow": (-25, of(f"{FOOD}/Food_Swallow", 1, 2, 3)),
    "step-grass": (-22.5, of(f"{STEP}/Grass/Footstep_Grass", 1, 2, 3, 4, 5)),
    "step-dirt": (-22.5, of(f"{STEP}/Gravel/Footstep_Gravel", 1, 2, 3, 4, 5)),
    "step-stone": (-22.5, of(f"{STEP}/Stone/Footstep_Stone", 1, 2, 3, 4, 5)),
    "step-wood": (-22.5, of(f"{STEP}/Wood/Footstep_Wood", 1, 2, 3, 4, 5)),
    # The lightest of the grass steps, for a page or a map.
    "paper": (-30, of(f"{STEP}/Grass/Footstep_Grass", 2, 3, 5)),
    # Short ticks: the low ones are a letter of dialog each, the bright ones a tab.
    "talk": (-18, of(f"{STEP}/Cute/Footstep_Cute", 4, 5, 6, 7, 8, 9)),
    "tick": (-24, of(f"{STEP}/Cute/Footstep_Cute", 1, 2, 3)),
    "hen": (-17, of("Animals/Chicken/Chicken", *range(1, 13))),
    "chick": (-22, of("Animals/Chick/Chick", *range(1, 6))),
    "rooster": (-22, of("Animals/Rooster/Rooster", 1, 2, 3, 4)),
    "sheep": (-21, of("Animals/Sheep/Sheep", *range(1, 9))),
    "cow": (-18, of("Animals/Cow/Cow", *range(1, 12))),
    "hog": (-21, of("Animals/Pig/Pig", *range(1, 13))),
    "horse": (-21, of("Animals/Horse/Horse", 1, 2, 3)),
    # The two breathiest of the horses.
    "snort": (-24, of("Animals/Horse/Horse", 4, 5)),
    "duck": (-22, of("Animals/Duck/Duck", *range(1, 12))),
    "bee": (-28, of("Animals/Bees/Bee", *range(1, 8))),
    "dog": (-20, of("Animals/Dog/Dog", *range(1, 6))),
    "cat": (-21, of("Animals/Cat/Cat", *range(1, 13))),
}


def read(name):
    used.add(name)
    raw = subprocess.run(["ffmpeg", "-nostdin", "-v", "error", "-i", str(PACK / f"{name}.wav"), "-f", "f32le", "-ac", "1", "-ar", str(RATE), "-"],
                         capture_output=True, check=True).stdout
    return np.frombuffer(raw, "<f4").astype(float)


def level(x, loudness):
    window = min(x.size, int(0.03 * RATE))
    energy = np.cumsum(np.concatenate([[0], x**2]))
    loudest = np.sqrt((energy[window:] - energy[:-window]).max() / window)
    # A sharp crack stays under full scale, even if that leaves it a little quieter.
    return x * min(10 ** (loudness / 20) / loudest, 0.9 / np.abs(x).max())


def trim(x):
    x = x[max(0, np.argmax(np.abs(x) > 0.05 * np.abs(x).max()) - RATE // 300):].copy()
    x[:88] *= np.linspace(0, 1, 88)
    x[-441:] *= np.linspace(1, 0, 441)
    return x


def below(x, hz):
    spectrum, f = np.fft.rfft(x), np.fft.rfftfreq(x.size, 1 / RATE)
    return np.fft.irfft(spectrum / (1 + (f / hz) ** 4), x.size)


def save(name, x):
    """MP3, or WAV for a loop, since an MP3 cannot join its own end without a gap."""
    codec = ["-c:a", "pcm_s16le"] if name.endswith(".wav") else ["-c:a", "libmp3lame", "-b:a", "96k"]
    subprocess.run(["ffmpeg", "-nostdin", "-v", "error", "-y", "-f", "f32le", "-ac", "1", "-ar", str(RATE), "-i", "-", "-map_metadata", "-1",
                    *codec, str(OUT / name)], input=x.astype("<f4").tobytes(), check=True)


def cut(job):
    name, loudness, source, n = job
    x = trim(read(source))
    if name == "timber":
        # The crash has to come as the trunk lands, so the creak before it is shortened or held back.
        early = int(np.convolve(x**2, np.ones(1323), "same").argmax()) - int(FELL_S * RATE)
        x = trim(x[early:]) if early > 0 else np.concatenate([np.zeros(-early), x])
    save(f"{name}-{n}.mp3", level(x, loudness))


def ticks(takes, count, loudness):
    """A second of reel: the pack's smallest ticks, evenly spaced, with the last one's tail carried over to the start."""
    out = np.zeros(RATE)
    for i in range(count):
        x = level(read(of("Footsteps/Cute/Footstep_Cute", takes[i % len(takes)])[0]), -20)
        np.add.at(out, (np.arange(x.size) + i * RATE // count) % RATE, x)
    return level(out, loudness)


OUT.mkdir(parents=True, exist_ok=True)
with ThreadPoolExecutor(6) as workers:
    list(workers.map(cut, [(name, loudness, source, n) for name, (loudness, sources) in SOUNDS.items() for n, source in enumerate(sources, 1)]))

save("reel-slow-1.wav", ticks([7, 8, 9], 9, -29))
save("reel-fast-1.wav", ticks([7, 8, 9], 20, -28))
save("line-out-1.wav", ticks([10, 11, 12], 26, -26))
# Under the water: the pouring loop with everything above a murmur taken off.
save("underwater-1.wav", level(below(read("Water/Water_Pour_Loop_01"), 350), -20))
# The first third of a second of the pull, which is how long the farmer tugs (PULL_POP_MS).
save("tug-1.mp3", level(trim(read("Harvesting/Crop_Pull_Loop")[: int(0.34 * RATE)]), -30))
# The pack has no gun. The shot is its deepest swing under its sharpest rock crack, the echo a falling tree heard from far off.
crack, thump = trim(read("Stone/Stone_Break_01")), trim(read("Tool Swings/Tool_Swing_03"))
shot = crack / np.abs(crack).max()
shot[: thump.size] += 1.2 * thump / np.abs(thump).max()
save("rifle-shot-1.mp3", level(shot, -12))
save("rifle-echo-1.mp3", level(trim(below(read("Tree Interaction/Tree_Fell_02"), 700)), -22))
save("rifle-bolt-1.mp3", level(trim(read("Object Interaction/Close_Door_Hatch_Container_02")), -22))

print("not used:", sorted({str(p.relative_to(PACK).with_suffix("")) for p in PACK.rglob("*.wav")} - used) or "nothing")
