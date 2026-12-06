#!/usr/bin/env python3
"""The Flamethrower's fire, drawn pixel by pixel.

    python3 art/stackdead/flames.py        # writes public/stackstrike/art/flame-0..3.png

Each frame is one tongue of fire pointing right, narrow at the nozzle on the left, swelling, then ragged and
licking at the tip. The game draws a run of these along the stream, bigger and redder the farther they have
travelled, and flips through the four frames so the fire flickers. Colours go from white-hot at the middle
and the nozzle through yellow and orange to dark red at the rim.
"""
import math
import os
import random

from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "..", "..", "public", "stackstrike", "art")

WIDTH, HEIGHT = 36, 24
FRAMES = 4

HOT = (255, 250, 214, 255)
YELLOW = (255, 216, 72, 255)
ORANGE = (255, 148, 30, 255)
RED = (226, 76, 24, 255)
RIM = (140, 34, 22, 255)


def colour(heat):
    if heat > 0.78:
        return HOT
    if heat > 0.55:
        return YELLOW
    if heat > 0.34:
        return ORANGE
    if heat > 0.16:
        return RED
    return RIM


def draw_flame(frame):
    rng = random.Random(4100 + frame * 17)
    img = Image.new("RGBA", (WIDTH, HEIGHT))
    px = img.load()
    mid = (HEIGHT - 1) / 2
    phase = frame * math.pi / 2
    for x in range(WIDTH):
        u = x / (WIDTH - 1)
        # Narrow at the nozzle, swells fast, then draws in to a ragged point.
        swell = math.sin(math.pi * min(1.0, u * 1.04) ** 0.58)
        flicker = 1 + 0.16 * math.sin(phase + u * 9) + rng.uniform(-0.07, 0.07)
        half = (HEIGHT / 2 - 1.5) * swell * flicker
        # The tongue snakes: the middle swings up and down along its length.
        centre = mid + math.sin(phase * 1.0 + u * 7.5) * 2.2 * u + math.sin(phase * 2 + u * 3) * 1.2 * u
        for y in range(HEIGHT):
            d = abs(y - centre) / max(half, 0.01)
            if d > 1:
                continue
            # The rim breaks up into licks of flame, more the farther out it is.
            if d > 0.62 and rng.random() < (d - 0.62) * 1.9 + max(0.0, u - 0.7) * 0.8:
                continue
            heat = 1 - 0.62 * d - 0.5 * u + rng.uniform(-0.06, 0.06)
            px[x, y] = colour(heat)
    # A few sparks thrown off the tip, so the end of the fire is not a clean point.
    for _ in range(4):
        x = rng.randint(int(WIDTH * 0.72), WIDTH - 1)
        y = int(mid + rng.uniform(-HEIGHT * 0.42, HEIGHT * 0.42))
        px[x, y] = YELLOW if rng.random() < 0.5 else ORANGE
    return img


def build(out=OUT):
    os.makedirs(out, exist_ok=True)
    for frame in range(FRAMES):
        draw_flame(frame).save(os.path.join(out, f"flame-{frame}.png"))


if __name__ == "__main__":
    build()
    print("flames built")
