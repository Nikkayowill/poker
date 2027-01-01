"""StackAcres' close, soft sounds, synthesized: the dialog typing keys and the three parts of a harvest.

    python3 -I art/stackacres-td/audio/soft.py <repo root>

Each is stereo with faint, dull echoes off near walls, slightly different in each ear, which is what makes it sound near.
"""
import sys
import wave

import numpy as np

SFX = f"{sys.argv[1]}/public/audio/stackacres/sfx"
RATE = 24000
ROOM = [[(6.1, 0.2), (11.3, 0.13), (19, 0.08)], [(7.4, 0.2), (13.1, 0.13), (22, 0.08)]]


def clock(seconds):
    return np.arange(int(RATE * seconds)) / RATE


def low(x, hz):
    spectrum, f = np.fft.rfft(x, 2 * x.size), np.fft.rfftfreq(2 * x.size, 1 / RATE)
    return np.fft.irfft(spectrum / np.sqrt(1 + (f / hz) ** 4))[: x.size]


def swell(t, ms):
    return np.sin(np.minimum(1, t / (ms / 1000)) * np.pi / 2) ** 2


def ring(t, tune, modes):
    return sum(level * np.sin(2 * np.pi * hz * tune * t) * np.exp(-t / decay) for hz, decay, level in modes)


def key(t, tune, noise, _):
    """A deep, lubed key landing on foam."""
    body = ring(t, tune, [(185, 0.026, 1), (390, 0.017, 0.7), (820, 0.007, 0.25)])
    return low(body + 0.5 * low(noise, 1500) * np.exp(-t / 0.006), 2200) * swell(t, 3)


def tug(t, tune, noise, rng):
    """Leaves gathered in a hand, tightening until the root lets go."""
    leaves = low(noise, 2600 * tune) - low(noise, 500)
    touch = np.exp(-(((t - 0.03) / 0.022) ** 2))
    strain = sum(level * np.exp(-(((t - at - rng.uniform(-0.012, 0.012)) / 0.02) ** 2))
                 for at, level in [(0.13, 0.35), (0.2, 0.5), (0.265, 0.7), (0.315, 0.9)])
    return leaves * (0.8 * touch + strain)


def pop(t, tune, noise, _):
    """The root leaving soft soil: a round note that rises into pitch, and a few crumbs."""
    hz = 330 * tune * (1 - 0.45 * np.exp(-t / 0.014))
    note = np.sin(2 * np.pi * np.cumsum(hz) / RATE) * np.exp(-t / 0.038)
    return (note + 0.25 * low(noise, 1100) * np.exp(-t / 0.02)) * swell(t, 4)


def catch(t, tune, noise, _):
    """The crop landing in cupped hands."""
    body = ring(t, tune, [(205, 0.03, 1), (410, 0.016, 0.45)])
    return low(body + 0.9 * low(noise, 1000) * np.exp(-t / 0.018), 1700) * swell(t, 5)


def save(name, make, take, tune, seconds, loudness):
    t = clock(seconds)
    shared = np.random.default_rng(100 + take).normal(size=t.size)
    sides = np.random.default_rng(200 + take)
    ears = []
    for echoes in ROOM:
        dry = make(t, tune, 0.8 * shared + 0.6 * sides.normal(size=t.size), np.random.default_rng(300 + take))
        wet = dry.copy()
        for ms, level in echoes:
            late = int(ms * RATE / 1000)
            wet[late:] += level * low(dry, 1400)[:-late]
        ears.append(wet)
    out = np.array(ears) * np.minimum(1, t[::-1] / 0.03)
    # Levelled by the loudest 30 ms rather than the peak, which is closer to how loud it is heard.
    out *= loudness / np.sqrt(np.convolve((out**2).mean(0), np.ones(720) / 720, "valid").max())
    assert np.abs(out).max() < 1, name
    with wave.open(f"{SFX}/{name}.wav", "wb") as f:
        f.setnchannels(2)
        f.setsampwidth(2)
        f.setframerate(RATE)
        f.writeframes((out.T * 32767).astype("<i2").tobytes())
    print(f"{name}: peak {20 * np.log10(np.abs(out).max()):.1f} dBFS")


for n in range(6):
    save(f"keys/creamy_key_{n + 1:02d}", key, n, 1 + (n - 2.5) * 0.035, 0.17, 0.13)
for n in range(3):
    save(f"harvest-tug-{n + 1}", tug, n, 1 + (n - 1) * 0.08, 0.36, 0.035)
    save(f"harvest-catch-{n + 1}", catch, n, 1 + (n - 1) * 0.05, 0.2, 0.1)
save("harvest-pop", pop, 0, 1, 0.22, 0.09)
