#!/usr/bin/env python3
"""Turns the StackAcres Town Square into a StackDead map, run down for a zombie game.

    python3 art/stackdead/town_export.py            # ground, props and lib/stackstrike/town-map.ts
    python3 art/stackdead/town_export.py --preview  # also writes a flat picture of the whole map to check it by eye

The map is the StackAcres one: its ground, its props and the tiles that block. To leave room to run, the market
stalls, crates, barrels, benches and crop beds are cleared out of the open ground and the buildings stay. The
people, shops and doors are left out. The picture is drained of colour and dimmed, with blood and grime laid over
the paving.
"""
import json
import os
import random
import sys

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", ".."))
SRC = os.path.join(ROOT, "public", "stackacres-td", "areas", "city")
OUT = os.path.join(ROOT, "public", "stackstrike", "art", "world")
DATA_FILE = os.path.join(ROOT, "lib", "stackstrike", "town-map.ts")

SCALE = 2  # the area is 16 px tiles; the picture and the game are twice that
TILE = 16 * SCALE

# Small props in these boxes are cleared, and so is what they blocked: x, y, width, height in world units.
# Anything wider than CLEAR_UP_TO is a building and stays.
CLEAR = [
    (128, 740, 1290, 330),  # the plaza and the market
    (660, 1380, 460, 220),  # the crop beds
]
CLEAR_UP_TO = 140


def run_down(img, vignette=False):
    """Less colour, less light, a cold green cast, and grain."""
    rgba = np.asarray(img.convert("RGBA")).astype(np.float32)
    rgb, alpha = rgba[..., :3], rgba[..., 3:]
    grey = rgb.mean(axis=2, keepdims=True)
    rgb = grey + (rgb - grey) * 0.42
    rgb = rgb * np.array([0.62, 0.68, 0.62], dtype=np.float32)
    rng = np.random.default_rng(11)
    rgb += rng.normal(0, 3.2, size=rgb.shape[:2])[..., None]
    if vignette:
        h, w = rgb.shape[:2]
        yy, xx = np.mgrid[0:h, 0:w]
        edge = np.sqrt(((xx - w / 2) / (w / 2)) ** 2 + ((yy - h / 2) / (h / 2)) ** 2)
        rgb *= (1 - 0.34 * np.clip(edge - 0.45, 0, 1))[..., None]
    return Image.fromarray(np.concatenate([np.clip(rgb, 0, 255), alpha], axis=2).astype(np.uint8), "RGBA")


def stain(ground, blocked, rng):
    """Blood and grime on the open ground, thicker where the paving is."""
    layer = Image.new("RGBA", ground.size, (0, 0, 0, 0))
    draw = ImageDraw.Draw(layer)
    w, h = ground.size
    open_spots = [(c, r) for r in range(h // TILE) for c in range(w // TILE) if (c, r) not in blocked]
    for _ in range(190):
        c, r = rng.choice(open_spots)
        x, y = c * TILE + rng.randint(0, TILE), r * TILE + rng.randint(0, TILE)
        size = rng.choice([5, 7, 9, 12, 16])
        colour = rng.choice([(96, 14, 18, 150), (74, 10, 14, 170), (60, 40, 30, 110)])
        for _ in range(rng.randint(3, 6)):
            dx, dy = rng.randint(-size, size), rng.randint(-size, size)
            r2 = max(2, size // rng.randint(2, 4))
            draw.ellipse([x + dx - r2, y + dy - r2, x + dx + r2, y + dy + r2], fill=colour)
    layer = layer.filter(ImageFilter.GaussianBlur(0.8))
    # Back to hard pixels: the blur only roughed the edges.
    px = np.asarray(layer).copy()
    px[..., 3] = np.where(px[..., 3] > 60, px[..., 3], 0)
    return Image.alpha_composite(ground, Image.fromarray(px, "RGBA"))


def tiles_blocked(area):
    """Every tile that stops a walker. The map's own list already has what the props stand on."""
    return {(c, r) for c, r in area["blocked"] if 0 <= c < area["width"] and 0 <= r < area["height"]}


# Where zombies come in and where the player starts, before the map is opened up. The far-bank
# spawns can only reach the player over the bridge.
SPAWNS = [(180, 420), (1440, 390), (170, 1180), (300, 1700), (1380, 1700), (1810, 500), (1810, 1300), (900, 1500), (820, 1690)]
PLAYER_START = (950, 950)

# Buildings the StackAcres map lets you walk into through a door. Here they are solid: x, y, width, height in world units.
EXTRA_BLOCKS = [
    (64, 96, 1270, 270),     # the row of houses along the top
    (320, 440, 1060, 270),   # the Wheatsheaf, tailor, grocery and their fronts
    (1180, 520, 170, 224),   # the bakery
    (192, 832, 272, 216),    # the town hall and its arches
    (306, 770, 40, 66),      # the clock tower
    (700, 1180, 450, 130),   # the three houses at the bottom
    (200, 1250, 224, 330),   # the church
    (1312, 1380, 200, 236),  # the mill
    (96, 1336, 540, 14),     # the churchyard wall
]


def merge(tiles):
    """Blocked tiles as the fewest rectangles: runs along a row, then equal runs stacked."""
    rows = {}
    for c, r in sorted(tiles, key=lambda t: (t[1], t[0])):
        runs = rows.setdefault(r, [])
        if runs and runs[-1][1] == c - 1:
            runs[-1][1] = c
        else:
            runs.append([c, c])
    rects, open_rects = [], {}
    for r in range(max(rows) + 2 if rows else 0):
        here = {(a, b) for a, b in rows.get(r, [])}
        for key in list(open_rects):
            if key not in here:
                rects.append(open_rects.pop(key))
        for key in here:
            if key in open_rects:
                open_rects[key][3] = r
            else:
                open_rects[key] = [key[0], r, key[1], r]
    return rects  # [col0, row0, col1, row1], inclusive


def main():
    preview = "--preview" in sys.argv
    with open(os.path.join(SRC, "area.json")) as f:
        area = json.load(f)
    with open(os.path.join(SRC, "props.json")) as f:
        atlas_json = json.load(f)
    rng = random.Random(1920)
    os.makedirs(OUT, exist_ok=True)

    blocked = tiles_blocked(area)
    # What a cleared prop was standing on stops blocking: a cleared tile is one inside a box.
    blocked = {(c, r) for c, r in blocked if not any(x <= (c + 0.5) * TILE < x + w and y <= (r + 0.5) * TILE < y + h for x, y, w, h in CLEAR)}
    ground = Image.open(os.path.join(SRC, "ground-0.png")).convert("RGBA")
    ground = stain(run_down(ground, vignette=True), blocked, rng)
    ground.convert("RGB").save(os.path.join(OUT, "town-ground.webp"), quality=86, method=6)

    atlas = run_down(Image.open(os.path.join(SRC, "props.png")))
    atlas.save(os.path.join(OUT, "town-props.png"), optimize=True)
    with open(os.path.join(OUT, "town-props.json"), "w") as f:
        json.dump(atlas_json, f, separators=(",", ":"))

    walls = merge(blocked)
    rects = [[c0 * TILE, r0 * TILE, (c1 - c0 + 1) * TILE, (r1 - r0 + 1) * TILE] for c0, r0, c1, r1 in walls] + [list(b) for b in EXTRA_BLOCKS]
    frames = atlas_json["frames"]
    props, cleared = [], 0
    for prop in sorted(area["props"], key=lambda p: (p["y"], p["x"])):
        size = frames[prop["frame"]]["frame"]
        width = size["w"] * prop["scale"] * SCALE
        x, y = prop["x"] * SCALE, prop["y"] * SCALE
        if width <= CLEAR_UP_TO and any(bx <= x < bx + bw and by <= y < by + bh for bx, by, bw, bh in CLEAR):
            cleared += 1
            continue
        props.append([prop["frame"], x, y, round(prop["scale"] * SCALE, 3), round(prop["ax"] / prop["w"], 3), round(prop["ay"] / prop["h"], 3)])
    lamps = [[l["x"] * SCALE, l["y"] * SCALE] for l in area["lights"] if l["kind"] != "window"]
    spawns = [list(point) for point in SPAWNS]
    start = list(PLAYER_START)
    lines = [
        "// Made by art/stackdead/town_export.py from the StackAcres Town Square. Do not edit by hand.",
        f"export const TOWN_WIDTH = {ground.width};",
        f"export const TOWN_HEIGHT = {ground.height};",
        "",
        "/** Blocked ground as rectangles: x, y, width, height in world units. */",
        "export const TOWN_BLOCKS: number[][] = " + json.dumps(rects, separators=(",", ":")) + ";",
        "",
        "/** Every prop: its picture in the town atlas, where it stands, how big it is drawn, and where on the picture it stands from. */",
        "export const TOWN_PROPS: [string, number, number, number, number, number][] = " + json.dumps(props, separators=(",", ":")) + ";",
        "",
        "/** Where zombies come in, and where the player starts. */",
        "export const TOWN_SPAWNS: number[][] = " + json.dumps(spawns, separators=(",", ":")) + ";",
        "export const TOWN_START: number[] = " + json.dumps(start) + ";",
        "",
        "/** Street lamps. */",
        "export const TOWN_LAMPS: number[][] = " + json.dumps(lamps, separators=(",", ":")) + ";",
        "",
    ]
    with open(DATA_FILE, "w") as f:
        f.write("\n".join(lines))
    print(f"{len(blocked)} blocked tiles -> {len(walls)} walls, {len(props)} props, {cleared} cleared")

    if preview:
        out = ground.copy()
        for name, x, y, s, ox, oy in sorted(props, key=lambda p: p[2]):
            f = frames[name]["frame"]
            img = atlas.crop((f["x"], f["y"], f["x"] + f["w"], f["y"] + f["h"]))
            img = img.resize((max(1, round(f["w"] * s)), max(1, round(f["h"] * s))), Image.NEAREST)
            out.paste(img, (round(x - ox * img.width), round(y - oy * img.height)), img)
        out.convert("RGB").save(os.path.join(os.environ.get("PREVIEW_DIR", "/tmp"), "town-rundown.png"))
        d = ImageDraw.Draw(out, "RGBA")
        for x, y, w, h in rects:
            d.rectangle([x, y, x + w, y + h], outline=(255, 40, 40, 200), fill=(255, 0, 0, 60))
        for x, y in spawns:
            d.ellipse([x - 14, y - 14, x + 14, y + 14], fill=(60, 120, 255, 255))
        d.ellipse([start[0] - 14, start[1] - 14, start[0] + 14, start[1] + 14], fill=(255, 255, 0, 255))
        out.convert("RGB").save(os.path.join(os.environ.get("PREVIEW_DIR", "/tmp"), "town-walls.png"))


if __name__ == "__main__":
    main()
