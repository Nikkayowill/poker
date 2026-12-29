"""Build the StackAcres Homestead from the LimeZu Modern Farm and Exteriors packs.

Reads extracted ``mfarm/`` and ``mext/`` packs from the first argument. Writes the Homestead's
ground, props, water and area files under ``public/stackacres-td/areas/homestead/``, plus the
hoeable, wild and walkable grids and acre list under ``lib/stackacres/``. Run:

    # Set RELDENS_GENERATOR to an absolute checkout of damian-pastorini/tile-map-generator
    # (5bbd9fd, @reldens/tile-map-generator 0.69.0, npm install --ignore-scripts).
    python3 -I art/stackacres-td/limezu/homestead.py <packs dir> .
    python3 -I art/stackacres-td/limezu/farmyard.py . . <legacy city atlas directory>
    python3 -I art/stackacres-td/limezu/anims.py <packs dir> . homestead
    node art/stackacres-td/limezu/waterfront.mjs homestead
    python3 -I art/stackacres-td/limezu/overview.py . homestead

The packs directory holds extracted mfarm/ and mext/. The original 64x52 masks
are calculated first to retain the saved acre deal, then the whole map is painted at 2x."""
import glob, math, os, random, sys
import numpy as np
from PIL import Image

sys.path.insert(0, os.path.dirname(__file__))
import woodland
from homestead_debris import debris_sprites, spring_oak

BASE, REPO = sys.argv[1], sys.argv[2]
# Legacy acreage coordinates. The Tiled layer sets the playable dimensions.
W, H = 64, 52
MF = f"{BASE}/mfarm/16x16"; SF = f"{MF}/Single_Files_16x16"
ME = f"{BASE}/mext/Modern_Exteriors_16x16/ME_Theme_Sorter_16x16"
terrain, sites = woodland.generate(BASE)
rng = random.Random(11)

_c = {}
def img(p):
    if p not in _c: _c[p] = Image.open(p).convert("RGBA")
    return _c[p]
def prop(n):
    for d in ("Props_and_Buildings_16x16", "Fruit_Trees_16x16", "Pickup_Items_16x16"):
        for suf in ("_16x16.png", ".png"):
            f = f"{SF}/{d}/{n}{suf}"
            if os.path.exists(f): return img(f)
    raise FileNotFoundError(n)
def tree(n):
    sprite = img(f"{SF}/Trees_16x16/{n}_16x16.png")
    return spring_oak(sprite) if n == "Tree_Oak_Brown_Big" else sprite
def ext(theme, name): return img(f"{ME}/{theme}/ME_Singles_{name}.png")

# ------------------------------------------------------------ noise + masks
def smooth_noise(scale, seed):
    r = np.random.default_rng(seed)
    gx, gy = int(W / scale) + 3, int(H / scale) + 3
    g = r.random((gy, gx)); ys, xs = np.mgrid[0:H, 0:W]
    fx, fy = xs / scale, ys / scale; x0, y0 = fx.astype(int), fy.astype(int)
    tx, ty = fx - x0, fy - y0; tx, ty = tx * tx * (3 - 2 * tx), ty * ty * (3 - 2 * ty)
    a = g[y0, x0] * (1 - tx) + g[y0, x0 + 1] * tx; b = g[y0 + 1, x0] * (1 - tx) + g[y0 + 1, x0 + 1] * tx
    return a * (1 - ty) + b * ty
N1, N2, N3 = smooth_noise(7, 1), smooth_noise(3, 2), smooth_noise(11, 3)
YS, XS = np.mgrid[0:H, 0:W]

def ellipse(cx, cy, rx, ry, wob=0.3):
    d = ((XS + .5 - cx) / rx) ** 2 + ((YS + .5 - cy) / ry) ** 2
    return d + (N1 - .5) * wob * 2 + (N2 - .5) * wob * .8 < 1

def catmull(pts, step=.25):
    out = []; P = [pts[0]] + pts + [pts[-1]]
    for i in range(1, len(P) - 2):
        p0, p1, p2, p3 = P[i - 1], P[i], P[i + 1], P[i + 2]; n = max(2, int(math.dist(p1, p2) / step))
        for k in range(n):
            t = k / n
            out.append(tuple(.5 * ((2 * p1[j]) + (-p0[j] + p2[j]) * t + (2 * p0[j] - 5 * p1[j] + 4 * p2[j] - p3[j]) * t * t + (-p0[j] + 3 * p1[j] - 3 * p2[j] + p3[j]) * t ** 3) for j in (0, 1)))
    out.append(pts[-1]); return out

def stroke(mask, pts, r, var=.9):
    """a path whose width breathes along its length"""
    for i, (x, y) in enumerate(catmull(pts)):
        rr = r * (1 + .35 * math.sin(i / 9.0 + pts[0][0])) + (N2[min(H - 1, max(0, int(y))), min(W - 1, max(0, int(x)))] - .5) * var
        mask |= (XS + .5 - x) ** 2 + (YS + .5 - y) ** 2 < rr * rr

def tidy(mask, rounds=2):
    m = mask.copy()
    for _ in range(rounds):
        p = np.pad(m, 1, mode='edge').astype(int)
        n = sum(p[1 + dy:1 + dy + H, 1 + dx:1 + dx + W] for dy in (-1, 0, 1) for dx in (-1, 0, 1)) - m
        m = np.where(m, n >= 3, n >= 6)
    return m

# ---- water: a lake at the north edge, plus a pond in the wild land
lake = ellipse(18, 0, 15, 8.5, .55) | ellipse(36, -1, 10, 6, .5) | ellipse(4, 3, 6, 9, .5) | ellipse(27, 5, 4.6, 3.6, .6)
pond = ellipse(52, 44, 5.5, 3.2, .45)
water = tidy(lake | pond)

# ---- dirt: yards first, then roads and footpaths that run into them
dirt = np.zeros((H, W), bool)
dirt |= ellipse(29, 24.5, 10.5, 4.6, .45)     # the big shared yard
dirt |= ellipse(41.5, 24.5, 7.5, 3.4, .4)     # barn apron
dirt |= ellipse(16.5, 22.5, 6.5, 3, .4)       # farmhouse front
dirt |= ellipse(12, 34.5, 5.5, 3, .4)         # workshop apron
stroke(dirt, [(-3, 38), (4, 37.2), (10, 36), (17, 31), (23, 28), (30, 27.6), (40, 27), (47, 29), (53, 31.5), (60, 33), (67, 34)], 1.5)
stroke(dirt, [(25.5, 21.5), (24.8, 16), (24.9, 11)], 1.0)               # to the dock
stroke(dirt, [(53, 27), (58, 22), (60, 14), (60.8, 7), (62.5, 1)], 1.15)  # trail into the north forest
stroke(dirt, [(33, 30), (32, 36), (35, 41), (40, 45.5)], .75)         # footpath through the wild land
stroke(dirt, [(12, 38), (9, 43), (11, 48)], .7)
stroke(dirt, [(46, 32), (49.5, 37), (51, 40.5)], .7)
for (cx, cy, rx, ry) in [(20, 40, 1.4, 1), (44, 38, 1.8, 1.1), (7, 46, 1.6, 1), (37, 47, 1.9, 1.1), (58, 40, 1.5, 1)]:
    dirt |= ellipse(cx, cy, rx, ry, .5)                                   # bare patches in the meadow
dirt = tidy(dirt) & ~water

# The original dirt and prop reservations seed the saved forest and acre deal.
# Only keep the porch clearing and worn trails in the playable terrain.
legacy_dirt = dirt
dirt = np.zeros_like(dirt)
dirt |= ellipse(21, 23, 6.8, 3.6, .55)
dirt |= ellipse(16, 22, 4, 2.3)
stroke(dirt, [(24, 24), (25, 17), (25, 11)], .82)
stroke(dirt, [(-3, 38), (6, 37), (15, 32), (21, 26)], 1.1)
stroke(dirt, [(61, 6), (62, 0)], 1.2)
dirt = tidy(dirt) & legacy_dirt
clearing = dirt
terr = img(f"{MF}/1_Terrains_16x16.png")

TERR = f"{ME}/1_Terrains_and_Fences_Singles_16x16/ME_Singles_Terrains_and_Fences_16x16_"
def cover(im): return (np.asarray(im)[..., 3] > 0).mean()
PDIRT = [i for i in (img(f) for f in sorted(glob.glob(TERR + "Props_Dirt_*.png"))) if cover(i) < .6]
PGRASS = [i for i in (img(f) for f in sorted(glob.glob(TERR + "Props_Grass_[0-9]*.png"))) if cover(i) < .6]
PWATER = [img(f) for f in sorted(glob.glob(TERR + "Props_Water_*.png"))]
def erode(m, k=1):
    out = m.copy()
    for _ in range(k):
        p = np.pad(out, 1, mode='edge'); out = out & p[:-2, 1:-1] & p[2:, 1:-1] & p[1:-1, :-2] & p[1:-1, 2:]
    return out
grass_open = ~(water | dirt)
# Keep the three open lawns clear of procedural trees and wild land.
lawn = np.zeros((H, W), bool)
lawn[11:20, 3:12] = True
lawn[29:36, 21:29] = True
lawn[13:29, 51:63] = True

dirt = legacy_dirt
grass_open = ~(water | dirt)
occ = water | dirt | lawn
objs = []
def emit(t, kind="prop", tag=None, passable=False):
    objs.append({"base": t[0], "im": t[1], "lx": int(t[2]), "ty": int(t[3]), "kind": kind, "tag": tag, "passable": passable})
    return objs[-1]

def put(sprite, cx, bottom, trim=True, block=True, pad=1, tag=None):
    im = sprite; bb = im.getbbox()
    if trim and bb: im = im.crop(bb)
    left = int(round(cx * 16 - im.width / 2)); top = int(round(bottom * 16 - im.height))
    emit((bottom * 16, im, left, top), "prop" if block else "soft", tag)
    if block:
        x0, x1 = int(left // 16), int((left + im.width) // 16); y0, y1 = int((top + im.height * .5) // 16), int(bottom)
        occ[max(0, y0 - pad):min(H, y1 + pad + 1), max(0, x0 - pad):min(W, x1 + pad + 1)] = True
    return im

# Keep the original forest exclusion zones so regeneration never plants a
# permanent tree on a saved bed. Each rectangle is [left, top, right, bottom).
for left, top, right, bottom in [
    (41, 3, 43, 10), (53, 3, 56, 5), (40, 4, 43, 10), (50, 4, 59, 5), (38, 5, 43, 10),
    (50, 5, 53, 6), (56, 5, 59, 6), (36, 6, 43, 10), (55, 7, 58, 9), (22, 8, 30, 9),
    (34, 8, 43, 10), (51, 8, 54, 10), (58, 8, 61, 10), (6, 9, 16, 10), (22, 9, 27, 12),
    (48, 9, 54, 10), (6, 10, 15, 12), (28, 10, 31, 33), (48, 10, 51, 11), (2, 11, 15, 12),
    (2, 12, 12, 16), (26, 12, 38, 30), (12, 13, 63, 25), (1, 20, 8, 24), (9, 20, 63, 23),
    (13, 25, 18, 26), (3, 27, 16, 39), (16, 28, 42, 29), (2, 29, 39, 30), (2, 30, 31, 31),
    (34, 30, 39, 31), (2, 31, 20, 35), (1, 32, 20, 35), (20, 33, 29, 36), (17, 35, 29, 36),
    (16, 36, 25, 41), (4, 39, 8, 41), (14, 39, 25, 41), (14, 41, 21, 42), (14, 42, 18, 43),
]:
    occ[top:bottom, left:right] = True

put(prop("Farmer_House_2"), 16.5, 20.2, trim=False, pad=2, tag="farmhouse")
put(prop("Well_Stone"), 15.6, 24.4, tag="well")
put(prop("Sign_1"), 29.6, 22.3, block=False, tag="signpost")
put(ext("11_Camping_Singles_16x16", "Camping_16x16_Sign_7"), 63.0, 3.0, block=False, tag="trail")

# dock: one tagged picture, the planks running north out over the lake
dock_x, dock_y, dock_length = 24, 5, 7
pier = Image.new("RGBA", (32, dock_length * 16))
plank = ext("11_Camping_Singles_16x16", "Camping_16x16_Pier_11")
for i in range(dock_length): pier.alpha_composite(plank, (0, i * 16))
emit(((dock_y + dock_length) * 16, pier, dock_x * 16, dock_y * 16), "pier", "dock")
occ[5:12, 22:27] = True

# Pin the vegetation stream independently of terrain texture. Moving a tree
# would invalidate saved beds and change the wild tiles used to deal obstacles.
rng = random.Random(11)
rng.getrandbits(17327 * 32)

TUFT_FLOWERS = [img(f"{SF}/Props_and_Buildings_16x16/Grass_Tufts_Flowers_{i}.png") for i in (1, 2, 3, 5, 7, 9)]
for x in range(12, 22, 1):
    if rng.random() < .7: emit((20.4 * 16, rng.choice(TUFT_FLOWERS), x * 16 + rng.randint(-3, 3), int(20.4 * 16) - 6), "decor")

# ---- vegetation. Clumps, glades, layered forest.
exclude = np.zeros((H, W), bool)           # tiles trees must keep off: dirt, water, building aprons
exclude |= occ
dist_open = np.full((H, W), 99.0)
oy, ox = np.where(dirt | water)
for y in range(H):
    for x in range(W): dist_open[y, x] = np.min(np.hypot(oy - y, ox - x))
placed = []
def free(x, y, r, gap=.45):
    if not (-2 <= x < W + 2 and 0 <= y < H + 4): return False
    xi, yi = min(W - 1, max(0, int(x))), min(H - 1, max(0, int(y)))
    if dist_open[yi, xi] < 2.0 or exclude[max(0, yi - 1):yi + 1, max(0, xi - 1):xi + 2].any(): return False
    return all((x - px) ** 2 + (y - py) ** 2 > (r + pr) ** 2 * gap for px, py, pr in placed)
def add_tree(x, y, name, r, tag=None, kind="tree"):
    placed.append((x, y, r)); t = tree(name) if name.startswith("Tree_") else prop(name)
    if rng.random() < .5: t = t.transpose(Image.FLIP_LEFT_RIGHT)
    emit((y * 16, t, int(x * 16 - t.width / 2), int(y * 16 - t.height + 6)), kind, tag)

OAKS = [("Tree_Oak_Green_Huge", 3.0), ("Tree_Oak_Green_Big", 2.5), ("Tree_Oak_Green_Medium", 2.1), ("Tree_Oak_Blue_Green_Big", 2.5)]
PINES = [("Tree_Pine_Dark_Green_Big", 2.0), ("Tree_Pine_Green_Huge", 2.0), ("Tree_Pine_Dark_Green_Medium", 1.8), ("Tree_Pine_Green_Small", 1.6)]
BIRCH = [("Tree_Birch_Green_Medium", 1.8), ("Tree_Birch_Green_Big", 1.9)]
# glades: forest clearings the dense treeline wraps around
glades = [(33, 40, 4.5, 3.0), (60, 46, 4, 3), (3, 24, 3.5, 4.5), (47, 8, 5, 3.4)]
def in_glade(x, y): return any(((x - gx) / gr) ** 2 + ((y - gy) / gh) ** 2 < 1 for gx, gy, gr, gh in glades)
# the four trees a player can chop, on open grass near the yard, placed before the forest so they keep their room
for i, (x, y) in enumerate([(21.0, 41.8), (36.0, 33.8), (46.5, 31.4), (9.0, 46.0)], 1):
    add_tree(x, y, "Tree_Oak_Green_Big", 2.5, tag=f"tree:homestead-{i}")
# deep forest: three depths, back row first
for _ in range(14000):
    x, y = rng.uniform(-1, W + 1), rng.uniform(1, H + 3)
    xi, yi = min(W - 1, max(0, int(x))), min(H - 1, max(0, int(y)))
    depth = max(2.4 + N1[yi, xi] * 3.5 - x, 2.4 + N1[yi, xi] * 3.5 - (W - 1 - x), 1.6 + N2[yi, xi] * 2.0 - (H - 1 - y), (4.0 if (x > 55 and y < 17) else -9), (3.0 if (y < 5 and x > 42) else -9))
    if depth < 0 or in_glade(x, y): continue
    pool = PINES if depth > 4 or (x > 56 and y < 20) else (OAKS if rng.random() < .75 else PINES[2:])
    name, r = rng.choice(pool)
    if depth < 2.2: name, r = rng.choice(OAKS[2:] + PINES[2:])
    if rng.random() < .06: name, r = rng.choice([("Tree_Birch_Yellow_Big", 1.9), ("Tree_Oak_Brown_Big", 2.5), ("Tree_Birch_Green_Big", 1.9)])
    if free(x, y, r, .36): add_tree(x, y, name, r)
# wild land: clumps with bushes, saplings and under-growth around each, leaving open glades
centers = []
clump_ground = grass_open & ~erode(lawn)
for _ in range(400):
    x, y = rng.uniform(8, 56), rng.uniform(31, 47)
    if not clump_ground[int(y), int(x)] or in_glade(x, y): continue
    if all((x - a) ** 2 + (y - b) ** 2 > 14 for a, b in centers): centers.append((x, y))
BUSH = sorted(glob.glob(f"{ME}/17_Garden_Singles_16x16/ME_Singles_Garden_16x16_Bush_?.png"))
ROCKS = sorted(glob.glob(f"{ME}/11_Camping_Singles_16x16/ME_Singles_Camping_16x16_Rock_*.png"))
SHROOM = sorted(glob.glob(f"{ME}/11_Camping_Singles_16x16/ME_Singles_Camping_16x16_Mushrooms_*.png"))
STUMPS = [tree(n) for n in ("Tree_Trunk_Oak_Small", "Tree_Trunk_Oak_Medium", "Tree_Trunk_Pine_Small", "Tree_Trunk_Birch_Small")] + \
    [img(f) for f in sorted(glob.glob(f"{ME}/11_Camping_Singles_16x16/ME_Singles_Camping_16x16_Tree_Dead_Stick_*.png"))[:4]]
TUFT = [img(f"{SF}/Props_and_Buildings_16x16/Grass_Tufts_Flowers_{i}.png") for i in range(1, 12)]
for (cx, cy) in centers:
    kind = rng.choice(["grove", "grove", "thicket", "rocks", "meadow"])
    for _ in range({"grove": 3, "thicket": 4, "rocks": 0, "meadow": 0}[kind]):
        a = rng.uniform(0, 6.28); d = rng.uniform(0, 3.2); x, y = cx + math.cos(a) * d, cy + math.sin(a) * d * .7
        name, r = rng.choice(OAKS[1:] + BIRCH) if kind == "grove" else rng.choice(PINES[2:] + OAKS[2:3])
        if free(x, y, r, .3): add_tree(x, y, name, r, kind="grove")
    for _ in range(rng.randint(9, 17)):
        a = rng.uniform(0, 6.28); d = rng.uniform(.4, 4.2); x, y = cx + math.cos(a) * d, cy + math.sin(a) * d * .75
        xi, yi = int(x), int(y)
        if not (0 <= xi < W and 0 <= yi < H) or dirt[yi, xi] or water[yi, xi] or exclude[yi, xi]: continue
        pick = rng.random()
        if pick < .10:
            st = rng.choice(STUMPS); emit((y * 16 + 8, st, int(x * 16 - st.width / 2 + 8), int(y * 16 + 12 - st.height)), "wildveg"); exclude[yi, xi] = True; continue
        if pick < .38 and BUSH: s = img(rng.choice(BUSH)); emit((y * 16, s, int(x * 16 - 8), int(y * 16 - s.height + 4)), "wildveg")
        elif pick < .55 and ROCKS: s = img(rng.choice(ROCKS)); emit((y * 16, s, int(x * 16), int(y * 16 - s.height + 8)), "wildveg")
        elif pick < .66 and SHROOM: s = img(rng.choice(SHROOM)); emit((y * 16, s, int(x * 16), int(y * 16)), "decor")
        else: s = rng.choice(TUFT); emit((y * 16, s, int(x * 16), int(y * 16)), "decor")
        exclude[yi, xi] = True
# boulders that grow back (lib/stackacres/stone-nodes.ts)
for (n, x, y, i) in [("Rock_Medium", 19.5, 40.2, 4), ("Rock_Big", 38.5, 44.4, 5), ("Rock_Small", 47, 36, 3), ("Rock_Medium", 20.6, 32.9, 1), ("Rock_Small", 49, 31.2, 2)]:
    put(prop(n), x, y, tag=f"stone:mine-{i}")

# fruit trees by the farmhouse
for (x, y, n) in [(5.0, 24.0, "Fruit_Tree_Apple_Ripe_Big"), (8.2, 25.6, "Fruit_Tree_Apple_Unripe_Big"), (2.6, 27.4, "Fruit_Tree_Apple_Ripe_Big")]:
    add_tree(x, y, n, 2.0)
# Flower accents along the north edge of the east lawn and the southern treeline.
for x, y, variant in [(55, 14, 9), (53, 14, 8), (2, 49, 7), (63, 48, 9)]:
    emit((y * 16, TUFT[variant - 1], x * 16, y * 16), "decor")
# tufts and flowers everywhere else, clustered by noise rather than sprinkled
for _ in range(5200):
    x, y = rng.randrange(0, W), rng.randrange(2, H)
    if occ[y, x] or exclude[y, x] or dist_open[y, x] < 1.1: continue
    if rng.random() < (.12 if N3[y, x] > .5 else .02):
        emit((y * 16, rng.choice(TUFT), x * 16, y * 16), "decor"); exclude[y, x] = True


# ======================================================================================= export
import hashlib, json

OUT = f"{REPO}/public/stackacres-td/areas/homestead"
T = 16
ring = (XS == 0) | (YS == 0) | (XS == W - 1) | (YS == H - 1)

# the wild land: open fields south of the yard with a ragged edge. Nothing is drawn here but ground and weeds;
# the trees, boulders and scrub on it are dealt by the server (crop-field-obstacles.ts) so a player can chop them.
core = (ellipse(29, 24.5, 10.5, 4.6, .45) | ellipse(41.5, 24.5, 7.5, 3.4, .4) | ellipse(16.5, 22.5, 6.5, 3, .4)
        | ellipse(12, 34.5, 5.5, 3, .4) | ellipse(24, 29.5, 3.2, 2, .4))
cy_, cx_ = np.where(core)
dist_core = np.full((H, W), 99.0)
for y in range(H):
    for x in range(W): dist_core[y, x] = np.min(np.hypot(cy_ - y, cx_ - x))
yard_block = (XS >= 28) & (XS <= 50) & (YS <= 10)      # open yard by the lake, free to build on
yard_block2 = (XS >= 36) & (XS <= 45) & (YS <= 38)       # lawn south of the barn yard: room for a Greenhouse
open_zone = (dist_core >= 3.0) & (YS >= 5) & ~yard_block      # no stray groves or scrub baked in here
yard_block3 = (XS >= 51) & (XS <= 60) & (YS >= 28) & (YS <= 37)   # east lawn by the paddock: a second Greenhouse site
wild_zone = open_zone & (YS >= 26) & ~yard_block2 & ~yard_block3

forage_tiles = []
# four bushes to pick, on open grass outside the wild land
def clear_grass(tx, ty):
    for r in range(0, 6):
        for dy in range(-r, r + 1):
            for dx in range(-r, r + 1):
                x, y = tx + dx, ty + dy
                if 2 <= x < W - 2 and 2 <= y < H - 2 and grass_open[y, x] and not occ[y, x] and dist_open[y, x] > 1.2:
                    return x, y
    return tx, ty
for i, (tx, ty) in enumerate([(24, 17), (22, 13), (56, 34), (58, 39)], 1):
    x, y = clear_grass(tx, ty); s = img(BUSH[0]); forage_tiles.append((x, y))
    emit((y * 16 + 14, s, x * 16, y * 16 + 14 - s.height), "soft", f"forage:homestead-{i}", True)

def footprint(rec):
    im, lx, ty, kind = rec["im"], rec["lx"], rec["ty"], rec["kind"]
    w, h = im.size
    bottom = ty + h
    if kind in ("tree", "grove"):
        cx = lx + w // 2
        return {(cx // T, (int(rec["base"]) - 1) // T)}
    if kind in ("prop", "wildveg"):
        big = h >= 64 or w >= 64
        depth = min(int(h * .55), 80) if big else 12
        x0, x1 = (lx + (3 if big else 2)) // T, (lx + w - (4 if big else 3)) // T
        return {(tx, y_) for y_ in range((bottom - depth) // T, (bottom - 1) // T + 1) for tx in range(x0, max(x0, x1) + 1)}
    if rec["tag"] == "well":
        # as deep as it is drawn, or anyone passing behind it looks to be standing in the water
        return {((lx + w // 2) // T, y_) for y_ in range((bottom - 20) // T, (bottom - 1) // T + 1)}
    if rec["tag"] in ("signpost", "trail"):
        return {((lx + w // 2) // T, (bottom - 1) // T)}
    return set()

OUTBUILDINGS = ("workshop", "barn", "ray-shop")

# Three separate frontages off the porch, west road and east farm track.
# Add the buildings after the legacy vegetation is dealt to keep tree IDs stable.
put(prop("Farmer_House_1"), 7.5, 39, tag="workshop")
put(prop("Barn_Small"), 43.5, 26, tag="barn")
put(ext("9_Shopping_Center_and_Markets_Singles_16x16",
        "Shopping_Center_and_Markets_16x16_Market_Small_1"), 33.5, 25, tag="ray-shop")
grass_open = ~(water | clearing)
kept = []
for rec in objs:
    base_tile = (min(W - 1, max(0, int((rec["lx"] + rec["im"].width / 2) // T))), min(H - 1, max(0, int((rec["ty"] + rec["im"].height - 4) // T))))
    if rec["tag"] is None and rec["kind"] in ("grove", "wildveg") and open_zone[base_tile[1], base_tile[0]]:
        continue
    gate_lane = (0, 560, 232, 616)      # the bus and the road to the city gate: no forest tree stands over it
    if rec["tag"] is None and rec["kind"] in ("tree", "grove") and rec["lx"] < gate_lane[2] and rec["lx"] + rec["im"].width > gate_lane[0] and rec["ty"] < gate_lane[3] and rec["ty"] + rec["im"].height > gate_lane[1]:
        continue
    kept.append(rec)
kept.sort(key=lambda r: r["base"])


# sprite atlas
frames, uniq = {}, []
def frame_of(im):
    key = hashlib.md5(im.size[0].to_bytes(2, "big") + im.tobytes()).hexdigest()
    if key not in frames:
        frames[key] = f"p{len(frames)}_0"; uniq.append((frames[key], im))
    return frames[key]
def split_tree(im):
    """(trunk, crown): the same size, the crown above the row where the picture narrows to the trunk."""
    a = np.asarray(im)[..., 3] > 0
    widths = a.sum(axis=1); widest = widths.max()
    rows = [y for y in range(im.height) if widths[y] > .45 * widest]
    cut = (rows[-1] + 1) if rows else im.height // 2
    cut = min(im.height - 1, max(1, cut))
    trunk, crown = im.copy(), im.copy()
    trunk.paste((0, 0, 0, 0), (0, 0, im.width, cut)); crown.paste((0, 0, 0, 0), (0, cut, im.width, im.height))
    return trunk, crown
for rec in kept:
    if rec["kind"] in ("tree", "grove"):
        trunk, crown = split_tree(rec["im"])
        rec["frame"], rec["crown"] = frame_of(trunk), frame_of(crown)
    else:
        rec["frame"] = frame_of(rec["im"])
# Atlas-only LimeZu art for the server-dealt growth on the wild land (lib/stackacres-td/land-obstacles.ts names them)
def tree_template(name):
    im = tree("Tree_" + name)
    trunk, crown = split_tree(im)
    frame = frame_of(trunk)
    return dict(frame=frame, frames=[frame], x=0, y=0, ax=im.width//2, ay=im.height-6,
                w=im.width, h=im.height, scale=1, blocks=[],
                sway=dict(frame=frame_of(crown), amp=1.5, rustle=False))

# These templates are never placed as static scenery. Changing a shoreline
# prop must not turn a whole stand of pines into fruit trees.
timber = {
    "upland": ["Pine_Dark_Green_Big", "Pine_Green_Huge", "Pine_Blue_Green_Big",
               "Pine_Dark_Green_Medium", "Oak_Green_Big", "Birch_Green_Big", "Oak_Brown_Big"],
    "bank": ["Birch_Green_Big", "Birch_Green_Medium", "Birch_Yellow_Big",
             "Oak_Blue_Green_Big", "Oak_Green_Medium", "Oak_Brown_Big"],
    "meadow": ["Oak_Green_Small", "Oak_Green_Medium", "Pine_Green_Small",
               "Oak_Blue_Green_Medium", "Pine_Dark_Green_Medium", "Birch_Green_Medium",
               "Oak_Green_Medium", "Birch_Green_Small"],
}
timber = {zone: [tree_template(n) for n in names] for zone, names in timber.items()}
_rocks = sorted(glob.glob(f"{ME}/11_Camping_Singles_16x16/ME_Singles_Camping_16x16_Rock_*.png"))
_bush = [f for f in sorted(glob.glob(f"{ME}/17_Garden_Singles_16x16/ME_Singles_Garden_16x16_Bush_*.png")) if img(f).height <= 24]
for index, path in enumerate(_rocks[:4]): uniq.append((f"land-boulder-{index}", img(path)))
for index, path in enumerate(_bush[:6]): uniq.append((f"land-scrub-{index}", img(path)))
uniq.extend(debris_sprites().items())
for name in ("Oak", "Pine"):
    stump = tree(f"Tree_Trunk_{name}_Small")
    uniq.append((f"yard-stump-{name.lower()}", stump.crop(stump.getbbox())))
for frame, name in [("yard-log", "Trunk_Big_1"), ("yard-wood", "Wood_Piece_1_Woodwork_Crafting_Table"),
                    ("yard-rock", "Rock_Medium"), ("yard-stone", "Rock_Small")]:
    sprite = prop(name)
    uniq.append((frame, sprite.crop(sprite.getbbox())))
SHEET_W, PAD = 2048, 2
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

def trim_footprint(p, im):
    """Ignore transparent padding and small corners of crates and roof eaves."""
    if len(p["blocks"]) <= 1:
        return
    left, top = p["x"] - p["ax"], p["y"] - p["ay"]
    alpha = im.getchannel("A")

    def coverage(x, y):
        dx, dy = x*16-left, y*16-top
        return sum(alpha.crop((dx,dy,dx+16,dy+16)).histogram()[128:])
    tiles = [[x,y] for x,y in p["blocks"] if coverage(x,y) >= 84]
    if p["w"] <= 48 and p["h"] <= 48:
        foot = [p["x"]//16, (p["y"]-5)//16]
        tiles = [[x,y] for x,y in tiles if y == foot[1]]
        if not tiles:
            if foot not in p["blocks"] or not coverage(*foot):
                foot = max(p["blocks"], key=lambda t: coverage(*t))
            tiles = [foot] if coverage(*foot) else []
    elif len(tiles) >= 6:
        # Depth strips assume each wall starts at the back row.
        back = min(y for x,y in tiles)
        columns = {x for x,y in tiles if y == back}
        tiles = [[x,y] for x,y in tiles if x in columns]
    elif not tiles:
        # Thin arch posts, leaving the opening clear.
        tiles = [[x,y] for x,y in p["blocks"] if coverage(x,y) >= 48]
    p["blocks"] = tiles
    assert all(coverage(*t) for t in p["blocks"])


# Keep planting clear of full prop footprints outside the lawns, even where
# the farmer can walk under eaves. On lawns only solid feet take up space.
stand = np.zeros((H, W), bool)
blockers, crown = set(), np.zeros((H, W), int)
props = []
for rec in kept:
    im = rec["im"]; w, h = im.size; bottom = rec["ty"] + h
    blocks = sorted(b for b in footprint(rec) if 0 <= b[0] < W and 0 <= b[1] < H)
    for x, y in blocks: stand[y, x] = True
    if rec["kind"] in ("tree", "grove"):
        for ty_ in range(max(0, (rec["ty"] + int(h * .3)) // T), min(H - 1, (bottom - 1) // T) + 1):
            for tx_ in range(max(0, rec["lx"] // T), min(W - 1, (rec["lx"] + w - 1) // T) + 1): crown[ty_, tx_] += 1
    p = {"frame": rec["frame"], "frames": [rec["frame"]], "x": int(rec["lx"] + w // 2), "y": int(rec["base"]),
         "ax": w // 2, "ay": int(min(h, max(0, rec["base"] - rec["ty"]))), "w": w, "h": h, "scale": 1, "blocks": [list(b) for b in blocks]}
    if rec.get("crown"): p["sway"] = {"frame": rec["crown"], "amp": 1.5, "rustle": False}
    if rec["passable"]: p["passable"] = True
    if rec["tag"]: p["tag"] = rec["tag"]
    if rec["tag"] == "dock": p["flat"] = True     # drawn under the farmer, who walks out along it
    if rec["tag"] != "well": trim_footprint(p, im)
    blockers.update(map(tuple, p["blocks"]))
    props.append(p)

blocked_mask = water | (ring & ~legacy_dirt)
blocked_mask[dock_y:dock_y + dock_length, dock_x:dock_x + pier.width // T] = False
blocked = [[int(x), int(y)] for y, x in zip(*np.where(blocked_mask))]

# The same solid tiles drive movement and planting.
walk = ~blocked_mask
for tx, ty in blockers: walk[ty, tx] = False
hidden = np.zeros((H, W), bool)       # ground a building's picture covers: no bed under a roof
for rec in kept:
    if rec["kind"] == "prop" and rec["tag"] not in OUTBUILDINGS and (rec["im"].width >= 48 or rec["im"].height >= 48):
        hidden[max(0, rec["ty"] // T):min(H, (rec["ty"] + rec["im"].height - 1) // T + 1), max(0, rec["lx"] // T):min(W, (rec["lx"] + rec["im"].width - 1) // T + 1)] = True
for (fx_, fy_) in forage_tiles: hidden[fy_, fx_] = True
hoe = grass_open & walk & ~ring & (lawn | (~stand & (crown == 0) & ~hidden))
wild = hoe & wild_zone & ~lawn & ~legacy_dirt
# Saved acre IDs are permanent. Recomputing the best tiling after removing
# buildings would change the server's deterministic obstacle deal.
import re
keep = np.zeros((H, W), bool)
with open(f"{REPO}/lib/stackacres/acres.ts") as source:
    for x, y, w, h in re.findall(r'acre\("S\d+", (\d+), (\d+), (\d+), (\d+)\)', source.read()):
        keep[int(y):int(y)+int(h), int(x):int(x)+int(w)] = True
assert keep.any()
wild &= keep
wild[41, 15] = False  # old hay stack, outside the saved deal

# Project the original yard onto a single continuous landscape. The old
# south and east treelines are now removable woodland, not permanent walls.
H, W = terrain.shape
YS, XS = np.mgrid[0:H, 0:W]
N1, N2, N3 = smooth_noise(7, 101), smooth_noise(3, 102), smooth_noise(11, 103)
def extend(mask):
    return np.pad(mask, ((0, H-mask.shape[0]), (0, W-mask.shape[1])))

props = [p for p in props if p.get("tag") or not p.get("sway") or
         (p["y"] < 47*T and (p["x"] < 60*T or p["y"] < 6*T))]
wild = extend(wild)
water, clearing = extend(water), extend(clearing)
# Keep the new approaches out of the legacy acreage and vegetation masks.
stroke(clearing, [(24, 25), (30, 25.5), (34, 25.5), (39, 27.5), (42, 26.5)], .7)
stroke(clearing, [(12, 35.5), (12, 38), (10, 39.5), (8.5, 39.5)], .65)
# The eastern stream opens into a broad bend below the orchard. The same
# water / bridge masks drive the autotiles, movement, shimmer and hoe.
stream = np.zeros_like(water)
stroke(stream, [(114,9),(106,13),(100,19),(103,26),(102,34),(99,44),
                (105,55),(99,65),(93,76),(82,78),(75,86)], 2.35, .45)
stream |= ellipse(101, 19, 5, 4) | ellipse(89, 78, 8, 4)
water |= tidy(stream)
bridge = np.zeros_like(water)
cols = np.where(water[32:35])[1]
bridge[32:35, cols.min()-1:cols.max()+2] = True
stroke(clearing, [(95,34),(100,33.5),(105,33.5),(114,33.5)], 1.45, .1)
clearing[32:35, 97:] = True
clearing &= ~water
ring = (XS == 0) | (YS == 0) | (XS == W-1) | (YS == H-1)
blocked_mask = water | (ring & ~clearing)
blocked_mask[5:12, 24:26] = False
blocked_mask[bridge] = False
blocked = [[int(x), int(y)] for y, x in zip(*np.where(blocked_mask))]
walk = ~blocked_mask
for p in props:
    for x, y in p["blocks"]:
        walk[y, x] = False
grass_open = walk & ~(water | bridge | clearing | ring)
# Free the former perimeter without changing which of the eight paid acres
# contains each saved wild square.
new_land = (XS >= 63) | (YS >= 47) | ((XS >= 59) & (YS >= 8))
hoe = (extend(hoe) | (new_land & ~extend(hidden))) & grass_open
assert not (wild & ~hoe).any()

# The trail to the east is grassy and reclaimable. Only the last few steps
# at the bridge are permanent. Break up sight lines with small sunny glades.
trail = np.zeros_like(water)
stroke(trail, [(27,23),(38,23),(53,28),(62,32),(72,31),(83,36),(96,34)], 1.45)
stroke(trail, [(53,28),(60,20),(62,5)], 1.1)
stroke(trail, [(34,38),(30,49),(34,58),(44,64),(49,71)], 1.1)
glades = (ellipse(73,16,7,5) | ellipse(82,46,9,5) | ellipse(51,59,8,5) |
          ellipse(17,66,6,5) | ellipse(68,70,7,4))
edge = (XS < 5) | (YS < 6) | (YS >= H-5) | (XS >= W-5)
near_gate = ((XS >= 92) & (YS >= 31) & (YS <= 39)) | ((abs(XS-62) <= 2) & (YS < 10))
eligible = hoe & new_land & ~wild & ~trail & ~near_gate & erode(~water)
eligible[79:, 76:96] = False  # leave a walkable bank at the oxbow
woodland.write_sites(REPO, sites, eligible, glades, edge, props)
# A single broad clearing with grass at the waterline and under the house.
# Both colours are usable land. No districts or internal fences are permanent.
rim = np.minimum.reduce([XS, YS, W-1-XS, H-1-YS])
orchard = ellipse(12, 16, 12, 10, .21) | ellipse(6, 20, 9, 9, .36)
sward = (ellipse(30, 37, 7, 5) | ellipse(42, 60, 6, 6) | ellipse(76, 57, 9, 6) |
         ellipse(84, 61, 6, 5) | ellipse(70, 20, 4, 5) | ellipse(16, 70, 6, 3))
field = tidy((rim >= 2 + 3*N1) & erode(~water, 2) & ~orchard & ~sward & (XS < 98))
field &= erode(~(water | bridge | clearing))
tall = tidy((sward | ((rim < 5) & (N3 > .48))) & ~trail) & erode(grass_open & ~field)
cap = ext("11_Camping_Singles_16x16", "Camping_16x16_Pier_Bridge_3")
canvas = woodland.paint(terrain, terr, BASE, water, clearing, field, tall, bridge, plank, cap)
rng = random.Random(251)
for mask, pool, chance in [(erode(water & ~bridge, 2), PWATER, .13),
                           (erode(clearing), PDIRT, .25), (erode(grass_open & ~field), PGRASS, .09)]:
    for y, x in zip(*np.where(mask)):
        if rng.random() < chance:
            canvas.alpha_composite(rng.choice(pool), (int(x)*T, int(y)*T))
for y, x in zip(*np.where(sites["f"] & erode(grass_open) & (new_land | field) & ~trail)):
    for _ in range(rng.randint(2, 6)):
        canvas.alpha_composite(rng.choice(TUFT), (int(x)*T+rng.randint(-13,13), int(y)*T+rng.randint(-7,7)))
canvas.resize((W*T*2, H*T*2), Image.NEAREST).save(f"{OUT}/ground-0.png", optimize=True)

def rows(m): return ["".join("1" if m[y, x] else "0" for x in range(W)) for y in range(H)]
body = lambda m: ",\n".join(f'  "{r}"' for r in rows(m))
open(f"{REPO}/lib/stackacres/homestead-ground.ts", "w").write(f'''/**
 * GENERATED by art/stackacres-td/limezu/homestead.py. Do not edit by hand:
 * re-export the Homestead instead, and this is rewritten from the same map the player sees.
 *
 * One string per map row, one character per map tile: "1" where the hoe may break a bed
 * (grass or field once cleared), "0" everywhere else. Read it through
 * lib/stackacres/hoeable.ts, never directly.
 */

export const HOMESTEAD_MAP_WIDTH = {W};
export const HOMESTEAD_MAP_HEIGHT = {H};

export const HOMESTEAD_HOEABLE_ROWS: readonly string[] = [
{body(hoe)},
];

/** The same grid, "1" only on hoeable squares out in the wild land round the yard: where the
 *  Crop Fields' overgrowth stands, and where the first bed counts as clearing the Crop Fields. */
export const HOMESTEAD_WILD_ROWS: readonly string[] = [
{body(wild)},
];

/** "1" where the farmer can walk: including the dock. */
export const HOMESTEAD_WALKABLE_ROWS: readonly string[] = [
{body(walk)},
];
''')

# water: the lake's shimmer mask, red where the film lies, one tile in from the shore
film = erode(water & ~bridge, 1)
fy, fx = np.where(film)
wx0, wy0, wx1, wy1 = int(fx.min()), int(fy.min()), int(fx.max()) + 1, int(fy.max()) + 1
m_ = np.zeros(((wy1 - wy0) * 32, (wx1 - wx0) * 32, 4), np.uint8)
m_[..., 0] = np.kron(film[wy0:wy1, wx0:wx1], np.ones((32, 32), bool)) * 255
m_[..., 3] = 255
Image.fromarray(m_, "RGBA").save(f"{OUT}/water.png", optimize=True)
WATER_BOX = {"x": wx0 * T, "y": wy0 * T, "w": (wx1 - wx0) * T, "h": (wy1 - wy0) * T}

# doors, exits, spawn
def tagged(tag): return next(r for r in kept if r["tag"] == tag)
# The doorstep is the first tile row below the building's footprint. The bottom row of the picture is
# blocked, so a step placed there could never be reached.
def door(tag, dx, wide):
    r = tagged(tag); bottom = r["ty"] + r["im"].height; x = r["lx"] + dx
    step = ((bottom - 1) // T + 1) * T
    return {"x": x - wide // 2, "y": step, "w": wide, "h": 12}, {"x": x, "y": step + 24}
fh, fh_out = door("farmhouse", 121, 16)
bn, bn_out = door("barn", 30, 18)
ws, ws_out = door("workshop", 89, 16)
SPAWN = {"x": 344, "y": 376}
exits = [dict(fh, to="farmhouse", spawn={"x": 160, "y": 150}), dict(bn, to="barn", spawn={"x": 208, "y": 182}), dict(ws, to="workshop", spawn={"x": 48, "y": 166}),
         {"to": "empire", "x": W*T-10, "y": 520, "w": 10, "h": 40, "spawn": {"x": 48, "y": 240}},
         {"to": "roadside", "x": 0, "y": 584, "w": 10, "h": 40, "spawn": {"x": 536, "y": 152}},
         {"to": "thicket", "x": 968, "y": 20, "w": 40, "h": 12, "spawn": {"x": 320, "y": 430}}]
fhr = tagged("farmhouse")
lights = [{"kind": "window", "x": fhr["lx"] + dx, "y": fhr["ty"] + 104} for dx in (62, 104)]
lights.append({"kind": "lamp", "x": fh_out["x"] + 14, "y": fh_out["y"] - 18})
meadow = [[int(x), int(y)] for y, x in zip(*np.where(hoe & (N3 > .5)))]
pond_tiles = [[int(x), int(y)] for y, x in zip(*np.where(water & ~bridge))]
area = {"name": "homestead", "width": W, "height": H, "tile": T, "frames": 1, "spawn": SPAWN, "props": props, "timber": timber,
        "npcs": [{"name": "ray", "x": 330, "y": 352}, {"name": "pierre", "x": 500, "y": 400}, {"name": "ivy", "x": 400, "y": 380}],
        "blocked": blocked, "indoor": False, "zones": [], "exits": exits, "lights": lights,
        "emitters": [{"kind": "smoke", "x": fhr["lx"] + 53, "y": fhr["ty"] + 14}],
        "ambient": {"meadow": meadow, "pond": pond_tiles, "canopies": []}, "water": WATER_BOX}
json.dump(area, open(f"{OUT}/area.json", "w"), separators=(",", ":"))

# where the doors let you out: patch the other areas' return points
def retarget(name, spawn):
    path = f"{REPO}/public/stackacres-td/areas/{name}/area.json"
    spec = json.load(open(path))
    for e in spec["exits"]:
        if e["to"] == "homestead": e["spawn"] = spawn
    json.dump(spec, open(path, "w"), separators=(",", ":"))
retarget("farmhouse", fh_out); retarget("barn", bn_out); retarget("workshop", ws_out)
retarget("empire", {"x": W*T-40, "y": 538}); retarget("thicket", {"x": 988, "y": 64})
print("exported:", len(props), "props,", len(uniq), "frames, atlas", SHEET_W, "x", SHEET_H, "| hoeable", int(hoe.sum()), "wild", int(wild.sum()), "walkable", int(walk.sum()))
print("forage", [(p["x"], p["y"]) for p in props if p.get("tag", "").startswith("forage")])
print("spawn", SPAWN, "walkable", bool(walk[SPAWN["y"] // T, SPAWN["x"] // T]), "| doors", fh_out, bn_out, ws_out)
blocked_set = {tuple(b) for b in blocked} | {tuple(b) for b in blockers}
for d, out in ((fh, fh_out), (bn, bn_out), (ws, ws_out)):
    cells = {(x // T, d["y"] // T) for x in range(d["x"], d["x"] + d["w"])} | {(out["x"] // T, out["y"] // T)}
    assert not cells & blocked_set, f"door {d} or its way out {out} is on a blocked tile"
