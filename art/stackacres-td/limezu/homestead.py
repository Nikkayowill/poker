"""Build the StackAcres Homestead from the LimeZu Modern Farm and Exteriors packs.

Reads extracted ``mfarm/`` and ``mext/`` packs from the first argument. Writes the Homestead's
ground, props, water and area files under ``public/stackacres-td/areas/homestead/``, plus the
hoeable, wild and walkable grids and acre list under ``lib/stackacres/``. Run:

    python3 -I art/stackacres-td/limezu/homestead.py <packs dir> <repo root>

<packs dir> holds the extracted packs as mfarm/ and mext/ (the paid zips, which are not in the repo).
64 x 52 tiles of 16px; the ground picture is written at 2x so no coordinate in the engine moves."""
import glob, math, os, random, sys
import numpy as np
from PIL import Image

sys.path.insert(0, os.path.dirname(__file__))
from autotile import Block, paint_padded

BASE, REPO = sys.argv[1], sys.argv[2]
W, H = 64, 52
MF = f"{BASE}/mfarm/16x16"; SF = f"{MF}/Single_Files_16x16"
ME = f"{BASE}/mext/Modern_Exteriors_16x16/ME_Theme_Sorter_16x16"
AUTO = f"{MF}/Autotiles_16x16/Autotiles_Godot_16x16.png"
rng = random.Random(11)

_c = {}
def img(p):
    if p not in _c: _c[p] = Image.open(p).convert("RGBA")
    return _c[p]
def prop(n):
    for d in ("Props_and_Buildings_16x16", "Fruit_Trees_16x16", "Pickup_Items_16x16", "Fences_16x16"):
        for suf in ("_16x16.png", ".png"):
            f = f"{SF}/{d}/{n}{suf}"
            if os.path.exists(f): return img(f)
    raise FileNotFoundError(n)
def tree(n): return img(f"{SF}/Trees_16x16/{n}_16x16.png")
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
dirt |= ellipse(24, 29.5, 3.2, 2, .4)         # chicken run floor
dirt |= ellipse(56, 21, 4.2, 5.2, .35)        # paddock floor
stroke(dirt, [(-3, 38), (4, 37.2), (10, 36), (17, 31), (23, 28), (30, 27.6), (40, 27), (47, 29), (53, 31.5), (60, 33), (67, 34)], 1.5)
stroke(dirt, [(25.5, 21.5), (24.8, 16), (24.9, 11)], 1.0)               # to the dock
stroke(dirt, [(53, 27), (58, 22), (60, 14), (60.8, 7), (62.5, 1)], 1.15)  # trail into the north forest
stroke(dirt, [(33, 30), (32, 36), (35, 41), (40, 45.5)], .75)         # footpath through the wild land
stroke(dirt, [(12, 38), (9, 43), (11, 48)], .7)
stroke(dirt, [(46, 32), (49.5, 37), (51, 40.5)], .7)
for (cx, cy, rx, ry) in [(20, 40, 1.4, 1), (44, 38, 1.8, 1.1), (7, 46, 1.6, 1), (37, 47, 1.9, 1.1), (58, 40, 1.5, 1)]:
    dirt |= ellipse(cx, cy, rx, ry, .5)                                   # bare patches in the meadow
dirt = tidy(dirt) & ~water

# ---- ground
canvas = Image.new("RGBA", (W * 16, H * 16), (0, 0, 0, 255))
terr = img(f"{MF}/1_Terrains_16x16.png")
def tcell(cx, cy): return terr.crop((cx * 16, cy * 16, cx * 16 + 16, cy * 16 + 16))
grass = tcell(3, 2); gvar = [tcell(8, 8), tcell(10, 8), tcell(8, 12), tcell(10, 12)]
for y in range(H):
    for x in range(W):
        v = N3[y, x] > .55 and rng.random() < .22 or rng.random() < .04
        canvas.alpha_composite(rng.choice(gvar) if v else grass, (x * 16, y * 16))

# kitchen garden beside the farmhouse and a vegetable plot by the barn: fenced soil
fence_cells = []
def fenced_plot(x0, y0, x1, y1):
    m = np.zeros((H, W), bool); m[y0 + 1:y1, x0 + 1:x1] = True
    return m
garden = fenced_plot(3, 11, 11, 19)
plot2 = fenced_plot(21, 29, 28, 35)
soil = tidy(garden | plot2, 1)
paint_padded(soil, Block(AUTO, 12, bg_override=(73, 150, 87)), canvas)
paint_padded(dirt, Block(AUTO, 0), canvas)
paint_padded(water, Block(AUTO, 2), canvas)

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
deep = erode(water, 2); dirt_in = erode(dirt, 1)
grass_open = ~(water | dirt | soil)
for _ in range(900):
    x, y = rng.randrange(W), rng.randrange(H)
    if grass_open[y, x] and N3[y, x] > .45 and rng.random() < .35:
        g = rng.choice(PGRASS); canvas.alpha_composite(g, (x * 16 + rng.randint(-4, 4), y * 16 + rng.randint(-4, 4)) if x > 0 and y > 0 else (x * 16, y * 16))
for _ in range(700):
    x, y = rng.randrange(1, W - 1), rng.randrange(1, H - 1)
    if dirt_in[y, x] and rng.random() < .3:
        canvas.alpha_composite(rng.choice(PDIRT), (x * 16 + rng.randint(-3, 3), y * 16 + rng.randint(-3, 3)))
for _ in range(500):
    x, y = rng.randrange(1, W - 1), rng.randrange(1, H - 1)
    if deep[y, x] and rng.random() < .12:
        canvas.alpha_composite(rng.choice(PWATER), (x * 16, y * 16))

occ = np.zeros((H, W), bool); occ |= water; occ |= dirt; occ |= np.pad(soil, 0)
objs = []
KIND = "prop"
def emit(t, kind=None, tag=None, passable=False):
    objs.append({"base": t[0], "im": t[1], "lx": int(t[2]), "ty": int(t[3]), "kind": kind or KIND, "tag": tag, "passable": passable})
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

# ---- buildings, grouped by function (houses face the yard, barn faces the yard, workshop has its own apron)
put(prop("Farmer_House_2"), 16.5, 20.2, trim=False, pad=2, tag="farmhouse")                         # farmhouse
put(prop("Doghouse"), 22.3, 21.6)
put(prop("Well_Stone"), 15.6, 24.4, tag="well")
put(prop("Crate_Brown_Apples"), 25.6, 20.6)
put(prop("Barn_Small"), 9.6, 34.2, trim=False, pad=2, tag="workshop")                              # workshop
for n, cx, by in [("Woodwork_Crafting_Table", 15.8, 34.8), ("Crate_Dark_Brown_Empty", 4.6, 31.4), ("Crate_Brown_Empty", 18.4, 40.6),
                  ("Raw_Bale_Small", 15.6, 41.4), ("Tools_Woodwork_Crafting_Table", 4.4, 33.8)]:
    put(prop(n), cx, by)
barn = Image.new("RGBA", (240, 208), (0, 0, 0, 0)); barn.alpha_composite(prop("Roof_Hayloft_Top"), (0, 0)); barn.alpha_composite(prop("Front_Hayloft_Red"), (0, 96))
put(barn, 42.0, 22.4, trim=False, pad=2, tag="barn")                                           # barn
put(prop("Silos_1"), 31.6, 21.0, trim=False, pad=2)                                # silo + shed
put(prop("Tractor_Left_Side"), 37.6, 27.4)
for n, cx, by in [("Hay_Fresh_Pile", 46.8, 26.4), ("Raw_Bale_Big", 48.2, 24.8), ("Raw_Bale_Small", 49.4, 25.2),
                  ("Drinking_Trough_Horizontal_Full", 55.2, 25.4), ("Hay_Manger_Horizontal_Full", 57.8, 20.4),
                  ("Chicken_Coop", 23.8, 29.4), ("Henhouse", 27.6, 30.2), ("Scarecrow", 24.4, 32.6),
                  ("Sign_1", 5.6, 38.6), ("Sign_2", 60.4, 34.4), ("Sign_1", 29.6, 22.3),
                  ("Stone_Oven_1", 6.2, 14.0)]:
    put(prop(n), cx, by, block=not n.startswith(("Sign", "Raw", "Hay_F")), tag={("Sign_1", 29.6, 22.3): "signpost", ("Hay_Manger_Horizontal_Full", 57.8, 20.4): "paddock"}.get((n, cx, by)))
put(ext("11_Camping_Singles_16x16", "Camping_16x16_Sign_7"), 63.0, 3.0, block=False, tag="trail")

# dock: one tagged picture, the planks running north out over the lake
pier = Image.new("RGBA", (32, 7 * 16), (0, 0, 0, 0))
for i in range(4): pier.alpha_composite(ext("11_Camping_Singles_16x16", "Camping_16x16_Pier_11"), (0, 3 * 16 + i * 16))
pier.alpha_composite(ext("11_Camping_Singles_16x16", "Camping_16x16_Pier_1"), (0, 0))
emit((12 * 16, pier, int(24.9 * 16 - 16), 5 * 16), "pier", "dock"); occ[5:12, 22:27] = True

KIND = "fence"
# ---- fences: axis-aligned runs, stepped corners
FD = f"{SF}/Fences_16x16"
def fence_img(n): return img(f"{FD}/Wooden_Fence_Type_1_Brown_{n}_16x16.png")
def fence_run(p0, p1, closed=True, gaps=()):
    (x0, y0), (x1, y1) = p0, p1
    for x in range(x0, x1 + 1):
        for y in ((y0, y1) if closed else (y1,)):
            if (x, y) in gaps: continue
            emit((y * 16 + 12, fence_img("Modular_1"), x * 16, y * 16)); occ[y, x] = True
    for y in range(y0 + 1, y1):
        for x in (x0, x1):
            if (x, y) in gaps: continue
            emit((y * 16 + 12, fence_img("4"), x * 16, y * 16)); occ[y, x] = True
fence_run((3, 11), (11, 19), gaps={(10, 19), (11, 18)})      # kitchen garden
fence_run((21, 29), (28, 35), gaps={(27, 29), (28, 30)})     # vegetable plot
fence_run((51, 13), (62, 28), gaps={(51, 20), (51, 21), (51, 22), (55, 28), (56, 28)})     # paddock

KIND = "crop"
# ---- crops in the fenced plots
kinds = ["Carrot", "Cabbage", "Tomato", "Corn", "Pumpkin", "Grain"]; stages = ["Sprout", "Stage_1", "Ripe", "Ripe"]
for (y, x) in zip(*np.where(soil)):
    k = kinds[(x // 2 + y // 2) % len(kinds)]; st = rng.choice(stages)
    name = "Crop_Carrot_Ripe_1" if (k == "Carrot" and st == "Ripe") else ("Crop_Grain_Stage_2" if (k == "Grain" and st == "Stage_1") else f"Crop_{k}_{st}")
    p = f"{SF}/Crops_16x16/{name}_16x16.png"
    if os.path.exists(p):
        c = img(p); emit((y * 16 + 16, c, x * 16, y * 16 + 16 - c.height))

KIND = "prop"
# ---- animals: drawn and walked by the scene (livestock.ts) from the "animals" list, not baked in.
# Each one roams a box of tiles: the paddock, the hens' yard, the pond, the meadow.
PADDOCK, HEN_YARD, DOG_YARD = (52, 15, 61, 27), (19, 22, 29, 24), (19, 22, 27, 24)
POND, MEADOW = (47, 41, 57, 47), (36, 37, 46, 44)
ANIMALS = [("cow", PADDOCK), ("cow_caramel", PADDOCK), ("sheep", PADDOCK), ("sheep", PADDOCK), ("sheep_yellow", PADDOCK),
           ("goat", PADDOCK), ("donkey", PADDOCK), ("hen", HEN_YARD), ("hen", HEN_YARD), ("hen_white", HEN_YARD),
           ("hen_white", HEN_YARD), ("rooster", HEN_YARD), ("dog", DOG_YARD), ("duck", POND), ("duck", POND),
           ("rabbit", MEADOW), ("rabbit", MEADOW)]
animals = [{"breed": b, "roam": {"x": x0 * 16, "y": y0 * 16, "w": (x1 - x0 + 1) * 16, "h": (y1 - y0 + 1) * 16},
            **({"water": True} if box == POND else {})} for b, box in ANIMALS for (x0, y0, x1, y1) in [box]]

TUFT_FLOWERS = [img(f"{SF}/Props_and_Buildings_16x16/Grass_Tufts_Flowers_{i}.png") for i in (1, 2, 3, 5, 7, 9)]
# ---- yard life, orchard, more animals
for n, cx, by in [("Canopy_Tools_Big", 16.6, 31.2), ("Trunk_Load_Vertical", 3.6, 31.6), ("Wood_Board_Load", 15.2, 37.6), ("Trunk_Big_1", 6.0, 39.6),
                  ("Milk_Can_1", 49.6, 22.8), ("Milk_Can_2", 50.4, 23.1), ("Bucket_Load", 47.2, 23.4), ("Milk_Basket_Full_1", 34.8, 23.4),
                  ("Egg_Stack_Box", 29.0, 31.0), ("Pumpkin_Medium", 20.6, 34.6), ("Pumpkin_Small", 21.4, 35.4), ("Basket_Empty", 19.7, 35.2),
                  ("Market_Stand_Yellow_Example", 21.0, 39.4), ("Wooden_Table", 4.4, 22.0), ("Stool_Wood_1", 3.0, 22.2), ("Stool_Wood_2", 5.9, 22.2),
                  ("Canopy_Big", 59.2, 16.8), ("Hay_Dry_Pile_Rake_Red", 60.0, 26.6), ("Box_Load", 36.2, 29.4)]:
    try: put(prop(n), cx, by, block=n not in ("Milk_Can_1", "Milk_Can_2", "Bucket_Load", "Basket_Empty", "Pumpkin_Small"))
    except FileNotFoundError: pass
for i, (x, y) in enumerate([(51.5, 5.5), (54.5, 4.8), (57.5, 5.8), (52.8, 9.0), (56.0, 8.6), (59.2, 9.6), (49.6, 10.4)]):
    n = ["Fruit_Tree_Apple_Ripe_Big", "Fruit_Tree_Peach_Ripe_Big", "Fruit_Tree_Orange_Ripe_Big", "Fruit_Tree_Lemon_Ripe_Big", "Fruit_Tree_Apple_Unripe_Big", "Fruit_Tree_Peach_Unripe_Big", "Fruit_Tree_Apple_Ripe_Big"][i]
    t = prop(n); emit((y * 16, t, int(x * 16 - t.width / 2), int(y * 16 - t.height + 6)), "tree"); occ[int(y) - 1:int(y) + 1, int(x) - 1:int(x) + 2] = True
# ---- farm landmarks: the pump windmill by the lake, a grape trellis row on the north lawn, two more fruit trees
mill = img(f"{ME}/24_Additional_Houses_Singles_16x16/24_Additional_Houses_Post_Apocalyptic_House_Wind_Mill_No_Propeller_16x16.png")   # anims.py turns the blades
put(mill, 39.0, 8.6, trim=False, pad=1, tag="windmill")
VINE = [img(f"{SF}/Crops_16x16/Crop_Grapes_{n}_16x16.png") for n in ("Ripe_1", "Ripe_2", "Stage_1")]
for row, by in enumerate((10.2, 11.4)):
    for i in range(8):
        v = VINE[(i + row) % 3]; emit((by * 16, v, int((5.4 + i * 1.15) * 16), int(by * 16) - v.height), "decor")
    occ[int(by) - 1:int(by) + 1, 5:15] = True
for n, x, y in [("Banana_Ripe_Big", 29.0, 11.6), ("Lemon_Ripe_Big", 35.4, 9.0)]:
    t = prop(f"Fruit_Tree_{n}"); emit((y * 16, t, int(x * 16 - t.width / 2), int(y * 16 - t.height + 6)), "tree"); occ[int(y) - 1:int(y) + 1, int(x) - 1:int(x) + 2] = True
for n, cx, by in [("Fruit_Sign_Banana", 27.4, 13.4), ("Crate_Dark_Brown_Lemons", 28.4, 16.4), ("Basket_Peach", 31.0, 14.0)]:
    put(prop(n), cx, by, block=False)
put(img(f"{MF}/Animals_16x16/Cats/Cat_Kira.png").crop((0, 0, 32, 32)), 20.0, 22.6, block=False)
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
for _ in range(400):
    x, y = rng.uniform(8, 56), rng.uniform(31, 47)
    if dirt[int(y), int(x)] or water[int(y), int(x)] or soil[int(y), int(x)] or in_glade(x, y): continue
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
        if not (0 <= xi < W and 0 <= yi < H) or dirt[yi, xi] or water[yi, xi] or soil[yi, xi] or exclude[yi, xi]: continue
        pick = rng.random()
        if pick < .10:
            st = rng.choice(STUMPS); emit((y * 16 + 8, st, int(x * 16 - st.width / 2 + 8), int(y * 16 + 12 - st.height)), "wildveg"); exclude[yi, xi] = True; continue
        if pick < .38 and BUSH: s = img(rng.choice(BUSH)); emit((y * 16, s, int(x * 16 - 8), int(y * 16 - s.height + 4)), "wildveg")
        elif pick < .55 and ROCKS: s = img(rng.choice(ROCKS)); emit((y * 16, s, int(x * 16), int(y * 16 - s.height + 8)), "wildveg")
        elif pick < .66 and SHROOM: s = img(rng.choice(SHROOM)); emit((y * 16, s, int(x * 16), int(y * 16)), "decor")
        else: s = rng.choice(TUFT); emit((y * 16, s, int(x * 16), int(y * 16)), "decor")
        exclude[yi, xi] = True
for (n, x, y) in [("Rock_Medium", 19.5, 40.2), ("Rock_Big", 38.5, 44.4), ("Rock_Small", 47, 36), ("Rock_Medium", 6.4, 29.5), ("Rock_Small", 49, 31.2)]:
    put(prop(n), x, y)
# fruit trees by the farmhouse, and a hedge-like row of bushes along the garden fence
for (x, y, n) in [(5.0, 24.0, "Fruit_Tree_Apple_Ripe_Big"), (8.2, 25.6, "Fruit_Tree_Apple_Unripe_Big"), (2.6, 27.4, "Fruit_Tree_Apple_Ripe_Big")]:
    add_tree(x, y, n, 2.0)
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
IW, IH = W * T, H * T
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
    if kind == "fence":
        return {(lx // T, ty // T)}
    if kind in ("prop", "wildveg"):
        big = h >= 64 or w >= 64
        depth = min(int(h * .55), 80) if big else 12
        x0, x1 = (lx + (3 if big else 2)) // T, (lx + w - (4 if big else 3)) // T
        return {(tx, y_) for y_ in range((bottom - depth) // T, (bottom - 1) // T + 1) for tx in range(x0, max(x0, x1) + 1)}
    if rec["tag"] in ("signpost", "trail", "well"):
        return {((lx + w // 2) // T, (bottom - 1) // T)}
    return set()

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

# ground: everything painted on the terrain, at 2x so the engine's half-scale lands it back on the tiles
canvas.resize((IW * 2, IH * 2), Image.NEAREST).save(f"{OUT}/ground-0.png", optimize=True)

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
_rocks = sorted(glob.glob(f"{ME}/11_Camping_Singles_16x16/ME_Singles_Camping_16x16_Rock_*.png"))
_bush = [f for f in sorted(glob.glob(f"{ME}/17_Garden_Singles_16x16/ME_Singles_Garden_16x16_Bush_*.png")) if img(f).height <= 24]
for index, path in enumerate(_rocks[:4]): uniq.append((f"land-boulder-{index}", img(path)))
for index, path in enumerate(_bush[:6]): uniq.append((f"land-scrub-{index}", img(path)))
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

# props, blocked tiles, and the crowns that hide ground
blockers, crown = set(), np.zeros((H, W), int)
props = []
for rec in kept:
    im = rec["im"]; w, h = im.size; bottom = rec["ty"] + h
    blocks = sorted(b for b in footprint(rec) if 0 <= b[0] < W and 0 <= b[1] < H)
    blockers.update(blocks)
    if rec["kind"] in ("tree", "grove"):
        for ty_ in range(max(0, (rec["ty"] + int(h * .3)) // T), min(H - 1, (bottom - 1) // T) + 1):
            for tx_ in range(max(0, rec["lx"] // T), min(W - 1, (rec["lx"] + w - 1) // T) + 1): crown[ty_, tx_] += 1
    p = {"frame": rec["frame"], "frames": [rec["frame"]], "x": int(rec["lx"] + w // 2), "y": int(rec["base"]),
         "ax": w // 2, "ay": int(min(h, max(0, rec["base"] - rec["ty"]))), "w": w, "h": h, "scale": 1, "blocks": [list(b) for b in blocks]}
    if rec.get("crown"): p["sway"] = {"frame": rec["crown"], "amp": 1.5, "rustle": False}
    if rec["passable"]: p["passable"] = True
    if rec["tag"]: p["tag"] = rec["tag"]
    if rec["tag"] == "dock": p["flat"] = True     # drawn under the farmer, who walks out along it
    props.append(p)

dense = (crown >= 2) & ~dirt
blocked_mask = water | dense | (ring & ~dirt)
deck = np.zeros((H, W), bool); deck[5:12, 24:26] = True       # the dock's planks are walked on, water under them or not
blocked_mask &= ~deck
blocked = [[int(x), int(y)] for y, x in zip(*np.where(blocked_mask))]

# what the hoe may break: open grass with nothing standing on it and no crown over it
stand = np.zeros((H, W), bool)
for (tx, ty) in blockers: stand[ty, tx] = True
pen = np.zeros((H, W), bool); pen[13:29, 51:63] = True; pen[11:20, 3:12] = True; pen[29:36, 21:29] = True
hidden = np.zeros((H, W), bool)       # ground a building's picture covers: no bed under a roof
for rec in kept:
    if rec["kind"] == "prop" and (rec["im"].width >= 48 or rec["im"].height >= 48):
        hidden[max(0, rec["ty"] // T):min(H, (rec["ty"] + rec["im"].height - 1) // T + 1), max(0, rec["lx"] // T):min(W, (rec["lx"] + rec["im"].width - 1) // T + 1)] = True
for (fx_, fy_) in forage_tiles: hidden[fy_, fx_] = True
hoe = grass_open & ~stand & (crown == 0) & ~ring & ~pen & ~blocked_mask & ~hidden
hoe &= ~np.pad(stand, 0)
wild = hoe & wild_zone
walk = ~(blocked_mask | stand | water)
# acres: 6 x 6 squares over the wild land, numbered across then down
def grid_cells(oy, ox):
    out = []
    for cy0 in range(oy, H, 6):
        for cx0 in range(ox, W, 6):
            n = int(wild[cy0:cy0 + 6, cx0:cx0 + 6].sum())
            if n >= 20: out.append((cx0, cy0))
    return out
best = max(((oy, ox) for oy in range(6) for ox in range(6)), key=lambda o: len(grid_cells(*o)))
cells = []
keep = np.zeros((H, W), bool)
for n_, (cx0, cy0) in enumerate(grid_cells(*best), 1):
    cells.append(f'  acre("S{n_:02d}", {cx0}, {cy0}, 6, 6),'); keep[cy0:cy0 + 6, cx0:cx0 + 6] = True
wild &= keep          # wild ground that fits no acre is left as open yard
ap = f"{REPO}/lib/stackacres/acres.ts"
src_ = open(ap).read()
a0 = src_.index("/** The wild land's acres"); a1 = src_.index("export type AcreId")
src_ = src_[:a0] + "/** The wild land's acres: 6 x 6 squares over it, numbered across then down. Written by art/stackacres-td/limezu/homestead.py. */\nexport const ACRES: readonly Acre[] = [\n" + "\n".join(cells) + "\n];\n\n/** Wild tiles that belong to no acre. */\nexport const LOOSE_WILD_TILES: readonly { readonly tx: number; readonly ty: number }[] = [];\n\n" + src_[a1:]
open(ap, "w").write(src_)
print(len(cells), "acres")


def rows(m): return ["".join("1" if m[y, x] else "0" for x in range(W)) for y in range(H)]
body = lambda m: ",\n".join(f'  "{r}"' for r in rows(m))
open(f"{REPO}/lib/stackacres/homestead-ground.ts", "w").write(f'''/**
 * GENERATED by art/stackacres-td/limezu/homestead.py. Do not edit by hand:
 * re-export the Homestead instead, and this is rewritten from the same map the player sees.
 *
 * One string per map row, one character per map tile: "1" where the hoe may break a bed
 * (grass with nothing standing on it), "0" everywhere else. Read it through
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

/** "1" where the farmer can walk: no water, no treeline, nothing standing there. */
export const HOMESTEAD_WALKABLE_ROWS: readonly string[] = [
{body(walk)},
];
''')

# water: the lake's shimmer mask, red where the film lies, one tile in from the shore
film = erode(water, 1)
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
bn, bn_out = door("barn", 120, 40)
ws, ws_out = door("workshop", 40, 16)
SPAWN = {"x": 472, "y": 408}
exits = [dict(fh, to="farmhouse", spawn={"x": 160, "y": 150}), dict(bn, to="barn", spawn={"x": 208, "y": 182}), dict(ws, to="workshop", spawn={"x": 48, "y": 166}),
         {"to": "empire", "x": 1014, "y": 520, "w": 10, "h": 40, "spawn": {"x": 48, "y": 240}},
         {"to": "city", "x": 0, "y": 584, "w": 10, "h": 40, "spawn": {"x": 1048, "y": 392}},
         {"to": "thicket", "x": 968, "y": 20, "w": 40, "h": 12, "spawn": {"x": 320, "y": 430}}]
fhr, bnr = tagged("farmhouse"), tagged("barn")
lights = [{"kind": "window", "x": fhr["lx"] + 62, "y": fhr["ty"] + 104}, {"kind": "window", "x": fhr["lx"] + 104, "y": fhr["ty"] + 104},
          {"kind": "window", "x": bnr["lx"] + 26, "y": bnr["ty"] + 177}, {"kind": "window", "x": bnr["lx"] + 55, "y": bnr["ty"] + 177},
          {"kind": "window", "x": bnr["lx"] + 188, "y": bnr["ty"] + 177}, {"kind": "window", "x": bnr["lx"] + 215, "y": bnr["ty"] + 177},
          {"kind": "lamp", "x": fh_out["x"] + 14, "y": fh_out["y"] - 18}, {"kind": "lamp", "x": bn_out["x"] + 36, "y": bn_out["y"] - 18}]
meadow = [[int(x), int(y)] for y, x in zip(*np.where(grass_open & ~stand & (crown == 0) & ~ring & (N3 > .5)))]
pond_tiles = [[int(x), int(y)] for y, x in zip(*np.where(water))]
area = {"name": "homestead", "width": W, "height": H, "tile": T, "frames": 1, "spawn": SPAWN, "props": props,
        "npcs": [{"name": "ray", "x": 330, "y": 352}, {"name": "pierre", "x": 500, "y": 400}, {"name": "ivy", "x": 400, "y": 380}],
        "blocked": blocked, "indoor": False, "zones": [], "exits": exits, "lights": lights,
        "emitters": [{"kind": "smoke", "x": fhr["lx"] + 53, "y": fhr["ty"] + 14}],
        "ambient": {"meadow": meadow, "pond": pond_tiles, "canopies": []}, "water": WATER_BOX, "animals": animals}
json.dump(area, open(f"{OUT}/area.json", "w"), separators=(",", ":"))

# where the doors let you out: patch the other areas' return points
def retarget(name, spawn):
    path = f"{REPO}/public/stackacres-td/areas/{name}/area.json"
    spec = json.load(open(path))
    for e in spec["exits"]:
        if e["to"] == "homestead": e["spawn"] = spawn
    json.dump(spec, open(path, "w"), separators=(",", ":"))
retarget("farmhouse", fh_out); retarget("barn", bn_out); retarget("workshop", ws_out)
retarget("city", {"x": 24, "y": 608}); retarget("empire", {"x": 1000, "y": 538}); retarget("thicket", {"x": 988, "y": 64})
print("exported:", len(props), "props,", len(uniq), "frames, atlas", SHEET_W, "x", SHEET_H, "| hoeable", int(hoe.sum()), "wild", int(wild.sum()), "walkable", int(walk.sum()))
print("forage", [(p["x"], p["y"]) for p in props if p.get("tag", "").startswith("forage")])
print("spawn", SPAWN, "walkable", bool(walk[SPAWN["y"] // T, SPAWN["x"] // T]), "| doors", fh_out, bn_out, ws_out)
blocked_set = {tuple(b) for b in blocked} | {tuple(b) for b in blockers}
for d, out in ((fh, fh_out), (bn, bn_out), (ws, ws_out)):
    cells = {(x // T, d["y"] // T) for x in range(d["x"], d["x"] + d["w"])} | {(out["x"] // T, out["y"] // T)}
    assert not cells & blocked_set, f"door {d} or its way out {out} is on a blocked tile"
