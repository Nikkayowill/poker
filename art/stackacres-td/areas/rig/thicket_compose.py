#!/usr/bin/env python3
"""The Deep Woods: the hunting map behind the cave in the Homestead's northeast hill.

40x30 tiles. Built from art that is already checked in, so it runs without the generated sheets:
the Homestead's props sheet (trees, bushes, stumps, mushrooms) and a patch of grass cut from the
Far Field's ground, darkened a little for the shade. The trees are placed with a fixed seed, which
keeps the map the same on every run.

Run from the repo root:  python3 art/stackacres-td/areas/rig/thicket_compose.py
Writes public/stackacres-td/areas/thicket/ and adds the cave exit to the Homestead's area.json.
This is a first-pass layout for review, not final art.
"""
import json
import os
import random
import shutil

from PIL import Image, ImageEnhance

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", "..", ".."))
AREAS = os.path.join(ROOT, "public", "stackacres-td", "areas")
OUT = os.path.join(AREAS, "thicket")

TILE = 16
MW, MH = 40, 30
SPAWN = {"x": 320, "y": 430}
# Where the way back to the Homestead is, along the bottom edge, in map pixels.
GATE = {"x": 288, "y": 462, "w": 64, "h": 18}
HOME_LANDING = {"x": 976, "y": 188}
# The cave mouth in the Homestead's hill, and the exit that leads here from in front of it.
CAVE_EXIT = {"to": "thicket", "x": 960, "y": 158, "w": 32, "h": 14, "spawn": SPAWN}

# Open ground where the animals are, as (x, y, w, h) in map pixels. Each is a tappable thicket.
CLEARINGS = [(72, 100, 120, 64), (400, 150, 130, 64), (210, 290, 130, 64)]

# Homestead tree frames, each with the shadow frame of the same number.
TREES = ["p53_0", "p54_0", "p59_0", "p145_0", "p148_0", "p202_0", "p205_0", "p208_0", "p217_0", "p220_0"]
BUSHES = ["p1_0", "p2_0", "p3_0", "p4_0", "p5_0", "p6_0"]
DRESSING = ["p269_0", "p271_0", "p273_0", "p279_0", "p282_0", "p292_0", "p274_0", "p305_0"]


def read(path):
    with open(path) as f:
        return json.load(f)


def write(path, data):
    with open(path, "w") as f:
        f.write(json.dumps(data, separators=(",", ":")))


def templates(home):
    """Every Homestead prop worth copying, by frame: its size and footprint relative to its own tile."""
    found = {}
    for p in home["props"]:
        frame = p["frame"]
        if frame in found or "tag" in p:
            continue
        tx, ty = p["x"] // TILE, p["y"] // TILE
        found[frame] = {
            "prop": {k: p[k] for k in ("frame", "frames", "ax", "ay", "w", "h", "scale") if k in p},
            "sway": p.get("sway"),
            "passable": p.get("passable"),
            "offsets": [[bx - tx, by - ty] for bx, by in p["blocks"]],
        }
    return found


def shadow_for(frame, found):
    """The ground shadow that goes with a tree: the frame `t` + the same number."""
    name = "t" + frame[1:].split("_")[0]
    return found.get(name)


def place(found, frame, x, y, blocks):
    t = found[frame]
    prop = dict(t["prop"])
    prop["x"], prop["y"] = x, y
    tx, ty = x // TILE, y // TILE
    cells = [[tx + dx, ty + dy] for dx, dy in t["offsets"]] if blocks else []
    prop["blocks"] = [[cx, cy] for cx, cy in cells if 0 <= cx < MW and 0 <= cy < MH]
    if t["sway"]:
        prop["sway"] = t["sway"]
    if t["passable"]:
        prop["passable"] = True
    return prop


def in_clear(x, y, margin):
    """Whether (x, y) is clear of the way in, the clearings and the lane between them."""
    if GATE["x"] - 40 <= x <= GATE["x"] + GATE["w"] + 40 and y >= 330:
        return False
    for cx, cy, cw, ch in CLEARINGS:
        if cx - margin <= x <= cx + cw + margin and cy - margin <= y <= cy + ch + margin + 10:
            return False
    # A lane from the gate up through each clearing, so every clearing can be walked to.
    lanes = [(GATE["x"] + 32, 330, 480), (130, 160, 300), (470, 214, 300), (270, 340, 330)]
    for lx, top, bottom in lanes:
        if abs(x - lx) < 26 + margin and top <= y <= bottom:
            return False
    return True


def build_props(found):
    rng = random.Random(1214)
    props, shadows = [], []

    def tree(x, y):
        frame = rng.choice(TREES)
        props.append(place(found, frame, x, y, True))
        shadow = shadow_for(frame, found)
        if shadow:
            s = dict(shadow["prop"])
            s["x"], s["y"], s["blocks"] = x, y + 1, []
            shadows.append(s)

    # The treeline: two ranks round the edge, open at the gate.
    for x in range(14, MW * TILE, 26):
        for y in (22, 40):
            if not (y > 100):
                tree(x + rng.randint(-5, 5), y + rng.randint(-2, 2))
        for y in (MH * TILE - 8, MH * TILE - 26):
            if not (GATE["x"] - 20 <= x <= GATE["x"] + GATE["w"] + 20):
                tree(x + rng.randint(-5, 5), y + rng.randint(-2, 2))
    for y in range(60, MH * TILE - 30, 28):
        for x in (12, 30, MW * TILE - 12, MW * TILE - 30):
            tree(x + rng.randint(-3, 3), y + rng.randint(-3, 3))

    # Stands of trees inside, kept out of the clearings and the lanes.
    for _ in range(260):
        x = rng.randint(60, MW * TILE - 60)
        y = rng.randint(80, MH * TILE - 60)
        if not in_clear(x, y, 40):
            continue
        if any(abs(x - p["x"]) < 30 and abs(y - p["y"]) < 22 for p in props if p["blocks"]):
            continue
        tree(x, y)

    # Brush round each clearing, and a few things on the ground.
    for cx, cy, cw, ch in CLEARINGS:
        for i in range(7):
            bx = cx + int(cw * (i + 0.5) / 7) + rng.randint(-6, 6)
            by = cy + (ch + 10 if i % 2 else -4) + rng.randint(-3, 3)
            props.append(place(found, rng.choice(BUSHES), bx, by, False))
        for _ in range(3):
            frame = rng.choice(DRESSING)
            props.append(place(found, frame, cx + rng.randint(8, cw - 8), cy + rng.randint(10, ch - 6), False))
    props.sort(key=lambda p: p["y"])
    return shadows + props


def build_ground():
    far = Image.open(os.path.join(AREAS, "empire", "ground-0.png")).convert("RGB")
    patch = far.crop((260, 220, 660, 620))
    tile = Image.new("RGB", (800, 800))
    tile.paste(patch, (0, 0))
    tile.paste(patch.transpose(Image.FLIP_LEFT_RIGHT), (400, 0))
    tile.paste(patch.transpose(Image.FLIP_TOP_BOTTOM), (0, 400))
    tile.paste(patch.transpose(Image.ROTATE_180), (400, 400))
    ground = Image.new("RGB", (MW * TILE * 2, MH * TILE * 2))
    for y in range(0, ground.height, 800):
        for x in range(0, ground.width, 800):
            ground.paste(tile, (x, y))
    # Shade: a touch darker and cooler than the open fields.
    ground = ImageEnhance.Brightness(ground).enhance(0.8)
    return ImageEnhance.Color(ground).enhance(0.92)


def main():
    home_path = os.path.join(AREAS, "homestead", "area.json")
    home = read(home_path)
    found = templates(home)
    props = build_props(found)
    blocked = []
    for x in range(MW):
        for y in (0, 1):
            blocked.append([x, y])
    meadow = [[x // TILE, y // TILE] for cx, cy, cw, ch in CLEARINGS
              for x in range(cx, cx + cw, TILE) for y in range(cy, cy + ch, TILE)]
    area = {
        "name": "thicket",
        "width": MW, "height": MH, "tile": TILE, "frames": 1,
        "spawn": SPAWN,
        "props": props,
        "npcs": [],
        "blocked": blocked,
        "indoor": False,
        "zones": [{"tag": "thicket", "x": cx, "y": cy, "w": cw, "h": ch} for cx, cy, cw, ch in CLEARINGS],
        "exits": [{"to": "homestead", **GATE, "spawn": HOME_LANDING}],
        "lights": [],
        "emitters": [],
        "ambient": {"meadow": meadow, "pond": [], "canopies": []},
        "water": None,
    }
    os.makedirs(OUT, exist_ok=True)
    write(os.path.join(OUT, "area.json"), area)
    build_ground().save(os.path.join(OUT, "ground-0.png"), optimize=True)
    for name in ("props.png", "props.json"):
        shutil.copyfile(os.path.join(AREAS, "homestead", name), os.path.join(OUT, name))

    if not any(e["to"] == "thicket" for e in home["exits"]):
        home["exits"].append(CAVE_EXIT)
        write(home_path, home)
    print("thicket:", len(props), "props,", len(area["zones"]), "clearings")


if __name__ == "__main__":
    main()
