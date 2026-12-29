"""Sound helpers shared by the stackdead-*.py audio scripts and stackdead_foley.py.

Everything is mono 16-bit PCM. Changing anything here changes the sounds every script builds.
"""
import json
import os
import subprocess
import wave

import numpy as np
from scipy.signal import butter, sosfilt

SR = 44100


def t_axis(seconds):
    return np.arange(int(seconds * SR)) / SR


def decode(path, sr=SR):
    """Any audio file ffmpeg can read, as mono floats."""
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", path, "-f", "f32le", "-ac", "1", "-ar", str(sr), "-"], capture_output=True, check=True).stdout
    return np.frombuffer(raw, dtype=np.float32).astype(np.float64)


def sos(kind, hz, x, order=2, sr=SR):
    """A Butterworth filter. `hz` is one corner, or [low, high] for a band."""
    return sosfilt(butter(order, hz, kind, fs=sr, output="sos"), x)


def low(x, hz, order=2):
    return sos("lowpass", hz, x, order)


def high(x, hz, order=2):
    return sos("highpass", hz, x, order)


def band(x, lo, hi, order=2):
    return sos("bandpass", [lo, hi], x, order)


def smooth_filter(x, lo=None, hi=None):
    """Band-limits with a gentle FFT slope: `lo` high-passes, `hi` low-passes, either may be None."""
    spec = np.fft.rfft(x)
    f = np.fft.rfftfreq(len(x), 1 / SR)
    gain = np.ones_like(f)
    if hi is not None:
        gain *= 1 / (1 + (f / hi) ** 4)
    if lo is not None:
        gain *= 1 - 1 / (1 + (f / lo) ** 4)
    return np.fft.irfft(spec * gain, len(x))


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


def write_wav(path, x, sr=SR):
    with wave.open(path, "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(sr)
        w.writeframes((np.clip(x, -1, 1) * 32767).astype("<i2").tobytes())


def write_sound(out, name, x, peak=None):
    """Writes out/name.wav. With `peak`, the loudest sample is set to that first."""
    if peak is not None:
        x = x / max(1e-9, np.abs(x).max()) * peak
    write_wav(os.path.join(out, f"{name}.wav"), x)


def add_to_manifest(out, sfx, music=None):
    """Adds names to out/manifest.json, which the game loads from, without dropping another script's."""
    path = os.path.join(out, "manifest.json")
    manifest = {"sfx": [], "music": []}
    if os.path.exists(path):
        with open(path) as f:
            manifest = json.load(f)
    manifest["sfx"] = sorted(set(manifest["sfx"]) | set(sfx))
    if music:
        manifest["music"] = sorted(music)
    with open(path, "w") as f:
        json.dump(manifest, f, indent=2)
