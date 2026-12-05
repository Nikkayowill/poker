#!/usr/bin/env python3
"""The StackDead guns and muzzle flashes, drawn pixel by pixel.

    python3 art/stackdead/guns.py        # writes public/stackstrike/art/gun-*.png, guns.json and flash-*.png

Each gun is a small side-on picture facing right; the game turns it to the aim. The rows below are the
inside of the gun and the outline is added around them. `grip` is the pixel the hand closes on, `muzzle`
where the shot leaves, `port` where the spent case comes out and `fore` where the other hand holds it, all
counted in the rows (the outline shifts them by one). Nothing here needs the LPC people pipeline, so a gun
can be redrawn on its own.
"""
import json
import math
import os
import random

from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "..", "..", "public", "stackstrike", "art")

INK = (22, 22, 28, 255)
PALETTE = {
    "L": (212, 220, 232, 255),  # lit metal edge
    "l": (160, 168, 182, 255),  # light metal
    "m": (104, 110, 124, 255),  # metal
    "s": (68, 74, 88, 255),     # shaded metal
    "d": (36, 38, 46, 255),     # dark: bores, ports, sights
    "W": (196, 138, 78, 255),   # lit wood
    "w": (148, 96, 48, 255),    # wood
    "o": (98, 62, 30, 255),     # dark wood
    "y": (222, 178, 74, 255),   # brass
    "r": (214, 52, 56, 255),    # red glow
    "R": (255, 140, 130, 255),  # hot red
    "c": (74, 188, 230, 255),   # ice blue
    "C": (196, 240, 255, 255),  # pale ice
    "f": (255, 150, 40, 255),   # fire
    "F": (255, 226, 120, 255),  # hot fire
    "g": (58, 70, 84, 255),     # gunmetal
}

GUNS = {
    "pistol": dict(
        rows=[
            "..d..........d.",
            ".LLLLLLLLLLLLLl",
            ".lmmmmddmmmmmml",
            ".mmmmmmmmmmmmms",
            ".sssssssssssss.",
            "..mmmmmmmmmm...",
            "..wmm..lm......",
            "..wWw..m.m.....",
            "..wWw..mmm.....",
            "..woo..........",
            "..woo..........",
        ],
        grip=(4, 7), muzzle=(15, 2), port=(7, 2), fore=(7, 7),
    ),
    "smg": dict(
        rows=[
            ".......d...............d....",
            "wWWw..LLLLLLLLLLLLLLLLLLl...",
            "wWWwwwlmmmmmmddmmmmmmmmmml..",
            "wwwwwwlmmmmmmddmmmsssmmmmmd.",
            "ooooowsmmmmmmmmmmmssdmmmmmd.",
            ".ooooosssssssssssssssssmmm..",
            "......wwwmmm..lm.dddd.......",
            "......wWwmsm..m.d....d......",
            "......wWw.sm...mm............",
            "......woo.sm.................",
            "..........sm.................",
            "..........ss.................",
        ],
        grip=(8, 7), muzzle=(26, 3), port=(13, 2), fore=(14, 6),
    ),
    "shotgun": dict(
        rows=[
            "..............................dd",
            "......LLLLLLLLLLLLLLLLLLLLLLLLLLd",
            "wWWWsslmmmmmmmmmmmmmmmmmmmmmmmmmd",
            "wWwwwslsssssssssssssssssssssssssd",
            "wwwwwwsmmmmm.mWWWWWWWWw.........",
            "owooowsmmmmm..wwwwwwwwo.........",
            ".ooooo.lm....dooooooooo.........",
            ".......m.m......................",
        ],
        grip=(10, 4), muzzle=(31, 2), port=(8, 2), fore=(15, 5),
    ),
    # The mystery box guns.
    "boomstick": dict(
        rows=[
            "........LLLLLLLLLLLLLLLLLLLLLd",
            "........mmmmyymmmmmmmmmmmmmmmd",
            "wWWWss..lssssssssssssssssssssd",
            "wWwwwsllmmmmyymmmmmmmmmmmmmmmd",
            "wwwwwwsmsssssssssssssssssssssd",
            "owooowsmmmmyymmmmmmmmmmmmmmmmd",
            ".ooooo.lm.....sssssssssssssss.",
            ".......m.m....................",
        ],
        grip=(8, 6), muzzle=(30, 3), port=(12, 2), fore=(12, 6),
    ),
    "laserbeamer": dict(
        rows=[
            "..........cc.................",
            "...LLLLLLLLLLLLLLLLLLLLLLLLd.",
            "ggggmmlrrrrrrmmmmmmmmmmRRRRRd",
            "gmmmmmlrrRRRrmssssssssmddddd.",
            "gmmmmsslssssssmmmmmmmmmdd....",
            ".sssmm..lm.....lmmm..........",
            "....mm..m.m....lm............",
            "....ss........................",
        ],
        grip=(6, 5), muzzle=(28, 2), port=(10, 1), fore=(11, 5),
    ),
    "mrfreeze": dict(
        rows=[
            ".........CC...................",
            "...ccCcc.LLLLLLLLLLLLLLLLd....",
            "..cCCCCcclmmmmmmmmmmmmmmmdd...",
            "..cCCcCcclssssssssssssssssdCc.",
            "..ccCCCcclmmmmmmmmmmmmmmmdd...",
            "...cccc..lm...................",
            "........mm.m..................",
            "........ss....................",
        ],
        grip=(10, 6), muzzle=(27, 3), port=(12, 1), fore=(15, 6),
    ),
    "flamethrower": dict(
        rows=[
            ".........................ff..",
            "..ssss..LLLLLLLLLLLLLLLLLLLfF",
            ".smmmmslmmmmmmmmmmmmmmmmmmmdf",
            ".smyymslsssssssssssssssssssd.",
            ".smmmmslmmmmmmmmmmmmmmmmmmmd.",
            ".sssss..lm....ssssssssss.....",
            "...m....m.m..................",
            "...ss........................",
        ],
        grip=(9, 6), muzzle=(28, 2), port=(10, 1), fore=(14, 5),
    ),
    "m4": dict(
        rows=[
            "........d..........dd...........",
            "..sssss.LLLLLLLLLLLLLLLLLLLLLLd..",
            "wsmmmmmslmmmmmmccmmmmmmmmmmmmmmd.",
            "wsmmmmmslssssmmccmmmsssssssssssd.",
            "wssssssslmmmmmmmmmmmmmmmmmmmm.dd.",
            ".ss.....lmm.mm..sssssssssss......",
            "........lm..mm..lm...............",
            "........mm..ss...................",
        ],
        grip=(10, 6), muzzle=(30, 2), port=(15, 2), fore=(15, 6),
    ),
}

# Flashes: a burst of fire pointing right from its left middle. `length` is how far it reaches in pixels
# and `half` how wide it is at the widest. Two frames each, a big one and a ragged small one, so a flash
# shimmers when it is shown for a few frames.
FLASHES = {
    "small": dict(length=11, half=4, spikes=5),
    "mid": dict(length=15, half=5, spikes=6),
    "big": dict(length=22, half=8, spikes=7),
}
FLASH_COLOURS = {"core": (255, 252, 232, 255), "mid": (255, 226, 120, 255), "edge": (255, 150, 52, 255)}


def draw_gun(spec):
    rows = spec["rows"]
    width = max(len(r) for r in rows) + 2
    height = len(rows) + 2
    img = Image.new("RGBA", (width, height))
    px = img.load()
    fill = set()
    for y, row in enumerate(rows):
        for x, ch in enumerate(row):
            if ch in PALETTE:
                px[x + 1, y + 1] = PALETTE[ch]
                fill.add((x + 1, y + 1))
    for x, y in fill:
        for nx, ny in ((x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)):
            if (nx, ny) not in fill and 0 <= nx < width and 0 <= ny < height:
                px[nx, ny] = INK
    return img


def draw_flash(spec, frame):
    rng = random.Random(7 * (frame + 1) + spec["length"])
    length, half, spikes = spec["length"], spec["half"], spec["spikes"]
    if frame:
        length = round(length * 0.72)
        half = max(2, round(half * 0.8))
    size_w, size_h = length + 3, half * 2 + 3
    img = Image.new("RGBA", (size_w, size_h))
    px = img.load()
    cy = size_h // 2
    # Each spike is a ray at its own angle with its own length, so the flash is star shaped and a little different every frame.
    rays = []
    for k in range(spikes):
        spread = (k / (spikes - 1) - 0.5) * 2 if spikes > 1 else 0
        angle = spread * 1.05
        reach = length * (1 - 0.55 * abs(spread) ** 1.5) * (0.8 + 0.2 * rng.random())
        rays.append((angle, reach))
    for x in range(size_w):
        for y in range(size_h):
            dx, dy = x + 0.5, y - cy
            dist = math.hypot(dx, dy)
            if dist < 0.01:
                depth = 0.0
            else:
                theta = math.atan2(dy, dx)
                reach = 0.0
                for angle, ray in rays:
                    width = 0.2 + 0.1 * (ray / length)
                    gap = abs(theta - angle)
                    if gap < width:
                        reach = max(reach, ray * (1 - gap / width * 0.55))
                # A round core so the flash is solid at the muzzle.
                reach = max(reach, half * 0.9)
                depth = dist / reach if reach else 9
            if depth > 1:
                continue
            colour = FLASH_COLOURS["core"] if depth < 0.34 else FLASH_COLOURS["mid"] if depth < 0.7 else FLASH_COLOURS["edge"]
            px[x, y] = colour
    return img


def build(out=OUT):
    os.makedirs(out, exist_ok=True)
    guns = {}
    for name, spec in GUNS.items():
        img = draw_gun(spec)
        img.save(os.path.join(out, f"gun-{name}.png"))
        guns[name] = {
            "w": img.width,
            "h": img.height,
            "grip": {"x": spec["grip"][0] + 1, "y": spec["grip"][1] + 1},
            "muzzle": {"x": spec["muzzle"][0] + 2, "y": spec["muzzle"][1] + 1},
            "port": {"x": spec["port"][0] + 1, "y": spec["port"][1] + 1},
            "fore": {"x": spec["fore"][0] + 1, "y": spec["fore"][1] + 1},
        }
    with open(os.path.join(out, "guns.json"), "w") as fh:
        json.dump(guns, fh, indent=2)
    for name, spec in FLASHES.items():
        for frame in (0, 1):
            draw_flash(spec, frame).save(os.path.join(out, f"flash-{name}-{frame}.png"))


if __name__ == "__main__":
    build()
    print("guns and flashes built")
