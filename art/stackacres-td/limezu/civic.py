"""Widen the City to the east and set the civic block along the road in from the Country Road.

    python3 -I art/stackacres-td/limezu/civic.py <packs dir> <repo root>

Starts from the City as it was before this work (BASE), so it can be re-run: the old map keeps every
coordinate, 38 tiles are added on its east side, and the road to the east gate carries on through them. On the
north side of that road stand the Gym, the Police Station and the Fire Station, each facing the street; the Post
Office further west gets its door. South of the road is open ground, with a plot kept clear for a future station
or boat landing (zone "transit-slot"). The Gym and the Post Office are rooms (interiors.py); the Fire and
Police Stations are outside only.

Run order after this one: interiors.py (gym, postoffice), roadside.py (its City gate follows this one),
streets.py (after other City edits), anims.py, overview.py."""
import hashlib, json, os, random, subprocess, sys
import numpy as np
from PIL import Image
import io

BASE_DIR, REPO = sys.argv[1], sys.argv[2]
BASE = "a5afb4c7"                              # the City before the civic block: origin/main when this branch started
ME = f"{BASE_DIR}/mext/Modern_Exteriors_16x16/ME_Theme_Sorter_16x16"
SF = f"{BASE_DIR}/mfarm/16x16/Single_Files_16x16"
OUT = f"{REPO}/public/stackacres-td/areas/city"
T = 16
OLD_W, W, H = 68, 106, 64
G = 2                                           # the ground picture is drawn at 2 px to a map pixel
rng = random.Random(41)


def old(path):
    return subprocess.run(["git", "-C", REPO, "show", f"{BASE}:public/stackacres-td/areas/city/{path}"], capture_output=True, check=True).stdout


def px(p):
    return Image.open(p).convert("RGBA")


def module(n):
    return px(f"{ME}/5_Floor_Modular_Building_Singles_16x16/ME_Singles_Floor_Modular_Building_16x16_{n}.png")


def stack(*parts):
    """floor modules from the roof down, each sitting on the next: one shopfront (as city.py does)"""
    parts = [p.crop(p.getbbox()) for p in parts]
    def overhang(p):
        a = np.asarray(p)[..., 3] > 0
        return next((y for y in range(p.height) if a[y].mean() > .9), 0)
    w = max(p.width for p in parts)
    tops = [0]
    for prev, p in zip(parts, parts[1:]): tops.append(tops[-1] + prev.height - overhang(p))
    out = Image.new("RGBA", (w, tops[-1] + parts[-1].height), (0, 0, 0, 0))
    for p, y in zip(parts, tops): out.alpha_composite(p, ((w - p.width) // 2, y))
    return out


area = json.loads(old("area.json"))
atlas_json = json.loads(old("props.json"))
sheet = Image.open(io.BytesIO(old("props.png"))).convert("RGBA")
ground = Image.open(io.BytesIO(old("ground-0.png"))).convert("RGBA")
water = Image.open(io.BytesIO(old("water.png"))).convert("RGBA")
assert area["width"] == OLD_W and ground.size == (OLD_W * T * G, 64 * T * G)

# ================================================================== the ground
big = Image.new("RGBA", (W * T * G, H * T * G))
big.paste(ground, (0, 0))
TG = T * G


def tile(g, tx, ty):
    return g.crop((tx * TG, ty * TG, tx * TG + TG, ty * TG + TG))


# plain lawn tiles from the old east strip, to lay across the new ground
lawn = []
for ty in list(range(3, 21)) + list(range(28, 48)):
    for tx in (66, 67):
        t = tile(ground, tx, ty)
        if len({c for _, c in t.getcolors(4096)}) <= 5 and t.getpixel((TG // 2, TG // 2))[:3] in ((71, 151, 87), (83, 166, 93)):
            lawn.append(t)
assert len(lawn) > 8, len(lawn)
for ty in range(0, H):
    for tx in range(OLD_W, W):
        if ty * TG < 1600: big.alpha_composite(rng.choice(lawn), (tx * TG, ty * TG))
# the harbour carries on east: the last column of the old ground, copied across, so the bank and the water run on
last = ground.crop((OLD_W * TG - 1, 1600, OLD_W * TG, H * TG))
for tx in range(OLD_W * TG, W * TG): big.paste(last, (tx, 1600))

# the road: the old street's cross-section (asphalt, kerb and the south pavement), carried on to the new east gate
ROAD0, ROAD1, ROAD_END = 23, 26, 100             # rows 23-26, to column ROAD_END
slab = tile(ground, 64, ROAD0).copy()
cross = Image.new("RGBA", (TG, (ROAD1 - ROAD0 + 1) * TG))
for i in range(ROAD0, ROAD1 + 1): cross.paste(tile(ground, 64, i), (0, (i - ROAD0) * TG))
for tx in range(65, ROAD_END + 1):
    for i in range(ROAD1 - ROAD0 + 1): big.paste(cross.crop((0, i * TG, TG, (i + 1) * TG)), (tx * TG, (ROAD0 + i) * TG))

# paving for the doorsteps and the fire station's apron: a plain tile from the plaza
paving = None
for ty in range(28, 46):
    for tx in range(20, 50):
        t = tile(ground, tx, ty)
        cols = t.getcolors(4096)
        if len(cols) <= 3 and min(c[:3] for _, c in cols)[0] > 190:
            paving = t; break
    if paving: break
assert paving is not None
def pave(tx0, ty0, tx1, ty1):
    for ty in range(ty0, ty1 + 1):
        for tx in range(tx0, tx1 + 1): big.paste(paving, (tx * TG, ty * TG))

# ================================================================== the new props
frames, uniq = {}, []
def frame_of(im):
    key = hashlib.md5(im.size[0].to_bytes(2, "big") + im.tobytes()).hexdigest()
    if key not in frames: frames[key] = f"n{len(frames)}_0"; uniq.append((frames[key], im))
    return frames[key]

props = []
def building_blocks(lx, base, w, h):
    depth = max(12, h - 12)
    return [[tx, ty] for ty in range((base - depth) // T, (base - 1) // T + 1) for tx in range((lx + 3) // T, (lx + w - 4) // T + 1)]
def place(im, lx, base, tag=None, blocks=None, building=False):
    w, h = im.size
    p = {"frame": frame_of(im), "x": lx + w // 2, "y": base, "ax": w // 2, "ay": h, "w": w, "h": h, "scale": 1,
         "blocks": building_blocks(lx, base, w, h) if blocks is None else blocks}
    p["frames"] = [p["frame"]]
    if tag: p["tag"] = tag
    props.append(p)
    return p
def lamp_at(cx, base):
    lamp = px(f"{ME}/3_City_Props_Singles_16x16/ME_Singles_City_Props_16x16_Street_Lamp_2.png")
    lamp = lamp.crop(lamp.getbbox())
    p = place(lamp, cx - lamp.width // 2, base, blocks=[[cx // T, (base - 1) // T]])
    area["lights"].append({"kind": "lamp", "x": cx, "y": base - lamp.height + 6})

ROW = 22 * T                                       # the row the north-side buildings' doorsteps are on
# ---- Gym: a storefront of the Floor Modular set, framed by a roof module
gym = stack(module("Roof_6"), module("Ground_Floor_Gym_5"))
GYM_LX = 69 * T
place(gym, GYM_LX, ROW, tag="gym", building=True)
GYM_DOOR = GYM_LX + 88                              # the glass door's middle
# ---- Police Station (the small one) next to it
police = px(f"{ME}/15_Police_Station_Singles_16x16/ME_Singles_Police_Station_16x16_Police_Station_Small_1.png")
POL_LX = 77 * T
place(police, POL_LX, ROW, tag="policestation", building=True)
POL_DOOR = POL_LX + 56
# ---- Fire Station: the station with one engine nosed out of its left bay
FP = f"{ME}/18_Fire_Station_Singles_16x16/ME_Singles_Fire_Station_16x16_"
fire = px(FP + "Building.png")
fire.alpha_composite(px(FP + "Fire_Truck_Hood_Building_Right.png"), (96, 144))     # the piece's own fit: its bay
FIRE_LX = 85 * T
fire_base = ROW
FIRE_BODY = fire_base - 48                          # the sprite's last 48 px are only its steps: the bays end there
fire_blocks = [[tx, ty] for ty in range((FIRE_BODY - 192 + 12) // T, (FIRE_BODY - 1) // T + 1) for tx in range((FIRE_LX + 3) // T, (FIRE_LX + 252) // T + 1)]
fire_blocks += [[tx, ty] for ty in range(FIRE_BODY // T, FIRE_BODY // T + 2) for tx in range((FIRE_LX + 96) // T, (FIRE_LX + 160) // T)]   # the engine's nose
place(fire, FIRE_LX, fire_base, tag="firestation", blocks=fire_blocks, building=True)

# ---- ground: doorsteps and the apron
pave(GYM_DOOR // T - 1, 22, GYM_DOOR // T, 22)
pave(POL_DOOR // T - 1, 22, POL_DOOR // T, 22)
pave(FIRE_LX // T + 6, FIRE_BODY // T, FIRE_LX // T + 15, 22)
pave(FIRE_LX // T + 1, 22, FIRE_LX // T + 3, 22)             # the tower door's steps meet the street

# ---- the street furniture: lamps either side of the road, benches, bins
for cx in (68 * T + 8, 76 * T + 8, 84 * T + 8, 103 * T - 8):
    lamp_at(cx, 22 * T + 6)
bench = px(f"{ME}/3_City_Props_Singles_16x16/ME_Singles_City_Props_16x16_Bench_1.png"); bench = bench.crop(bench.getbbox())
for cx in (72 * T, 90 * T): place(bench, cx - bench.width // 2, 27 * T + 8, blocks=[])     # on the south pavement's far side
hydrant = px(FP + "Fire_Hydrant.png"); hydrant = hydrant.crop(hydrant.getbbox())
place(hydrant, 84 * T - hydrant.width // 2 - 8, 22 * T + 12, blocks=[[83, 22]])

# ---- trees: the old City's own, set in bands round the new ground
templates = [p for p in area["props"] if p.get("sway") and p["w"] >= 64 and p["h"] >= 64 and p["x"] > 1000]
assert templates
def clear_rect(tx0, ty0, tx1, ty1):
    return (tx0 * T, ty0 * T, tx1 * T, ty1 * T)
KEEP = [clear_rect(OLD_W - 1, 20, W, 29),                       # the street, the doorsteps and what stands on them
        clear_rect(OLD_W, 6, W - 4, 22),                         # the lots
        clear_rect(84, 27, 100, 53),                             # the open lot south of the street
        clear_rect(OLD_W - 2, 27, 83, 53)]
KEEP_TREE_BAND = [clear_rect(OLD_W - 1, 6, W, 22)]
def kept_clear(x, y):
    return any(b[0] <= x < b[2] and b[1] <= y < b[3] for b in KEEP)
SLOT = (86, 40, 100, 50)                                         # the reserved plot, in tiles
placed = []
def plant(x, y):
    if any((x - px_) ** 2 + (y - py_) ** 2 < 34 ** 2 for px_, py_ in placed): return False
    t = dict(rng.choice(templates)); t.update(x=int(x), y=int(y), blocks=[[int(x) // T, (int(y) - 1) // T]])
    t["frames"] = [t["frame"]]; t["sway"] = dict(t["sway"])
    props.append(t); placed.append((x, y)); return True
# north: a wooded band behind the lots, and the east edge
for _ in range(900):
    x, y = rng.uniform((OLD_W + 1) * T, W * T), rng.uniform(2 * T, 12 * T)
    if x >= 77 * T - 8 and y > 6 * T: continue                   # past the Gym the Police and Fire Stations' roofs start higher up
    plant(x, y)
for _ in range(900):
    x, y = rng.uniform((W - 4) * T, W * T), rng.uniform(2 * T, 62 * T)
    if 20 * T <= y <= 29 * T: continue
    plant(x, y)
# south: forest on the west half and along the far side; the east half stays open for the lot and its path
for _ in range(1600):
    x, y = rng.uniform((OLD_W + 1) * T, (W - 3) * T), rng.uniform(33 * T, 54 * T)
    if x >= 83 * T and y < 53 * T: continue
    plant(x, y)
for _ in range(500):                                             # a few on the open half's edges, away from the path and the plot
    x, y = rng.uniform(84 * T, (W - 4) * T), rng.uniform(33 * T, 53 * T)
    if 88 * T <= x < 96 * T or SLOT[0] * T - 24 <= x < SLOT[2] * T + 24 and y > 37 * T: continue
    plant(x, y)
pave(91, 27, 92, 38); pave(88, 37, 95, 38)
place(bench, 90 * T - bench.width // 2, 39 * T, blocks=[])
lamp_at(96 * T, 38 * T)

# ---- the Post Office's door, and the plot kept clear
for p in area["props"]:
    if p["frame"] == "c60_0" and p["x"] == 512 and p["y"] == 204:
        p["tag"] = "postoffice"
        p["blocks"] = [b for b in p["blocks"] if not (b[1] == 12 and b[0] in (31, 32))]     # its doorstep: the two tiles in front of the doors
area["props"].extend(props)

# ================================================================== the area
area["width"] = W
blocked = {tuple(b) for b in area["blocked"] if b[0] != OLD_W - 1}                 # the old east ring goes
for y in range(H):
    for x in range(OLD_W - 1, W):
        wet = y >= 56 and x >= OLD_W - 1                                          # the harbour runs on east
        ring = x == W - 1 or y in (0, H - 1)
        if wet or ring: blocked.add((x, y))
area["blocked"] = sorted([list(b) for b in blocked], key=lambda b: (b[1], b[0]))
pond = {tuple(t) for t in area["ambient"]["pond"]}
for y in range(56, 64):
    if (OLD_W - 1, y) in pond:
        for x in range(OLD_W, W): pond.add((x, y))
area["ambient"]["pond"] = sorted([list(t) for t in pond], key=lambda t: (t[1], t[0]))
area["water"]["w"] += (W - OLD_W) * T
area["exits"] = [e for e in area["exits"] if e["to"] not in ("homestead", "roadside")] + [
    {"to": "roadside", "x": W * T - 10, "y": 23 * T, "w": 10, "h": 3 * T, "spawn": {"x": 40, "y": 152}},
    {"to": "gym", "x": GYM_DOOR - 16, "y": ROW, "w": 32, "h": 10, "spawn": {"x": 12 * T + 8, "y": 12 * T + 8}},
    {"to": "postoffice", "x": 496, "y": 196, "w": 32, "h": 12, "spawn": {"x": 10 * T, "y": 10 * T + 4}},
]
area["zones"] = [z for z in area["zones"] if z.get("tag") != "transit-slot"] + [
    {"tag": "transit-slot", "x": SLOT[0] * T, "y": SLOT[1] * T, "w": (SLOT[2] - SLOT[0]) * T, "h": (SLOT[3] - SLOT[1]) * T}]
json.dump(area, open(f"{OUT}/area.json", "w"), separators=(",", ":"))

big.save(f"{OUT}/ground-0.png", optimize=True)
wide = Image.new("RGBA", (W * T * G, water.height))
wide.paste(water, (0, 0))
edge = water.crop((water.width - 1, 0, water.width, water.height))
for x in range(water.width, wide.width): wide.paste(edge, (x, 0))
wide.save(f"{OUT}/water.png", optimize=True)

# ---- the props atlas: the old sheet, with the new pictures set beneath it
PAD = 2
cx, cy, rh, placed_at = 0, sheet.height + PAD, 0, {}
for name, im in sorted(uniq, key=lambda u: -u[1].height):
    w, h = im.size
    if cx + w + PAD > sheet.width: cx, cy, rh = 0, cy + rh + PAD, 0
    placed_at[name] = (cx, cy, w, h); cx += w + PAD; rh = max(rh, h)
out = Image.new("RGBA", (sheet.width, cy + rh), (0, 0, 0, 0))
out.paste(sheet, (0, 0))
for name, im in uniq: out.paste(im, placed_at[name][:2])
out.save(f"{OUT}/props.png", optimize=True)
atlas_json["frames"].update({n: {"frame": {"x": x, "y": y, "w": w, "h": h}, "rotated": False, "trimmed": False,
                                  "spriteSourceSize": {"x": 0, "y": 0, "w": w, "h": h}, "sourceSize": {"w": w, "h": h}}
                              for n, (x, y, w, h) in placed_at.items()})
atlas_json["meta"]["size"] = {"w": out.width, "h": out.height}
json.dump(atlas_json, open(f"{OUT}/props.json", "w"), separators=(",", ":"))
print("city", f"{W}x{H}", len(area["props"]), "props,", len(uniq), "new frames | gym door", GYM_DOOR, "fire body", FIRE_BODY)
