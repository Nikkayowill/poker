"""Build the Country Road (area "roadside") from the LimeZu Modern Farm and Exteriors packs.

Reads extracted ``mfarm/`` and ``mext/`` packs from the first argument. Writes the road's ground, props and area
files under ``public/stackacres-td/areas/roadside/``. Run it after homestead.py and city.py:

    python3 -I art/stackacres-td/limezu/roadside.py <packs dir> <repo root>

36 x 18 tiles (a walk of about seven seconds at 72 px/s) between the Homestead's west edge and the City's east
edge. The farm's dirt track comes in from the east, bends once, and turns to asphalt where it meets the town. A bus
stop sits beside the middle of the road: a bench, a sign and a lamp on a paved pad, with the west half of the pad
left bare for a shelter that comes later (STOP_SLOT).

It also points the Homestead's west gate and the City's east gate at this road instead of at each other (homestead.py
and city.py write the same gates when they are re-run)."""
import glob, hashlib, json, math, os, random, sys
import numpy as np
from PIL import Image

sys.path.insert(0, os.path.dirname(__file__))
from autotile import Block, paint_padded

BASE, REPO = sys.argv[1], sys.argv[2]
W, H, T = 36, 18, 16
MF = f"{BASE}/mfarm/16x16"; SF = f"{MF}/Single_Files_16x16"
ME = f"{BASE}/mext/Modern_Exteriors_16x16/ME_Theme_Sorter_16x16"
AUTO = f"{MF}/Autotiles_16x16/Autotiles_Godot_16x16.png"
EAUTO = f"{BASE}/mext/Modern_Exteriors_16x16/Autotiles_16x16/Godot_Autotiles_16x16.png"
AREAS = f"{REPO}/public/stackacres-td/areas"
OUT = f"{AREAS}/roadside"
os.makedirs(OUT, exist_ok=True)
rng = random.Random(1218)

# Where the road meets its neighbours. The road's rows at each end are the gate rows.
GATE_ROWS = (7, 11)                      # tiles y0..y1, both ends
HOME_LANDING = {"x": 24, "y": 608}       # on the Homestead, just inside its west gate
STOP_PAD = (14, 6, 23, 8)                # x0, y0, x1, y1 tiles of the paved pad beside the road
STOP_SLOT = (18, 5, 23, 8)               # the half of the pad (and the grass above it) kept bare for a shelter

_c = {}
def img(p):
    if p not in _c: _c[p] = Image.open(p).convert("RGBA")
    return _c[p]
def prop(n):
    for d in ("Props_and_Buildings_16x16", "Fruit_Trees_16x16", "Fences_16x16"):
        f = f"{SF}/{d}/{n}_16x16.png"
        if os.path.exists(f): return img(f)
    raise FileNotFoundError(n)
def tree(n): return img(f"{SF}/Trees_16x16/{n}_16x16.png")
def ext(theme, name): return img(f"{ME}/{theme}/ME_Singles_{name}.png")
def cityprop(n): return ext("3_City_Props_Singles_16x16", f"City_Props_16x16_{n}")
def garden(n): return ext("17_Garden_Singles_16x16", f"Garden_16x16_{n}")
def fence(n): return img(f"{SF}/Fences_16x16/Wooden_Fence_Type_1_Brown_{n}_16x16.png")
def postbox(n): return img(f"{ME}/22_Post_Office_Singles_16x16/22_Post_Office_16x16_{n}.png")

def smooth_noise(scale, seed):
    r = np.random.default_rng(seed)
    gx, gy = int(W / scale) + 3, int(H / scale) + 3
    g = r.random((gy, gx)); ys, xs = np.mgrid[0:H, 0:W]
    fx, fy = xs / scale, ys / scale; x0, y0 = fx.astype(int), fy.astype(int)
    tx, ty = fx - x0, fy - y0; tx, ty = tx * tx * (3 - 2 * tx), ty * ty * (3 - 2 * ty)
    a = g[y0, x0] * (1 - tx) + g[y0, x0 + 1] * tx; b = g[y0 + 1, x0] * (1 - tx) + g[y0 + 1, x0 + 1] * tx
    return a * (1 - ty) + b * ty
N1, N2, N3 = smooth_noise(6, 31), smooth_noise(3, 32), smooth_noise(9, 33)
YS, XS = np.mgrid[0:H, 0:W]

def catmull(pts, step=.25):
    out = []; P = [pts[0]] + pts + [pts[-1]]
    for i in range(1, len(P) - 2):
        p0, p1, p2, p3 = P[i - 1], P[i], P[i + 1], P[i + 2]; n = max(2, int(math.dist(p1, p2) / step))
        for k in range(n):
            t = k / n
            out.append(tuple(.5 * ((2 * p1[j]) + (-p0[j] + p2[j]) * t + (2 * p0[j] - 5 * p1[j] + 4 * p2[j] - p3[j]) * t * t + (-p0[j] + 3 * p1[j] - 3 * p2[j] + p3[j]) * t ** 3) for j in (0, 1)))
    out.append(pts[-1]); return out
def erode(m, k=1):
    out = m.copy()
    for _ in range(k):
        p = np.pad(out, 1, mode='edge'); out = out & p[:-2, 1:-1] & p[2:, 1:-1] & p[1:-1, :-2] & p[1:-1, 2:]
    return out
def grow(m, k=1):
    out = m.copy()
    for _ in range(k):
        p = np.pad(out, 1, mode='edge'); out = out | p[:-2, 1:-1] | p[2:, 1:-1] | p[1:-1, :-2] | p[1:-1, 2:]
    return out

# ------------------------------------------------------------ the plan
# The road: a three-tile ribbon from the east gate to the west gate, bending once.
CENTRE = [(W + 1, 9.0), (30, 8.8), (25, 9.8), (19, 10.2), (13, 9.4), (7, 8.8), (-1, 9.0)]
road = np.zeros((H, W), bool)
for (x, y) in catmull(CENTRE):
    road |= (XS + .5 - x) ** 2 + (YS + .5 - y) ** 2 < 1.55 ** 2
road[GATE_ROWS[0]:GATE_ROWS[1] + 1, [0, W - 1]] = True
tarmac = road & (XS < 6)                      # the last few tiles are the town's asphalt
pad = np.zeros((H, W), bool); pad[STOP_PAD[1]:STOP_PAD[3], STOP_PAD[0]:STOP_PAD[2]] = True
pad &= ~road
shop_path = np.zeros((H, W), bool)
shop_path[9:17, 33:35] = True
shop_path[15:17, 27:34] = True
# a paddock fenced off the north verge by the Homestead end, a field gate onto the road
paddock = (XS >= 26) & (XS <= 34) & (YS >= 3) & (YS <= 6)

canvas = Image.new("RGBA", (W * T, H * T), (0, 0, 0, 255))
terr = img(f"{MF}/1_Terrains_16x16.png")
def tcell(cx, cy): return terr.crop((cx * 16, cy * 16, cx * 16 + 16, cy * 16 + 16))
grass = tcell(3, 2); gvar = [tcell(8, 8), tcell(10, 8), tcell(8, 12), tcell(10, 12)]
for y in range(H):
    for x in range(W):
        canvas.alpha_composite(rng.choice(gvar) if (N3[y, x] > .55 and rng.random() < .25) else grass, (x * 16, y * 16))
paint_padded((road & ~tarmac) | shop_path, Block(AUTO, 0), canvas)
ASPHALT = img(f"{ME}/2_City_Terrains_16x16.png").crop((0, 5 * 16, 16, 6 * 16))
for (y, x) in zip(*np.where(tarmac)): canvas.alpha_composite(ASPHALT, (x * 16, y * 16))
paint_padded(pad, Block(EAUTO, 18), canvas)                                   # the bus stop's cream paving, kerbed
TERR = f"{ME}/1_Terrains_and_Fences_Singles_16x16/ME_Singles_Terrains_and_Fences_16x16_"
def cover(im): return (np.asarray(im)[..., 3] > 0).mean()
PGRASS = [i for i in (img(f) for f in sorted(glob.glob(TERR + "Props_Grass_[0-9]*.png"))) if cover(i) < .6]
PDIRT = [i for i in (img(f) for f in sorted(glob.glob(TERR + "Props_Dirt_*.png"))) if cover(i) < .6]
for _ in range(700):
    x, y = rng.randrange(1, W), rng.randrange(1, H)
    if not (road | pad | shop_path)[y, x] and rng.random() < (.6 if N3[y, x] > .35 else .25):
        canvas.alpha_composite(rng.choice(PGRASS), (x * 16 + rng.randint(-4, 4), y * 16 + rng.randint(-4, 4)))
road_in = erode(road & ~tarmac, 1)
for _ in range(260):
    x, y = rng.randrange(1, W - 1), rng.randrange(1, H - 1)
    if road_in[y, x] and rng.random() < .45: canvas.alpha_composite(rng.choice(PDIRT), (x * 16 + rng.randint(-3, 3), y * 16 + rng.randint(-3, 3)))

# ---- props
occ = road.copy() | pad
objs = []
def emit(base, im, lx, ty, kind="prop", tag=None):
    objs.append({"base": base, "im": im, "lx": int(lx), "ty": int(ty), "kind": kind, "tag": tag})
    return objs[-1]
def put(sprite, cx, bottom, block=True, pad_=1, tag=None, flip=False):
    im = sprite; bb = im.getbbox()
    if bb: im = im.crop(bb)
    if flip: im = im.transpose(Image.FLIP_LEFT_RIGHT)
    left = int(round(cx * 16 - im.width / 2)); top = int(round(bottom * 16 - im.height))
    rec = emit(bottom * 16, im, left, top, "prop" if block else "decor", tag)
    if block:
        x0, x1 = int(left // 16), int((left + im.width) // 16); y0, y1 = int((top + im.height * .5) // 16), int(bottom)
        occ[max(0, y0 - pad_):min(H, y1 + pad_ + 1), max(0, x0 - pad_):min(W, x1 + pad_ + 1)] = True
    return rec
def tryput(fn, *a, **k):
    try: return put(fn(), *a, **k)
    except FileNotFoundError: return None

# the paddock: a post fence round three sides, hay, a scarecrow
def fence_run(x0, x1, y):
    for x in range(x0, x1 + 1):
        emit(y * 16 + 12, fence("Modular_1"), x * 16, y * 16, "prop"); occ[y, x] = True
for y in (3, 6): fence_run(26, 34, y)
for x in (26,):
    for y in range(4, 6): emit(y * 16 + 12, fence("4"), x * 16, y * 16, "prop"); occ[y, x] = True
for (n, x, y, b) in [("Scarecrow", 30.0, 5.4, True), ("Raw_Bale_Big", 32.6, 5.2, True), ("Raw_Bale_Small", 28.2, 5.4, False), ("Hay_Dry_Pile_Small", 33.4, 4.6, False)]:
    tryput(lambda n=n: prop(n), x, y, block=b, pad_=0)
# the Homestead end: a letterbox on the verge and a signpost where the track leaves the yard
tryput(lambda: postbox("Red_Mailbox_1_Front"), 33.0, 7.0, pad_=0)
tryput(lambda: prop("Sign_2"), 31.6, 7.0, pad_=0)
# The original barn room holds Ray's staffed feed and livestock counter.
shop = put(ext("9_Shopping_Center_and_Markets_Singles_16x16",
               "Shopping_Center_and_Markets_16x16_Market_Small_1"), 29, 15, tag="barn")
put(prop("Sign_1"), 32.4, 14.8, tag="signpost")
# the bus stop: sign, bench, bin and lamp on the paved pad, the west half left bare for the shelter to come
tryput(lambda: prop("Sign_1"), 15.2, 7.4, pad_=0)
tryput(lambda: cityprop("Bench_1"), 16.8, 7.4, block=False)
tryput(lambda: cityprop("Trashbin_2"), 21.6, 7.6, pad_=0)
lamp = tryput(lambda: cityprop("Street_Lamp_2"), 22.6, 7.8, pad_=0)
for (n, x, y) in [("Big_Yellow_Flower", 14.2, 8.8), ("Big_Red_Flower", 23.6, 8.8)]:
    tryput(lambda n=n: garden(n), x, y, block=False)
# the town end: a lamp either side of the asphalt, a flower bed, a cart left on the verge
town_lamps = [tryput(lambda: cityprop("Street_Lamp_2"), x, y, pad_=0) for (x, y) in [(5.6, 6.6), (5.6, 12.4)]]
for (n, x, y) in [("Big_White_Flower", 3.4, 6.8), ("Big_Pink_Flower", 8.6, 12.8), ("Big_Sunflower", 9.6, 6.6)]:
    tryput(lambda n=n: garden(n), x, y, block=False)
tryput(lambda: garden("Big_Wood_Cart_Full_2"), 11.0, 13.2, pad_=0)
# a fruit tree or two where the verge is wide
for (n, x, y) in [("Fruit_Tree_Apple_Ripe_Big", 11.6, 6.0), ("Fruit_Tree_Peach_Ripe_Big", 24.6, 13.2)]:
    tryput(lambda n=n: prop(n), x, y, pad_=0)

# ---- trees: dense bands north and south, the road's own corridor left open
exclude = occ | grow(road, 2) | grow(pad, 1)
exclude[STOP_SLOT[1]:STOP_SLOT[3] + 1, STOP_SLOT[0] - 1:STOP_SLOT[2] + 1] = True
exclude |= paddock | shop_path
exclude[6:17, 25:35] = True
placed = []
def free(x, y, r, gap=.4):
    if not (-2 <= x < W + 2 and 0 <= y < H + 4): return False
    xi, yi = min(W - 1, max(0, int(x))), min(H - 1, max(0, int(y)))
    if exclude[max(0, yi - 1):yi + 1, max(0, xi - 1):xi + 2].any(): return False
    return all((x - px) ** 2 + (y - py) ** 2 > (r + pr) ** 2 * gap for px, py, pr in placed)
def add_tree(x, y, name, r):
    placed.append((x, y, r)); t = tree(name)
    if rng.random() < .5: t = t.transpose(Image.FLIP_LEFT_RIGHT)
    emit(y * 16, t, x * 16 - t.width / 2, y * 16 - t.height + 6, "tree")
OAKS = [("Tree_Oak_Green_Big", 2.5), ("Tree_Oak_Green_Medium", 2.1), ("Tree_Oak_Blue_Green_Big", 2.5)]
PINES = [("Tree_Pine_Dark_Green_Medium", 1.8), ("Tree_Pine_Green_Small", 1.6), ("Tree_Pine_Dark_Green_Big", 2.0)]
BIRCH = [("Tree_Birch_Green_Medium", 1.8), ("Tree_Birch_Yellow_Medium", 1.8)]
band = (YS < 4.2 + N2 * 1.4) | (YS > 13.4 - N2 * 1.4)
for _ in range(7000):
    x, y = rng.uniform(-1, W + 1), rng.uniform(0, H + 3)
    xi, yi = min(W - 1, max(0, int(x))), min(H - 1, max(0, int(y)))
    if not band[yi, xi] and not (rng.random() < .015 and not exclude[yi, xi]): continue
    name, r = rng.choice(PINES + OAKS + BIRCH)
    if free(x, y, r, .36): add_tree(x, y, name, r)
FLOWERS = [img(f"{SF}/Props_and_Buildings_16x16/Grass_Tufts_Flowers_{i}.png") for i in range(1, 12)]
for _ in range(500):
    x, y = rng.randrange(1, W - 1), rng.randrange(4, H - 4)
    if occ[y, x] or road[y, x] or pad[y, x] or not N1[y, x] > .45: continue
    if rng.random() < .3: emit(y * 16, rng.choice(FLOWERS), x * 16, y * 16, "decor")

# ======================================================================================= export
ring = (XS == 0) | (YS == 0) | (XS == W - 1) | (YS == H - 1)
gate_rows = (YS >= GATE_ROWS[0]) & (YS <= GATE_ROWS[1]) & ((XS == 0) | (XS == W - 1))
def footprint(rec):
    im, lx, ty, kind = rec["im"], rec["lx"], rec["ty"], rec["kind"]
    w, h = im.size; bottom = ty + h
    if kind == "tree": return {((lx + w // 2) // T, (int(rec["base"]) - 1) // T)}
    if kind == "prop":
        big = h >= 64 or w >= 64
        depth = min(int(h * .5), 80) if big else 12
        x0, x1 = (lx + (3 if big else 2)) // T, (lx + w - (4 if big else 3)) // T
        if not big:
            a = np.asarray(im)[max(0, h - 6):, :, 3] > 0
            cols = np.where(a.any(axis=0))[0]
            if len(cols): x0, x1 = (lx + cols[0] + 1) // T, (lx + cols[-1] - 1) // T
        return {(tx, y_) for y_ in range((bottom - depth) // T, (bottom - 1) // T + 1) for tx in range(x0, max(x0, x1) + 1)}
    return set()
# nothing stands in the road, on the pad's open half, or at the gates
keep_clear = road | gate_rows
keep_clear[STOP_SLOT[1]:STOP_SLOT[3], STOP_SLOT[0]:STOP_SLOT[2]] = True
objs = [r for r in objs if not (r["kind"] in ("tree", "prop") and any(0 <= tx < W and 0 <= ty_ < H and keep_clear[ty_, tx] for tx, ty_ in footprint(r)))]
kept = sorted(objs, key=lambda r: r["base"])
canvas.resize((W * T * 2, H * T * 2), Image.NEAREST).save(f"{OUT}/ground-0.png", optimize=True)

frames, uniq = {}, []
def frame_of(im):
    key = hashlib.md5(im.size[0].to_bytes(2, "big") + im.tobytes()).hexdigest()
    if key not in frames: frames[key] = f"r{len(frames)}_0"; uniq.append((frames[key], im))
    return frames[key]
def split_tree(im):
    a = np.asarray(im)[..., 3] > 0; widths = a.sum(axis=1); widest = widths.max()
    rows = [y for y in range(im.height) if widths[y] > .45 * widest]
    cut = min(im.height - 1, max(1, (rows[-1] + 1) if rows else im.height // 2))
    trunk, crown = im.copy(), im.copy()
    trunk.paste((0, 0, 0, 0), (0, 0, im.width, cut)); crown.paste((0, 0, 0, 0), (0, cut, im.width, im.height))
    return trunk, crown
for rec in kept:
    if rec["kind"] == "tree":
        trunk, crown_ = split_tree(rec["im"]); rec["frame"], rec["crown"] = frame_of(trunk), frame_of(crown_)
    else: rec["frame"] = frame_of(rec["im"])
SHEET_W, PAD = 1024, 2
cx_, cy_, row_h, atlas = 0, 0, 0, {}
for name, im in sorted(uniq, key=lambda u: -u[1].height):
    w, h = im.size
    if cx_ + w + PAD > SHEET_W: cx_, cy_, row_h = 0, cy_ + row_h + PAD, 0
    atlas[name] = (cx_, cy_, w, h); cx_ += w + PAD; row_h = max(row_h, h)
SHEET_H = cy_ + row_h
sheet = Image.new("RGBA", (SHEET_W, SHEET_H), (0, 0, 0, 0))
for name, im in uniq: sheet.paste(im, atlas[name][:2])
sheet.save(f"{OUT}/props.png", optimize=True)
json.dump({"frames": {n: {"frame": {"x": x, "y": y, "w": w, "h": h}, "rotated": False, "trimmed": False,
                           "spriteSourceSize": {"x": 0, "y": 0, "w": w, "h": h}, "sourceSize": {"w": w, "h": h}}
                    for n, (x, y, w, h) in atlas.items()},
           "meta": {"image": "props.png", "size": {"w": SHEET_W, "h": SHEET_H}}}, open(f"{OUT}/props.json", "w"), separators=(",", ":"))

blockers, crown = set(), np.zeros((H, W), int)
props = []
for rec in kept:
    im = rec["im"]; w, h = im.size; bottom = rec["ty"] + h
    blocks = sorted(b for b in footprint(rec) if 0 <= b[0] < W and 0 <= b[1] < H)
    blockers.update(blocks)
    if rec["kind"] == "tree":
        for ty_ in range(max(0, (rec["ty"] + int(h * .3)) // T), min(H - 1, (bottom - 1) // T) + 1):
            for tx_ in range(max(0, rec["lx"] // T), min(W - 1, (rec["lx"] + w - 1) // T) + 1): crown[ty_, tx_] += 1
    p = {"frame": rec["frame"], "frames": [rec["frame"]], "x": int(rec["lx"] + w // 2), "y": int(rec["base"]),
         "ax": w // 2, "ay": int(min(h, max(0, rec["base"] - rec["ty"]))), "w": w, "h": h, "scale": 1, "blocks": [list(b) for b in blocks]}
    if rec.get("crown"): p["sway"] = {"frame": rec["crown"], "amp": 1.5, "rustle": False}
    if rec["tag"]: p["tag"] = rec["tag"]
    props.append(p)
blocked_mask = ((crown >= 2) | ring) & ~gate_rows & ~road
blocked_mask |= ring & ~road
blocked = [[int(x), int(y)] for y, x in zip(*np.where(blocked_mask))]

# the town's two gates, and where the farmer lands coming in from each
city = json.load(open(f"{AREAS}/city/area.json"))
city_gate = next(e for e in city["exits"] if e["to"] in ("homestead", "roadside"))
CITY_LANDING = {"x": city_gate["x"] - 24, "y": city_gate["y"] + city_gate["h"] // 2}
mid_row = (GATE_ROWS[0] + GATE_ROWS[1] + 1) / 2 * T
exits = [{"to": "homestead", "x": W * T - 10, "y": GATE_ROWS[0] * T, "w": 10, "h": (GATE_ROWS[1] - GATE_ROWS[0] + 1) * T, "spawn": HOME_LANDING},
         {"to": "city", "x": 0, "y": GATE_ROWS[0] * T, "w": 10, "h": (GATE_ROWS[1] - GATE_ROWS[0] + 1) * T, "spawn": CITY_LANDING},
         {"to": "barn", "x": shop["lx"] + 15, "y": 15 * T, "w": 16, "h": 12, "spawn": {"x": 208, "y": 182}}]
SPAWN = {"x": W * T - 40, "y": int(mid_row)}
zones = [{"tag": "bus-stop", "x": STOP_SLOT[0] * T, "y": STOP_SLOT[1] * T, "w": (STOP_SLOT[2] - STOP_SLOT[0]) * T, "h": (STOP_SLOT[3] - STOP_SLOT[1]) * T}]
lights = [{"kind": "lamp", "x": r["lx"] + r["im"].width // 2, "y": r["ty"] + 6} for r in [lamp, *town_lamps] if r]
meadow = [[int(x), int(y)] for y, x in zip(*np.where(~road & ~pad & ~shop_path & ~ring & (crown == 0) & (N3 > .5)))]
area = {"name": "roadside", "width": W, "height": H, "tile": T, "frames": 1, "spawn": SPAWN, "props": props, "npcs": [],
        "blocked": blocked, "indoor": False, "zones": zones, "exits": exits, "lights": lights, "emitters": [],
        "ambient": {"meadow": meadow, "pond": [], "canopies": []}, "water": None}
json.dump(area, open(f"{OUT}/area.json", "w"), separators=(",", ":"))

# The Homestead's west gate and the City's east gate lead onto this road, and this road's gates lead back. Patched in
# place so this runs on the committed maps (homestead.py and city.py write the same gates when they are re-run).
def retarget(name, old_to, spawn):
    path = f"{AREAS}/{name}/area.json"
    spec = json.load(open(path))
    gate = next(e for e in spec["exits"] if e["to"] in (old_to, "roadside"))
    gate["to"], gate["spawn"] = "roadside", spawn
    json.dump(spec, open(path, "w"), separators=(",", ":"))
retarget("homestead", "city", {"x": SPAWN["x"], "y": SPAWN["y"]})
retarget("city", "homestead", {"x": 40, "y": int(mid_row)})
shop_file = f"{AREAS}/barn/area.json"
with open(shop_file) as source:
    interior = json.load(source)
interior["exits"][0].update(to="roadside", spawn={"x": shop["lx"] + 23, "y": 16 * T + 8})
with open(shop_file, "w") as output:
    json.dump(interior, output, separators=(",", ":"))
walk = ~(blocked_mask | np.isin(np.arange(W * H).reshape(H, W), [y * W + x for x, y in blockers]))
print("exported:", len(props), "props,", len(uniq), "frames, atlas", SHEET_W, "x", SHEET_H, "| spawn", SPAWN, "walkable", bool(walk[SPAWN["y"] // T, SPAWN["x"] // T]),
      "| gate rows open", bool(walk[GATE_ROWS[0]:GATE_ROWS[1] + 1, [0, W - 1]].all()), "| stop slot clear", bool(walk[STOP_SLOT[1]:STOP_SLOT[3], STOP_SLOT[0]:STOP_SLOT[2]].all()))
