"""Build the StackAcres City from the LimeZu Modern Exteriors and Modern Farm packs.

Reads extracted ``mfarm/`` and ``mext/`` packs from the first argument. Writes the City's ground, props,
water and area files under ``public/stackacres-td/areas/city/``. It also writes ``city-anchors.json``
next to this script for moving townsfolk stations. Run:

    python3 -I art/stackacres-td/limezu/city.py <packs dir> <repo root>

68 x 64 tiles: a paved town. Asphalt streets with raised sidewalks, a grey-paved market plaza with
stalls round a fountain, homes with front lawns in the north, shops and a cafe round the plaza, the civic
market hall south of it, worker homes and a harbour with a fishing pier in the south-east, a feed
store and workshop yard on the industrial east side, and a park with the chapel in the south-west."""
import glob, hashlib, json, math, os, random, sys
import numpy as np
from PIL import Image

sys.path.insert(0, os.path.dirname(__file__))
from autotile import Block, paint_padded

BASE, REPO = sys.argv[1], sys.argv[2]
W, H, T = 68, 64, 16
MF = f"{BASE}/mfarm/16x16"; SF = f"{MF}/Single_Files_16x16"
ME = f"{BASE}/mext/Modern_Exteriors_16x16/ME_Theme_Sorter_16x16"
AUTO = f"{MF}/Autotiles_16x16/Autotiles_Godot_16x16.png"
EAUTO = f"{BASE}/mext/Modern_Exteriors_16x16/Autotiles_16x16/Godot_Autotiles_16x16.png"
OUT = f"{REPO}/public/stackacres-td/areas/city"
rng = random.Random(23)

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
N1, N2, N3 = smooth_noise(7, 4), smooth_noise(3, 5), smooth_noise(11, 6)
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
def grow(m, k=1):
    out = m.copy()
    for _ in range(k):
        p = np.pad(out, 1, mode='edge'); out = out | p[:-2, 1:-1] | p[2:, 1:-1] | p[1:-1, :-2] | p[1:-1, 2:]
    return out
def mask_of(pts, r, var=.35):
    m = np.zeros((H, W), bool); stroke(m, pts, r, var); return m

# ---- the plan
# where the town stops and the trees begin: a ragged band round the edge, open where the road comes in
edge_depth = np.minimum.reduce([XS - (1.4 + N1 * 1.2), (W - 1 - XS) - (1.0 + N1 * 1.2), YS - (5.0 + N2 * 1.4), (H - 1 - YS) - (.6 + N2 * .8)])
town = edge_depth > 0
# the harbour: a basin in the south-east opening off the east edge, with a pier into it
water = tidy(ellipse(52, 60.5, 15, 4.4, .25) | ellipse(64, 59.5, 6, 3.4, .2), 1)
water &= YS >= 55
PIER = (49, 55, 51, 62)                 # x0, y0, x1, y1 tiles
pier = np.zeros((H, W), bool); pier[PIER[1]:PIER[3], PIER[0]:PIER[2]] = True
# streets: asphalt, a road's width, bending through the town
road = np.zeros((H, W), bool)
def street(x0, y0, x1, y1):
    """a straight run of road, the box between two points widened to a road's width"""
    m = np.zeros((H, W), bool); m[min(y0, y1):max(y0, y1) + 1, min(x0, x1):max(x0, x1) + 1] = True; return m
road |= street(54, 23, 69, 25)                  # in from the Homestead road
road |= street(53, 23, 55, 41) | street(40, 39, 55, 41)     # down the east side to the worker homes
road |= street(8, 35, 22, 37) | street(8, 35, 10, 45)       # out west past the inn to the park
road |= street(20, 20, 22, 27) | street(1, 20, 22, 22)      # up to the north-west houses
road |= street(20, 13, 47, 15) | street(20, 13, 22, 21)     # the service lane behind the shops, in off the north-west street
road |= street(40, 10, 47, 15)                              # the loading yard at its end, room for a van to turn
road |= street(26, 56, 34, 58)                              # residents' parking by the harbour green
road = tidy(road, 2)
for _ in range(2):                                          # round the corners off
    p_ = np.pad(road, 1, mode='edge').astype(int)
    n_ = sum(p_[1 + dy:1 + dy + H, 1 + dx:1 + dx + W] for dy in (-1, 0, 1) for dx in (-1, 0, 1))
    road = np.where(road, n_ >= 5, n_ >= 6)
road &= town & ~water
# the market plaza: grey paving, irregular, the town's middle
plaza = (((XS + .5 - 33.5) / 11.5) ** 4 + ((YS + .5 - 31.6) / 6.2) ** 4 < 1) & town & ~road
# grass: only where it is meant to be. The park in the south-west, gardens in front of the homes, planted beds
park = tidy(ellipse(9, 54, 8.5, 6.5, .35), 2) & town
gardens = np.zeros((H, W), bool)
for (x0, y0, x1, y1) in [(1, 4, 24, 20), (44, 4, 68, 23), (1, 27, 10, 40), (16, 52, 25, 64), (35, 43, 46, 46), (57, 27, 67, 35), (23, 5, 27, 12), (37, 5, 40, 10), (26, 59, 37, 64), (1, 40, 8, 45)]:
    gardens[y0:y1, x0:x1] = True                                              # residential lots and a green strip by the hall
gardens = tidy(gardens & (N2 > .25) | gardens & erode(gardens, 1), 1)
beds = np.zeros((H, W), bool)
for (x0, y0, x1, y1) in [(21, 27, 23, 29), (44, 30, 46, 32), (30, 38, 33, 39), (36, 38, 39, 39)]:
    beds[y0:y1, x0:x1] = True
DOORS = [(4.2, 17.6), (10.4, 17.8), (18.0, 17.6), (51.6, 21.0), (62.0, 21.0), (4.6, 34.0), (5.0, 60.4)]
door_paths = np.zeros((H, W), bool)
for (dx, dy) in DOORS:
    door_paths |= mask_of([(dx, dy - .5), (dx, dy + 3.5)], .7, 0)
grassy = (park | gardens | beds) & ~road & ~water & ~door_paths
# footpaths through the park: paving laid over its grass
park_paths = mask_of([(15, 48.6), (11, 50.6), (7.6, 54), (8.4, 58.6), (12.8, 60.2), (15.6, 57)], .7) & park
pavement = town & ~road & ~water & ~(grassy & ~park_paths) & ~plaza

canvas = Image.new("RGBA", (W * T, H * T), (0, 0, 0, 255))
terr = img(f"{MF}/1_Terrains_16x16.png")
def tcell(cx, cy): return terr.crop((cx * 16, cy * 16, cx * 16 + 16, cy * 16 + 16))
grass = tcell(3, 2); gvar = [tcell(8, 8), tcell(10, 8), tcell(8, 12), tcell(10, 12)]
ASPHALT = img(f"{ME}/2_City_Terrains_16x16.png").crop((0, 5 * 16, 16, 6 * 16))
for y in range(H):
    for x in range(W):
        if town[y, x] and not grassy[y, x]: canvas.alpha_composite(ASPHALT, (x * 16, y * 16))
        else: canvas.alpha_composite(rng.choice(gvar) if (N3[y, x] > .55 and rng.random() < .25) else grass, (x * 16, y * 16))
paint_padded(pavement | (grassy & park_paths), Block(EAUTO, 18), canvas)     # cream sidewalks with a kerb onto the street
paint_padded(plaza, Block(EAUTO, 20), canvas)                                 # grey plaza paving
paint_padded(grassy & ~park_paths & town, Block(EAUTO, 5, by_alpha=True), canvas)   # lawns laid over the paving
paint_padded(water, Block(AUTO, 2), canvas)
PLANK = ext("11_Camping_Singles_16x16", "Camping_16x16_Pier_11")
for (y, x) in zip(*np.where(pier)): canvas.alpha_composite(PLANK.crop((0, 0, 16, 16)), (x * 16, y * 16))
TERR = f"{ME}/1_Terrains_and_Fences_Singles_16x16/ME_Singles_Terrains_and_Fences_16x16_"
def cover(im): return (np.asarray(im)[..., 3] > 0).mean()
PGRASS = [i for i in (img(f) for f in sorted(glob.glob(TERR + "Props_Grass_[0-9]*.png"))) if cover(i) < .6]
for _ in range(500):
    x, y = rng.randrange(W), rng.randrange(H)
    if (~town | park)[y, x] and not water[y, x] and rng.random() < .5:
        canvas.alpha_composite(rng.choice(PGRASS), (x * 16 + rng.randint(-4, 4), y * 16 + rng.randint(-4, 4)) if x > 0 and y > 0 else (x * 16, y * 16))
# ---- props
occ = water | road
bldocc = np.zeros((H, W), bool)          # where buildings stand, for keeping walkways between them clear
objs = []
def emit(base, im, lx, ty, kind="prop", tag=None):
    objs.append({"base": base, "im": im, "lx": int(lx), "ty": int(ty), "kind": kind, "tag": tag, "building": False})
    return objs[-1]
def put(sprite, cx, bottom, block=True, pad=1, tag=None, kind=None, trim=True):
    im = sprite; bb = im.getbbox()
    if trim and bb: im = im.crop(bb)
    left = int(round(cx * 16 - im.width / 2)); top = int(round(bottom * 16 - im.height))
    rec = emit(bottom * 16, im, left, top, kind or ("prop" if block else "soft"), tag)
    if block:
        x0, x1 = int(left // 16), int((left + im.width) // 16); y0, y1 = int((top + im.height * .5) // 16), int(bottom)
        occ[max(0, y0 - pad):min(H, y1 + pad + 1), max(0, x0 - pad):min(W, x1 + pad + 1)] = True
        if im.width >= 64 or im.height >= 64: bldocc[max(0, int((top + 12) // 16)):min(H, y1 + 1), max(0, x0):min(W, x1 + 1)] = True
    return rec
def mid(rec): return rec["lx"] + rec["im"].width // 2
def foot(rec): return rec["ty"] + rec["im"].height
def garden(n): return ext("17_Garden_Singles_16x16", f"Garden_16x16_{n}")
def camp(n): return ext("11_Camping_Singles_16x16", f"Camping_16x16_{n}")
def cityprop(n): return ext("3_City_Props_Singles_16x16", f"City_Props_16x16_{n}")
def tryput(fn, *a, **k):
    try: return put(fn(), *a, **k)
    except FileNotFoundError: return None

# residential north-west: three homes up the lane, each behind a front lawn
home_recs = {}
home_recs["manager"] = put(house("Victorian_House_7"), 4.2, 17.6, tag="home:manager", trim=False, pad=0)
home_recs["mabel"] = put(villa(1), 10.4, 17.8, tag="home:mabel", trim=False, pad=0)
# Gus stands a little west so a two-tile walk runs up beside the tailor to the service lane.
home_recs["gus"] = put(prop("Farmer_House_1"), 18.0, 17.6, tag="home:gus", trim=False, pad=0)
# residential north-east: a terrace and a villa above the Homestead road
home_recs["priya"] = put(house("Terraced_House_1"), 51.6, 21.0, tag="home:priya", trim=False, pad=0)
home_recs["hank"] = put(villa(3), 62.0, 21.0, tag="home:hank", trim=False, pad=0)
# commercial: the plaza's north side, set back by different amounts
ROOF_RED = module("Roof_2"); ROOF_GOLD = module("Roof_3"); ROOF_GREY = module("Roof_6")
tailor = put(stack(ROOF_RED, module("Ground_Floor_Shop_1")), 28.0, 25.0, tag="tailor", trim=False, pad=0)
grocery = put(ext("9_Shopping_Center_and_Markets_Singles_16x16", "Shopping_Center_and_Markets_16x16_Market_Medium_1"), 35.0, 25.0, tag="grocery", trim=False, pad=0)
bakery = put(stack(ROOF_GOLD, module("Ground_Floor_Bakery_1")), 42.6, 26.0, tag="bakery", trim=False, pad=0)
inn = put(villa(5), 15.6, 34.8, tag="inn", trim=False, pad=0)
# set down off the bakery so the plaza opens to the north-east
cafe = put(stack(ROOF_GREY, module("Ground_Floor_Ice_Cream_Shop_1")), 48.6, 36.4, trim=False, pad=0)
home_recs["tomas"] = put(prop("Farmer_House_1").transpose(Image.FLIP_LEFT_RIGHT), 4.6, 34.0, tag="home:tomas", trim=False, pad=0)
# civic: the market hall south of the plaza, on its own forecourt
hall = put(house("Victorian_House_5"), 27.0, 54.0, tag="markethall", trim=False, pad=0)
post = put(img(f"{ME}/22_Post_Office_Singles_16x16/22_Post_Office_16x16_Building_1.png"), 32.0, 12.8, trim=False, pad=0)
# industrial and harbour: worker homes, the feed store and the workshop yard
# Two-tile passages down to the quay: west of the row, between the second and third homes, and before the mill.
row = [put(stack(module(r), module(f"Ground_Floor_Condo_{g}")), cx, by, tag="millrow", trim=False, pad=0)
       for r, g, cx, by in (("Roof_2", 4, 41.5, 52.6), ("Roof_1", 8, 48.5, 53.0), ("Roof_4", 12, 57.5, 52.4))]
feed = put(prop("Barn_Small"), 63.0, 38.6, trim=False, pad=0)
home_recs["lena"] = put(villa(4), 5.0, 60.4, tag="home:lena", trim=False, pad=0)
chapel = put(ext("19_Graveyard_Singles_16x16", "Graveyard_16x16_Grace_Chapel"), 4.6, 45.0, tag="chapel", trim=False, pad=0)
mill = put(house("Post_Apocalyptic_House_Wind_Mill"), 65.0, 53.4, tag="mill", trim=False, pad=0)
put(prop("Fish_Sign_Market_Stand"), 41.0, 54.6, tag="crane")

for rec in [*home_recs.values(), tailor, grocery, bakery, inn, cafe, hall, post, *row, feed, chapel, mill]: rec["building"] = True

# the plaza: fountain in the middle, the well and notice board, six stalls, benches, planted trees
cross = put(garden("Fountain_2_1"), 33.0, 32.0, tag="cross")
well = put(prop("Well_Stone"), 28.8, 30.2, tag="well")
board = put(prop("Sign_2"), 22.6, 29.0, tag="noticeboard")
STALLS = ["Market_Stand_Blue_Big", "Market_Stand_Green_Big", "Market_Stand_Pink_Big", "Market_Stand_Yellow_Big", "Market_Stand_Green_Small", "Market_Stand_Blue_Small"]
# two clear tiles between the big stalls so nobody walks the long way round to a stall's front
STALL_AT = [(26.0, 36.0), (33.3, 36.0), (40.6, 36.0), (41.4, 31.6), (25.6, 28.0), (25.6, 32.6)]
stall_recs = [put(prop(n), x, y, tag=f"stall:{i}") for i, (n, (x, y)) in enumerate(zip(STALLS, STALL_AT), 1)]
BENCH = cityprop("Bench_1")
benches = [put(BENCH, x, y, pad=0) for (x, y) in [(26.0, 38.8), (40.6, 38.8)]]      # on the pavement below the stalls
# the weekend garage sale on the plaza's two side bays: tables of goods, blankets laid out, boxes, a signboard
def sale(n): return ext("6_Garage_Sales_Singles_16x16", f"Garage_Sales_16x16_{n}")
for n, x, y, b in [("Table_3", 13.0, 40.2, True), ("Cloth_3", 14.4, 41.8, False), ("Box_3", 15.2, 40.4, True), ("Signboard_1", 11.6, 39.8, True)]:
    tryput(lambda n=n: sale(n), x, y, block=b, pad=0)
LAMP = cityprop("Street_Lamp_2")
lamps = [put(LAMP, x, y, pad=0) for (x, y) in [(23.6, 26.0), (51.8, 28.0), (60.0, 27.4), (6.0, 23.0), (17.6, 38.4),
                                               (34.4, 46.8), (53.0, 55.2), (60.0, 55.4)]]

propocc = occ & ~road & ~water
FRONTS = [(mid(r), foot(r)) for r in [*home_recs.values(), inn, tailor, grocery, bakery, cafe, hall, *row, feed, post, chapel]]
# street trees in planters along the kerb, every few tiles, where nothing else stands
kerb = grow(road, 1) & ~road & pavement & ~grow(plaza, 2) & (YS > 16) & ~((XS < 20) & (YS > 42))
kerb &= ~((XS >= 39) & (XS <= 51) & (YS >= 41) & (YS <= 43))        # the Supply Truck's loading bay below the market
last = []
for (y, x) in sorted(zip(*np.where(kerb)), key=lambda t: (t[1] * 7 + t[0] * 13) % 101):
    if propocc[max(0, y - 1):y + 2, max(0, x - 1):x + 2].any() or any(abs(x - a) + abs(y - b) < 6 for a, b in last): continue
    if any(abs(x * 16 + 8 - fx) < 64 and 0 <= y * 16 - fy < 80 for fx, fy in FRONTS): continue      # never in front of a door
    # never in or at the mouth of a walkway between two buildings
    if any(not bldocc[r, x:x + 2].any() and bldocc[r, max(0, x - 3):x].any() and bldocc[r, x + 2:x + 5].any() for r in range(max(0, y - 3), min(H, y + 4))): continue
    off = .5 if road[y, x - 1] else -.5 if x + 1 < W and road[y, x + 1] else 0          # the pot sits on the kerb, clear of the road
    if tryput(lambda: cityprop("Tree_10"), x + .5 + off, y + 1.0, pad=1): last.append((x, y))

# outside the shops and the cafe: tables, pots, crates, signs
for (n, x, y) in [("Bush_Potted_3", 31.4, 25.6), ("Bush_Potted_5", 52.4, 34.6)]:
    tryput(lambda n=n: garden(n), x, y, pad=0)
tryput(lambda: prop("Crate_Brown_Apples"), 38.8, 25.6, pad=0)
# front gardens: flowers and a mailbox at each home
for (n, x, y) in [("Big_Red_Flower", 2.4, 19.0), ("Big_Yellow_Flower", 8.4, 19.0), ("Big_Pink_Flower", 14.6, 19.0), ("Big_White_Flower", 22.4, 19.0),
                  ("Big_Sunflower", 46.0, 22.0), ("Big_Red_Flower", 57.0, 22.0), ("Big_Yellow_Flower", 65.4, 22.0)]:
    tryput(lambda n=n: garden(n), x, y, block=False)
# the feed store's yard and the workshop yard beside it
for (n, x, y, b) in [("Sign_1_Market_Stand", 58.6, 39.4, False), ("Box_Load", 59.4, 41.4, True), ("Raw_Bale_Small", 66.0, 40.0, False),
                     ("Canopy_Big", 65.0, 45.4, True), ("Woodwork_Crafting_Table_Full", 64.8, 45.2, True)]:
    tryput(lambda n=n: prop(n), x, y, block=b, pad=0)
tryput(lambda: garden("Big_Wood_Cart_Full_2"), 61.0, 41.0, pad=0)
# the harbour: crates and fish boxes, a bollard or two
for (n, x, y) in [("Crate_Brown_Empty", 36.6, 56.4)]:
    tryput(lambda n=n: prop(n), x, y, pad=0)
for i, (x, y) in enumerate([(43.2, 56.6), (57.0, 55.4)]):
    tryput(lambda i=i: camp(f"Fish_Crate_{i + 1}"), x, y, pad=0)
# the harbour: bollards, a lamp, barrels and buoys; the hall's forecourt: planters and benches
for (n, x, y) in [("Pier_Barrel_1", 35.0, 56.0), ("Life_Buoy_1", 49.0, 55.0), ("Pier_Barrel_2", 56.6, 55.6)]:
    tryput(lambda n=n: camp(n), x, y, block=False)
for (x, y) in [(20.0, 54.0), (34.6, 58.6)]:
    tryput(lambda: cityprop("Tree_13"), x, y, pad=0)
for (x, y) in [(23.0, 55.4), (29.0, 55.4)]:
    tryput(lambda: cityprop("Bench_1"), x, y, block=False)
for (x, y) in [(58.4, 30.0), (62.0, 29.0), (65.4, 30.6), (60.2, 33.4), (64.0, 33.8)]:
    tryput(lambda: prop("Fruit_Tree_Apple_Ripe_Big" if (x * 10) % 3 else "Fruit_Tree_Peach_Ripe_Big"), x, y, pad=0)

# ---- personality: what each place does, shown by what stands outside it
def put_soft(fn, x, y):
    try: return put(fn(), x, y, block=False)
    except FileNotFoundError: return None
def fence_rect(x0, y0, x1, y1, gaps=(), FENCE="Fence_1"):
    """a garden fence round tiles x0..x1, y0..y1, open at the gap tiles"""
    for x in range(x0, x1 + 1):
        for y in (y0, y1):
            if (x, y) in gaps: continue
            part = ("Top" if y == y0 else "Bottom") + "_" + ("Left" if x == x0 else "Right" if x == x1 else "Middle")
            emit(y * 16 + 14, house(f"{FENCE}_{part}"), x * 16, y * 16, "prop"); occ[y, x] = True
    for y in range(y0 + 1, y1):
        for x in (x0, x1):
            if (x, y) in gaps: continue
            emit(y * 16 + 14, house(f"{FENCE}_Middle_" + ("Left" if x == x0 else "Right")), x * 16, y * 16, "prop"); occ[y, x] = True
# residential gardens: fenced back gardens behind the north-west homes, with sheds, a washing line and a patio
fence_rect(1, 5, 19, 15, gaps={(1, 10), (19, 10)})
for (n, x, y) in [("Brown_Wood_Storage", 3.0, 9.6), ("Red_White_Wood_Storage", 21.0, 9.4)]:
    tryput(lambda n=n: garden(n), x, y, pad=0)
put_soft(lambda: cityprop("Hanging_Clothes_1"), 8.6, 8.0)
put_soft(lambda: cityprop("Hanging_Clothes_2"), 15.6, 8.4)
for (n, x, y) in [("Blue_Big_Bird_House", 6.0, 12.0), ("Red_Big_Bird_House", 17.4, 12.2)]:
    put_soft(lambda n=n: garden(n), x, y)
tryput(lambda: house("Modern_House_Tiny_Table_With_Drinks_1"), 12.4, 12.6, pad=0)
put_soft(lambda: camp("Chair_3"), 11.2, 12.6); put_soft(lambda: camp("Chair_4"), 13.6, 12.6)
# north-east: a fenced yard behind the terrace and the villa, a vegetable bed and a shed
fence_rect(45, 6, 66, 14, gaps={(45, 10), (66, 10)}, FENCE="Fence_5")
tryput(lambda: garden("White_Wood_Storage"), 47.4, 9.6, pad=0)
put_soft(lambda: cityprop("Hanging_Clothes_3"), 58.0, 8.6)
for (x, y) in [(60.0, 12.0), (61.0, 12.0), (62.0, 12.0), (63.0, 12.0)]:
    put_soft(lambda: img(f"{SF}/Crops_16x16/Crop_Cabbage_Ripe_16x16.png"), x, y)
put_soft(lambda: garden("Pink_Big_Bird_House"), 53.0, 12.4)
# the lawns either side of the post office: a few trees, beds and a bench
for (n, x, y) in [("Fruit_Tree_Apple_Ripe_Big", 24.6, 9.0)]:
    tryput(lambda n=n: prop(n), x, y, pad=0)
for (n, x, y) in [("Big_Red_Flower", 23.6, 11.4), ("Big_White_Flower", 26.4, 11.6), ("Big_Yellow_Flower", 37.6, 9.4)]:
    put_soft(lambda n=n: garden(n), x, y)
# Tomas's side yard
put_soft(lambda: garden("Big_Sunflower"), 2.6, 38.6); put_soft(lambda: garden("Big_Sunflower"), 6.6, 38.6)

# the shops say what they sell
put_soft(lambda: cityprop("Hanging_Clothes_1"), 24.6, 26.4)                                    # tailor: a rack of clothes out front
put_soft(lambda: prop("Sign_1_Market_Stand"), 30.0, 26.2)
for (n, x, y) in [("Basket_Apple", 32.0, 26.0), ("Basket_Orange", 33.0, 26.2), ("Basket_Lemon", 37.0, 26.0), ("Basket_Peach", 38.0, 26.2)]:
    put_soft(lambda n=n: prop(n), x, y)                                                         # grocery: baskets of fruit
for (n, x, y) in [("Bread_Pot_1_Stone_Oven", 40.4, 26.8), ("Bread_Pot_2_Stone_Oven", 44.8, 26.8)]:
    put_soft(lambda n=n: prop(n), x, y)                                                         # bakery: loaves cooling
put_soft(lambda: prop("Sign_2_Market_Stand"), 45.6, 27.0)
for (n, x, y) in [("Brown_Barrel_1", 10.6, 30.6), ("Brown_Barrel_2", 11.6, 30.8)]:
    put_soft(lambda n=n: cityprop(n), x, y)                                                     # inn: beer barrels by the door
for (n, x, y) in [("22_Post_Office_Big_Blue_Mailbox", 27.8, 13.4), ("22_Post_Office_Red_Mailbox_1_Front", 36.2, 13.4)]:
    put_soft(lambda n=n: img(f"{ME}/22_Post_Office_Singles_16x16/{n}_16x16.png" if os.path.exists(f"{ME}/22_Post_Office_Singles_16x16/{n}_16x16.png") else f"{ME}/22_Post_Office_Singles_16x16/{n}.png"), x, y)
for (n, x, y) in [("Raw_Bale_Big", 60.4, 39.6), ("Hay_Dry_Pile_Small", 66.0, 38.8), ("Basket_Empty", 59.6, 41.6)]:
    put_soft(lambda n=n: prop(n), x, y)                                                         # feed store: bales and hay
for (n, x, y) in [("Big_Red_Flower_Vase", 21.6, 52.6), ("Big_Yellow_Flower_Vase", 30.4, 52.6)]:
    put_soft(lambda n=n: garden(n), x, y)                                                       # market hall: flowers either side of the steps

# ---- how the town works: deliveries round the back, bins out for collection, cars parked off the plaza
def veh(n): return ext("10_Vehicles_Singles_16x16", f"Vehicles_16x16_{n}")
def tryput_img(path, x, y, block=True):
    try: return put(img(path), x, y, block=block, pad=0)
    except FileNotFoundError: return None
PO = f"{ME}/22_Post_Office_Singles_16x16/22_Post_Office_16x16_"
for (n, x, y) in [("Dumpster_1", 30.6, 16.0), ("Dumpster_3", 38.6, 16.4), ("Trashbin_2", 26.4, 16.0), ("Trashbin_5", 41.2, 16.8)]:
    tryput(lambda n=n: cityprop(n), x, y, pad=0)                                    # bins behind the shops
for (n, x, y) in [("Stacked_Material_3", 28.0, 16.0), ("Stacked_Material_5", 33.6, 16.4)]:
    tryput(lambda n=n: ext("8_Worksite_Singles_16x16", f"Worksite_16x16_{n}"), x, y, pad=0)   # pallets waiting to go in
for (n, x, y) in [("Box_Load", 35.4, 16.4), ("Crate_Dark_Brown_Empty", 43.6, 16.8)]:
    tryput(lambda n=n: prop(n), x, y, pad=0)
for (n, x, y) in [("Car_Up_1", 27.6, 58.0), ("Car_Up_5", 30.0, 58.0), ("Car_Up_9", 32.4, 58.0)]:
    tryput(lambda n=n: veh(n), x, y, pad=0)                                         # residents' cars
for (n, x, y) in [("Trashbin_1", 3.0, 22.6), ("Trashbin_3", 14.8, 22.6), ("Trashbin_4", 45.0, 23.0), ("Trashbin_6", 58.0, 23.0)]:
    put_soft(lambda n=n: cityprop(n), x, y)                                         # wheelie bins out at the kerb
for (n, x, y) in [("Dumpster_2", 57.4, 42.2), ("Stacked_Material_1", 62.6, 42.4)]:
    tryput(lambda n=n: cityprop(n) if n.startswith("Dumpster") else ext("8_Worksite_Singles_16x16", f"Worksite_16x16_{n}"), x, y, pad=0)
for (n, x, y) in [("Boat_1_Right_1", 46.0, 58.6), ("Boat_2_Left_1", 55.4, 60.6)]:
    put_soft(lambda n=n: veh(n), x, y)                                              # boats tied up by the pier

# the harbour at work: ropes, crates and nets, buoys and fishing gear on the pier
for (n, x, y) in [("Rope_1", 39.0, 56.4), ("Pier_Crates_1", 37.6, 56.6), ("Pier_Crates_3", 55.4, 55.8), ("Pier_Clothes_2", 58.6, 55.2), ("Rope_2", 52.6, 55.4)]:
    put_soft(lambda n=n: camp(n), x, y)
for (n, x, y) in [("Pier_Props_13", 49.4, 56.0), ("Fish_Bucket_1", 50.6, 56.0)]:
    put_soft(lambda n=n: camp(n), x, y)
for (x, y) in [(44.0, 59.6), (57.0, 60.4), (61.0, 58.0)]:
    put_soft(lambda: camp("Buoy_1"), x, y)

# the park: a pergola, flower beds, benches, the chapel's churchyard
tryput(lambda: garden("Pergola_Structure"), 15.6, 57.0, pad=0)
for (n, x, y) in [("Big_Red_Flower_Vase", 3.6, 55.0), ("Big_Yellow_Flower_Vase", 17.0, 55.4)]:
    tryput(lambda n=n: garden(n), x, y, pad=0)
tryput(lambda: garden("Flowers_Bench_Horizontal"), 9.0, 49.6, pad=0)
GRAVES = sorted(glob.glob(f"{ME}/19_Graveyard_Singles_16x16/ME_Singles_Graveyard_16x16_Small_Grey_Tombstone_*.png"))
for i, (x, y) in enumerate([(11.0, 44.2), (13.0, 44.4), (15.0, 44.2), (16.6, 45.8), (11.6, 47.6)]):
    put(img(GRAVES[i % len(GRAVES)]), x, y, block=False)
# iron railings round the park and the churchyard, open where the paths come in
rail = park & ~erode(park, 1) & ~grow(park_paths, 1) & ~road & ~water & town
paint_padded(rail, Block(EAUTO, 16, by_alpha=True), canvas)
occ |= rail

# ---- trees: a ragged band round the town, trees inside the park
exclude = occ.copy() | (town & ~park)
dist_open = np.full((H, W), 99.0)
oy, ox = np.where(road | water | (town & ~park))
for y in range(H):
    for x in range(W): dist_open[y, x] = np.min(np.hypot(oy - y, ox - x))
placed = []
def free(x, y, r, gap=.4, near=1.0):
    if not (-2 <= x < W + 2 and 0 <= y < H + 4): return False
    xi, yi = min(W - 1, max(0, int(x))), min(H - 1, max(0, int(y)))
    if dist_open[yi, xi] < near or exclude[max(0, yi - 1):yi + 1, max(0, xi - 1):xi + 2].any(): return False
    return all((x - px) ** 2 + (y - py) ** 2 > (r + pr) ** 2 * gap for px, py, pr in placed)
def add_tree(x, y, name, r):
    placed.append((x, y, r)); t = tree(name)
    if rng.random() < .5: t = t.transpose(Image.FLIP_LEFT_RIGHT)
    emit(y * 16, t, x * 16 - t.width / 2, y * 16 - t.height + 6, "tree")
OAKS = [("Tree_Oak_Green_Big", 2.5), ("Tree_Oak_Green_Medium", 2.1), ("Tree_Oak_Blue_Green_Big", 2.5)]
PINES = [("Tree_Pine_Dark_Green_Medium", 1.8), ("Tree_Pine_Green_Small", 1.6), ("Tree_Pine_Dark_Green_Big", 2.0)]
BIRCH = [("Tree_Birch_Green_Medium", 1.8), ("Tree_Birch_Yellow_Medium", 1.8)]
for _ in range(9000):
    x, y = rng.uniform(-1, W + 1), rng.uniform(0, H + 3)
    xi, yi = min(W - 1, max(0, int(x))), min(H - 1, max(0, int(y)))
    if town[yi, xi]: continue
    name, r = rng.choice(PINES + OAKS)
    if free(x, y, r, .36, .6): add_tree(x, y, name, r)
for (x, y) in [(3.4, 52.4), (17.6, 58.6)]:
    if free(x, y, 1.8, .3, 0): add_tree(x, y, rng.choice(OAKS + BIRCH)[0], 1.8)
FLOWERS = [img(f"{SF}/Props_and_Buildings_16x16/Grass_Tufts_Flowers_{i}.png") for i in range(1, 12)]
for _ in range(1600):
    x, y = rng.randrange(1, W - 1), rng.randrange(1, H - 1)
    if not (park | gardens)[y, x] or occ[y, x] or park_paths[y, x]: continue
    if rng.random() < .25: emit(y * 16, rng.choice(FLOWERS), x * 16, y * 16, "decor")

# ======================================================================================= export
ring = (XS == 0) | (YS == 0) | (XS == W - 1) | (YS == H - 1)
def footprint(rec):
    im, lx, ty, kind = rec["im"], rec["lx"], rec["ty"], rec["kind"]
    w, h = im.size; bottom = ty + h
    if kind == "tree": return {((lx + w // 2) // T, (int(rec["base"]) - 1) // T)}
    if kind == "prop":
        big = h >= 64 or w >= 64
        # A building blocks all of itself but a roof lip, so nobody walks over the back of a roof.
        depth = max(12, h - 12) if rec["building"] else min(int(h * .5), 80) if big else 12
        x0, x1 = (lx + (3 if big else 2)) // T, (lx + w - (4 if big else 3)) // T
        if not big:
            # A small thing blocks only where its foot stands: a lamp's post, not its arm.
            a = np.asarray(im)[max(0, h - 6):, :, 3] > 0
            cols = np.where(a.any(axis=0))[0]
            if len(cols): x0, x1 = (lx + cols[0] + 1) // T, (lx + cols[-1] - 1) // T
        return {(tx, y_) for y_ in range((bottom - depth) // T, (bottom - 1) // T + 1) for tx in range(x0, max(x0, x1) + 1)}
    return set()
CLEAR = [(W * T - 140, 21 * T, W * T, 29 * T), (0, 760, 150, 900)]
def clears(rec):
    x0, y0 = rec["lx"], rec["ty"] + int(rec["im"].height * .3); x1, y1 = rec["lx"] + rec["im"].width, rec["ty"] + rec["im"].height
    return any(x0 < b[2] and x1 > b[0] and y0 < b[3] and y1 > b[1] for b in CLEAR)
objs = [r for r in objs if not (r["kind"] == "tree" and clears(r))]
kept = sorted(objs, key=lambda r: r["base"])
canvas.resize((W * T * 2, H * T * 2), Image.NEAREST).save(f"{OUT}/ground-0.png", optimize=True)

frames, uniq = {}, []
def frame_of(im):
    key = hashlib.md5(im.size[0].to_bytes(2, "big") + im.tobytes()).hexdigest()
    if key not in frames: frames[key] = f"c{len(frames)}_0"; uniq.append((frames[key], im))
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
walkway = town | pier
blocked_mask = (water & ~pier) | (((crown >= 2) | ring) & ~walkway) | rail      # nobody walks through the park railings
blocked = [[int(x), int(y)] for y, x in zip(*np.where(blocked_mask))]

# water film: red where the shimmer lies, one tile in from the banks, none under the pier
film = erode(water, 1) & ~pier
fy, fx = np.where(water)
wx0, wy0, wx1, wy1 = int(fx.min()), int(fy.min()), int(fx.max()) + 1, int(fy.max()) + 1
m_ = np.zeros(((wy1 - wy0) * 32, (wx1 - wx0) * 32, 4), np.uint8)
m_[..., 0] = np.kron(film[wy0:wy1, wx0:wx1], np.ones((32, 32), bool)) * 255
m_[..., 3] = 255
Image.fromarray(m_, "RGBA").save(f"{OUT}/water.png", optimize=True)
WATER_BOX = {"x": wx0 * T, "y": wy0 * T, "w": (wx1 - wx0) * T, "h": (wy1 - wy0) * T}

def front(rec, dx=None):
    """the spot on the street in front of a building's door"""
    w = rec["im"].width; x = rec["lx"] + (w // 2 if dx is None else dx)
    return x, rec["ty"] + rec["im"].height
gx, gy = front(grocery)
exits = [{"to": "grocery", "x": gx - 16, "y": gy, "w": 32, "h": 12, "spawn": {"x": 224, "y": 262}},
         {"to": "homestead", "x": W * T - 10, "y": 23 * T, "w": 10, "h": 3 * T, "spawn": {"x": 24, "y": 608}}]
SPAWN = {"x": W * T - 40, "y": 24 * T + 8}
zones = []
for name, rec in home_recs.items():
    x, y = front(rec); zones.append({"tag": f"door:{name}", "x": x - 8, "y": y - 16, "w": 16, "h": 16})
lights = []
for rec in [inn, tailor, grocery, bakery, hall, *home_recs.values(), *row]:
    w, h = rec["im"].size
    for fx_ in (.3, .7): lights.append({"kind": "window", "x": int(rec["lx"] + w * fx_), "y": int(rec["ty"] + h * .78)})
for rec in lamps: lights.append({"kind": "lamp", "x": rec["lx"] + rec["im"].width // 2, "y": rec["ty"] + 6})
emitters = [{"kind": "smoke", "x": int(r["lx"] + r["im"].width * .7), "y": r["ty"] + 8} for r in (inn, bakery, *list(home_recs.values())[:4])]
meadow = [[int(x), int(y)] for y, x in zip(*np.where(park & ~ring & (crown == 0)))]
pond = [[int(x), int(y)] for y, x in zip(*np.where(water & ~pier))]

# old landmark spots and their new ones: the townsfolk's stations move with the place they stand at
import subprocess
OLD = json.loads(subprocess.run(["git", "-C", REPO, "show", "f90e9be8:public/stackacres-td/areas/city/area.json"], capture_output=True, text=True, check=True).stdout)
old_tag = {}
for p_ in sorted(OLD["props"], key=lambda p_: p_["x"]):
    if p_.get("tag"): old_tag.setdefault(p_["tag"], []).append((p_["x"], p_["y"]))
def base(rec): return (mid(rec), foot(rec))
BUILT = [("home:" + n, [r]) for n, r in home_recs.items()] + [("inn", [inn]), ("tailor", [tailor]), ("grocery", [grocery]), ("bakery", [bakery]),
         ("well", [well]), ("cross", [cross]), ("noticeboard", [board]), ("markethall", [hall]), ("millrow", row), ("chapel", [chapel]), ("mill", [mill])] + \
        [(f"stall:{i}", [r]) for i, r in enumerate(stall_recs, 1)]
ANCHORS = [(f"{tag}#{k}", old_tag[tag][k], base(r)) for tag, recs in BUILT for k, r in enumerate(recs)]
ANCHORS += [
    ("road", (450, 205), (12 * T, 21 * T + 12), .75),
    ("bench-w", (178, 386), (mid(benches[0]) - 32, foot(benches[0]) + 8)), ("bench-e", (410, 442), (mid(benches[1]) + 32, foot(benches[1]) + 8)),
    ("quay", (700, 560), (46 * T, 54 * T + 4), "turn"), ("bridge", (910, 454), (W * T - 72, 24 * T + 8)),
    ("allotments", (450, 712), (14 * T, 58 * T)), ("beds-n", (420, 696), (12 * T, 57 * T)), ("beds-e", (510, 696), (16 * T, 57 * T)), ("beds-s", (420, 750), (14 * T, 59 * T + 8)),
    ("green", (130, 640), (15 * T, 51 * T)), ("yard", (262, 795), (12 * T, 46 * T + 8)), ("road-e", (620, 205), (16 * T, 21 * T + 8), .5), ("hank-stall", (604, 440), (mid(stall_recs[3]) - 4, foot(stall_recs[3]) + 32)), ("spawn", (896, 448), (SPAWN["x"], SPAWN["y"])),
]
json.dump({"anchors": [{"name": a[0], "old": list(a[1]), "new": [int(v) for v in a[2]], **({"how": a[3]} if len(a) > 3 else {})} for a in ANCHORS],
           "banks": [{"x": PIER[2] * T - 4, "y": y * T + 8, "side": "right", "maxReach": 76} for y in (57, 58)]
                    + [{"x": PIER[0] * T + 4, "y": 61 * T + 8, "side": "left", "maxReach": 76}]},
          open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "city-anchors.json"), "w"), indent=1)

area = {"name": "city", "width": W, "height": H, "tile": T, "frames": 1, "spawn": SPAWN, "props": props, "npcs": [],
        "blocked": blocked, "indoor": False, "zones": zones, "exits": exits, "lights": lights, "emitters": emitters,
        "ambient": {"meadow": meadow, "pond": pond, "canopies": []}, "water": WATER_BOX}
old = json.load(open(f"{OUT}/area.json"))
area["npcs"] = old["npcs"]          # move_city_spots.py moves these with the stations
json.dump(area, open(f"{OUT}/area.json", "w"), separators=(",", ":"))

# the grocery's way out lands on its front step
gpath = f"{REPO}/public/stackacres-td/areas/grocery/area.json"
g = json.load(open(gpath))
for e in g["exits"]:
    if e["to"] == "city": e["spawn"] = {"x": gx, "y": gy + 20}
json.dump(g, open(gpath, "w"), separators=(",", ":"))
walk = ~(blocked_mask | np.isin(np.arange(W * H).reshape(H, W), [y * W + x for x, y in blockers]))
print("exported:", len(props), "props,", len(uniq), "frames, atlas", SHEET_W, "x", SHEET_H, "| spawn", SPAWN,
      "walkable", bool(walk[SPAWN["y"] // T, SPAWN["x"] // T]), "| grocery door", (gx, gy))
