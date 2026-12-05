#!/usr/bin/env python3
"""The new StackDead map as data: ground shapes, terrain, props, fences and the places that matter.

    python3 art/stackdead/map_layout.py     # writes art/stackdead/map_layout.json

Everything is in world units on a 4400 x 2500 map (the old one was 3300 x 1450). This file is the one place to
move a tree or reshape the creek. map_preview.py draws it with the real art, and map_export.py turns the same data
into the game's walls, rooms, windows and ground.
"""
import json
import math
import os

HERE = os.path.dirname(os.path.abspath(__file__))
WIDTH, HEIGHT = 4400, 2500


def bezier(p0, p1, p2, p3, steps=40):
    pts = []
    for i in range(steps + 1):
        t = i / steps
        a, b, c, d = (1 - t) ** 3, 3 * (1 - t) ** 2 * t, 3 * (1 - t) * t ** 2, t ** 3
        pts.append((a * p0[0] + b * p1[0] + c * p2[0] + d * p3[0], a * p0[1] + b * p1[1] + c * p2[1] + d * p3[1]))
    return pts


def path(start, *curves, steps=40):
    """Points along a chain of cubic curves: path((x, y), (c1, c2, end), (c1, c2, end), ...)."""
    pts = [start]
    cur = start
    for c1, c2, end in curves:
        pts += bezier(cur, c1, c2, end, steps)[1:]
        cur = end
    return pts


def wobble(pt):
    """Pushes a point a little way along a smooth, uneven field. The edge of the clearing, its fences and its
    windows all go through this, so the outline breaks up into coves and points and they stay lined up."""
    x, y = pt
    dx = 62 * math.sin(x / 170 + y / 290) + 38 * math.sin(y / 120 + 1.3) + 24 * math.sin(x / 63 + y / 97)
    dy = 58 * math.sin(y / 210 - x / 270) + 36 * math.sin(x / 115 + 0.7) + 22 * math.sin(y / 59 - x / 101)
    return (round(x + dx), round(y + dy))


def densify(pts, step=40):
    """Adds points along straight stretches so a wobble can bend them."""
    out = [pts[0]]
    for (x0, y0), (x1, y1) in zip(pts, pts[1:]):
        n = max(1, int(math.hypot(x1 - x0, y1 - y0) / step))
        out += [(x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n) for i in range(1, n + 1)]
    return out


# The ground: an irregular clearing in the forest.
LAND = path(
    (310, 380),
    ((640, 250), (1100, 220), (1500, 290)),
    ((2000, 200), (2600, 250), (3000, 330)),
    ((3400, 190), (4050, 270), (4150, 640)),
    ((4170, 1000), (4120, 1500), (3920, 1900)),
    ((3720, 2200), (3200, 2230), (2800, 2200)),
    ((2300, 2270), (1800, 2250), (1300, 2230)),
    ((800, 2290), (400, 2200), (310, 1800)),
    ((210, 1300), (260, 800), (310, 380)),
    steps=80,
)
LAND = [wobble(p) for p in LAND]


def inside(pt, poly=None):
    """True when a point is on the clearing (ray cast)."""
    poly = poly or LAND
    x, y = pt
    hit = False
    for (x0, y0), (x1, y1) in zip(poly, poly[1:] + poly[:1]):
        if (y0 > y) != (y1 > y) and x < x0 + (y - y0) / (y1 - y0) * (x1 - x0):
            hit = not hit
    return hit


def nearest_edge(pt):
    """The closest point on the clearing's edge, and the direction that points out of the clearing there."""
    best = (1e18, pt, (0.0, -1.0))
    for (x0, y0), (x1, y1) in zip(LAND, LAND[1:] + LAND[:1]):
        vx, vy = x1 - x0, y1 - y0
        t = max(0.0, min(1.0, ((pt[0] - x0) * vx + (pt[1] - y0) * vy) / (vx * vx + vy * vy or 1)))
        qx, qy = x0 + vx * t, y0 + vy * t
        d = math.hypot(pt[0] - qx, pt[1] - qy)
        if d < best[0]:
            n = math.hypot(vx, vy) or 1
            best = (d, (qx, qy), (vy / n, -vx / n))
    return best[1], best[2]


def on_edge(pt, inset):
    """Moves a point onto the clearing's edge, then `inset` units inside it."""
    q, (nx, ny) = nearest_edge(pt)
    a, b = (q[0] - nx * inset, q[1] - ny * inset), (q[0] + nx * inset, q[1] + ny * inset)
    return (round(a[0]), round(a[1])) if inside(a) else (round(b[0]), round(b[1]))

# The creek runs north to south between the farmyard and the back field.
CREEK = path((1330, 100), ((1250, 500), (1450, 800), (1300, 1150)), ((1180, 1450), (1400, 1800), (1300, 2350)))
CREEK_WIDTH = 120

POND = {"x": 3180, "y": 1620, "rx": 270, "ry": 180}

# Rock: the ridge across the back field (three pieces, two passes between them) and the two walls of the quarry cut.
RIDGE = [((1640, 640), (1930, 930)), ((2070, 1070), (2260, 1260)), ((2380, 1380), (2480, 1480))]
RIDGE_WIDTH = 120
# The quarry cliff runs the whole height of the clearing, so the only way through is the cut.
QUARRY = [
    [(2540, 0), (2700, 0), (2720, 1200), (2540, 1200)],
    [(2540, 1380), (2720, 1380), (2740, 2400), (2540, 2400)],
]
QUARRY_CUT = (1200, 1380)
# The creek is crossed at the bridge: the water walls stop between these two heights.
BRIDGE_SPAN = (1140, 1230)

# The plant on its hill: a walled compound with a tower on each corner, and a switchback up to the gate.
COMPOUND = {"x0": 3395, "y0": 365, "x1": 3905, "y1": 875, "gate_x": 3570}
RAMP = path((3330, 1215), ((3450, 1220), (3620, 1180), (3570, 1130)), ((3520, 1080), (3380, 1100), (3340, 1050)), ((3300, 1000), (3470, 1020), (3580, 985)))
RAMP_WIDTH = 60

# Worn dirt where the dead walk: the main route.
TRAILS = [
    path((640, 1760), ((760, 1500), (900, 1300), (1000, 1200)), ((1150, 1190), (1230, 1180), (1300, 1180))),
    path((1380, 1180), ((1500, 1250), (1600, 1450), (1750, 1450)), ((1900, 1450), (2150, 1450), (2400, 1380)), ((2500, 1330), (2560, 1290), (2640, 1280))),
    path((2760, 1280), ((2900, 1280), (3050, 1300), (3200, 1210)), ((3300, 1170), (3330, 1150), (3350, 1110))),
]
TRAIL_WIDTH = 80

# Gates (the three doors), the creek bridge, the quarry rockfall and the plant gate.
GATES = [
    {"id": "d1", "cost": 1000, "at": (1300, 1180), "opens": "field", "label": "Mend the creek bridge"},
    {"id": "d2", "cost": 1750, "at": (2640, 1280), "opens": "pasture", "label": "Clear the quarry cut"},
    {"id": "d3", "cost": 0, "at": (3570, 875), "opens": "lair", "label": "Open the plant gate"},
]

# Zombie windows: (x, y, wall side the crowd stands against, room).
WINDOWS = [
    ("w1", 725, 218, "n", "farm"), ("w2", 251, 1325, "w", "farm"), ("w3", 725, 2298, "s", "farm"),
    ("w4", 1905, 163, "n", "field"), ("w6", 1805, 2303, "s", "field"),
    ("w7", 3085, 268, "n", "pasture"), ("w8", 2905, 2248, "s", "pasture"), ("w9", 3345, 2263, "s", "pasture"),
    ("w5", 4053, 725, "e", "pasture"),
]


GAP = 140
GAP_ENDS = {}


def _flatten(wid, x, y):
    """Straightens the edge for a stretch round a window so the gap in the wall is a clean, flat opening.
    Returns which way the edge faces there (n, s, e or w)."""
    global LAND
    (qx, qy), (nx, ny) = nearest_edge((x, y))
    qx, qy = round(qx), round(qy)
    flat_x = abs(ny) >= abs(nx)  # the edge runs across the map when it faces up or down
    along, across = (0, 1) if flat_x else (1, 0)
    pts = []
    for p in LAND:
        p = list(p)
        if abs(p[along] - (qx, qy)[along]) <= 115 and abs(p[across] - (qx, qy)[across]) <= 170:
            p[across] = (qx, qy)[across]
        pts.append(tuple(p))
    out = [pts[0]]
    for a, b in zip(pts, pts[1:] + pts[:1]):
        for off in (-GAP // 2, GAP // 2):
            t = (qx, qy)[along] + off
            lo, hi = sorted((a[along], b[along]))
            if a[across] == b[across] == (qx, qy)[across] and lo < t < hi:
                cut = [0, 0]
                cut[along], cut[across] = t, (qx, qy)[across]
                out.append(tuple(cut))
        out.append(b)
    LAND = out[:-1] if out[-1] == out[0] else out
    GAP_ENDS[wid] = (flat_x, (qx, qy)[across], (qx, qy)[along] - GAP // 2, (qx, qy)[along] + GAP // 2)
    return ("s" if ny > 0 else "n") if flat_x else ("e" if nx > 0 else "w")


def _window(wid, x, y, room):
    """A window sits just inside the edge, and the crowd stands on whichever side is outward there."""
    side = _flatten(wid, x, y)
    return (wid, *on_edge((x, y), 2), side, room)


WINDOWS = [_window(wid, x, y, room) for wid, x, y, _side, room in WINDOWS]

# Fence runs (broken at the windows), as polylines.
FENCES = [
    path((330, 330), ((500, 230), (800, 200), (1100, 215))),
    path((1500, 230), ((1800, 170), (2200, 190), (2500, 240))),
    path((2800, 270), ((3000, 300), (3200, 300), (3400, 330))),
    [(260, 1000), (275, 1600)],
    path((400, 2200), ((700, 2300), (1000, 2290), (1250, 2270))),
    path((1400, 2290), ((1800, 2300), (2100, 2300), (2400, 2260))),
    path((2800, 2250), ((3100, 2290), (3400, 2260), (3700, 2150))),
    path((4030, 560), ((4090, 800), (4080, 1100), (4050, 1300))),
]


def _along_edge(run):
    """Points on the edge, smoothed so a fence runs in an easy line and not the stairs of the wobble. A point that the smoothing
    pulls well inside the clearing goes back onto the edge, so the fence never stands where the player can walk round it."""
    pts = [on_edge(p, 8) for p in densify(run, 30)]
    out = []
    for i, (x, y) in enumerate(pts):
        near = pts[max(0, i - 3): i + 4]
        sx, sy = sum(p[0] for p in near) / len(near), sum(p[1] for p in near) / len(near)
        keep = not inside((sx, sy)) or nearest_edge((sx, sy))[0] and math.hypot(sx - nearest_edge((sx, sy))[0][0], sy - nearest_edge((sx, sy))[0][1]) < 14
        out.append((round(sx), round(sy)) if keep else (x, y))
    return out


FENCES = [_along_edge(run) for run in FENCES]

# Props: (art, x, y of the base, scale). Art names are files in public/stackstrike/art/world/.
B = 1.7
PROPS = [
    # The farmyard.
    ("farmhouse", 600, 1540, B), ("workshop", 440, 1950, 1.5), ("bus", 950, 2030, 2.2), ("well", 480, 1262, 2),
    ("silo", 850, 1420, 1.4), ("shed", 925, 1535, 2.0), ("cellar-hatch", 385, 1325, 1.0),
    # The orchard, with a cider house, the old tractor and a graveyard.
    ("cottage-blue", 690, 650, 0.9), ("tractor-left", 460, 640, 2.2),
    ("tree", 360, 550, 1.2), ("tree", 470, 500, 1.2), ("tree", 600, 530, 1.2), ("tree", 760, 490, 1.2), ("tree", 900, 530, 1.2), ("tree", 1030, 590, 1.2),
    ("tree", 400, 710, 1.2), ("tree", 560, 730, 1.2), ("tree", 840, 680, 1.2), ("tree", 1000, 750, 1.2), ("tree", 1100, 870, 1.2),
    ("gravestones", 990, 400, 1.4), ("gravestones", 1060, 440, 1.4), ("gravestones", 1020, 345, 1.4), ("cross-monument", 1090, 395, 0.9),
    # The back field: barn and its machines, shed and generator, the windmill overlook and the cornfield.
    ("barn", 1985, 1810, B), ("shed", 2250, 530, 2.0), ("machine-stove", 2350, 400, 1.7),
    ("windmill", 2330, 1075, 1.9), ("mine-adit", 2400, 1605, 1.5),
    ("tractor-right", 2250, 2050, 2.2), ("scarecrow", 2345, 1770, 1.6),
    # The pasture: press house, church and graves, the pond with its boat and reeds.
    ("workshop", 3050, 1120, 1.5), ("church", 2960, 665, 1.0), ("tractor-left", 3360, 2050, 2.2), ("tractor-right", 2960, 2110, 2.2),
    ("gravestones", 3090, 600, 1.4), ("gravestones", 3150, 565, 1.4), ("gravestones", 3120, 625, 1.4),
    ("well-sweep", 2950, 1545, 1.3),
    # The plant: factory, shed, stack, towers and the gate.
    ("plant-factory", 3560, 560, 1.25), ("shed", 3800, 440, 2.4), ("smokestack", 3850, 720, 1.3), ("barrels", 3450, 820, 1.6), ("barrels", 3490, 835, 1.6), ("barrels", 3830, 830, 1.6), ("barrels", 3470, 450, 1.6),
    ("guard-tower", 3395, 395, 1.4), ("guard-tower", 3905, 395, 1.4), ("guard-tower", 3395, 905, 1.4), ("guard-tower", 3905, 905, 1.4),
    # The machines the player buys from, with the stove that is the generator above.
    ("machine-bench", 700, 2085, 1.7), ("machine-grinder", 760, 1650, 1.8), ("machine-grinder", 1835, 1830, 1.8), ("machine-bench", 2150, 1830, 2.2),
    ("machine-bench", 2850, 870, 1.7),
]

# Things that lie on the ground and are walked over, so they are drawn under the player: art, x, y of the base, scale,
# the gate that takes them away, and the gate that brings them. The creek bridge is the one at the first gate.
FLAT = [
    ("bridge-broken", 1300, 1245, 1.6, "d1", ""),
    ("bridge", 1300, 1245, 1.6, "", "d1"),
]

# Reeds and the boat sit in the water of the pond, where nobody can walk: art, x, y of the base, scale.
WATER_PROPS = [
    ("culvert", 1311, 268, 1.0), ("culvert", 1321, 2214, 1.0),
    ("rowboat", 3250, 1650, 1.5),
    ("cattails", 3000, 1600, 1.3), ("cattails", 3060, 1730, 1.3), ("cattails", 3350, 1745, 1.3), ("cattails", 3400, 1540, 1.3),
]

# Dressing that goes away when its gate opens: art, x, y of the base, scale, and the gate it belongs to.
DRESSING = [
    ("rockfall", 2632, 1392, 1.0, "d2"),
    ("plant-gate", 3570, 905, 1.7, "d3"),
]

# Corn: a grid of stalks in the cornfield, drawn from the corn sprite.
CORNFIELD = {"x0": 2240, "y0": 1690, "x1": 2470, "y1": 1930, "dx": 30, "dy": 24}

# Things the player uses, for the game later: fuses, the generator, the bus and the Foreman.
SPOTS = {
    "start": (620, 1790),
    "fuses": [("fuse-1", 480, 2085, "farm"), ("fuse-2", 1900, 2142, "field"), ("fuse-3", 3000, 402, "pasture")],
    "generator": (2350, 400, "field"),
    "exit": (950, 2040, "farm"),
    "boss": (3660, 700, "lair"),
}


def check():
    """Names anything the player needs that ended up off the clearing. An empty list means the layout is sound."""
    bad = []
    for name, x, y, *_ in PROPS:
        if not inside((x, y)):
            bad.append(f"prop {name} at {x},{y}")
    for wid, x, y, *_ in WINDOWS:
        if not inside((x, y)):
            bad.append(f"window {wid} at {x},{y}")
    for fid, x, y, _ in SPOTS["fuses"]:
        if not inside((x, y)):
            bad.append(f"fuse {fid} at {x},{y}")
    for g in GATES:
        if not inside(g["at"]):
            bad.append(f"gate {g['id']}")
    for key in ("start", "generator", "exit", "boss"):
        if not inside(SPOTS[key][:2]):
            bad.append(f"spot {key}")
    return bad


def export():
    data = {
        "width": WIDTH, "height": HEIGHT, "land": LAND, "creek": CREEK, "creek_width": CREEK_WIDTH, "pond": POND,
        "ridge": RIDGE, "ridge_width": RIDGE_WIDTH, "quarry": QUARRY, "compound": COMPOUND, "ramp": RAMP,
        "trails": TRAILS, "gates": GATES, "windows": WINDOWS, "fences": FENCES, "props": PROPS, "flat": FLAT, "water_props": WATER_PROPS,
        "cornfield": CORNFIELD, "spots": SPOTS, "dressing": DRESSING,
    }
    with open(os.path.join(HERE, "map_layout.json"), "w") as f:
        json.dump(data, f)
    return data


if __name__ == "__main__":
    export()
    print("map_layout.json written")
    for problem in check():
        print("OFF THE CLEARING:", problem)
