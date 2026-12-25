"""StackAcres' footsteps: six takes each for grass, dirt, stone and wood, cut from CC0 recordings.

    python3 -I art/stackacres-td/audio/steps.py <sources dir> <repo root>

Sources, both CC0 on OpenGameArt:
- fantozzi/: Fantozzi's Footsteps (Grass/Sand & Stone), opengameart.org/content/fantozzis-footsteps-grasssand-stone
- kdd/: Different steps on wood, stone, leaves, gravel and mud, by TinyWorlds,
  opengameart.org/content/different-steps-on-wood-stone-leaves-gravel-and-mud

Each take is cut to where the foot lands, filtered so it is soft on a phone speaker, and brought to one loudness, so
the game can play any of them at the same level. Left and right feet alternate: odd takes are left, even are right.
"""
import subprocess
import sys

import numpy as np

SRC, REPO = sys.argv[1], sys.argv[2]
RATE = 44100
LOUDNESS = 0.085          # rms of the loudest 60 ms
F, K = f"{SRC}/fantozzi/", f"{SRC}/kdd/"
sand = [f"{F}Fantozzi-Sand{s}{n}.ogg" for n in (1, 2, 3) for s in "LR"]
stone = [f"{F}Fantozzi-Stone{s}{n}.ogg" for n in (1, 2, 3) for s in "LR"]
wood = [f"{K}wood0{n}.ogg" for n in (1, 2, 3, 1, 2, 3)]
leaves = [f"{K}leaves0{n}.ogg" for n in (1, 2)] * 3
mud = [f"{K}mud02.ogg"] * 6


def load(path, speed, low, high):
    """mono samples, pitched by `speed`, kept between `low` and `high` Hz, starting where the sound does"""
    chain = f"aresample={RATE},asetrate={int(RATE * speed)},aresample={RATE},highpass=f={low}:p=2,lowpass=f={high}:p=2"
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", path, "-af", chain, "-ac", "1", "-f", "f32le", "-"], capture_output=True, check=True).stdout
    a = np.frombuffer(raw, np.float32).copy()
    start = int(np.argmax(np.abs(a) > np.abs(a).max() * 0.06))
    return a[max(0, start - 90):]


def level(a):
    """scaled so its loudest 60 ms sits at LOUDNESS"""
    n = int(RATE * 0.06)
    power = np.convolve(a ** 2, np.ones(n) / n, "same")
    return a * (LOUDNESS / np.sqrt(power.max()))


def mix(*parts):
    out = np.zeros(max(len(a) for a, _ in parts), np.float32)
    for a, gain in parts: out[:len(a)] += level(a) * gain
    return out


# pitch per take, so a surface with three recordings still gives six different steps
P = (1.0, 0.95, 1.05, 0.93, 1.08, 0.98)
TAKES = {
    # the sweep of grass over the foot: the soft recording with a little leaf in it
    "grass": lambda i: mix((load(sand[i], 0.92 * P[i], 180, 3200), 1), (load(leaves[i], 0.9 * P[i], 500, 4200), 0.3)),
    # packed earth: the same foot lower and duller, with the weight of the mud take under it
    "dirt": lambda i: mix((load(sand[i], 0.78 * P[i], 110, 1900), 1), (load(mud[i], 0.85 * P[i], 90, 900), 0.45)),
    "stone": lambda i: mix((load(stone[i], 0.92 * P[i], 160, 2800), 1)),
    "wood": lambda i: mix((load(wood[i], 1.05 * P[i], 260, 3200), 1)),
}
for name, take in TAKES.items():
    for i in range(6):
        a = level(take(i))[: int(RATE * 0.34)]
        fade = int(RATE * 0.09)
        a[-fade:] *= np.linspace(1, 0, fade) ** 2
        a[:60] *= np.linspace(0, 1, 60)
        a = np.tanh(a / 0.8) * 0.8               # rounds off a stray click
        out = f"{REPO}/public/audio/stackacres/sfx/step-{name}-{i + 1}.mp3"
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "f32le", "-ar", str(RATE), "-ac", "1", "-i", "-", "-b:a", "80k", "-map_metadata", "-1", out],
                       input=a.astype(np.float32).tobytes(), check=True)
        spec = np.abs(np.fft.rfft(a)) ** 2; hz = np.fft.rfftfreq(len(a), 1 / RATE)
        print(f"{name} {i + 1}: {len(a) / RATE * 1000:.0f} ms, peak {np.abs(a).max():.2f}, centre {(spec * hz).sum() / spec.sum():.0f} Hz")
