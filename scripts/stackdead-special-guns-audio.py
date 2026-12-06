"""Sounds for the three guns that are not firearms, made in code so there is nothing to credit. Run from the repo root:

    python3 scripts/stackdead-special-guns-audio.py

It writes into public/stackstrike/audio and adds the names to manifest.json:
  beam-fire-1..3    the Laserbeamer: a short rising-then-falling zap with a hum under it. Played every
                    tenth of a second while the trigger is held, so the takes run together into one buzz.
  beam-overheat     the charge runs out: a falling whine, a vent of steam and the casing ticking as it cools
  ice-fire-1..3     Mr. Freeze: a glassy chirp and a soft puff of air
  flame-fire-1..3   the Flamethrower: a gust with crackle in it, long enough to overlap the next one
  tank-refill       refuelling the Flamethrower and Mr. Freeze: the old tank comes off, the new one clunks on
"""
import json
import os
import wave

import numpy as np
from scipy.signal import butter, sosfilt

SR = 44100
OUT = "public/stackstrike/audio"


def t_axis(seconds):
    return np.arange(int(seconds * SR)) / SR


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


def high(x, hz, order=2):
    return sosfilt(butter(order, hz, "high", fs=SR, output="sos"), x)


def sweep(t, start, end, rate):
    """A sine whose pitch glides from start to end Hz, quickly at first (rate is 1 over the glide time)."""
    hz = end + (start - end) * np.exp(-t * rate)
    return np.sin(2 * np.pi * np.cumsum(hz) / SR)


def attack(t, seconds):
    return np.minimum(1, t / seconds)


def beam(take):
    rng = np.random.default_rng(100 + take)
    t = t_axis(0.24)
    top = [2100, 2350, 1900][take]
    zap = sweep(t, top, 640, 24) * np.exp(-t / 0.075)
    # The hum under it: two close notes beating, so it shimmers.
    hum = (np.sin(2 * np.pi * 196 * t) + 0.7 * np.sin(2 * np.pi * 203 * t) + 0.35 * np.sin(2 * np.pi * 392 * t)) * np.exp(-t / 0.11)
    # Fine sizzle, so the beam crackles a little at the edges.
    fizz = band(rng.normal(size=len(t)), 3500, 9000) * np.exp(-t / 0.05)
    # A wobble, so repeats do not sound like one held note.
    shimmer = 1 + 0.35 * np.sin(2 * np.pi * (58 + 9 * take) * t)
    out = (0.8 * zap + 0.38 * hum + 0.22 * fizz) * shimmer
    return out * attack(t, 0.003) * np.minimum(1, (t[-1] - t) / 0.03)


def overheat():
    rng = np.random.default_rng(31)
    t = t_axis(1.1)
    whine = sweep(t, 1900, 180, 5) * np.exp(-t / 0.28) * attack(t, 0.004)
    vent = band(rng.normal(size=len(t)), 2500, 9000) * np.minimum(1, t / 0.12) * np.exp(-np.maximum(0, t - 0.15) / 0.34)
    out = 0.6 * whine + 0.55 * vent
    # The barrel ticking as the metal shrinks.
    for at, hz in ((0.5, 2300), (0.68, 1900), (0.86, 1600)):
        i = int(at * SR)
        local = t[: len(t) - i]
        out[i:] += 0.28 * np.sin(2 * np.pi * hz * local) * np.exp(-local / 0.012)
    return out * np.minimum(1, (t[-1] - t) / 0.08)


def ice(take):
    rng = np.random.default_rng(200 + take)
    t = t_axis(0.2)
    base = [2900, 3250, 2650][take]
    glass = np.zeros(len(t))
    for ratio, gain in ((1, 1), (1.51, 0.6), (2.18, 0.4), (2.9, 0.22)):
        glass += gain * sweep(t, base * ratio * 1.12, base * ratio, 30) * np.exp(-t / 0.045)
    air = band(rng.normal(size=len(t)), 1800, 6500) * np.exp(-t / 0.05)
    thump = np.sin(2 * np.pi * 140 * t) * np.exp(-t / 0.022)
    out = 0.55 * glass + 0.45 * air + 0.4 * thump
    return out * attack(t, 0.002) * np.minimum(1, (t[-1] - t) / 0.03)


def flame(take):
    rng = np.random.default_rng(300 + take)
    t = t_axis(0.36)
    gust = low(rng.normal(size=len(t)), 1400) * attack(t, 0.025) * np.exp(-np.maximum(0, t - 0.06) / 0.16)
    roar = low(rng.normal(size=len(t)), 260) * attack(t, 0.04) * np.exp(-t / 0.2)
    # Sparse crackles, a few sharp ticks with a ring to them.
    sparks = np.zeros(len(t))
    for _ in range(9):
        i = int(rng.uniform(0.02, 0.3) * SR)
        sparks[i : i + 90] += rng.uniform(0.3, 1.0) * rng.normal(size=90) * np.exp(-np.arange(90) / 18)
    crackle = band(sparks, 1200, 5200)
    out = 0.75 * gust + 0.8 * roar + 0.5 * crackle
    return out * np.minimum(1, (t[-1] - t) / 0.06)


def clunk(t, hz):
    return (np.sin(2 * np.pi * hz * t) + 0.5 * np.sin(2 * np.pi * hz * 2.3 * t)) * np.exp(-t / 0.035) * attack(t, 0.001)


def tank():
    rng = np.random.default_rng(41)
    t = t_axis(1.4)
    out = np.zeros(len(t))
    # The old tank twists off with a short hiss, the new one is slid in and takes pressure, then clunks home.
    for at, length in ((0.12, 0.2), (0.45, 0.45)):
        i = int(at * SR)
        n = int(length * SR)
        env = np.sin(np.linspace(0, np.pi, n)) ** 1.5
        out[i : i + n] += 0.35 * band(rng.normal(size=n), 2200, 8000) * env
    for at, hz, gain in ((0.25, 210, 0.8), (1.0, 170, 1.0), (1.08, 520, 0.35)):
        i = int(at * SR)
        local = t[: len(t) - i]
        out[i:] += gain * clunk(local, hz)
    return out * np.minimum(1, (t[-1] - t) / 0.08)


def main():
    names = []
    for take in range(3):
        write(f"beam-fire-{take + 1}", beam(take), peak=0.7)
        write(f"ice-fire-{take + 1}", ice(take), peak=0.7)
        write(f"flame-fire-{take + 1}", flame(take), peak=0.75)
        names += [f"beam-fire-{take + 1}", f"ice-fire-{take + 1}", f"flame-fire-{take + 1}"]
    write("beam-overheat", overheat(), peak=0.75)
    write("tank-refill", tank(), peak=0.75)
    names += ["beam-overheat", "tank-refill"]
    path = os.path.join(OUT, "manifest.json")
    manifest = json.load(open(path))
    manifest["sfx"] = sorted(set(manifest["sfx"]) | set(names))
    with open(path, "w") as f:
        json.dump(manifest, f, indent=2)
    print("wrote", ", ".join(names))


main()
