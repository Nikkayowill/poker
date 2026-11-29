"""Adds StackDead's zombies, music and farm sounds to public/stackstrike/audio/.

Run: python3 scripts/stackdead-audio.py --src <folder with the downloads> [--out public/stackstrike/audio]

The folder given to --src holds (see public/stackstrike/audio/CREDITS.md for where each came from):
  zombies/zombies/zombie-1.wav ...   Zombies Sound Pack (artisticdude), CC0
  zomby/01_zombey.mp3 ...            Zomby sfx pack (saturn91), CC0
  music/post-apocalyptic_morning_bpm80.mp3, post-apocalyptic_night_bpm80.mp3   (MintoDog), CC0

Zombie voices are cut into four jobs by length and attack: long and sustained is an idle groan, short and
sharp is a snarl, the rest are pain and death. The planks, round stings and the night ambience are made in
code (numpy only) so there is nothing to credit. Deterministic. Edits manifest.json in place.
"""
import argparse
import json
import os
import subprocess
import wave

import numpy as np
from scipy.signal import butter, resample_poly, sosfilt

SR = 44100
VOICE_SR = 22050
rng = np.random.default_rng(11)

GROAN = ["zombies/zombies/zombie-15.wav", "zombies/zombies/zombie-16.wav", "zombies/zombies/zombie-17.wav", "zombies/zombies/zombie-18.wav",
         "zombies/zombies/zombie-20.wav", "zombies/zombies/zombie-21.wav", "zomby/06_zombey.mp3", "zomby/07_zombey.mp3"]
SNARL = ["zombies/zombies/zombie-3.wav", "zombies/zombies/zombie-5.wav", "zombies/zombies/zombie-6.wav", "zombies/zombies/zombie-7.wav",
         "zombies/zombies/zombie-24.wav"]
PAIN = ["zombies/zombies/zombie-4.wav", "zombies/zombies/zombie-10.wav", "zombies/zombies/zombie-12.wav", "zombies/zombies/zombie-13.wav",
        "zombies/zombies/zombie-14.wav"]
DIE = ["zombies/zombies/zombie-8.wav", "zombies/zombies/zombie-9.wav", "zombies/zombies/zombie-23.wav", "zomby/01_zombey.mp3"]

MUSIC = {
    # The calm track plays between rounds, the heavy one while zombies are alive.
    "music-calm": ("music/post-apocalyptic_morning_bpm80.mp3", -26),
    "music-fight": ("music/post-apocalyptic_night_bpm80.mp3", -21),
}


def decode(path, sr):
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", path, "-f", "f32le", "-ac", "1", "-ar", str(sr), "-"], capture_output=True, check=True).stdout
    return np.frombuffer(raw, dtype=np.float32).astype(np.float64)


def sos(kind, hz, x, sr, order=2):
    return sosfilt(butter(order, hz, kind, fs=sr, output="sos"), x)


def peak_to(x, db):
    p = np.abs(x).max()
    return x * (10 ** (db / 20) / p) if p > 0 else x


def write(path, x, sr):
    pcm = (np.clip(x, -1, 1) * 32767).astype("<i2")
    with wave.open(path, "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(sr)
        w.writeframes(pcm.tobytes())


def voice(path):
    """One zombie voice: trimmed to where the sound is, rumble taken off, levelled, and a short fade at the end."""
    x = decode(path, VOICE_SR)
    x = sos("highpass", 70, x, VOICE_SR)
    x = peak_to(x, -3)
    loud = np.abs(x) > 0.02
    first, last = np.argmax(loud), len(x) - np.argmax(loud[::-1])
    x = x[max(0, first - 40):last + 200]
    n = int(0.03 * VOICE_SR)
    x[:200] *= np.linspace(0, 1, 200)
    x[-n:] *= np.linspace(1, 0, n)
    return x


def build_voices(src, out):
    names = []
    for group, files in (("zombie-groan", GROAN), ("zombie-snarl", SNARL), ("zombie-pain", PAIN), ("zombie-die", DIE)):
        for i, rel in enumerate(files, 1):
            name = f"{group}-{i}"
            write(os.path.join(out, f"{name}.wav"), voice(os.path.join(src, rel)), VOICE_SR)
            names.append(name)
    return names


# ------------------------------------------------------------------ foley

def t_axis(seconds):
    return np.arange(int(seconds * SR)) / SR


def smooth_filter(x, lo=None, hi=None):
    spec = np.fft.rfft(x)
    f = np.fft.rfftfreq(len(x), 1 / SR)
    gain = np.ones_like(f)
    if hi is not None:
        gain *= 1 / (1 + (f / hi) ** 4)
    if lo is not None:
        gain *= 1 - 1 / (1 + (f / lo) ** 4)
    return np.fft.irfft(spec * gain, len(x))


def knock(take):
    """A board hammered home: a dull wooden thud with a short nail click."""
    t = t_axis(0.22)
    f0 = [150, 175, 200][take]
    body = np.sin(2 * np.pi * f0 * t * (1 + 0.25 * np.exp(-t / 0.02))) * np.exp(-t / 0.05)
    body += 0.5 * np.sin(2 * np.pi * f0 * 2.7 * t) * np.exp(-t / 0.03)
    click = smooth_filter(rng.standard_normal(len(t)), lo=1200, hi=4500) * np.exp(-t / 0.006)
    return peak_to((body + 0.9 * click) * np.minimum(1, t / 0.002), -4)


def crack(take):
    """A plank torn off or split: a few splintering bursts over a low thump."""
    t = t_axis(0.5)
    out = np.zeros(len(t))
    for k, at in enumerate([0.0, 0.035 + 0.01 * take, 0.09 + 0.02 * take]):
        i = int(at * SR)
        burst = smooth_filter(rng.standard_normal(len(t) - i), lo=500 + 200 * k, hi=3500) * np.exp(-np.arange(len(t) - i) / SR / (0.05 - 0.01 * k))
        out[i:] += burst * (1 - 0.25 * k)
    thump = np.sin(2 * np.pi * 85 * t) * np.exp(-t / 0.07)
    return peak_to((out + 0.5 * thump) * np.minimum(1, t / 0.002), -3)


def round_start():
    """A low swell and a deep hit, with two notes a tritone apart left hanging."""
    n = int(3.2 * SR)
    t = np.arange(n) / SR
    swell = smooth_filter(rng.standard_normal(n), lo=60, hi=500) * np.minimum(1, t / 1.0) ** 2 * (t < 1.0)
    hit_t = t - 1.0
    hit = np.where(hit_t > 0, np.sin(2 * np.pi * (45 + 80 * np.exp(-hit_t / 0.08)) * hit_t) * np.exp(-hit_t / 0.5), 0)
    drone = (np.sin(2 * np.pi * 55 * t) + 0.6 * np.sin(2 * np.pi * 77.8 * t) + 0.3 * np.sin(2 * np.pi * 110 * t)) * np.where(hit_t > 0, np.exp(-np.maximum(hit_t, 0) / 1.1), 0)
    return peak_to(0.5 * swell + 1.0 * hit + 0.35 * drone, -3)


def round_end():
    """A soft low bell in a minor third, for a round survived."""
    n = int(2.2 * SR)
    t = np.arange(n) / SR
    out = np.zeros(n)
    for f, delay, amp in ((196.0, 0.0, 1.0), (233.1, 0.18, 0.8), (293.7, 0.36, 0.7)):
        tt = np.maximum(0, t - delay)
        out += amp * (np.sin(2 * np.pi * f * tt) + 0.3 * np.sin(2 * np.pi * f * 2.76 * tt) * np.exp(-tt / 0.4)) * np.exp(-tt / 0.9) * (t >= delay)
    return peak_to(out * np.minimum(1, t / 0.004), -6)


def ambient_night(seconds=16):
    """Wind and crickets that loop without a seam: every slow wobble repeats a whole number of times in the clip."""
    n = int(seconds * SR)
    t = np.arange(n) / SR
    wind = smooth_filter(rng.standard_normal(n), lo=120, hi=700)
    swell = 0.55 + 0.25 * np.sin(2 * np.pi * 2 / seconds * t + 1.0) + 0.2 * np.sin(2 * np.pi * 5 / seconds * t + 2.2)
    wind = wind * swell
    wind = peak_to(wind, -9)
    crickets = np.zeros(n)
    for pitch, rate, phase in ((4300, 2.0, 0.0), (4650, 1.6, 0.37), (3950, 2.4, 0.71)):
        period = 1 / rate
        for k in range(int(seconds * rate)):
            start = (k * period + phase * period) % seconds
            for pulse in range(3):
                at = start + pulse * 0.055
                i = int(at * SR)
                length = int(0.035 * SR)
                idx = (np.arange(length) + i) % n
                env = np.sin(np.pi * np.arange(length) / length) ** 2
                crickets[idx] += np.sin(2 * np.pi * pitch * np.arange(length) / SR) * env * 0.5
    crickets = sos("bandpass", [3000, 6000], crickets, SR)
    mix = wind * 0.75 + crickets * 0.32
    return peak_to(mix, -8)


def build_foley(out):
    names = []
    for i in range(3):
        write(os.path.join(out, f"plank-knock-{i + 1}.wav"), knock(i), SR)
        write(os.path.join(out, f"plank-crack-{i + 1}.wav"), crack(i), SR)
        names += [f"plank-knock-{i + 1}", f"plank-crack-{i + 1}"]
    for name, x in (("round-start", round_start()), ("round-end", round_end())):
        write(os.path.join(out, f"{name}.wav"), x, SR)
        names.append(name)
    # Wind and crickets have nothing above 8 kHz, so half the sample rate costs nothing.
    write(os.path.join(out, "ambient-night.wav"), resample_poly(ambient_night(), 1, 2), SR // 2)
    names.append("ambient-night")
    return names


def build_music(src, out):
    for name, (file, lufs) in MUSIC.items():
        subprocess.run(
            ["ffmpeg", "-v", "error", "-y", "-i", os.path.join(src, file), "-af", f"loudnorm=I={lufs}:TP=-2:LRA=9",
             "-ac", "2", "-ar", "44100", "-c:a", "libmp3lame", "-b:a", "112k", os.path.join(out, f"{name}.mp3")],
            check=True,
        )
    return list(MUSIC)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--src", required=True)
    ap.add_argument("--out", default="public/stackstrike/audio")
    args = ap.parse_args()
    sfx = build_voices(args.src, args.out) + build_foley(args.out)
    music = build_music(args.src, args.out)
    manifest_path = os.path.join(args.out, "manifest.json")
    manifest = json.load(open(manifest_path))
    manifest["sfx"] = sorted(set(manifest["sfx"]) | set(sfx))
    manifest["music"] = sorted(music)
    with open(manifest_path, "w") as f:
        json.dump(manifest, f, indent=2)
    print(f"{len(sfx)} new sounds, {len(music)} tracks")


main()
