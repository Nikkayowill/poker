"""The sound under the water while a fish is on: a low, slow rush and a few bubbles. Writes a seamless loop.

    python3 art/stackacres-td/audio/underwater.py
"""
import wave

import numpy as np

RATE, SECONDS = 16_000, 4
N = RATE * SECONDS
rng = np.random.default_rng(7)

# Noise shaped in the frequency domain, so it joins its own start without a seam.
freqs = np.fft.rfftfreq(N, 1 / RATE)
shape = 1 / (1 + (freqs / 170) ** 3) * (freqs > 32)
rush = np.fft.irfft(np.fft.rfft(rng.normal(size=N)) * shape, N)
rush /= np.abs(rush).max()
t = np.arange(N) / RATE
rush *= 0.75 + 0.25 * np.sin(2 * np.pi * t / SECONDS)

out = 0.5 * rush
# Bubbles: short sine blips that slide upward.
for start in (0.35, 0.47, 0.56, 1.7, 2.45, 2.53, 2.66, 3.3):
    length = int(RATE * rng.uniform(0.05, 0.1))
    k = np.arange(length) / RATE
    low = rng.uniform(260, 520)
    blip = np.sin(2 * np.pi * (low * k + low * 4 * k**2)) * np.exp(-k * 38) * np.minimum(1, k * 400)
    at = int(start * RATE)
    out[at : at + length] += 0.16 * blip

out = (np.clip(out, -1, 1) * 32_000).astype("<i2")
with wave.open("public/audio/stackacres/sfx/underwater.wav", "wb") as f:
    f.setnchannels(1)
    f.setsampwidth(2)
    f.setframerate(RATE)
    f.writeframes(out.tobytes())
