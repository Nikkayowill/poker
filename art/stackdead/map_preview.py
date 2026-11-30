#!/usr/bin/env python3
"""Draws the new StackDead map from map_layout.py with the real game art.

    python3 art/stackdead/map_preview.py [out.png]     # takes about four minutes, it paints a 4400 x 2500 image in Python

Ground, water, rock and trails are painted from tiles. Props are the pictures in public/stackstrike/art/world/,
scaled with hard edges and sorted by their base like the game does. Nothing here changes the game; it is the look
to approve before the map is built.
"""
import math
import os
import random
import sys

from PIL import Image, ImageChops, ImageDraw, ImageFilter

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import map_layout as L  # noqa: E402
from pix import DIRT, hexc, noise  # noqa: E402
from world import COMMON, OUT  # noqa: E402

W, H = L.WIDTH, L.HEIGHT
RNG = random.Random(7)


def art(name):
    return Image.open(os.path.join(OUT, f"{name}.png")).convert("RGBA")


def scaled(img, k):
    return img.resize((max(1, round(img.width * k)), max(1, round(img.height * k))), Image.NEAREST)


def tile_fill(size, tile):
    out = Image.new("RGBA", size)
    for y in range(0, size[1], tile.height):
        for x in range(0, size[0], tile.width):
            out.paste(tile, (x, y))
    return out


def wrap_noise(x, y, period, seed):
    """Value noise that repeats every `period` cells, so a tile made from it has no seam."""
    x0, y0 = int(x) % period, int(y) % period
    x1, y1 = (x0 + 1) % period, (y0 + 1) % period
    fx, fy = x - int(x), y - int(y)
    fx, fy = fx * fx * (3 - 2 * fx), fy * fy * (3 - 2 * fy)
    a, b = noise(x0, y0, seed), noise(x1, y0, seed)
    c, d = noise(x0, y1, seed), noise(x1, y1, seed)
    return (a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy


def make_tile(ramp, seed, size=128, cell=8, grain=0.12, streaks=False, cracks=False, strata=False):
    """A seamless ground tile painted from a ramp: broad blotches, fine grain, optional vertical strata."""
    img = Image.new("RGBA", (size, size))
    px = img.load()
    period = size // cell
    for y in range(size):
        for x in range(size):
            v = wrap_noise(x / cell, y / cell, period, seed) * 0.65 + wrap_noise(x / 3, y / 3, size // 3 + 1, seed + 9) * 0.35
            if streaks:
                v = v * 0.6 + wrap_noise(x / 2, y / 14, size // 2, seed + 4) * 0.4
            idx = 0 if v > 0.74 else 1 if v > 0.55 else 2 if v > 0.36 else 3 if v > 0.2 else 4
            if strata and (y // 7) % 3 == 0:
                idx = min(4, idx + 1)
            if noise(x, y, seed + 2) < grain:
                idx = min(4, idx + 1) if noise(x, y, seed + 3) < 0.5 else max(0, idx - 1)
            if cracks and abs(wrap_noise(x / 14, y / 14, size // 14 + 1, seed + 7) - 0.5) < 0.022:
                idx = 4
            if strata and abs(wrap_noise(x / 3, y / 26, size // 3 + 1, seed + 8) - 0.5) < 0.03:
                idx = 4
            px[x, y] = ramp[idx]
    return img


def mask_of(draw_fn, blur=0):
    m = Image.new("L", (W, H), 0)
    draw_fn(ImageDraw.Draw(m))
    return m.filter(ImageFilter.GaussianBlur(blur)) if blur else m


def thick(draw, pts, width, fill=255):
    r = width / 2
    for (x0, y0), (x1, y1) in zip(pts, pts[1:]):
        draw.line([(x0, y0), (x1, y1)], fill=fill, width=int(width))
    for x, y in pts[:: max(1, len(pts) // 60)] + [pts[-1]]:
        draw.ellipse([x - r, y - r, x + r, y + r], fill=fill)


def blobby(draw, pts, width, seed):
    """A lumpy stretch of rock: circles of changing size along the line, so the edge wanders like a real outcrop."""
    rnd = random.Random(seed)
    for (x0, y0), (x1, y1) in zip(pts, pts[1:]):
        n = max(2, int(math.hypot(x1 - x0, y1 - y0) / 22))
        for i in range(n + 1):
            t = i / n
            r = width / 2 * rnd.uniform(0.62, 1.2)
            x, y = x0 + (x1 - x0) * t + rnd.uniform(-10, 10), y0 + (y1 - y0) * t + rnd.uniform(-10, 10)
            draw.ellipse([x - r, y - r * 0.9, x + r, y + r * 0.9], fill=255)


def ragged(mask, amount=10, seed=3):
    """Roughens a mask's edge so shapes read as ground and not a vector curve."""
    blurred = mask.filter(ImageFilter.GaussianBlur(amount))
    noisy = Image.new("L", (W // 6 + 1, H // 6 + 1))
    npx = noisy.load()
    for y in range(noisy.height):
        for x in range(noisy.width):
            npx[x, y] = int(noisy_val(x, y, seed) * 255)
    noisy = noisy.resize((W, H), Image.BILINEAR)
    shifted = ImageChops.add(blurred, noisy.point(lambda v: int((v - 128) * 0.45)))
    return shifted.point(lambda v: 255 if v > 128 else 0)


def noisy_val(x, y, seed):
    return wrap_noise(x / 3.0, y / 3.0, 4000, seed) * 0.6 + noise(x, y, seed) * 0.4


def paint(base, tile, mask):
    layer = tile_fill((W, H), tile)
    base.paste(layer, (0, 0), mask)


def shade(base, mask, amount, blur=10):
    """Darkens the base under a (blurred) mask: soft shadows and the depth along edges."""
    soft = mask.filter(ImageFilter.GaussianBlur(blur)).point(lambda v: int(v * amount))
    dark = Image.new("RGBA", (W, H), (10, 18, 12, 255))
    base.paste(dark, (0, 0), soft)


def compound_details(img):
    """Wear on the plant floor: cracks, oil, a hazard ring where the Foreman rises and a painted lane from the gate."""
    c = L.COMPOUND
    rnd = random.Random(17)
    bx, by = L.SPOTS["boss"][:2]
    layer = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    ld = ImageDraw.Draw(layer)
    for _ in range(14):
        x, y = rnd.randint(c["x0"] + 30, c["x1"] - 30), rnd.randint(c["y0"] + 30, c["y1"] - 30)
        rx, ry = rnd.randint(18, 46), rnd.randint(10, 28)
        ld.ellipse([x - rx, y - ry, x + rx, y + ry], fill=(24, 22, 34, 110))
    layer = layer.filter(ImageFilter.GaussianBlur(7))
    img.alpha_composite(layer)
    d = ImageDraw.Draw(img)
    for _ in range(18):
        x, y = rnd.randint(c["x0"] + 20, c["x1"] - 20), rnd.randint(c["y0"] + 20, c["y1"] - 20)
        pts = [(x, y)]
        for _ in range(rnd.randint(3, 6)):
            x += rnd.randint(-26, 26)
            y += rnd.randint(-22, 22)
            pts.append((x, y))
        d.line(pts, fill=(52, 50, 68, 255), width=2)
    # Hazard ring, dashed yellow and black, round a darker pad.
    r = 105
    d.ellipse([bx - r + 12, by - r + 12, bx + r - 12, by + r - 12], fill=(88, 86, 106, 255))
    for k in range(0, 360, 12):
        d.arc([bx - r, by - r, bx + r, by + r], k, k + 6, fill=hexc("#e9c53a"), width=10)
        d.arc([bx - r, by - r, bx + r, by + r], k + 6, k + 12, fill=hexc("#2b2630"), width=10)
    for k in range(0, 360, 45):
        a = math.radians(k)
        d.line([(bx + math.cos(a) * 30, by + math.sin(a) * 30), (bx + math.cos(a) * (r - 14), by + math.sin(a) * (r - 14))], fill=(70, 68, 88, 255), width=3)
    d.ellipse([bx - 30, by - 30, bx + 30, by + 30], fill=(60, 58, 78, 255), outline=(40, 38, 56, 255), width=4)
    # A dashed lane from the gate up to the ring.
    for y in range(int(by + r + 20), c["y1"] - 30, 44):
        d.rectangle([c["gate_x"] - 5, y, c["gate_x"] + 5, y + 24], fill=hexc("#d9c15a"))


def land_mask():
    return ragged(mask_of(lambda d: d.polygon(L.LAND, fill=255)), amount=7, seed=11)


def rock_mask(land=None):
    """The ridge and the quarry cliff as one mask, roughened and cut off at the edge of the clearing."""
    land = land or land_mask()

    def shapes(d):
        for i, seg in enumerate(L.RIDGE):
            blobby(d, list(seg), L.RIDGE_WIDTH, 100 + i)
        for i, poly in enumerate(L.QUARRY):
            d.polygon(poly, fill=255)
            for (x0, y0), (x1, y1) in zip(poly, poly[1:] + poly[:1]):
                blobby(d, [(x0, y0), (x1, y1)], 46, 200 + i)

    return ImageChops.multiply(ragged(mask_of(shapes), amount=15, seed=13), land)


def build():
    # Forest outside, grass inside, both from the game's own tiles.
    forest = Image.open(os.path.join(COMMON, "forest.png")).convert("RGBA")
    img = tile_fill((W, H), forest)
    grass = scaled(Image.open(os.path.join(OUT, "grass.png")).convert("RGBA"), 2)
    tint = Image.new("RGBA", grass.size, (168, 173, 140, 255))
    grass = ImageChops.multiply(grass, tint)
    land = land_mask()
    # A dark rim along the treeline, so the clearing sits down into the woods.
    paint(img, grass, land)
    # Broad light and dark patches so the lawn is not one flat green.
    tone = Image.new("L", (W // 40 + 2, H // 40 + 2))
    tpx = tone.load()
    for y in range(tone.height):
        for x in range(tone.width):
            tpx[x, y] = int(wrap_noise(x / 4.0, y / 4.0, 400, 5) * 255)
    tone = tone.resize((W, H), Image.BICUBIC)
    dark = tone.point(lambda v: int(max(0, 110 - v) * 1.2))
    light = tone.point(lambda v: int(max(0, v - 150) * 0.9))
    img.paste(Image.new("RGBA", (W, H), (20, 40, 14, 255)), (0, 0), ImageChops.multiply(dark, land))
    img.paste(Image.new("RGBA", (W, H), (190, 205, 120, 255)), (0, 0), ImageChops.multiply(light, land).point(lambda v: v // 2))
    inner = land.filter(ImageFilter.MinFilter(61))
    rim = ImageChops.subtract(land, inner).filter(ImageFilter.GaussianBlur(18))
    shade(img, ImageChops.multiply(rim, land), 0.55, 4)

    # Worn trails and the switchback to the plant.
    dirt = make_tile(DIRT, 21, 128, 8, 0.1)
    trail = mask_of(lambda d: [thick(d, t, L.TRAIL_WIDTH) for t in L.TRAILS] + [thick(d, L.RAMP, L.RAMP_WIDTH)])
    trail = ragged(trail, amount=9, seed=5)
    trail_soft = ImageChops.multiply(trail.filter(ImageFilter.GaussianBlur(5)), land)
    paint(img, dirt, trail_soft)

    # The creek and the pond: a pale bank, then water with a dark inner edge and a few glints.
    water_tile = Image.open(os.path.join(COMMON, "water-film.png")).convert("RGBA").crop((0, 0, 256, 256))
    water_tile = ImageChops.multiply(water_tile, Image.new("RGBA", water_tile.size, (205, 225, 240, 255)))
    water = mask_of(lambda d: (thick(d, L.CREEK, L.CREEK_WIDTH), d.ellipse([L.POND["x"] - L.POND["rx"], L.POND["y"] - L.POND["ry"], L.POND["x"] + L.POND["rx"], L.POND["y"] + L.POND["ry"]], fill=255)))
    water = ragged(water, amount=8, seed=9)
    bank = water.filter(ImageFilter.MaxFilter(31)).filter(ImageFilter.GaussianBlur(4))
    sand = make_tile(DIRT, 33, 128, 6, 0.1)
    paint(img, sand, ImageChops.multiply(bank, land))
    paint(img, water_tile, water)
    edge = ImageChops.subtract(water, water.filter(ImageFilter.MinFilter(9))).filter(ImageFilter.GaussianBlur(1.4))
    shade(img, edge, 0.55, 1)
    glint = ImageChops.subtract(water.filter(ImageFilter.MinFilter(15)), water.filter(ImageFilter.MinFilter(23)))
    gpx = glint.load()
    ipx = img.load()
    for y in range(0, H, 3):
        for x in range(0, W, 3):
            if gpx[x, y] and noise(x, y, 77) < 0.16:
                ipx[x, y] = (230, 245, 255, 255)

    # Rock: the ridge and the quarry walls, a lit top and a dark cliff face below it.
    rock_top = make_tile([hexc(v) for v in ('#aaa392', '#928b7b', '#7c7667', '#675f54', '#4c463d')], 41, 128, 9, 0.12, cracks=True)
    rock_face = make_tile([hexc(v) for v in ('#6a645a', '#58534a', '#4a463e', '#3c3934', '#2e2c28')], 43, 128, 5, 0.12, streaks=True, strata=True)
    rock = rock_mask(land)
    drop = 58
    face = ImageChops.multiply(ImageChops.subtract(ImageChops.offset(rock, 0, drop), rock), land)
    shade(img, ImageChops.offset(rock, 8, drop + 10), 0.5, 14)
    paint(img, rock_face, face)
    paint(img, rock_top, rock)
    band = ImageChops.subtract(rock, rock.filter(ImageFilter.MinFilter(25)))
    spots = Image.effect_noise((W, H), 70).point(lambda v: 255 if v > 150 else 0).filter(ImageFilter.GaussianBlur(1.2)).point(lambda v: 255 if v > 120 else 0)
    moss = ImageChops.multiply(band, spots)
    img.paste(tile_fill((W, H), make_tile([hexc(v) for v in ('#8fbf4a', '#6fa13a', '#58852f', '#46702a', '#335a22')], 61, 64, 4, 0.2)), (0, 0), moss)
    # Shadow where the cliff face meets the grass.
    foot = ImageChops.subtract(ImageChops.offset(rock, 0, drop + 8), ImageChops.offset(rock, 0, drop - 2))
    shade(img, foot, 0.6, 5)
    # Lit lip along the north edge and a dark seam where the face begins.
    lip = ImageChops.subtract(rock, ImageChops.offset(rock, 0, 4))
    img.paste(Image.new("RGBA", (W, H), hexc("#d6cfbd")), (0, 0), lip)
    seam = ImageChops.subtract(rock, ImageChops.offset(rock, 0, -4))
    img.paste(Image.new("RGBA", (W, H), hexc("#3b362f")), (0, 0), seam)

    # The compound floor and the plant's gate apron.
    c = L.COMPOUND
    concrete = make_tile([hexc(v) for v in ("#a9a7b4", "#9694a3", "#85839a", "#74728a", "#64627a")], 51, 128, 10, 0.08)
    comp = mask_of(lambda d: d.rectangle([c["x0"], c["y0"], c["x1"], c["y1"]], fill=255))
    paint(img, concrete, comp)
    d = ImageDraw.Draw(img)
    for gx in range(c["x0"], c["x1"], 64):
        d.line([(gx, c["y0"]), (gx, c["y1"])], fill=(84, 82, 102, 255), width=2)
    for gy in range(c["y0"], c["y1"], 64):
        d.line([(c["x0"], gy), (c["x1"], gy)], fill=(84, 82, 102, 255), width=2)

    compound_details(img)

    # Mud where the crowd stands outside each window.
    for i, (_, x, y, side, _) in enumerate(L.WINDOWS):
        dx, dy = {"n": (0, -1), "s": (0, 1), "w": (-1, 0), "e": (1, 0)}[side]
        mud = scaled(art(f"mud-{i % 3}"), 1.5)
        img.alpha_composite(mud, (int(x + dx * 70 - mud.width / 2), int(y + dy * 70 - mud.height / 2)))

    return img, rock


def fences():
    """Points along each fence run, with whether the run is going up and down there. Gaps are left at the windows."""
    for run in L.FENCES:
        carried = 0.0
        for (x0, y0), (x1, y1) in zip(run, run[1:]):
            seg = math.hypot(x1 - x0, y1 - y0)
            if not seg:
                continue
            pos = carried
            while pos < seg:
                t = pos / seg
                x, y = x0 + (x1 - x0) * t, y0 + (y1 - y0) * t
                if not any(math.hypot(x - wx, y - wy) < 66 for _, wx, wy, _, _ in L.WINDOWS):
                    yield x, y, abs(y1 - y0) > abs(x1 - x0) * 1.3
                pos += 74
            carried = pos - seg


def shadow(img, x, y, w):
    layer = Image.new("RGBA", img.size, (0, 0, 0, 0))
    ImageDraw.Draw(layer).ellipse([x - w * 0.46, y - w * 0.07, x + w * 0.46, y + w * 0.09], fill=(8, 14, 10, 90))
    layer = layer.filter(ImageFilter.GaussianBlur(5))
    img.alpha_composite(layer)


def edge_trees():
    cx, cy = W / 2, H / 2
    pts = L.LAND
    out = []
    dist = 0.0
    nxt = 0.0
    for (x0, y0), (x1, y1) in zip(pts, pts[1:]):
        seg = math.hypot(x1 - x0, y1 - y0)
        d = 0.0
        while nxt - dist < seg:
            d = nxt - dist
            t = d / seg
            x, y = x0 + (x1 - x0) * t, y0 + (y1 - y0) * t
            ux, uy = x - cx, y - cy
            n = math.hypot(ux, uy) or 1
            push = RNG.uniform(10, 90)
            tx, ty = x + ux / n * push, y + uy / n * push + 40
            if not any(math.hypot(tx - px, ty - py) < 170 for _, px, py, _ in L.PROPS) and not any(math.hypot(tx - wx, ty - wy) < 190 for _, wx, wy, _, _ in L.WINDOWS):
                out.append((RNG.choice(["pine", "pine", "tree"]), tx, ty, RNG.uniform(1.5, 1.9)))
            nxt += RNG.randint(90, 150)
        dist += seg
    return out


def foot_boulders(rock, keep_clear):
    """Boulders along the base of each cliff, so the rock reads as broken stone and not a clean slab."""
    rnd = random.Random(23)
    px = rock.load()
    out = []
    for y in range(120, H - 120, 6):
        for x in range(120, W - 120, 6):
            # A cliff foot is rock above with open ground a cliff-face below.
            if px[x, y] and not px[x, y + 66] and px[x, y + 20] and not keep_clear(x, y + 66):
                if not any(math.hypot(x - ox, (y + 66) - oy) < 120 for ox, oy in out):
                    if rnd.random() < 0.75:
                        out.append((x, y + 66))
    return out


def scatter(img_mask_fn, count, names, seed):
    """Scrub and small rocks dropped over open ground, away from water, rock, trails and the big props."""
    rnd = random.Random(seed)
    out = []
    tries = 0
    while len(out) < count and tries < count * 40:
        tries += 1
        x, y = rnd.randint(200, W - 200), rnd.randint(150, H - 150)
        if not img_mask_fn(x, y):
            continue
        if any(math.hypot(x - px, y - py) < 130 for _, px, py, _ in L.PROPS):
            continue
        if any(math.hypot(x - ox, y - oy) < 70 for _, ox, oy, _ in out):
            continue
        out.append((rnd.choice(names), x, y, rnd.uniform(1.3, 1.9)))
    return out


def decor_items(rock):
    """Everything that is only dressing and blocks nothing: edge trees, scrub, small rocks, the corn and the plant's wall."""
    open_mask = mask_of(lambda d: d.polygon(L.LAND, fill=255))
    blocked = mask_of(lambda d: ([thick(d, L.CREEK, L.CREEK_WIDTH + 90), d.ellipse([L.POND["x"] - L.POND["rx"] - 50, L.POND["y"] - L.POND["ry"] - 50, L.POND["x"] + L.POND["rx"] + 50, L.POND["y"] + L.POND["ry"] + 50], fill=255)]
                                    + [thick(d, list(seg), L.RIDGE_WIDTH + 90) for seg in L.RIDGE]
                                    + [d.polygon(p, fill=255) for p in L.QUARRY]
                                    + [thick(d, t, L.TRAIL_WIDTH + 30) for t in L.TRAILS] + [thick(d, L.RAMP, L.RAMP_WIDTH + 30)]
                                    + [d.rectangle([L.COMPOUND["x0"] - 40, L.COMPOUND["y0"] - 40, L.COMPOUND["x1"] + 40, L.COMPOUND["y1"] + 40], fill=255)]
                                    + [d.rectangle([2200, 1650, 2500, 1950], fill=255)]))
    trail_zone = mask_of(lambda d: [thick(d, t, L.TRAIL_WIDTH + 60) for t in L.TRAILS] + [d.ellipse([g["at"][0] - 130, g["at"][1] - 130, g["at"][0] + 130, g["at"][1] + 130], fill=255) for g in L.GATES])
    trail_free = lambda x, y: trail_zone.getpixel((min(W - 1, x), min(H - 1, y))) > 0
    inside = open_mask.filter(ImageFilter.MinFilter(81))
    free = lambda x, y: inside.getpixel((x, y)) > 0 and blocked.getpixel((x, y)) == 0
    scrubs = ["land-scrub-%d" % i for i in range(6)]
    rocks = ["land-boulder-%d" % i for i in range(4)]
    for name in scrubs + rocks:
        src = os.path.join(COMMON, name + ".png")
        dst = os.path.join(OUT, name + ".png")
        if not os.path.exists(dst):
            Image.open(src).save(dst)
    out = edge_trees() + scatter(free, 110, scrubs, 3) + scatter(free, 45, rocks, 4)
    cf = L.CORNFIELD
    for gy in range(cf["y0"], cf["y1"] + 1, cf["dy"]):
        for gx in range(cf["x0"], cf["x1"] + 1, cf["dx"]):
            out.append(("corn", gx + RNG.randint(-4, 4), gy + RNG.randint(-3, 3), 1.0))
    # Stone wall round the compound: blocks down the sides, wall runs on the north and south with a gap at the gate.
    c = L.COMPOUND
    for x in range(c["x0"] + 70, c["x1"] - 40, 150):
        out.append(("stone-wall", x + 60, c["y0"], 1.5))
    for x in range(c["x0"] + 20, int(c["gate_x"] - 100), 140):
        out.append(("stone-wall", x + 62, c["y1"], 1.5))
    for x in range(int(c["gate_x"] + 110), c["x1"] - 20, 140):
        out.append(("stone-wall", x + 62, c["y1"], 1.5))
    for y in range(c["y0"] + 40, c["y1"], 46):
        out.append(("stone-block", c["x0"], y, 1.6))
        out.append(("stone-block", c["x1"], y, 1.6))
    for x, y in foot_boulders(rock, trail_free):
        out.append((random.Random(int(x)).choice(rocks), x, y, 1.9))
    return [(name, round(x), round(y), k) for name, x, y, k in out]


def main(out_path):
    img, rock = build()
    decor = decor_items(rock)
    items = [(y, name, x, y, k) for name, x, y, k in L.PROPS + [d[:4] for d in L.DRESSING] + decor]
    for x, y, upright in fences():
        items.append((y, "__fence_up" if upright else "__fence", x, y, 1.0))
    for _, x, y, side, _ in L.WINDOWS:
        items.append((y, "__window_" + side, x, y, 1.0))
    fence = scaled(art("fence-rail"), 2)
    fence_up = fence.transpose(Image.ROTATE_90)
    win = scaled(art("window-barricade"), 1.9)
    win_up = win.transpose(Image.ROTATE_90)
    items.sort(key=lambda it: it[0])
    for _, name, x, y, k in items:
        if name in ("__fence", "__fence_up"):
            sp = fence if name == "__fence" else fence_up
            img.alpha_composite(sp, (int(x - sp.width / 2), int(y - sp.height + 12)))
            continue
        if name.startswith("__window_"):
            sp = win if name[-1] in "ns" else win_up
            img.alpha_composite(sp, (int(x - sp.width / 2), int(y - sp.height / 2)))
            continue
        sp = scaled(art(name), k)
        if name not in ("bridge", "dock", "mud"):
            shadow(img, x, y, sp.width)
        img.alpha_composite(sp, (int(x - sp.width / 2), int(y - sp.height)))
    img.convert("RGB").save(out_path)
    print("wrote", out_path, img.size)


if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, "map_preview.png"))
