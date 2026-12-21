"""Build the StackAcres Far Field (area "empire") from the LimeZu Modern Farm and Exteriors packs.

Reads extracted ``mfarm/`` and ``mext/`` packs from the first argument. Writes the Far Field's ground, props,
water and area files under ``public/stackacres-td/areas/empire/``. Run:

    python3 -I art/stackacres-td/limezu/farfield.py <packs dir> <repo root>

80 x 60 tiles of 16px of half-wild countryside: a river winds down from the north to a lake in the south-west,
crossed by two plank bridges. Three big, naturally shaped fields (west, east and north-east) are left clear for
the player to farm and build on, marked at their corners for later expansion. Between them: a woodlot, a rocky
outcrop, an old stable by the track, a windpump, a lake pier and a campsite hidden in the trees. Nothing is
tagged but the well."""
import glob, hashlib, json, math, os, random, sys
import numpy as np
from PIL import Image, ImageDraw

sys.path.insert(0, os.path.dirname(__file__))
from autotile import Block, paint_padded

BASE, REPO = sys.argv[1], sys.argv[2]
W, H, T = 80, 60, 16
MF = f"{BASE}/mfarm/16x16"; SF = f"{MF}/Single_Files_16x16"
ME = f"{BASE}/mext/Modern_Exteriors_16x16/ME_Theme_Sorter_16x16"
AUTO = f"{MF}/Autotiles_16x16/Autotiles_Godot_16x16.png"
EAUTO = f"{BASE}/mext/Modern_Exteriors_16x16/Autotiles_16x16/Godot_Autotiles_16x16.png"
OUT = f"{REPO}/public/stackacres-td/areas/empire"
rng = random.Random(41)

_c = {}
def img(p):
    if p not in _c: _c[p] = Image.open(p).convert("RGBA")
    return _c[p]
def prop(n):
    for d in ("Props_and_Buildings_16x16", "Fruit_Trees_16x16", "Fences_16x16"):
        for suf in ("_16x16.png", ".png"):
            f = f"{SF}/{d}/{n}{suf}"
            if os.path.exists(f): return img(f)
    raise FileNotFoundError(n)
def tree(n): return img(f"{SF}/Trees_16x16/{n}_16x16.png")
def ext(theme, name): return img(f"{ME}/{theme}/ME_Singles_{name}.png")
def house(n): return img(f"{ME}/24_Additional_Houses_Singles_16x16/24_Additional_Houses_{n}_16x16.png")
def villa(n): return ext("7_Villas_Singles_16x16", f"Villas_16x16_Villa_{n}")
def module(n): return ext("5_Floor_Modular_Building_Singles_16x16", f"Floor_Modular_Building_16x16_{n}")
def stack(*parts):
    """Floor modules from roof down to the street, each sitting on the next: one shopfront."""
    parts = [p.crop(p.getbbox()) for p in parts]
    def overhang(p):
        """rows at the top of a floor that are only a sign standing up from it: the floor above sits behind them"""
        a = np.asarray(p)[..., 3] > 0
        return next((y for y in range(p.height) if a[y].mean() > .9), 0)
    w = max(p.width for p in parts)
    tops = [0]
    for prev, p in zip(parts, parts[1:]): tops.append(tops[-1] + prev.height - overhang(p))
    out = Image.new("RGBA", (w, tops[-1] + parts[-1].height), (0, 0, 0, 0))
    for p, y in zip(parts, tops): out.alpha_composite(p, ((w - p.width) // 2, y))
    return out

# ------------------------------------------------------------ noise + masks
def smooth_noise(scale, seed):
    r = np.random.default_rng(seed)
    gx, gy = int(W / scale) + 3, int(H / scale) + 3
    g = r.random((gy, gx)); ys, xs = np.mgrid[0:H, 0:W]
    fx, fy = xs / scale, ys / scale; x0, y0 = fx.astype(int), fy.astype(int)
    tx, ty = fx - x0, fy - y0; tx, ty = tx * tx * (3 - 2 * tx), ty * ty * (3 - 2 * ty)
    a = g[y0, x0] * (1 - tx) + g[y0, x0 + 1] * tx; b = g[y0 + 1, x0] * (1 - tx) + g[y0 + 1, x0 + 1] * tx
    return a * (1 - ty) + b * ty
N1, N2, N3 = smooth_noise(7, 7), smooth_noise(3, 8), smooth_noise(11, 9)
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
def stroke(mask, pts, r, var=.6):
    """a road whose width breathes along its length"""
    for i, (x, y) in enumerate(catmull(pts)):
        rr = r * (1 + .25 * math.sin(i / 9.0 + pts[0][0])) + (N2[min(H - 1, max(0, int(y))), min(W - 1, max(0, int(x)))] - .5) * var
        mask |= (XS + .5 - x) ** 2 + (YS + .5 - y) ** 2 < rr * rr
def tidy(mask, rounds=2):
    m = mask.copy()
    for _ in range(rounds):
        p = np.pad(m, 1, mode='edge').astype(int)
        n = sum(p[1 + dy:1 + dy + H, 1 + dx:1 + dx + W] for dy in (-1, 0, 1) for dx in (-1, 0, 1)) - m
        m = np.where(m, n >= 3, n >= 6)
    return m
def erode(m, k=1):
    out = m.copy()
    for _ in range(k):
        p = np.pad(out, 1, mode='edge'); out = out & p[:-2, 1:-1] & p[2:, 1:-1] & p[1:-1, :-2] & p[1:-1, 2:]
    return out

# ---- the river and lake, the track and footpaths, the fields
def stroke_mask(pts, r, var=.5):
    m = np.zeros((H, W), bool); stroke(m, pts, r, var); return m
RIVER = [(47, -2), (46, 5), (41, 11), (38.5, 19), (41, 26), (37.5, 33), (30, 39.5), (23, 44.5), (17, 49)]
water = stroke_mask(RIVER, 2.3, .8) | ellipse(11.5, 52.5, 9, 5.2, .4) | ellipse(5, 49, 4, 3, .4)
water = tidy(water, 1)
BRIDGES = [(17, 21), (28, 31)]           # tile rows each plank bridge spans
bridge = np.zeros((H, W), bool)
for (y0, y1) in BRIDGES:
    cols = [x for y in range(y0, y1) for x in np.where(water[y])[0]]
    bridge[y0:y1, min(cols) - 1:max(cols) + 2] = True
road = stroke_mask([(-2, 15), (6, 15.2), (13, 16.4), (22, 17.6), (31, 18.4), (38, 18.8), (46, 18.2), (54, 16), (61, 13.4), (66, 13.6)], 1.2)
road |= stroke_mask([(46, 18.4), (49, 24), (50, 29.5)], .8)                                   # down to the east field
road |= stroke_mask([(31, 29.6), (38, 29.8), (46, 30.2), (50, 30)], .7)                     # footpath over the second bridge
road |= stroke_mask([(13, 16.6), (12, 24), (10, 32), (8.5, 40), (10, 45)], .7)            # down the west side to the lake
road |= stroke_mask([(50, 30), (56, 40), (62, 47), (67, 50)], .7)                           # out to the rocks
road |= ellipse(9.5, 19.5, 3.2, 2.0, .45)                                                    # trodden ground round the well
road |= ellipse(66, 15, 4.6, 2.4, .4)                                                        # the stable yard
road = tidy(road) & ~water
FIELDS = {"west": ellipse(21, 30, 8.5, 6.5, .35), "east": ellipse(61, 31, 11, 7.5, .35), "north-east": ellipse(58, 6.5, 7.5, 3.2, .3)}
field = np.zeros((H, W), bool)
for m in FIELDS.values(): field |= m
field &= ~water & ~road

canvas = Image.new("RGBA", (W * T, H * T), (0, 0, 0, 255))
terr = img(f"{MF}/1_Terrains_16x16.png")
def tcell(cx, cy): return terr.crop((cx * 16, cy * 16, cx * 16 + 16, cy * 16 + 16))
grass = tcell(3, 2); gvar = [tcell(8, 8), tcell(10, 8), tcell(8, 12), tcell(10, 12)]
for y in range(H):
    for x in range(W):
        wild = not field[y, x]
        v = (N3[y, x] > .45 and rng.random() < (.5 if wild else .15)) or rng.random() < .04
        canvas.alpha_composite(rng.choice(gvar) if v else grass, (x * 16, y * 16))
# tall wild grass in patches over everything that isn't a field, a track or the water's edge
tall = tidy(((N2 > .42) | (N3 > .58)) & ~field & ~water & ~road, 2)
_m = water | road | field
for _ in range(1): _m = _m | np.roll(_m, 1, 0) | np.roll(_m, -1, 0) | np.roll(_m, 1, 1) | np.roll(_m, -1, 1)
tall &= ~_m
paint_padded(tidy(tall, 1), Block(EAUTO, 12, by_alpha=True), canvas)
# Worn footpaths remain plantable, keeping the original wild-ground deal
# stable for saved farms. Connect both bridge landings and the lake pier.
walks = road.copy()
for points in [
    [(13,16),(11,23),(10,31),(9,37),(9,41),(11,45),(11,47)],
    [(30,18),(29,23),(30,27),(30,30),(37,30)],
    [(42,30),(49,30),(49,24),(46,18)],
    [(50,30),(52,37),(57,40),(65,42),(70,41),(74,41)],
    [(57,40),(59,44),(62,47),(66,49)],
    [(12,23),(18,21),(24,21),(29,23)],
]:
    walks |= stroke_mask(points, 1.07, .12)
paint_padded(walks & ~water, Block(AUTO, 0), canvas)
paint_padded(water, Block(AUTO, 2), canvas)

TERR = f"{ME}/1_Terrains_and_Fences_Singles_16x16/ME_Singles_Terrains_and_Fences_16x16_"
def cover(im): return (np.asarray(im)[..., 3] > 0).mean()
PDIRT = [i for i in (img(f) for f in sorted(glob.glob(TERR + "Props_Dirt_*.png"))) if cover(i) < .6]
PGRASS = [i for i in (img(f) for f in sorted(glob.glob(TERR + "Props_Grass_[0-9]*.png"))) if cover(i) < .6]
PWATER = [img(f) for f in sorted(glob.glob(TERR + "Props_Water_*.png"))]
grass_open = ~(water | road)
for _ in range(3200):
    x, y = rng.randrange(1, W), rng.randrange(1, H)
    if grass_open[y, x] and rng.random() < (.12 if field[y, x] else .6 if N3[y, x] > .35 else .25):
        canvas.alpha_composite(rng.choice(PGRASS), (x * 16 + rng.randint(-4, 4), y * 16 + rng.randint(-4, 4)))
road_in = erode(road, 1)
for _ in range(900):
    x, y = rng.randrange(1, W - 1), rng.randrange(1, H - 1)
    if road_in[y, x] and rng.random() < .4: canvas.alpha_composite(rng.choice(PDIRT), (x * 16 + rng.randint(-3, 3), y * 16 + rng.randint(-3, 3)))
for (y, x) in zip(*np.where(erode(water, 2))):
    if rng.random() < .1: canvas.alpha_composite(rng.choice(PWATER), (x * 16, y * 16))
PLANK = ext("11_Camping_Singles_16x16", "Camping_16x16_Pier_11")
POST_CAP = ext("11_Camping_Singles_16x16", "Camping_16x16_Pier_Bridge_3")
POST_CAP = POST_CAP.crop(POST_CAP.getbbox())


def paint_footbridge(x, y, width, depth):
    # Extend the grain along the boards without repeating the end seams of
    # the pier tile. The full deck still matches the existing walkable mask.
    grain = PLANK.rotate(90, expand=True).crop((0, 4, 16, 12))
    span = Image.new("RGBA", (width + 4, depth + 23))
    draw = ImageDraw.Draw(span)
    draw.polygon([(4, 18), (width, 18), (width + 3, depth + 14), (6, depth + 17)],
                 fill=(25, 42, 55, 92))
    posts = sorted(set([4, width - 1] + list(range(26, width - 17, 22))))
    for post in posts:
        draw.rectangle((post - 2, depth, post + 3, depth + 21), fill="#3e3030")
        draw.rectangle((post - 1, depth, post + 1, depth + 19), fill="#745039")
    draw.rectangle((2, 10, width + 1, depth + 14), fill="#4b3734")
    for board_y in range(0, depth, grain.height):
        for board_x in range(0, width, grain.width):
            span.alpha_composite(grain, (2 + board_x, 10 + board_y))
    draw.rectangle((2, depth + 10, width + 1, depth + 12), fill="#93603b")
    draw.line((2, depth + 13, width + 1, depth + 13), fill="#694432")

    # The lower rail sits above the exposed fascia. Leave both ends open
    # across the centre of the deck.
    for rail_y in (5, depth + 3):
        draw.rectangle((4, rail_y, width - 1, rail_y + 3), fill="#5c3a2d")
        draw.line((4, rail_y, width - 1, rail_y), fill="#c9985d")
        for post in posts:
            draw.rectangle((post - 2, rail_y - 2, post + 2, rail_y + 6), fill="#63412f")
            draw.line((post - 1, rail_y, post - 1, rail_y + 5), fill="#b77e49")
            span.alpha_composite(POST_CAP, (post - POST_CAP.width // 2, rail_y - POST_CAP.height // 2 - 1))
    canvas.alpha_composite(span, (x - 2, y - 10))


for y0, y1 in BRIDGES:
    cols = np.where(bridge[y0])[0]
    paint_footbridge(cols[0] * T, y0 * T, len(cols) * T, (y1 - y0) * T)
pier = np.zeros((H, W), bool); pier[45:50, 10:12] = True; pier &= water | np.roll(water, 1, 0)
for (y, x) in zip(*np.where(pier)): canvas.alpha_composite(PLANK.crop((0, 0, 16, 16)), (x * 16, y * 16))

# ---- props
occ = water | road | field | bridge | pier
objs = []
def emit(base, im, lx, ty, kind="prop", tag=None):
    objs.append({"base": base, "im": im, "lx": int(lx), "ty": int(ty), "kind": kind, "tag": tag})
    return objs[-1]
def put(sprite, cx, bottom, block=True, pad=1, tag=None, flip=False):
    im = sprite; bb = im.getbbox()
    if bb: im = im.crop(bb)
    if flip: im = im.transpose(Image.FLIP_LEFT_RIGHT)
    left = int(round(cx * 16 - im.width / 2)); top = int(round(bottom * 16 - im.height))
    rec = emit(bottom * 16, im, left, top, "prop" if block else "decor", tag)
    if block:
        x0, x1 = int(left // 16), int((left + im.width) // 16); y0, y1 = int((top + im.height * .5) // 16), int(bottom)
        occ[max(0, y0 - pad):min(H, y1 + pad + 1), max(0, x0 - pad):min(W, x1 + pad + 1)] = True
    return rec
def camp(n): return ext("11_Camping_Singles_16x16", f"Camping_16x16_{n}")

# the gate, the well and a little working yard
well = put(prop("Well_Stone"), 9.5, 19.6, tag="well")
put(prop("Sign_1"), 4.6, 13.8, pad=0)
for (n, x, y, b) in [("Raw_Bale_Big", 12.6, 21.4, True), ("Raw_Bale_Small", 13.8, 22.0, False), ("Wood_Board_Load", 6.4, 22.2, True),
                     ("Bucket_Load", 11.0, 20.0, False), ("Crate_Brown_Empty", 7.2, 18.0, True)]:
    put(prop(n), x, y, block=b, pad=0)
# an open hay shelter where the track bends
put(prop("Canopy_Big"), 27.0, 16.2); put(prop("Hay_Dry_Pile"), 27.0, 16.0, block=False); put(prop("Hay_Dry_Bits_1"), 24.6, 17.0, block=False)
# the stable and its yard at the end of the track
put(prop("Stable_Example_Outside"), 67.0, 13.6, pad=0)
for (n, x, y, b) in [("Hay_Manger_Horizontal_Full", 62.6, 15.6, True), ("Drinking_Trough_Horizontal_Full", 70.6, 15.8, True), ("Raw_Bale_Big", 72.4, 13.8, True),
                     ("Hay_Fresh_Bits_2", 64.6, 16.8, False), ("Milk_Can_1", 61.2, 14.2, False)]:
    try: put(prop(n), x, y, block=b, pad=0)
    except FileNotFoundError: pass
# a windpump on the rise between the fields
put(house("Post_Apocalyptic_House_Wind_Mill"), 46.6, 24.4, pad=0)
# the lake pier, with a rowing buoy and a fish crate
for (n, x, y, b) in [("Fish_Bucket_1", 12.4, 45.4, False), ("Fish_Crate_1", 9.6, 45.2, True), ("Pier_Pole_1", 12.2, 49.8, False)]:
    try: put(camp(n), x, y, block=b, pad=0)
    except FileNotFoundError: pass
# the rocky outcrop: boulders and loose stone to quarry
for (n, x, y) in [("Rock_Big", 66.0, 50.4), ("Rock_Big_Blue_Stone", 69.4, 51.6), ("Rock_Medium", 64.0, 52.6), ("Rock_Medium_Silver_Stone", 70.6, 48.6),
                  ("Rock_Small", 67.6, 53.4), ("Rock_Small_Bronze_Stone", 62.6, 50.0), ("Rock_Big", 72.6, 50.2), ("Rock_Medium_Gold_Stone", 68.4, 47.8)]:
    put(prop(n), x, y, pad=0)
# a campsite hidden in the trees off the east field
CAMP = (75.0, 41.0)
glade = ellipse(CAMP[0], CAMP[1], 3.6, 2.8, .3)
for (n, x, y, b) in [("Tent_1", 75.6, 39.6, True), ("Campfire_1", 74.0, 41.8, False), ("Cut_Wood_Bench_1", 72.4, 41.6, False), ("Lantern_1", 77.4, 41.0, False), ("Backpack_1", 76.8, 42.4, False)]:
    try: put(camp(n), x, y, block=b, pad=0)
    except FileNotFoundError: pass
# stakes at the corners of the fields: ground waiting to be fenced and farmed
STAKE = img(f"{SF}/Fences_16x16/Wooden_Fence_Type_1_Brown_4_16x16.png")
for (x, y) in [(13.4, 24.6), (29.0, 24.4), (13.0, 36.0), (28.4, 36.4), (50.6, 24.8), (71.6, 24.4), (50.4, 38.2), (71.4, 38.0), (51.0, 4.4), (65.4, 4.2)]:
    put(STAKE, x, y, pad=0)
# a half-fallen fence along the west field's lake side
for x in list(range(14, 19)) + list(range(21, 24)):
    emit(38 * 16 + 12, img(f"{SF}/Fences_16x16/Wooden_Fence_Type_1_Brown_Modular_1_16x16.png"), x * 16, 38 * 16, "prop"); occ[38, x] = True
put(prop("Scarecrow"), 21.0, 30.6, block=False)

# ---- vegetation
exclude = occ.copy() | glade
oy, ox = np.where(road | water)
dist_open = np.full((H, W), 99.0)
for y in range(H):
    for x in range(W): dist_open[y, x] = np.min(np.hypot(oy - y, ox - x))
fy_, fx_ = np.where(field)
dist_field = np.full((H, W), 99.0)
for y in range(H):
    for x in range(W): dist_field[y, x] = np.min(np.hypot(fy_ - y, fx_ - x))
placed = []
treeline_tiles = np.zeros((H, W), bool)
def free(x, y, r, gap=.4):
    if not (-2 <= x < W + 2 and 0 <= y < H + 4): return False
    xi, yi = min(W - 1, max(0, int(x))), min(H - 1, max(0, int(y)))
    if dist_open[yi, xi] < 1.6 or dist_field[yi, xi] < 1.5 or exclude[max(0, yi - 1):yi + 1, max(0, xi - 1):xi + 2].any(): return False
    return all((x - px) ** 2 + (y - py) ** 2 > (r + pr) ** 2 * gap for px, py, pr in placed)
def add_tree(x, y, name, r, fixed=True):
    placed.append((x, y, r)); t = tree(name) if name.startswith("Tree_") else prop(name)
    if rng.random() < .5: t = t.transpose(Image.FLIP_LEFT_RIGHT)
    emit(y * 16, t, x * 16 - t.width / 2, y * 16 - t.height + 6, "tree")
    if fixed:
        tx, ty = int(x), int(y)
        treeline_tiles[max(0, ty - 1):min(H, ty + 1), max(0, tx - 1):min(W, tx + 2)] = True
OAKS = [("Tree_Oak_Green_Huge", 3.0), ("Tree_Oak_Green_Big", 2.5), ("Tree_Oak_Green_Medium", 2.1), ("Tree_Oak_Blue_Green_Big", 2.5), ("Tree_Oak_Blue_Green_Medium", 2.1)]
PINES = [("Tree_Pine_Dark_Green_Big", 2.0), ("Tree_Pine_Green_Huge", 2.0), ("Tree_Pine_Dark_Green_Medium", 1.8), ("Tree_Pine_Green_Small", 1.6), ("Tree_Pine_Blue_Green_Big", 2.0)]
BIRCH = [("Tree_Birch_Green_Medium", 1.8), ("Tree_Birch_Green_Big", 1.9)]
AUTUMN = [("Tree_Birch_Yellow_Big", 1.9), ("Tree_Oak_Brown_Big", 2.5), ("Tree_Birch_Brown_Big", 1.9), ("Tree_Birch_Yellow_Medium", 1.8)]
# the treeline: thick in the north and the corners, a ragged edge all round
for _ in range(14000):
    x, y = rng.uniform(-1, W + 1), rng.uniform(1, H + 3)
    xi, yi = min(W - 1, max(0, int(x))), min(H - 1, max(0, int(y)))
    depth = max(1.6 + N1[yi, xi] * 2.4 - x, 1.6 + N1[yi, xi] * 2.4 - (W - 1 - x), .6 + N2[yi, xi] * 1.4 - (H - 1 - y), 3.0 + N2[yi, xi] * 2.4 - y)
    if depth < 0: continue
    name, r = rng.choice(PINES if depth > 2.4 else OAKS + BIRCH)
    if y > H - 3: name, r = rng.choice(PINES[2:4] + BIRCH[:1])
    if rng.random() < .08: name, r = rng.choice(AUTUMN)
    if free(x, y, r, .36): add_tree(x, y, name, r)
# The interior is deliberately free of baked trees and rubbish. The clearing mechanic deals its trees,
# boulders and scrub from the generated wild-ground grid below. Non-blocking atmosphere remains.
BUSH = [f for f in sorted(glob.glob(f"{ME}/17_Garden_Singles_16x16/ME_Singles_Garden_16x16_Bush_*.png")) if img(f).height <= 24]
ROCKS = sorted(glob.glob(f"{ME}/11_Camping_Singles_16x16/ME_Singles_Camping_16x16_Rock_*.png"))
MOSS = sorted(glob.glob(f"{ME}/11_Camping_Singles_16x16/ME_Singles_Camping_16x16_Moss_*.png"))
STICKS = sorted(glob.glob(f"{ME}/11_Camping_Singles_16x16/ME_Singles_Camping_16x16_Tree_Dead_Stick_*.png"))
SHROOM = sorted(glob.glob(f"{ME}/11_Camping_Singles_16x16/ME_Singles_Camping_16x16_Mushrooms_*.png"))
FLOWERS = [img(f"{SF}/Props_and_Buildings_16x16/Grass_Tufts_Flowers_{i}.png") for i in range(1, 12)]
for _ in range(9000):
    x, y = rng.randrange(1, W - 1), rng.randrange(2, H - 1)
    if exclude[y, x] or occ[y, x] or dist_open[y, x] < 1.0 or dist_field[y, x] < 1.0: continue
    if rng.random() > (.26 if N3[y, x] > .45 else .1): continue
    pick = rng.random()
    if pick < .30 and STICKS: s = img(rng.choice(STICKS)); emit(y * 16 + 14, s, x * 16, y * 16 + 14 - s.height, "decor")
    elif pick < .50 and MOSS: s = img(rng.choice(MOSS)); emit(y * 16 + 14, s, x * 16, y * 16 + 14 - s.height, "decor")
    elif pick < .64 and SHROOM: s = img(rng.choice(SHROOM)); emit(y * 16 + 14, s, x * 16, y * 16 + 14 - s.height, "decor")
    else: emit(y * 16, rng.choice(FLOWERS), x * 16, y * 16, "decor")
    exclude[y, x] = True
# flowers right at the field edges, so the fields read as kept ground
for _ in range(2500):
    x, y = rng.randrange(1, W - 1), rng.randrange(2, H - 1)
    if not (1.0 <= dist_field[y, x] < 2.0) or exclude[y, x] or occ[y, x] or road[y, x]: continue
    if rng.random() < .3: emit(y * 16, rng.choice(FLOWERS), x * 16, y * 16, "decor"); exclude[y, x] = True


# ======================================================================================= export
# Wild ground is generated from the same masks used to paint the map. It excludes all fixed features,
# landmark yards and the three open fields, so an obstacle can never be dealt on top of those features.
fixed_ground = water | road | bridge | pier | glade | occ | treeline_tiles
# `occ` includes the three fields to keep props off them, but fields are still player-hoeable.
hoeable = (~fixed_ground) | field
wild = np.zeros((H, W), bool)
wild[1:H - 1, 1:W - 1] = True
wild &= hoeable & ~field
EXIT = {"to": "homestead", "x": 0, "y": 224, "w": 10, "h": 32, "spawn": {"x": 1000, "y": 538}}
SPAWN = {"x": 40, "y": 240}
gate = (0, 200, 90, 280)                 # no tree crown over the way in
def over_gate(r):
    return r["kind"] == "tree" and r["lx"] < gate[2] and r["lx"] + r["im"].width > gate[0] and r["ty"] < gate[3] and r["ty"] + r["im"].height > gate[1]
objs = [r for r in objs if not over_gate(r)]
ring = (XS == 0) | (YS == 0) | (XS == W - 1) | (YS == H - 1)
def footprint(rec):
    im, lx, ty, kind = rec["im"], rec["lx"], rec["ty"], rec["kind"]
    w, h = im.size; bottom = ty + h
    if kind == "tree": return {((lx + w // 2) // T, (int(rec["base"]) - 1) // T)}
    if kind == "prop":
        return {(tx, (bottom - 1) // T) for tx in range((lx + 2) // T, max((lx + 2) // T, (lx + w - 3) // T) + 1)}
    return set()
kept = sorted(objs, key=lambda r: r["base"])
canvas.resize((W * T * 2, H * T * 2), Image.NEAREST).save(f"{OUT}/ground-0.png", optimize=True)
frames, uniq = {}, []
def frame_of(im, preferred=None):
    key = hashlib.md5(im.size[0].to_bytes(2, "big") + im.tobytes()).hexdigest()
    if key not in frames: frames[key] = preferred or f"f{len(frames)}_0"; uniq.append((frames[key], im))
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
# Atlas-only LimeZu art for server-dealt clearable growth. These are not area props and do not block placement.
# (added under their own names even when the same picture is already a prop frame, so the names always exist)
for index, path in enumerate(ROCKS[:4]): uniq.append((f"land-boulder-{index}", img(path)))
for index, path in enumerate(BUSH[:6]): uniq.append((f"land-scrub-{index}", img(path)))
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
gx0, gy0 = EXIT["x"] // T, EXIT["y"] // T
gate_tiles = np.zeros((H, W), bool); gate_tiles[gy0:gy0 + 2, 0:3] = True
blocked_mask = (water & ~bridge & ~pier) | (((crown >= 2) | ring) & ~gate_tiles & ~road & ~bridge)
blocked = [[int(x), int(y)] for y, x in zip(*np.where(blocked_mask))]

film = erode(water, 1) & ~bridge & ~pier
fy, fx = np.where(water)
wx0, wy0, wx1, wy1 = int(fx.min()), int(fy.min()), int(fx.max()) + 1, int(fy.max()) + 1
m_ = np.zeros(((wy1 - wy0) * 32, (wx1 - wx0) * 32, 4), np.uint8)
m_[..., 0] = np.kron(film[wy0:wy1, wx0:wx1], np.ones((32, 32), bool)) * 255
m_[..., 3] = 255
Image.fromarray(m_, "RGBA").save(f"{OUT}/water.png", optimize=True)
WATER_BOX = {"x": wx0 * T, "y": wy0 * T, "w": (wx1 - wx0) * T, "h": (wy1 - wy0) * T}
meadow = [[int(x), int(y)] for y, x in zip(*np.where(grass_open & ~ring & (crown == 0) & (N3 > .55)))]
pond = [[int(x), int(y)] for y, x in zip(*np.where(water))]
area = {"name": "empire", "width": W, "height": H, "tile": T, "frames": 1, "spawn": SPAWN, "props": props, "npcs": [],
        "blocked": blocked, "indoor": False, "zones": [], "exits": [EXIT], "lights": [], "emitters": [],
        "ambient": {"meadow": meadow, "pond": pond, "canopies": []}, "water": WATER_BOX}
json.dump(area, open(f"{OUT}/area.json", "w"), separators=(",", ":"))
def rows(mask): return ["".join("1" if mask[y, x] else "0" for x in range(W)) for y in range(H)]
open(f"{REPO}/lib/stackacres/far-field-ground.ts", "w").write(f'''/**
 * GENERATED by art/stackacres-td/limezu/farfield.py. Do not edit by hand.
 * One string per Far Field row: "1" is wild ground where the server may deal
 * clearable trees, boulders and scrub; "0" is a fixed feature or one of the
 * three open fields. The map and this grid are produced together.
 */

export const FAR_FIELD_MAP_WIDTH = {W};
export const FAR_FIELD_MAP_HEIGHT = {H};
export const FAR_FIELD_WILD_ROWS: readonly string[] = [
{",\n".join(f'  "{row}"' for row in rows(wild))},
];
export const FAR_FIELD_HOEABLE_ROWS: readonly string[] = [
{",\n".join(f'  "{row}"' for row in rows(hoeable))},
];

import {{ EMPIRE_MAP }} from "./empire-buildings";

export const FAR_FIELD_MAP_X = 128;
export const FAR_FIELD_WIDTH = EMPIRE_MAP.width;
export const FAR_FIELD_HEIGHT = EMPIRE_MAP.height;

export function isFarFieldPlaneTile(mx: number, my: number): boolean {{
  return mx >= FAR_FIELD_MAP_X && mx < FAR_FIELD_MAP_X + FAR_FIELD_WIDTH && my >= 0 && my < FAR_FIELD_HEIGHT;
}}

export function isFarFieldHoeable(fx: number, fy: number): boolean {{
  if (fx < 0 || fy < 0 || fx >= FAR_FIELD_WIDTH || fy >= FAR_FIELD_HEIGHT) return false;
  if (FAR_FIELD_HOEABLE_ROWS[fy]?.[fx] !== "1") return false;
  if (fx === 0 || fy === 0 || fx === FAR_FIELD_WIDTH - 1 || fy === FAR_FIELD_HEIGHT - 1) return false;
  const key = `${{fx}},${{fy}}`;
  return !EMPIRE_MAP.blocked.has(key) && !EMPIRE_MAP.keepClear.has(key);
}}
''')
open_tiles = int((~blocked_mask).sum()) - len(blockers)
print("exported:", len(props), "props,", len(uniq), "frames, atlas", SHEET_W, "x", SHEET_H, "| open tiles about", open_tiles)
