"""Build the StackAcres Deep Woods (area "thicket") from the LimeZu Modern Farm and Exteriors packs.

Reads extracted ``mfarm/`` and ``mext/`` packs from the first argument. Writes the Deep Woods' ground, props and
area files under ``public/stackacres-td/areas/thicket/``. Run:

    python3 -I art/stackacres-td/limezu/thicket.py <packs dir> <repo root>

48 x 36 tiles of old forest behind the Homestead's north-east trail. A ridge loop and a creekside approach
connect a birch meadow, alder wallow and bramble warren. The habitat waypoints live beside the hunting rules
and the game draws live tracks from them.
"""
import glob, hashlib, json, math, os, random, sys
import numpy as np
from PIL import Image

sys.path.insert(0, os.path.dirname(__file__))
from autotile import Block, paint, paint_padded

BASE, REPO = sys.argv[1], sys.argv[2]
W, H, T = 48, 36, 16
MF = f"{BASE}/mfarm/16x16"; SF = f"{MF}/Single_Files_16x16"
ME = f"{BASE}/mext/Modern_Exteriors_16x16/ME_Theme_Sorter_16x16"
AUTO = f"{MF}/Autotiles_16x16/Autotiles_Godot_16x16.png"
EAUTO = f"{BASE}/mext/Modern_Exteriors_16x16/Autotiles_16x16/Godot_Autotiles_16x16.png"
OUT = f"{REPO}/public/stackacres-td/areas/thicket"
rng = random.Random(1216)

_c = {}
def img(p):
    if p not in _c: _c[p] = Image.open(p).convert("RGBA")
    return _c[p]
def prop(n): return img(f"{SF}/Props_and_Buildings_16x16/{n}_16x16.png")
def tree(n): return img(f"{SF}/Trees_16x16/{n}_16x16.png")
def camp(n): return img(f"{ME}/11_Camping_Singles_16x16/ME_Singles_Camping_16x16_{n}.png")
TERR = f"{ME}/1_Terrains_and_Fences_Singles_16x16/ME_Singles_Terrains_and_Fences_16x16_"
def trim(im):
    bb = im.getbbox(); return im.crop(bb) if bb else im

# ------------------------------------------------------------ the plan
# The way back to the Homestead, along the bottom edge, and where the farmer lands coming in (both fixed by the
# Homestead's north trail).
GATE = {"x": 288, "y": 558, "w": 64, "h": 18}
SPAWN = {"x": 320, "y": 526}
HOME_LANDING = {"x": 988, "y": 64}
# The clearings, in map pixels: the deer meadow, the boar wallow, the rabbit warren.
CLEARINGS = [(64, 80, 144, 80), (432, 96, 144, 80), (64, 304, 128, 64)]
HABITATS = json.load(open(f"{REPO}/lib/stackacres/deep-woods-habitats.json"))


def smooth_noise(scale, seed):
    r = np.random.default_rng(seed)
    gx, gy = int(W / scale) + 3, int(H / scale) + 3
    g = r.random((gy, gx)); ys, xs = np.mgrid[0:H, 0:W]
    fx, fy = xs / scale, ys / scale; x0, y0 = fx.astype(int), fy.astype(int)
    tx, ty = fx - x0, fy - y0; tx, ty = tx * tx * (3 - 2 * tx), ty * ty * (3 - 2 * ty)
    a = g[y0, x0] * (1 - tx) + g[y0, x0 + 1] * tx; b = g[y0 + 1, x0] * (1 - tx) + g[y0 + 1, x0 + 1] * tx
    return a * (1 - ty) + b * ty
N1, N2, N3 = smooth_noise(6, 21), smooth_noise(3, 22), smooth_noise(9, 23)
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
def stroke_mask(pts, r, var=.4):
    m = np.zeros((H, W), bool)
    for i, (x, y) in enumerate(catmull(pts)):
        rr = r * (1 + .2 * math.sin(i / 7.0 + pts[0][0])) + (N2[min(H - 1, max(0, int(y))), min(W - 1, max(0, int(x)))] - .5) * var
        m |= (XS + .5 - x) ** 2 + (YS + .5 - y) ** 2 < rr * rr
    return m
def tidy(mask, rounds=2):
    m = mask.copy()
    for _ in range(rounds):
        p = np.pad(m, 1, mode='edge').astype(int)
        n = sum(p[1 + dy:1 + dy + H, 1 + dx:1 + dx + W] for dy in (-1, 0, 1) for dx in (-1, 0, 1)) - m
        m = np.where(m, n >= 3, n >= 6)
    return m
def grow(m, k=1):
    out = m.copy()
    for _ in range(k):
        p = np.pad(out, 1); out = out | p[:-2, 1:-1] | p[2:, 1:-1] | p[1:-1, :-2] | p[1:-1, 2:]
    return out

# the clearings as tile masks, softly rounded past their rectangles
clear_rect = np.zeros((H, W), bool)
glade = np.zeros((H, W), bool)
for cx, cy, cw, ch in CLEARINGS:
    clear_rect[cy // T:(cy + ch + T - 1) // T, cx // T:(cx + cw + T - 1) // T] = True
    glade |= ellipse((cx + cw / 2) / T, (cy + ch / 2) / T, cw / T / 2 + 1.6, ch / T / 2 + 1.4, .25)
glade |= clear_rect

# the trail: in at the gate, a fork in the middle, a branch to each clearing
GX = GATE["x"] / T + GATE["w"] / T / 2
trail = stroke_mask([(GX, 37), (GX + 1, 31.5), (GX, 27), (GX - .6, 23), (GX - .4, 19.5), (GX + .4, 16)], 1.15)
FORK = (GX + .4, 16)
trail |= stroke_mask([FORK, (17, 13.5), (13.4, 9.2), (9, 7.6)], .95)                    # west, to the deer meadow
trail |= stroke_mask([FORK, (24, 13.6), (28, 10.6), (31, 8.6)], .95)                      # east, to the boar wallow
trail |= stroke_mask([(GX - .5, 24.5), (15, 23.2), (10.5, 21.6), (8, 21)], .9)          # south-west, to the warren
# The footpaths reconnect at the ridge and go around the pool to the south.
trail |= stroke_mask([(9, 7.6), (13, 4.5), (18, 3.8), (25, 4.2), (31, 8.6)], .9)
trail |= stroke_mask([(8, 21), (7, 16.5), (9, 12), (9, 7.6)], .78)
trail |= stroke_mask([(31, 8.6), (34, 13), (34.5, 17.8), (34, 23), (31, 28), (26, 31), (21, 31.5)], 1.05)
trail |= stroke_mask([(34.5, 17.8), (39, 16.8), (43.5, 18.2), (45, 22)], .95)
for site in HABITATS.values():
    waypoints = [(site[key]["x"] / T, site[key]["y"] / T) for key in ("sign", "feed", "refuge")]
    trail |= stroke_mask(waypoints, .95)
trail = tidy(trail, 1) & ~clear_rect
water = tidy(ellipse(40.5, 27, 4.5, 6.6, .85) | ellipse(43.5, 23.5, 2.8, 3.2, .55), 1) & ~grow(trail)
bank = grow(water, 1) & ~water & ~trail

# ------------------------------------------------------------ ground
canvas = Image.new("RGBA", (W * T, H * T), (0, 0, 0, 255))
terr = img(f"{MF}/1_Terrains_16x16.png")
def tcell(cx, cy): return terr.crop((cx * 16, cy * 16, cx * 16 + 16, cy * 16 + 16))
grass = tcell(3, 2); gvar = [tcell(8, 8), tcell(10, 8), tcell(8, 12), tcell(10, 12)]
for y in range(H):
    for x in range(W):
        v = (N3[y, x] > .4 and rng.random() < .55) or rng.random() < .06
        canvas.alpha_composite(rng.choice(gvar) if v else grass, (x * 16, y * 16))
# tall wild grass over the forest floor, kept off the trail and out of the middle of each clearing
tall = tidy(((N2 > .45) | (N3 > .62)) & ~grow(trail, 1) & ~clear_rect, 2)
tall |= tidy(glade & ~clear_rect & ~grow(trail, 1) & (N2 > .3), 1)
paint_padded(tidy(tall & ~water & ~bank, 1), Block(EAUTO, 12, by_alpha=True), canvas)
paint_padded(trail | bank, Block(AUTO, 0), canvas)
paint_padded(water, Block(AUTO, 2), canvas)

PDIRT = [i for i in (img(f) for f in sorted(glob.glob(TERR + "Props_Dirt_*.png"))) if (np.asarray(i)[..., 3] > 0).mean() < .3]
PGRASS = [i for i in (img(f) for f in sorted(glob.glob(TERR + "Props_Grass_[0-9]*.png"))) if (np.asarray(i)[..., 3] > 0).mean() < .6]
for _ in range(1400):
    x, y = rng.randrange(0, W), rng.randrange(0, H)
    if trail[y, x] and rng.random() < .35:
        canvas.alpha_composite(rng.choice(PDIRT), (x * 16 + rng.randint(-3, 3), y * 16 + rng.randint(-3, 3)))
    elif not trail[y, x] and not water[y, x] and rng.random() < .4:
        canvas.alpha_composite(rng.choice(PGRASS), (x * 16 + rng.randint(-4, 4), y * 16 + rng.randint(-4, 4)))

# ------------------------------------------------------------ props
objs = []
def emit(base, im, lx, ty, kind="decor", flat=False, name=None):
    objs.append({"base": base, "im": im, "lx": int(lx), "ty": int(ty), "kind": kind, "flat": flat, "name": name})
occ = trail | clear_rect | water | bank
def put(sprite, cx, bottom, block=True, flip=False, kind=None):
    im = trim(sprite)
    if flip: im = im.transpose(Image.FLIP_LEFT_RIGHT)
    left = int(round(cx * 16 - im.width / 2)); top = int(round(bottom * 16 - im.height))
    emit(bottom * 16, im, left, top, kind or ("prop" if block else "decor"))
    if block:
        x0, x1 = int(left // 16), int((left + im.width - 1) // 16)
        occ[max(0, int(bottom) - 1):min(H, int(bottom) + 1), max(0, x0):min(W, x1 + 1)] = True

# ---- the clearings' marks: worn ground in the middle, prints crossing it from the south
MUD = Block(AUTO, 11, by_alpha=True)       # dark wet mud, drawn over nothing
EARTH = Block(AUTO, 13, by_alpha=True)     # bare brown earth, drawn over nothing
MUD.nearest = EARTH.nearest = True
def worn_patch(block, cols, rows, seed):
    r = random.Random(seed); m = np.zeros((rows, cols), bool)
    cy, cx = (rows - 1) / 2, (cols - 1) / 2
    for y in range(rows):
        for x in range(cols):
            m[y, x] = ((x - cx) / (cols / 2 + .3)) ** 2 + ((y - cy) / (rows / 2 + .3)) ** 2 < .9 - r.random() * .2
    return trim(paint(m, block, None))
for i, ((cx, cy, cw, ch), animal) in enumerate(zip(CLEARINGS, ("deer", "boar", "rabbit"))):
    patch = worn_patch(MUD if animal == "boar" else EARTH, 8 if animal == "boar" else 7, 5, 300 + i)
    mx, my = cx + cw // 2, cy + ch // 2
    emit(my, patch, mx - patch.width // 2, my - patch.height // 2, flat=True, name=f"tw{i}_0")

# ---- what stands in each clearing
FLOWERS = [img(f"{SF}/Props_and_Buildings_16x16/Grass_Tufts_Flowers_{i}.png") for i in range(1, 12)]
SPROUT = [camp(f"Sprout_{i}") for i in range(1, 5)]
SHROOM = [camp(f"Mushrooms_{i}") for i in range(1, 7)]
MOSS = [camp(f"Moss_{i}") for i in (1, 2)]
STICKS = [camp(f"Tree_Dead_Stick_{i}") for i in range(1, 13)]
ROCKS = [camp(f"Rock_{i}") for i in range(1, 10)]
STUMPS = [tree(f"Tree_Trunk_{k}_{s}") for k in ("Oak", "Pine") for s in ("Small", "Medium", "Big")]
LOGS = [prop("Trunk_Big_1"), prop("Trunk_Big_2"), prop("Trunk_Small_1"), prop("Trunk_Small_2")]
DEAD = [camp(f"Tree_Dead_{i}") for i in (1, 5, 13, 16, 21, 25, 27)]
def edge_spots(i, n, inset=.6):
    """n points round the rim of clearing i, in tiles"""
    cx, cy, cw, ch = CLEARINGS[i]; ox, oy = (cx + cw / 2) / T, (cy + ch / 2) / T
    rx, ry = cw / T / 2 + inset, ch / T / 2 + inset
    return [(ox + rx * math.cos(a), oy + ry * math.sin(a)) for a in (2 * math.pi * (k + rng.random() * .4) / n for k in range(n))]
# the deer meadow: flowers through the grass, a salt rock the deer come to
for (x, y) in edge_spots(0, 14, -.8):
    emit(y * 16, rng.choice(FLOWERS), x * 16 - 8, y * 16 - 8)
put(ROCKS[7], 4.6, 6.6, block=False)
# the boar wallow: rooted-up ground, a stump and toadstools, dead wood round the rim
for (x, y) in edge_spots(1, 6, -.6):
    emit(y * 16, rng.choice(SHROOM), x * 16 - 8, y * 16 - 8)
put(STUMPS[1], 28.2, 7.4, block=False); put(LOGS[2], 35.2, 11.6, block=False)
# the warren: low scrub and loose stones it digs under
for (x, y) in edge_spots(2, 9, -.5):
    emit(y * 16, rng.choice(SPROUT + ROCKS[:3]), x * 16 - 8, y * 16 - 8)
# an arrow post at the fork, so the three branches read as going somewhere
put(camp("Sign_5"), FORK[0] + 1.6, FORK[1] + 1.2, block=True, kind="prop")

# ---- the forest
# Rocks and deadwood make the low bank distinguishable from the high trail.
for x, y in [(37.8, 23), (37, 27), (39.4, 33.5), (44.8, 29.3), (46.2, 24.2)]:
    put(rng.choice(ROCKS[4:]), x, y, block=False)
put(LOGS[0], 36, 21.1, block=False)
put(STUMPS[2], 18.8, 6.2, block=False)
exclude = occ.copy() | glade | grow(trail, 1)
exclude[H - 3:, int(GATE["x"] / T) - 2:int((GATE["x"] + GATE["w"]) / T) + 2] = True      # the way in stays open
for cx, cy, cw, ch in CLEARINGS:      # a tree's crown stands about four tiles above its trunk: none over a clearing
    exclude[(cy + ch) // T:min(H, (cy + ch) // T + 4), max(0, cx // T - 1):(cx + cw) // T + 2] = True
placed = []
def free(x, y, r, gap=.4):
    if not (-2 <= x < W + 2 and 1 <= y < H + 4): return False
    xi, yi = min(W - 1, max(0, int(x))), min(H - 1, max(0, int(y)))
    if exclude[max(0, yi - 1):min(H, yi + 1), max(0, xi - 1):min(W, xi + 2)].any(): return False
    return all((x - px) ** 2 + (y - py) ** 2 > (r + pr) ** 2 * gap for px, py, pr in placed)
def add_tree(x, y, pic, r):
    placed.append((x, y, r))
    if rng.random() < .5: pic = pic.transpose(Image.FLIP_LEFT_RIGHT)
    emit(y * 16, pic, x * 16 - pic.width / 2, y * 16 - pic.height + 6, "tree")
PINES = [(f"Tree_Pine_{c}_{s}", r) for c in ("Dark_Green", "Green", "Blue_Green") for s, r in (("Huge", 2.0), ("Big", 1.9), ("Medium", 1.7))]
OAKS = [(f"Tree_Oak_{c}_{s}", r) for c in ("Green", "Blue_Green") for s, r in (("Huge", 2.8), ("Big", 2.4), ("Medium", 2.0))]
BIRCH = [(f"Tree_Birch_Green_{s}", r) for s, r in (("Big", 1.9), ("Medium", 1.7), ("Huge", 2.0))]
AUTUMN = [("Tree_Oak_Brown_Big", 2.4), ("Tree_Oak_Brown_Medium", 2.0)]
near = lambda i, x, y, d: math.hypot(x - (CLEARINGS[i][0] + CLEARINGS[i][2] / 2) / T, y - (CLEARINGS[i][1] + CLEARINGS[i][3] / 2) / T) < d
for _ in range(16000):
    x, y = rng.uniform(-1, W + 1), rng.uniform(1.4, H + 3)
    if near(0, x, y, 9) and rng.random() < .6: name, r = rng.choice(BIRCH)
    elif near(1, x, y, 8.5) and rng.random() < .35:
        if free(x, y, 1.8, .4): add_tree(x, y, trim(rng.choice(DEAD)), 1.8)
        continue
    else: name, r = rng.choice(PINES + PINES + OAKS)
    if rng.random() < .05: name, r = rng.choice(AUTUMN)
    if free(x, y, r, .34): add_tree(x, y, tree(name), r)
# the floor between the trunks: stumps, fallen logs, moss, toadstools, ferns and sticks
for _ in range(5000):
    x, y = rng.randrange(1, W - 1), rng.randrange(2, H - 1)
    if exclude[y, x] or any((x - px) ** 2 + (y - py) ** 2 < 1.2 for px, py, _ in placed): continue
    if rng.random() > (.22 if N3[y, x] > .45 else .1): continue
    pick = rng.random()
    if pick < .05: put(rng.choice(STUMPS), x + .5, y + 1, block=True); placed.append((x + .5, y + 1, .8))
    elif pick < .09 and not grow(trail, 2)[y, x]: put(rng.choice(LOGS[:2]), x + .5, y + 1, block=True); placed.append((x + .5, y + 1, 1.4))
    elif pick < .30: s = rng.choice(SPROUT); emit(y * 16 + 14, s, x * 16, y * 16 + 14 - s.height)
    elif pick < .45: s = rng.choice(MOSS); emit(y * 16 + 14, s, x * 16, y * 16 + 14 - s.height)
    elif pick < .58: s = rng.choice(SHROOM); emit(y * 16 + 14, s, x * 16, y * 16 + 14 - s.height)
    elif pick < .64: s = rng.choice(ROCKS[:5]); emit(y * 16 + 14, s, x * 16, y * 16 + 14 - s.height)
    else: s = rng.choice(STICKS); emit(y * 16 + 14, s, x * 16, y * 16 + 14 - s.height)
    exclude[y, x] = True

# ======================================================================================= export
gate_box = (GATE["x"] - 24, GATE["y"] - 80, GATE["x"] + GATE["w"] + 24, GATE["y"] + GATE["h"])
def over_gate(r):
    return r["kind"] == "tree" and r["lx"] < gate_box[2] and r["lx"] + r["im"].width > gate_box[0] and r["ty"] < gate_box[3] and r["ty"] + r["im"].height > gate_box[1]
objs = [r for r in objs if not over_gate(r)]
def footprint(rec):
    im, lx, ty, kind = rec["im"], rec["lx"], rec["ty"], rec["kind"]
    w, h = im.size; bottom = ty + h
    if kind == "tree": return {((lx + w // 2) // T, (int(rec["base"]) - 1) // T)}
    if kind == "prop":
        return {(tx, (bottom - 1) // T) for tx in range((lx + 2) // T, max((lx + 2) // T, (lx + w - 3) // T) + 1)}
    return set()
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
flat = sorted([r for r in objs if r["flat"]], key=lambda r: (0 if r["name"].startswith("tw") else 1, r["base"]))
standing = sorted([r for r in objs if not r["flat"]], key=lambda r: r["base"])
for rec in flat + standing:
    if rec["kind"] == "tree":
        trunk, crown_ = split_tree(rec["im"]); rec["frame"], rec["crown"] = frame_of(trunk), frame_of(crown_)
    else: rec["frame"] = frame_of(rec["im"], rec["name"])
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

walk = trail | clear_rect | grow(clear_rect, 1)
crown = np.zeros((H, W), int)
props = []
for rec in flat + standing:
    im = rec["im"]; w, h = im.size; bottom = rec["ty"] + h
    blocks = sorted(b for b in footprint(rec) if 0 <= b[0] < W and 0 <= b[1] < H and not clear_rect[b[1], b[0]] and not trail[b[1], b[0]])
    if rec["kind"] == "tree":
        for ty_ in range(max(0, (rec["ty"] + int(h * .3)) // T), min(H - 1, (bottom - 1) // T) + 1):
            for tx_ in range(max(0, rec["lx"] // T), min(W - 1, (rec["lx"] + w - 1) // T) + 1): crown[ty_, tx_] += 1
    if rec["flat"]:
        p = {"frame": rec["frame"], "frames": [rec["frame"]], "x": int(rec["lx"] + w // 2), "y": int(rec["ty"] + h // 2),
             "ax": w // 2, "ay": h // 2, "w": w, "h": h, "scale": 1, "blocks": [], "flat": True}
    else:
        p = {"frame": rec["frame"], "frames": [rec["frame"]], "x": int(rec["lx"] + w // 2), "y": int(rec["base"]),
             "ax": w // 2, "ay": int(min(h, max(0, rec["base"] - rec["ty"]))), "w": w, "h": h, "scale": 1, "blocks": [list(b) for b in blocks]}
        if rec.get("crown"): p["sway"] = {"frame": rec["crown"], "amp": 1.5, "rustle": False}
    props.append(p)
ring = (XS == 0) | (YS <= 1) | (XS == W - 1) | (YS == H - 1)
gate_tiles = np.zeros((H, W), bool)
gate_tiles[H - 3:, GATE["x"] // T:(GATE["x"] + GATE["w"]) // T] = True
blocked_mask = water | (((crown >= 2) | ring) & ~gate_tiles & ~walk)
blocked = [[int(x), int(y)] for y, x in zip(*np.where(blocked_mask))]
meadow = [[int(x), int(y)] for y, x in zip(*np.where(glade & ~blocked_mask))]
pond = [[int(x), int(y)] for y, x in zip(*np.where(water))]
ys, xs = np.where(water)
x0, x1, y0, y1 = xs.min(), xs.max() + 1, ys.min(), ys.max() + 1
pad = np.pad(water, 1)
film = water & pad[:-2, 1:-1] & pad[2:, 1:-1] & pad[1:-1, :-2] & pad[1:-1, 2:]
mask = np.zeros(((y1 - y0) * 2 * T, (x1 - x0) * 2 * T, 4), np.uint8)
mask[..., 0] = np.kron(film[y0:y1, x0:x1], np.ones((2 * T, 2 * T), bool)) * 255
mask[..., 3] = 255
Image.fromarray(mask, "RGBA").save(f"{OUT}/water.png", optimize=True)
water_box = {"x": int(x0 * T), "y": int(y0 * T), "w": int((x1 - x0) * T), "h": int((y1 - y0) * T)}
area = {"name": "thicket", "width": W, "height": H, "tile": T, "frames": 1, "spawn": SPAWN, "props": props, "npcs": [],
        "blocked": blocked, "indoor": False,
        "zones": [],
        "exits": [{"to": "homestead", **GATE, "spawn": HOME_LANDING}], "lights": [], "emitters": [],
        "ambient": {"meadow": meadow, "pond": pond, "canopies": []}, "water": water_box}
json.dump(area, open(f"{OUT}/area.json", "w"), separators=(",", ":"))
print("thicket:", len(props), "props,", len(uniq), "frames, atlas", SHEET_W, "x", SHEET_H, "|", len(HABITATS), "habitats")
