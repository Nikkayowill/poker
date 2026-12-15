#!/usr/bin/env python3
"""The Deep Woods: the hunting map behind the cave in the Homestead's northeast hill.

40x30 tiles. Built from art that is already checked in, so it runs without the generated sheets:
the Homestead's props sheet (trees, bushes, stumps, mushrooms) and a patch of grass cut from the
Far Field's ground, darkened a little for the shade. The trees are placed with a fixed seed, which
keeps the map the same on every run.

Run from the repo root:  python3 art/stackacres-td/areas/rig/thicket_compose.py
Writes public/stackacres-td/areas/thicket/ and adds the cave exit, and the trail signpost beside it, to the
Homestead's area.json (a rebuild of the Homestead drops both, so run this after it).
The floor dressing (ferns, fallen logs, leaf litter, moss and the dappled ground) is drawn in
thicket_dressing.py and appended to the thicket's copy of the props sheet.
"""
import json
import os
import random
import shutil

from PIL import Image, ImageEnhance

import thicket_dressing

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

# The trail signpost beside the cave: the Town Board's own wooden post, board pointing east at the cave. Its words
# come from the tag (lib/stackacres-td/landmark-names.ts), shown on a tap or a hover. One tile blocked, its foot.
TRAIL_SIGN = {"frame": "p17_0", "frames": ["p17_0"], "x": 922, "y": 186, "ax": 10, "ay": 22, "w": 20, "h": 24,
              "scale": 1, "blocks": [[57, 11]], "tag": "trail"}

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


def floor_props(dims, props):
    """Ferns, fallen logs, leaf litter and moss. Its own random stream, so the trees stay where they were."""
    rng = random.Random(2214)
    feet = [(p["x"], p["y"]) for p in props if p["blocks"] and p["frame"] in TREES]
    obstacles = [(p["x"], p["y"]) for p in props if p["blocks"]]
    decals, upright = [], []

    def make(name, x, y, blocks=None, passable=False, flat=False):
        d = dims[name]
        prop = {"frame": f"{name}_0", "frames": [f"{name}_0"], "ax": d["ax"], "ay": d["ay"],
                "w": d["w"], "h": d["h"], "scale": 0.5, "x": int(x), "y": int(y), "blocks": blocks or []}
        if passable:
            prop["passable"] = True
        if flat:
            prop["flat"] = True
        return prop

    def inside(x, y):
        return 24 <= x <= MW * TILE - 24 and 50 <= y <= MH * TILE - 20

    # Leaf litter and moss round the foot of the trees.
    for _ in range(46):
        fx, fy = rng.choice(feet)
        x, y = fx + rng.randint(-16, 16), fy + rng.randint(-10, 6)
        if inside(x, y):
            decals.append(make(f"tt{rng.randint(0, 1)}", x, y - 7))
    for _ in range(16):
        fx, fy = rng.choice(feet)
        x, y = fx + rng.randint(-20, 20), fy + rng.randint(-8, 4)
        if inside(x, y):
            decals.append(make(f"tm{rng.randint(0, 1)}", x, y - 6))

    # Fallen logs, only where they will not shut a lane or sit on a tree.
    logs = []
    for _ in range(400):
        if len(logs) >= 6:
            break
        x, y = rng.randint(70, MW * TILE - 70), rng.randint(110, MH * TILE - 70)
        kind = len(logs) % 2
        half = dims[f"tl{kind}"]["w"] // 4
        if not in_clear(x - half, y, 22) or not in_clear(x + half, y, 22) or not in_clear(x, y, 22):
            continue
        if any(abs(x - ox) < half + 22 and abs(y - oy) < 20 for ox, oy in obstacles + logs):
            continue
        if any(abs(x - lx) < 130 and abs(y - ly) < 90 for lx, ly in logs):
            continue
        logs.append((x, y))
        cells = [[tx, y // TILE] for tx in range((x - half) // TILE, (x + half) // TILE + 1)]
        upright.append(make(f"tl{kind}", x, y, cells))
        decals.append(make(f"tm{rng.randint(0, 1)}", x + rng.randint(-6, 6), y - 5))
        for side in (-1, 1):
            upright.append(make(f"tf{rng.randint(0, 2)}", x + side * (half + 6), y + rng.randint(-2, 2), passable=True))

    # Ferns: in drifts at the foot of the trees and along the edge of each clearing.
    for _ in range(90):
        fx, fy = rng.choice(feet)
        x, y = fx + rng.randint(-22, 22), fy + rng.randint(-4, 12)
        if inside(x, y) and not any(abs(x - ox) < 9 and abs(y - oy) < 6 for ox, oy in obstacles):
            upright.append(make(f"tf{rng.randint(0, 2)}", x, y, passable=True))
    for cx, cy, cw, ch in CLEARINGS:
        for i in range(9):
            x = cx + int(cw * (i + 0.5) / 9) + rng.randint(-5, 5)
            y = (cy + ch + 14 if i % 2 else cy - 8) + rng.randint(-2, 2)
            upright.append(make(f"tf{rng.randint(0, 2)}", x, y, passable=True))

    # The clearings themselves: a patch of trodden earth in each, and prints leading in from the south, where
    # the player comes from. Its own random stream, so nothing above moves. Flat, so the farmer walks over it.
    wild = random.Random(1215)
    # Mostly deer, with a boar's print in one clearing and a rabbit's in another.
    odd_one = ["th0", "tb0", "tp0"]
    for i, (cx, cy, cw, ch) in enumerate(CLEARINGS):
        mx, my = cx + cw // 2, cy + ch // 2
        decals.append(make(f"tw{i}", mx, my, flat=True))
        steps = 5
        for k in range(steps):
            y = cy + ch - 8 - k * ((ch - 16) // (steps - 1))
            x = mx + (-5 if k % 2 else 5) + wild.randint(-3, 3)
            decals.append(make(odd_one[i] if k % 3 == 2 else "th0", x, y, flat=True))
    return decals, upright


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
    ground = ImageEnhance.Color(ground).enhance(0.92)
    return thicket_dressing.dappled(ground)


def main():
    home_path = os.path.join(AREAS, "homestead", "area.json")
    home = read(home_path)
    found = templates(home)
    props = build_props(found)
    os.makedirs(OUT, exist_ok=True)
    for name in ("props.png", "props.json"):
        shutil.copyfile(os.path.join(AREAS, "homestead", name), os.path.join(OUT, name))
    dims = thicket_dressing.add_frames(os.path.join(OUT, "props.png"), os.path.join(OUT, "props.json"))
    decals, upright = floor_props(dims, props)
    shadows = [p for p in props if p["frame"].startswith("t")]
    rest = sorted([p for p in props if not p["frame"].startswith("t")] + upright, key=lambda p: p["y"])
    props = shadows + decals + rest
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
    write(os.path.join(OUT, "area.json"), area)
    build_ground().save(os.path.join(OUT, "ground-0.png"), optimize=True)

    changed = False
    if not any(e["to"] == "thicket" for e in home["exits"]):
        home["exits"].append(CAVE_EXIT)
        changed = True
    if not any(p.get("tag") == "trail" for p in home["props"]):
        home["props"].append(TRAIL_SIGN)
        changed = True
    if changed:
        write(home_path, home)
    print("thicket:", len(props), "props,", len(area["zones"]), "clearings")


if __name__ == "__main__":
    main()
