#!/usr/bin/env python3
"""Turns the map in map_layout.py into what the game reads.

    python3 art/stackdead/map_export.py              # ground picture and lib/stackstrike/arena-map.ts
    python3 art/stackdead/map_export.py --no-ground  # just the data (the ground takes a couple of minutes)

The data file holds every wall as a convex piece or a block, the rooms as rectangles, the windows and gates, and
the props with the footprint each one blocks. The ground is the painted terrain without props, saved at half size:
the game draws it at twice the size, the way it draws its grass.
"""
import json
import math
import os
import sys

from PIL import Image, ImageChops

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import map_layout as L  # noqa: E402
from world import OUT  # noqa: E402

ROOT = os.path.abspath(os.path.join(HERE, "..", ".."))
DATA_FILE = os.path.join(ROOT, "lib", "stackstrike", "arena-map.ts")
GROUND_FILE = os.path.join(OUT, "ground.webp")

RING = 70  # how far the wall of forest reaches out from the edge of the clearing
WALL = 28  # thickness of the plant's wall
SHELL = 32  # the world's own edge wall, from content.ts
BANK = 54  # half the width of the creek's wall: a little narrower than the painted water
CLIFF = 50  # how far the face of a cliff reaches south of its top

# What each picture blocks: the share of its drawn width, and the height of the base in the picture's own pixels.
STRUCTURES = {
    "farmhouse": (0.86, 64.7), "workshop": (0.88, 60.0), "bus": (0.94, 17.3), "tractor-left": (0.91, 15.5),
    "tractor-right": (0.91, 15.5), "barn": (0.92, 58.8), "shed": (0.92, 14.0), "machine-bench": (0.85, 10.6),
    "machine-grinder": (0.87, 10.0), "machine-stove": (0.94, 13.3), "church": (0.8, 50.0), "cottage-blue": (0.88, 55.0),
    "silo": (0.6, 18.0), "windmill": (0.55, 22.0), "mine-adit": (0.9, 45.0), "guard-tower": (0.75, 14.0),
    "smokestack": (0.5, 12.0), "plant-factory": (0.95, 55.0), "well-sweep": (0.35, 10.0), "barrels": (0.8, 14.0),
    "cross-monument": (0.5, 12.0), "gravestones": (0.7, 10.0), "stone-wall": (0.95, 12.0), "cellar-hatch": (0.9, 22.0),
}
# Round things: the radius at the scale it was first placed, and that scale.
PLANTS = {"pine": (13, 1.7), "tree": (28, 1.7), "well": (22, 2.0)}


def size_of(art):
    with Image.open(os.path.join(OUT, f"{art}.png")) as img:
        return img.size


# ---------------------------------------------------------------- geometry


def dp(points, tol):
    """Douglas-Peucker: fewer points, the same line to within tol."""
    if len(points) < 3:
        return list(points)
    (x0, y0), (x1, y1) = points[0], points[-1]
    length = math.hypot(x1 - x0, y1 - y0) or 1e-9
    far, at = 0.0, 0
    for i, (x, y) in enumerate(points[1:-1], 1):
        d = abs((x1 - x0) * (y0 - y) - (x0 - x) * (y1 - y0)) / length
        if d > far:
            far, at = d, i
    if far <= tol:
        return [points[0], points[-1]]
    return dp(points[: at + 1], tol)[:-1] + dp(points[at:], tol)


def hull(points):
    """Convex hull, so a cliff and its shifted copy make one solid piece."""
    pts = sorted(set(points))
    if len(pts) < 3:
        return pts

    def half(seq):
        out = []
        for p in seq:
            while len(out) >= 2 and (out[-1][0] - out[-2][0]) * (p[1] - out[-2][1]) - (out[-1][1] - out[-2][1]) * (p[0] - out[-2][0]) <= 0:
                out.pop()
            out.append(p)
        return out

    lower, upper = half(pts), half(reversed(pts))
    return lower[:-1] + upper[:-1]


def clip(poly, axis, value, keep_below):
    """Cuts a convex piece at x or y = value, keeping the side below (smaller) or above it."""
    def keep(p):
        return p[axis] <= value if keep_below else p[axis] >= value

    out = []
    for i, a in enumerate(poly):
        b = poly[(i + 1) % len(poly)]
        if keep(a):
            out.append(a)
        if keep(a) != keep(b):
            t = (value - a[axis]) / (b[axis] - a[axis])
            out.append((a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t))
    return out


def area(poly):
    return abs(sum(p[0] * q[1] - q[0] * p[1] for p, q in zip(poly, poly[1:] + poly[:1]))) / 2


def boundary_distance(pt, poly):
    best = 1e18
    for (x0, y0), (x1, y1) in zip(poly, poly[1:] + poly[:1]):
        vx, vy = x1 - x0, y1 - y0
        t = max(0.0, min(1.0, ((pt[0] - x0) * vx + (pt[1] - y0) * vy) / (vx * vx + vy * vy or 1)))
        best = min(best, math.hypot(pt[0] - (x0 + vx * t), pt[1] - (y0 + vy * t)))
    return best


def dist_to_poly(pt, poly):
    return 0.0 if L.inside(pt, poly) else boundary_distance(pt, poly)


def ints(poly):
    return [[round(x), round(y)] for x, y in poly]


# ---------------------------------------------------------------- walls


def simplified_land(tol=16):
    """The edge of the clearing with fewer points, keeping the corners of every window gap."""
    pts = L.LAND
    keeps = {0}
    for flat_x, edge, lo, hi in L.GAP_ENDS.values():
        for v in (lo, hi):
            keeps.add(pts.index((v, edge) if flat_x else (edge, v)))
    ks = sorted(keeps)
    out = []
    for a, b in zip(ks, ks[1:] + [ks[0] + len(pts)]):
        out += dp([pts[i % len(pts)] for i in range(a, b + 1)], tol)[:-1]
    return out


def forest_wall(edge):
    """A slab of forest outside every stretch of edge, except the gaps where the windows are."""
    gaps = set()
    for flat_x, e, lo, hi in L.GAP_ENDS.values():
        gaps.add(frozenset([(lo, e) if flat_x else (e, lo), (hi, e) if flat_x else (e, hi)]))
    pieces = []
    for i, a in enumerate(edge):
        b = edge[(i + 1) % len(edge)]
        if frozenset([a, b]) in gaps:
            continue
        dx, dy = b[0] - a[0], b[1] - a[1]
        n = math.hypot(dx, dy) or 1
        nx, ny = dy / n, -dx / n
        mid = ((a[0] + b[0]) / 2 + nx * 3, (a[1] + b[1]) / 2 + ny * 3)
        if L.inside(mid, edge):
            nx, ny = -nx, -ny
        pieces.append([a, b, (b[0] + nx * RING, b[1] + ny * RING), (a[0] + nx * RING, a[1] + ny * RING)])
    return pieces


def creek_walls():
    centre = dp(L.CREEK, 4)
    pieces = []
    for p, q in zip(centre, centre[1:]):
        dx, dy = q[0] - p[0], q[1] - p[1]
        n = math.hypot(dx, dy) or 1
        ux, uy, nx, ny = dx / n, dy / n, -dy / n, dx / n
        p2 = (p[0] - ux * 6, p[1] - uy * 6)
        q2 = (q[0] + ux * 6, q[1] + uy * 6)
        quad = [(p2[0] + nx * BANK, p2[1] + ny * BANK), (q2[0] + nx * BANK, q2[1] + ny * BANK), (q2[0] - nx * BANK, q2[1] - ny * BANK), (p2[0] - nx * BANK, p2[1] - ny * BANK)]
        for piece in (clip(quad, 1, L.BRIDGE_SPAN[0], True), clip(quad, 1, L.BRIDGE_SPAN[1], False)):
            if len(piece) >= 3 and area(piece) > 4:
                pieces.append(piece)
    return pieces


def pond_wall():
    p = L.POND
    return [(p["x"] + (p["rx"] - 12) * math.cos(a * math.pi / 14), p["y"] + (p["ry"] - 12) * math.sin(a * math.pi / 14)) for a in range(28)]


def rock_walls():
    pieces = []
    for (ax, ay), (bx, by) in L.RIDGE:
        dx, dy = bx - ax, by - ay
        n = math.hypot(dx, dy)
        ux, uy, nx, ny = dx / n, dy / n, -dy / n, dx / n
        h = L.RIDGE_WIDTH / 2 + 2
        a, b = (ax - ux * 10, ay - uy * 10), (bx + ux * 10, by + uy * 10)
        quad = [(a[0] + nx * h, a[1] + ny * h), (b[0] + nx * h, b[1] + ny * h), (b[0] - nx * h, b[1] - ny * h), (a[0] - nx * h, a[1] - ny * h)]
        pieces.append(hull(quad + [(x, y + CLIFF) for x, y in quad]))
    north, south = L.QUARRY
    pieces.append(clip(hull(north + [(x, y + CLIFF) for x, y in north]), 1, L.QUARRY_CUT[0], True))
    pieces.append(clip(hull(south + [(x, y + CLIFF) for x, y in south]), 1, L.QUARRY_CUT[1], False))
    return pieces


def corn_wall():
    """The cornfield is a solid piece: the stalks are drawn standing in it, and nobody walks through them."""
    cf = L.CORNFIELD
    return [(cf["x0"] - 14, cf["y0"] - 10), (cf["x1"] + 14, cf["y0"] - 10), (cf["x1"] + 14, cf["y1"] + 4), (cf["x0"] - 14, cf["y1"] + 4)]


def compound_walls():
    c = L.COMPOUND
    x0, y0, x1, y1, g = c["x0"], c["y0"], c["x1"], c["y1"], c["gate_x"]
    h = WALL // 2
    blocks = [
        (x0 - h, y0 - h, x1 - x0 + WALL, WALL),
        (x0 - h, y0 - h, WALL, y1 - y0 + WALL),
        (x1 - h, y0 - h, WALL, y1 - y0 + WALL),
        (x0 - h, y1 - h, g - 70 - x0 + h, WALL),
        (g + 70, y1 - h, x1 + h - g - 70, WALL),
    ]
    return blocks


# ---------------------------------------------------------------- windows, doors, rooms


def windows(walls):
    out = []
    for wid, _x, _y, side, room in L.WINDOWS:
        flat_x, edge, lo, hi = L.GAP_ENDS[wid]
        if flat_x:
            rect = [lo, edge - WALL // 2, hi - lo, WALL]
            normal = [0, 1 if side == "s" else -1]
            centre = ((lo + hi) / 2, edge)
        else:
            rect = [edge - WALL // 2, lo, WALL, hi - lo]
            normal = [1 if side == "e" else -1, 0]
            centre = (edge, (lo + hi) / 2)
        tangent = (-normal[1], normal[0])
        spawn = None
        for dist in range(110, 300, 15):
            for lateral in (0, 30, -30, 60, -60):
                p = (centre[0] + normal[0] * dist + tangent[0] * lateral, centre[1] + normal[1] * dist + tangent[1] * lateral)
                in_world = 60 < p[0] < L.WIDTH - 60 and 60 < p[1] < L.HEIGHT - 60
                if in_world and not L.inside(p) and all(dist_to_poly(p, w) > 30 for w in walls):
                    spawn = (round(p[0]), round(p[1]))
                    break
            if spawn:
                break
        if spawn is None:
            raise SystemExit(f"no clear place outside window {wid} for the dead to come in")
        out.append({"id": wid, "rect": [round(v) for v in rect], "normal": normal, "room": room, "spawn": list(spawn)})
    return out


def creek_x(y):
    best = min(L.CREEK, key=lambda p: abs(p[1] - y))
    return best[0]


def doors():
    c = L.COMPOUND
    cx = creek_x(sum(L.BRIDGE_SPAN) / 2)
    rects = {
        "d1": [round(cx - L.CREEK_WIDTH // 2 - 6), L.BRIDGE_SPAN[0], L.CREEK_WIDTH + 12, L.BRIDGE_SPAN[1] - L.BRIDGE_SPAN[0]],
        "d2": [2628, L.QUARRY_CUT[0], 24, L.QUARRY_CUT[1] - L.QUARRY_CUT[0]],
        "d3": [c["gate_x"] - 70, c["y1"] - WALL // 2, 140, WALL],
    }
    return [{"id": g["id"], "rect": rects[g["id"]], "cost": g["cost"], "opens": g["opens"], "label": g["label"]} for g in L.GATES]


def rooms(cell=50):
    """The rooms, as rectangles that together cover each part of the clearing: farmyard west of the creek, the
    back field between the creek and the quarry, the pasture beyond the quarry, and the plant floor."""
    c = L.COMPOUND
    zones = {}
    cols, rows = L.WIDTH // cell, L.HEIGHT // cell
    for row in range(rows):
        for col in range(cols):
            x, y = (col + 0.5) * cell, (row + 0.5) * cell
            if c["x0"] - 20 < x < c["x1"] + 20 and c["y0"] - 20 < y < c["y1"] + 20:
                continue
            if not L.inside((x, y)):
                continue
            cx = creek_x(y)
            if x < cx - 62:
                zone = "farm"
            elif x > cx + 62:
                zone = "field" if x < 2640 else "pasture"
            else:
                continue
            zones[(row, col)] = zone
    out = {name: [] for name in ("farm", "field", "pasture")}
    open_runs = {}
    for row in range(rows + 1):
        runs = {}
        col = 0
        while col < cols:
            zone = zones.get((row, col))
            if zone is None:
                col += 1
                continue
            start = col
            while zones.get((row, col + 1)) == zone:
                col += 1
            runs[(zone, start, col)] = True
            col += 1
        for key, first in list(open_runs.items()):
            if key not in runs:
                zone, c0, c1 = key
                out[zone].append([c0 * cell, first * cell, (c1 - c0 + 1) * cell, (row - first) * cell])
                del open_runs[key]
        for key in runs:
            open_runs.setdefault(key, row)
    out["lair"] = [[c["x0"] + WALL // 2, c["y0"] + WALL // 2, c["x1"] - c["x0"] - WALL, c["y1"] - c["y0"] - WALL]]
    return [[name, *rect] for name in ("farm", "field", "pasture", "lair") for rect in out[name]]


# ---------------------------------------------------------------- props


def props():
    structures, plants, decor = [], [], []
    for art, x, y, k in L.PROPS:
        if art in STRUCTURES:
            fw, fh = STRUCTURES[art]
            w, _ = size_of(art)
            structures.append([art, x, y, k, round(fw * w * k), round(fh * k)])
        elif art in PLANTS:
            r, base = PLANTS[art]
            plants.append([art, x, y, k, round(r * k / base)])
        else:
            decor.append([art, x, y, k])
    return structures, plants, decor


def water_areas():
    """Where the water moves: a box round the creek flowing south and a box round the pond drifting east."""
    xs = [x for x, _ in L.CREEK]
    half = L.CREEK_WIDTH // 2 + 20
    p = L.POND
    return [
        [round(min(xs) - half), 0, round(max(xs) - min(xs) + half * 2), L.HEIGHT, 0, 26],
        [p["x"] - p["rx"] - 20, p["y"] - p["ry"] - 20, p["rx"] * 2 + 40, p["ry"] * 2 + 40, 7, 2],
    ]


def export(ground=True):
    edge = simplified_land()
    ring = forest_wall(edge)
    walls = ring + creek_walls() + [pond_wall(), corn_wall()] + rock_walls()
    # Nothing inside the clearing may sit under the forest wall: look at a spread of points a little way in from the edge.
    leaks = [
        (x, y)
        for x in range(100, L.WIDTH, 50)
        for y in range(100, L.HEIGHT, 50)
        if L.inside((x, y)) and boundary_distance((x, y), edge) > 25 and any(L.inside((x, y), p) for p in ring)
    ]
    structures, plants, decor = props()
    data = {
        "polys": [ints(p) for p in walls],
        "blocks": [list(b) for b in compound_walls()],
        "rooms": rooms(),
        "windows": windows(ring),
        "doors": doors(),
        "structures": structures,
        "plants": plants,
        "decor": decor,
        "dressing": [[a, x, y, k, door] for a, x, y, k, door in L.DRESSING],
        "flat": [list(f) for f in L.FLAT],
        "water": water_areas(),
    }
    import map_preview as P

    img, rock = P.build() if ground else (None, P.rock_mask())
    data["decor"] += [[name, x, y, k] for name, x, y, k in P.decor_items(rock)] + [list(w) for w in L.WATER_PROPS]
    data["fences"] = [[round(x), round(y), angle] for x, y, angle in P.fences()]
    if ground:
        # The water is cut out of the ground, so the moving water drawn under it shows through.
        holes = P.water_holes()
        img = img.convert("RGBA")
        img.putalpha(ImageChops.invert(holes))
        img.resize((L.WIDTH // 2, L.HEIGHT // 2), Image.BOX).save(GROUND_FILE, quality=90, method=6, alpha_quality=100)
        print("wrote", GROUND_FILE)
        P.write_water_tiles()
    write_ts(data)
    print(f"{len(data['polys'])} wall pieces, {len(data['rooms'])} room rectangles, {len(data['decor'])} dressing props, {len(data['fences'])} fence pieces")
    for leak in leaks[:5]:
        print("INSIDE THE FOREST WALL:", leak)


def write_ts(data):
    def rows(items):
        return "[\n" + "".join(f"  {json.dumps(item, separators=(',', ':'))},\n" for item in items) + "]"

    text = f"""// Generated by art/stackdead/map_export.py from art/stackdead/map_layout.py. Do not edit by hand.
// Change the layout there and run the script again.

export const MAP_WIDTH = {L.WIDTH};
export const MAP_HEIGHT = {L.HEIGHT};

/** Convex solid pieces (the forest wall, the creek, the pond, the rock): each is a list of [x, y] corners. */
export const MAP_POLYS: number[][][] = {rows(data["polys"])};

/** The plant's wall: x, y, width, height. */
export const MAP_BLOCKS: number[][] = {rows(data["blocks"])};

/** Each room is one or more rectangles: id, x, y, width, height. */
export const MAP_ROOMS: [string, number, number, number, number][] = {rows(data["rooms"])};

export const MAP_WINDOWS: {{ id: string; rect: number[]; normal: number[]; room: string; spawn: number[] }}[] = {rows(data["windows"])};

export const MAP_DOORS: {{ id: string; rect: number[]; cost: number; opens: string; label: string }}[] = {rows(data["doors"])};

/** Buildings and vehicles: art, x, y, scale, then the width and depth of the footprint that blocks. */
export const MAP_STRUCTURES: [string, number, number, number, number, number][] = {rows(data["structures"])};

/** Trees: art, x, y, scale, then the radius that blocks. */
export const MAP_PLANTS: [string, number, number, number, number][] = {rows(data["plants"])};

/** Dressing that blocks nothing: art, x, y, scale. */
export const MAP_DECOR: [string, number, number, number][] = {rows(data["decor"])};

/** Dressing that goes when its gate opens: art, x, y, scale, gate. */
export const MAP_DRESSING: [string, number, number, number, string][] = {rows(data["dressing"])};

/** Water that moves, drawn under the ground: x, y, width, height, then how far it slides each second. */
export const MAP_WATER: [number, number, number, number, number, number][] = {rows(data["water"])};

/** Things lying on the ground that are walked over: art, x, y, scale, the gate that takes them away, the gate that brings them. */
export const MAP_FLAT: [string, number, number, number, string, string][] = {rows(data["flat"])};

/** Fence pieces: x, y, and the angle of the run there in degrees (0 is level, 90 is straight up and down). */
export const MAP_FENCES: [number, number, number][] = {rows(data["fences"])};
"""
    with open(DATA_FILE, "w") as f:
        f.write(text)
    print("wrote", DATA_FILE)


if __name__ == "__main__":
    export("--no-ground" not in sys.argv)
