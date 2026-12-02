"""Gun shots, the knife and gore for StackDead.

Run: python3 scripts/stackdead-sound-revamp.py --src <folder with the downloads> [--out public/stackstrike/audio]
then: python3 scripts/stackdead-gun-foley.py   (the echo tails are built from the shots)

The folder given to --src holds firearms/Prepared SFX Library/... (The Free Firearm Sound Library, Ylmir, CC0).

The old shots were low-passed hard (the pistol at 2.6 kHz) and squashed, which took the crack out and left a thud.
These keep the recording bright, compress it gently, and put a short synthetic slap on the front, because the close
recordings are all body and no snap.
The knife and the gore are made in code (numpy only), so there is nothing to credit. Deterministic.
"""
import argparse
import json
import os
import subprocess
import wave

import numpy as np
from scipy.signal import butter, sosfilt

SR = 44100
rng = np.random.default_rng(23)


def decode(path):
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", path, "-f", "f32le", "-ac", "1", "-ar", str(SR), "-"], capture_output=True, check=True).stdout
    return np.frombuffer(raw, dtype=np.float32).astype(np.float64)


def sos(kind, hz, x, order=2):
    return sosfilt(butter(order, hz, kind, fs=SR, output="sos"), x)


def peak_to(x, db):
    p = np.abs(x).max()
    return x * (10 ** (db / 20) / p) if p > 0 else x


def fade(x, ins=0.0005, outs=0.02):
    x = x.copy()
    i, o = int(ins * SR), int(outs * SR)
    if i:
        x[:i] *= np.linspace(0, 1, i)
    if o:
        x[-o:] *= np.linspace(1, 0, o)
    return x


def write(out, name, x):
    pcm = (np.clip(x, -1, 1) * 32767).astype("<i2")
    with wave.open(os.path.join(out, f"{name}.wav"), "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes(pcm.tobytes())


def onsets(x, rel=0.2, refractory=0.35):
    env = np.convolve(np.abs(x), np.ones(int(SR * 0.003)) / int(SR * 0.003), "same")
    peak = env.max()
    out, i = [], 0
    while i < len(env):
        if env[i] > rel * peak:
            j = i
            while j > 0 and env[j] > 0.04 * env[i]:
                j -= 1
            out.append(j)
            i += int(refractory * SR)
        else:
            i += 1
    return out


def shots(path, pre=0.004, length=1.5):
    x = decode(path)
    return [x[max(0, s - int(pre * SR)): s + int(length * SR)] for s in onsets(x)]


def crack(n, level, lo, hi, tau):
    """The sharp slap of a shot that the close recordings lack: a few milliseconds of broadband noise."""
    t = np.arange(n) / SR
    body = sos("bandpass", [lo, hi], rng.standard_normal(n)) * np.exp(-t / tau)
    snap = np.sin(2 * np.pi * 1700 * t) * np.exp(-t / 0.002) * 0.3
    return level * (body + snap) * np.minimum(t / 0.0003, 1)


def gun(shot, drive, thump, body_hz, keep, tau, length, level, lo, hi, decay):
    """A real shot with its crack put back: rumble off, a gentle squash, a short low thump underneath, a synthetic slap on top."""
    x = sos("highpass", 55, shot)
    x = sos("lowpass", body_hz, x, 1)
    x = np.tanh(drive * x / max(np.abs(x).max(), 1e-9)) / np.tanh(drive)
    n = int(0.35 * SR)
    t = np.arange(n) / SR
    low = np.sin(2 * np.pi * (48 + 60 * np.exp(-t / 0.03)) * t) * np.exp(-t / 0.09) * np.minimum(t / 0.002, 1) * thump
    x = x[: int(length * SR)].copy()
    x[: min(len(x), n)] += low[: min(len(x), n)]
    x += crack(len(x), level, lo, hi, decay)
    tt = np.arange(len(x)) / SR
    x *= np.where(tt < keep, 1.0, np.exp(-(tt - keep) / tau))
    return x


def build_guns(src, out):
    fire = os.path.join(src, "firearms", "Prepared SFX Library")
    made = []
    for name, folder, file, count, cfg in (
        ("pistol", "Walther PPQ", "X_39P.wav", 3, (1.5, 0.22, 14000, 0.09, 0.14, 0.9, 0.9, 1800, 9000, 0.006)),
        ("smg", "Carl Gustav M45", "G_31P.wav", 3, (1.5, 0.3, 15000, 0.07, 0.12, 0.7, 0.8, 1800, 10000, 0.005)),
        ("shotgun", "Nova", "O_21P.wav", 2, (1.4, 0.5, 16000, 0.16, 0.26, 1.3, 1.0, 1200, 8000, 0.009)),
    ):
        for i, s in enumerate(shots(os.path.join(fire, folder, file))[:count], 1):
            write(out, f"shot-{name}-{i}", peak_to(fade(gun(s, *cfg), 0.0008, 0.08), -1.5))
            made.append(f"shot-{name}-{i}")
    return made


# ------------------------------------------------------------------ knife

def swish(take):
    """A blade through the air: noise that climbs in pitch as the edge goes past, fast in and fast out."""
    n = int(0.26 * SR)
    t = np.arange(n) / SR
    base = rng.standard_normal(n)
    out = np.zeros(n)
    centres = np.geomspace(1100 + 150 * take, 5200 + 200 * take, 9)
    for k, hz in enumerate(centres):
        at = 0.045 + 0.011 * k
        band = sos("bandpass", [hz * 0.78, hz * 1.28], base)
        out += band * np.exp(-0.5 * ((t - at) / (0.028 + 0.002 * k)) ** 2)
    return peak_to(fade(out, 0.004, 0.06), -5)


def stab(take):
    """Steel into flesh: a dull thud, a quick slice on top, and a wet squelch that drops away."""
    n = int(0.34 * SR)
    t = np.arange(n) / SR
    thud = np.sin(2 * np.pi * (105 + 18 * take) * (1 + 0.3 * np.exp(-t / 0.02)) * t) * np.exp(-t / 0.06)
    slice_ = sos("bandpass", [2200, 7000], rng.standard_normal(n)) * np.exp(-t / 0.012)
    sweep = 700 * np.exp(-t / 0.07) + 160
    squelch = np.sin(2 * np.pi * np.cumsum(sweep) / SR) * (0.5 + 0.5 * np.sin(2 * np.pi * 38 * t)) * np.exp(-t / 0.08)
    squelch += sos("bandpass", [300, 1300], rng.standard_normal(n)) * np.exp(-t / 0.07) * 0.9
    return peak_to(fade((thud * 1.0 + slice_ * 0.55 + squelch * 0.55) * np.minimum(t / 0.001, 1), 0.0005, 0.05), -3)


def build_knife(out):
    made = []
    for i in range(3):
        write(out, f"knife-swing-{i + 1}", swish(i))
        made.append(f"knife-swing-{i + 1}")
    for i in range(3):
        write(out, f"knife-hit-{i + 1}", stab(i))
        made.append(f"knife-hit-{i + 1}")
    return made


# ------------------------------------------------------------------- gore

def gore(take):
    """A bullet into a zombie: a wet smack and a short spatter, not a punch."""
    n = int(0.2 * SR)
    t = np.arange(n) / SR
    smack = sos("bandpass", [400, 2600], rng.standard_normal(n)) * np.exp(-t / 0.012)
    body = np.sin(2 * np.pi * (140 + 25 * take) * (1 + 0.4 * np.exp(-t / 0.015)) * t) * np.exp(-t / 0.035)
    spatter = np.zeros(n)
    for k in range(5 + take):
        at = int((0.02 + 0.09 * rng.random()) * SR)
        m = int(0.012 * SR)
        spatter[at: at + m] += sos("bandpass", [1500, 5500], rng.standard_normal(m)) * np.exp(-np.arange(m) / SR / 0.004) * (0.4 + 0.4 * rng.random())
    wet = sos("bandpass", [250, 900], rng.standard_normal(n)) * (0.55 + 0.45 * np.sin(2 * np.pi * 52 * t)) * np.exp(-t / 0.06) * 0.5
    return peak_to(fade((smack * 0.8 + body * 0.9 + wet + spatter * 0.5) * np.minimum(t / 0.0008, 1), 0.0004, 0.04), -4)


def build_gore(out):
    made = []
    for i in range(4):
        write(out, f"gore-{i + 1}", gore(i))
        made.append(f"gore-{i + 1}")
    return made


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--src", required=True)
    ap.add_argument("--out", default="public/stackstrike/audio")
    args = ap.parse_args()
    names = build_guns(args.src, args.out) + build_knife(args.out) + build_gore(args.out)
    path = os.path.join(args.out, "manifest.json")
    manifest = json.load(open(path))
    manifest["sfx"] = sorted(set(manifest["sfx"]) | set(names))
    with open(path, "w") as f:
        json.dump(manifest, f, indent=2)
    print(f"{len(names)} sounds")


main()
