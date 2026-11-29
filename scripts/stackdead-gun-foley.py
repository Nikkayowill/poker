"""
Gun foley for StackDead, made in code so there is nothing to credit. Run from the repo root:

    python3 scripts/stackdead-gun-foley.py

It writes into public/stackstrike/audio and adds the names to manifest.json:
  casing-1..3     a spent case hitting hard ground
  tail-<gun>      the shot's echo off the farm buildings and the tree line, built by running the real
                  recorded shot (take 1) through a sparse echo pattern and a soft diffuse tail, with the
                  dry shot itself taken out so it plays on top of the shot without doubling it
  draw-<gun>      the sound of bringing that gun up
"""
import json
import os
import wave

import numpy as np
from scipy.signal import butter, fftconvolve, sosfilt

SR = 44100
OUT = "public/stackstrike/audio"
rng = np.random.default_rng(7)


def t_axis(seconds):
    return np.arange(int(seconds * SR)) / SR


def read(name):
    w = wave.open(os.path.join(OUT, f"{name}.wav"))
    x = np.frombuffer(w.readframes(w.getnframes()), dtype="<i2").astype(float) / 32768
    if w.getnchannels() > 1:
        x = x.reshape(-1, w.getnchannels()).mean(1)
    if w.getframerate() != SR:
        raise SystemExit(f"{name} is not {SR} Hz")
    return x


def write(name, x, peak=0.8):
    x = x / max(1e-9, np.abs(x).max()) * peak
    with wave.open(os.path.join(OUT, f"{name}.wav"), "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes((np.clip(x, -1, 1) * 32767).astype("<i2").tobytes())


def band(x, lo, hi, order=2):
    return sosfilt(butter(order, [lo, hi], "band", fs=SR, output="sos"), x)


def low(x, hz, order=2):
    return sosfilt(butter(order, hz, "low", fs=SR, output="sos"), x)


def ping(t, hz, decay):
    return np.sin(2 * np.pi * hz * t) * np.exp(-t / decay)


def casing(take):
    """Brass on a hard floor: a bright ring, then two smaller bounces."""
    t = t_axis(0.38)
    base = [3300, 3650, 3050][take]
    out = np.zeros(len(t))
    for at, gain in ((0.0, 1.0), (0.075 + 0.01 * take, 0.5), (0.13 + 0.015 * take, 0.22)):
        i = int(at * SR)
        local = t[: len(t) - i]
        hit = ping(local, base, 0.03) + 0.6 * ping(local, base * 1.58, 0.022) + 0.35 * ping(local, base * 2.27, 0.015)
        out[i:] += gain * hit * np.minimum(1, local / 0.0008)
    return out


# Where the farm throws a shot back: seconds, strength. The barn is close, the far tree line later and softer.
ECHOES = {
    "pistol": [(0.085, 0.30), (0.21, 0.17), (0.40, 0.08)],
    "smg": [(0.09, 0.26), (0.22, 0.14), (0.41, 0.07)],
    "shotgun": [(0.10, 0.34), (0.24, 0.2), (0.46, 0.1)],
}
# How long the soft diffuse tail lasts and how loud it starts, relative to the shot.
DIFFUSE = {"pistol": (0.55, 0.11), "smg": (0.5, 0.09), "shotgun": (0.9, 0.16)}
TAIL_LENGTH = {"pistol": 0.9, "smg": 0.8, "shotgun": 1.4}


def tail(gun):
    shot = read(f"shot-{gun}-1")
    n = int(TAIL_LENGTH[gun] * SR)
    ir = np.zeros(n)
    for at, gain in ECHOES[gun]:
        i = int(at * SR)
        # Each bounce is a little duller and smeared, like a reflection off a wall.
        smear = low(rng.standard_normal(int(0.012 * SR)), 2600) * np.exp(-np.arange(int(0.012 * SR)) / SR / 0.004)
        ir[i] += gain
        ir[i : i + len(smear)] += gain * 0.35 * smear / max(1e-9, np.abs(smear).max())
    decay, level = DIFFUSE[gun]
    t = t_axis(TAIL_LENGTH[gun])
    # It builds up after the first echo so it never smears a copy of the dry shot into the attack.
    diffuse = low(rng.standard_normal(n), 2400) * np.exp(-t / (decay / 3)) * np.clip((t - 0.07) / 0.08, 0, 1)
    ir += level * diffuse / max(1e-9, np.abs(diffuse).max()) * 0.25
    wet = fftconvolve(shot, ir)[: n + len(shot)]
    # A shot's own length is already in the shot sound, so what is left starts as the first echo arrives.
    wet = wet[int(0.05 * SR) : int((0.05 + TAIL_LENGTH[gun]) * SR)]
    wet = low(wet, 5200)
    fade = np.minimum(1, np.arange(len(wet)) / (0.03 * SR)) * np.minimum(1, (len(wet) - np.arange(len(wet))) / (0.2 * SR))
    return wet * fade


def draw(gun):
    """Bringing a gun up: cloth on the way, then metal. The shotgun's is a heavier double clack."""
    t = t_axis(0.3)
    cloth = band(rng.standard_normal(len(t)), 700, 3200) * np.exp(-((t - 0.06) / 0.05) ** 2) * 0.35
    out = cloth.copy()
    taps = {"pistol": [(0.11, 2100, 0.7)], "smg": [(0.1, 1700, 0.8), (0.17, 2300, 0.6)], "shotgun": [(0.1, 900, 1.0), (0.19, 1300, 0.9)]}[gun]
    for at, hz, gain in taps:
        i = int(at * SR)
        local = t[: len(t) - i]
        click = (ping(local, hz, 0.012) + 0.5 * ping(local, hz * 1.9, 0.008) + 0.35 * ping(local, 160, 0.03)) * np.minimum(1, local / 0.0006)
        out[i:] += gain * click
    return out


def main():
    names = []
    for take in range(3):
        write(f"casing-{take + 1}", casing(take))
        names.append(f"casing-{take + 1}")
    for gun in ("pistol", "smg", "shotgun"):
        write(f"tail-{gun}", tail(gun), peak=0.6)
        write(f"draw-{gun}", draw(gun), peak=0.7)
        names += [f"tail-{gun}", f"draw-{gun}"]
    path = os.path.join(OUT, "manifest.json")
    manifest = json.load(open(path))
    manifest["sfx"] = sorted((set(manifest["sfx"]) | set(names)) - {"reload-seat"})
    with open(path, "w") as f:
        json.dump(manifest, f, indent=2)
    print("wrote", ", ".join(names))


main()
