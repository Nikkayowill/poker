#!/usr/bin/env python3
"""The StackDead farmstead, cut from the StackAcres art that is already in the repo.

    python3 art/stackdead/world.py     # writes public/stackstrike/art/world/

The buildings, trees, bus and tractor are the StackAcres pictures, so the zombies are loose on a farm the
player already knows. Pieces are cut out loosely and trimmed to what is drawn. The grass is a seamless tile
(a clean patch of the homestead lawn, mirrored four ways) and the mud is trampled-earth decals from the soil
tiles with soft, ragged edges, for under the windows where the crowd stands.
"""
import json
import math
import os
import random

from PIL import Image, ImageFilter

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.abspath(os.path.join(HERE, "..", ".."))
AREAS = os.path.join(REPO, "public", "stackacres-td", "areas")
COMMON = os.path.join(REPO, "public", "stackacres-td", "common")
OUT = os.path.join(REPO, "public", "stackstrike", "art", "world")

PROPS = os.path.join(AREAS, "homestead", "props.png")

# name -> (x0, y0, x1, y1) in the homestead props sheet, cut loosely and trimmed to what is drawn.
CUTS = {
    "barn": (0, 0, 206, 208),
    "farmhouse": (206, 0, 406, 186),
    "workshop": (408, 0, 586, 182),
    "pine": (150, 203, 222, 332),
    "tree": (338, 203, 448, 314),
    "bush-a": (0, 203, 96, 302),
    "bush-b": (183, 356, 282, 450),
    "bush-c": (0, 356, 88, 442),
    "stump": (105, 318, 145, 356),
    "well": (648, 356, 680, 388),
    "shed": (596, 360, 634, 394),
}


# The machines are the StackAcres workshop's own benches and stove, cut from its prop sheet.
WORKSHOP_PROPS = os.path.join(AREAS, "workshop", "props.png")
WORKSHOP_CUTS = {
    # The bench with the grinding wheel.
    "machine-grinder": (206, 0, 272, 60),
    # The big workbench with the vise.
    "machine-bench": (302, 0, 378, 58),
    # The wood stove with its tall pipe.
    "machine-stove": (0, 0, 34, 123),
}


def keep_main_object(img):
    """Drops the specks a loose crop picks up from the prop next door: keeps the biggest connected piece.
    Pixels within two of each other count as joined, so a thin leg or a gap in the shadow does not split a machine."""
    alpha = img.getchannel("A").point(lambda v: 255 if v > 0 else 0)
    near = alpha.filter(ImageFilter.MaxFilter(5)).load()
    w, h = img.size
    seen = {}
    best, best_label = 0, None
    label = 0
    for y in range(h):
        for x in range(w):
            if not near[x, y] or (x, y) in seen:
                continue
            label += 1
            stack, size = [(x, y)], 0
            seen[(x, y)] = label
            while stack:
                cx, cy = stack.pop()
                size += 1
                for nx, ny in ((cx + 1, cy), (cx - 1, cy), (cx, cy + 1), (cx, cy - 1)):
                    if 0 <= nx < w and 0 <= ny < h and near[nx, ny] and (nx, ny) not in seen:
                        seen[(nx, ny)] = label
                        stack.append((nx, ny))
            if size > best:
                best, best_label = size, label
    out = img.copy()
    px = out.load()
    for y in range(h):
        for x in range(w):
            if seen.get((x, y)) != best_label:
                px[x, y] = (0, 0, 0, 0)
    return out


def workshop_pieces():
    """Writes the machine pieces only, so the rest of the world art is left exactly as it is."""
    sheet = Image.open(WORKSHOP_PROPS).convert("RGBA")
    os.makedirs(OUT, exist_ok=True)
    for name, box in WORKSHOP_CUTS.items():
        trim(keep_main_object(sheet.crop(box))).save(os.path.join(OUT, f"{name}.png"))


def trim(img):
    box = img.getbbox()
    return img.crop(box) if box else img


def grass():
    """A seamless 256px tile: the cleanest lawn the homestead has, mirrored four ways."""
    ground = Image.open(os.path.join(AREAS, "homestead", "ground-0.png")).convert("RGB")
    best, best_score = None, 1e9
    rnd = random.Random(4)
    for _ in range(600):
        x, y = rnd.randint(260, ground.width - 140), rnd.randint(300, ground.height - 140)
        patch = ground.crop((x, y, x + 128, y + 128))
        lum = [sum(p) / 3 for p in patch.getdata()]
        mean = sum(lum) / len(lum)
        # A clean patch has no flower, stone or shadow in it: nothing far from the average lawn shade.
        score = max(abs(v - mean) for v in lum) + (sum((v - mean) ** 2 for v in lum) / len(lum)) ** 0.5
        if score < best_score:
            best, best_score = patch, score
    tile = Image.new("RGB", (256, 256))
    tile.paste(best, (0, 0))
    tile.paste(best.transpose(Image.FLIP_LEFT_RIGHT), (128, 0))
    tile.paste(best.transpose(Image.FLIP_TOP_BOTTOM), (0, 128))
    tile.paste(best.transpose(Image.ROTATE_180), (128, 128))
    # Whatever speck is left (a pebble, a leaf) would repeat all over the field: paint it over with lawn.
    px = tile.load()
    mean = sum(sum(px[x, y]) / 3 for x in range(256) for y in range(256)) / 65536
    for x in range(256):
        for y in range(256):
            if abs(sum(px[x, y]) / 3 - mean) > 42:
                px[x, y] = px[(x + 7) % 256, (y + 5) % 256] if abs(sum(px[(x + 7) % 256, (y + 5) % 256]) / 3 - mean) <= 42 else (96, 148, 36)
    return tile


def mud(seed, size=160):
    """A patch of trampled earth with a ragged, feathered edge, in the soil tiles' own colours."""
    sprites = Image.open(os.path.join(COMMON, "sprites.png")).convert("RGBA")
    frames = json.load(open(os.path.join(COMMON, "sprites.json")))["frames"]
    colours = []
    for key in sorted(frames):
        if not key.startswith("soil_dirt_"):
            continue
        f = frames[key]["frame"]
        inner = sprites.crop((f["x"] + 6, f["y"] + 6, f["x"] + f["w"] - 6, f["y"] + f["h"] - 6))
        colours += [p for p in inner.getdata() if p[3] == 255]
    rnd = random.Random(seed)
    base = Image.new("RGBA", (size, size))
    px = base.load()
    for gx in range(0, size, 2):
        for gy in range(0, size, 2):
            c = rnd.choice(colours)
            for dx in range(2):
                for dy in range(2):
                    px[gx + dx, gy + dy] = c
    # A ragged blob mask: a soft ellipse eaten into by noise.
    mask = Image.new("L", (size, size), 0)
    mp = mask.load()
    cx = cy = size / 2
    noise = [rnd.random() for _ in range(24)]
    for x in range(size):
        for y in range(size):
            dx, dy = (x - cx) / (size * 0.47), (y - cy) / (size * 0.4)
            angle = math.atan2(dy, dx)
            wobble = 0.82 + 0.18 * noise[int((angle + math.pi) / (2 * math.pi) * 23)] + 0.08 * math.sin(angle * 5 + seed)
            d = math.hypot(dx, dy) / wobble
            mp[x, y] = int(max(0, min(1, (1 - d) * 3.2)) * 235)
    mask = mask.filter(ImageFilter.GaussianBlur(2.2))
    base.putalpha(mask)
    return base


def main():
    os.makedirs(OUT, exist_ok=True)
    sheet = Image.open(PROPS).convert("RGBA")
    for name, box in CUTS.items():
        trim(sheet.crop(box)).save(os.path.join(OUT, f"{name}.png"))
    workshop_pieces()
    grass().save(os.path.join(OUT, "grass.png"))
    for n in range(3):
        mud(7 + n * 13).save(os.path.join(OUT, f"mud-{n}.png"))

    bus = Image.open(os.path.join(COMMON, "bus.png")).convert("RGBA")
    trim(bus).save(os.path.join(OUT, "bus.png"))
    tractor = Image.open(os.path.join(COMMON, "tractor.png")).convert("RGBA")
    trim(tractor.crop((768, 0, 832, 54))).save(os.path.join(OUT, "tractor-right.png"))
    trim(tractor.crop((512, 0, 576, 54))).save(os.path.join(OUT, "tractor-left.png"))

    fence = Image.open(os.path.join(COMMON, "fence.png")).convert("RGBA")
    trim(fence.crop((96, 0, 128, 32))).save(os.path.join(OUT, "fence.png"))
    trim(fence.crop((22, 0, 27, 32))).save(os.path.join(OUT, "post.png"))
    print("world art written to", OUT)


if __name__ == "__main__":
    main()
