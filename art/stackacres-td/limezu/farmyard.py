"""Finish a fresh homestead.py export once, before overview.py.
python3 -I art/stackacres-td/limezu/farmyard.py <repo root> [preview output root]
Uses the shipped town atlas so the farm and town share a palette.
"""
import json
import math
import random
import sys
from pathlib import Path

from PIL import Image, ImageDraw

root = Path(sys.argv[1])
out = Path(sys.argv[2]) if len(sys.argv) > 2 else root
areas = Path("public/stackacres-td/areas")
src = root / areas / "homestead"
dest = out / areas / "homestead"
dest.mkdir(parents=True, exist_ok=True)
area = json.loads((src / "area.json").read_text())
ground = Image.open(src / "ground-0.png").convert("RGBA").resize((1024, 832), Image.NEAREST)
sheet = Image.open(src / "props.png").convert("RGBA")
frames = json.loads((src / "props.json").read_text())["frames"]
city = root / areas / "city"
town = Image.open(city / "props.png").convert("RGBA")
assets = json.loads((city / "props.json").read_text())["frames"]
rng = random.Random(708)
grass, dirt, lake = (71, 151, 87, 255), (170, 143, 90, 255), (60, 163, 178, 255)


def sprite(key):
    r = assets[key + "_0"]["frame"]
    x, y = r["x"], r["y"]
    return town.crop((x, y, x+r["w"], y+r["h"]))


def place(key, x, y):
    im = sprite(key)
    ground.alpha_composite(im, (x-im.width//2, y-im.height))


def texture():
    # Broken grassy banks, patches of clover and warm sun on the road.
    px = ground.load()
    for color, palette, count in [
        (grass, ["#459053", "#4e9d55", "#539f54", "#509950"], 1500),
        (dirt, ["#b39862", "#b89b63", "#a98a57"], 520),
        (lake, ["#42a9b5", "#40a6b4"], 190),
    ]:
        for _ in range(count):
            cx, cy = rng.randrange(1024), rng.randrange(832)
            if px[cx, cy] != color:
                continue
            tint = tuple(bytes.fromhex(rng.choice(palette)[1:])) + (255,)
            for _ in range(12):
                x, y = int(rng.gauss(cx, 12)), int(rng.gauss(cy, 7))
                w, h = rng.randint(4, 15), rng.randint(2, 7)
                for dy in range(-h, h):
                    span = round(w * math.sqrt(1 - (dy/h)**2)) + rng.randrange(3)
                    for dx in range(-span, span):
                        if 0 <= x+dx < 1024 and 0 <= y+dy < 832 and px[x+dx, y+dy] == color:
                            px[x+dx, y+dy] = tint
    draw = ImageDraw.Draw(ground)
    for _ in range(10000):
        x, y = rng.randrange(1020), rng.randrange(830)
        r, g, b, _ = px[x, y]
        if 68 <= r <= 83 and g >= 150:
            draw.line((x, y, x+2, y), rng.choice(["#63ad58", "#39884e"]))
            if rng.random() < .5:
                draw.point((x+1, y-1), "#75b95e")
        elif 169 <= r <= 184 and g >= 138 and b <= 100:
            draw.line((x, y, x+rng.randrange(4), y), rng.choice(["#977750", "#c3a66c"]))
        elif b > 175 and g > 160 and r < 70:
            draw.line((x, y, x+rng.randrange(3, 13), y), "#59b7bf")


def masonry():
    draw = ImageDraw.Draw(ground)
    # Fieldstone aprons worn smooth at each doorstep.
    for cx, top, width, rows in [(305, 320, 54, 6), (672, 352, 74, 5), (130, 543, 54, 6),
                                 (399, 186, 23, 19), (250, 365, 43, 4)]:
        for row in range(rows):
            y = top + 7*row
            x = cx - width//2 + rng.randrange(-3, 4)
            while x < cx + width//2 - 5:
                w = min(rng.randrange(8, 17), cx+width//2 - x)
                h = rng.choice([5, 6, 6])
                draw.rounded_rectangle((x, y, x+w-1, y+h), 2, "#876948")
                draw.rounded_rectangle((x, y, x+w-1, y+h-2), 2,
                                       rng.choice(["#c4ac87", "#b29c80", "#c7ae8d", "#bb9e77"]))
                draw.line((x+2, y, x+w-3, y), "#dfc59a")
                x += w+1
    # The tractor's two wheel ruts turn toward the barn.
    for side in (-12, 12):
        for i in range(152):
            x, y = 454+i, round(406+side+9*math.sin(i/48))
            if ground.getpixel((x, y))[0] > 145:
                draw.line((x, y, x, y+3), "#a18150")
                if i % 6 < 3:
                    draw.line((x, y, x+1, y+2), "#947448")


def shadows():
    layer = Image.new("RGBA", ground.size)
    d = ImageDraw.Draw(layer)
    for p in area["props"]:
        if not p["blocks"] or p.get("sway") or p.get("tag","").startswith("tree:"):
            continue
        x, y, w = p["x"], p["y"], p["w"]
        if p.get("tag") == "windmill":
            w = 34
        if w >= 100:
            d.polygon([(x-w//2, y-20), (x+w//2-6, y-20), (x+w//2+6, y+6),
                       (x-w//2+9, y+6)], (47, 32, 54, 82))
        else:
            d.ellipse((x-w//2+2, y-5, x+w//2+4, y+3), (41, 32, 52, 73))
    ground.alpha_composite(layer)


def planting():
    # Leave the kitchen beds, greenhouses and the field free for saved crops.
    for cx, cy, radius in [(158,166,25), (195,331,16), (281,334,14), (334,338,10),
                           (441,307,15), (357,181,20), (494,462,16), (701,470,20),
                           (835,442,15), (990,299,18), (839,236,16), (190,573,13),
                           (316,532,11), (428,588,13), (805,354,12), (218,151,13)]:
        for x, y in sorted([(int(rng.gauss(cx, radius*.55)), int(rng.gauss(cy, 5)))
                            for _ in range(30)], key=lambda pt: pt[1]):
            if ground.getpixel((x, y))[1] > ground.getpixel((x, y))[0]:
                place(rng.choice(["c24","c26","c27","c28","c46","c78","c52"]), x, y)
    for x, y in [(194,334),(207,333),(219,335),(322,333),(335,336),(449,327),
                 (534,349),(550,348),(804,361),(813,358),(86,547),(222,551)]:
        place("c81", x, y)
    for key, x, y in [
        ("c43", 273, 172), ("c42", 337, 172),
        ("c168", 354, 104),
        ("c106", 425, 149), ("c157", 438, 151),
        ("rv8", 242, 342), ("c142", 287, 342), ("c141", 328, 344),
        ("c105", 373, 349), ("c94", 386, 345),
        ("c91", 501, 346), ("c105", 522, 344),
        ("c120", 605, 368), ("c122", 629, 370), ("c122", 607, 357),
        ("c106", 717, 369), ("c105", 732, 366), ("c159", 724, 376),
        ("c86", 202, 555), ("c105", 183, 555), ("c159", 173, 562),
        ("c119", 908, 339), ("c119", 947, 331), ("c119", 854, 402),
    ]:
        place(key, x, y)


def repair_pier():
    # The original end piece was a half-width side, leaving walkable water.
    # Extend the deck to cover both lanes, with paired posts and mooring rope.
    dock = next(p for p in area["props"] if p.get("tag") == "dock")
    rect = frames[dock["frame"]]["frame"]
    x, y = rect["x"], rect["y"]
    plank = sheet.crop((x, y+48, x+32, y+64))
    for dy in range(0, 48, 16):
        sheet.paste(plank, (x, y+dy))
    draw = ImageDraw.Draw(sheet)
    for off in (0, 43, 86):
        for side in (0, 26):
            a, b = x+side, y+off
            draw.rectangle((a,b+2,a+5,b+9), "#643c37")
            draw.rectangle((a+1,b+3,a+3,b+8), "#ab6743")
            draw.ellipse((a,b,a+5,b+5), "#e8b974", "#693e33")
            draw.point((a+2,b+2), "#ab6743")
    sheet.alpha_composite(sprite("c159"), (x+2,y+8))
    sheet.save(dest/"props.png", optimize=True)


def old_plot(x, y):
    # hoeable.ts also allows beds on every walkable square in these plots.
    return (4 <= x <= 10 and 12 <= y <= 18) or (22 <= x <= 27 and 30 <= y <= 34)


def collisions():
    # Canopy overlap is scenery. Keep the edge, water, and actual tree trunks.
    pond = {tuple(t) for t in area["ambient"]["pond"]}
    area["blocked"] = [[x,y] for x,y in area["blocked"]
                       if x in (0,63) or y in (0,51) or (x,y) in pond]
    blocked = {tuple(t) for t in area["blocked"]}
    for p in area["props"]:
        if len(p["blocks"]) > 1:
            # Test the opaque foot of the sprite, excluding transparent padding
            # and tiles touched by only a corner of a crate or a roof eave.
            r = frames[p["frame"]]["frame"]
            left, top = p["x"]-p["ax"], p["y"]-p["ay"]
            alpha = sheet.crop((r["x"],r["y"],r["x"]+p["w"],r["y"]+p["h"])).getchannel("A")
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
            p["blocks"] = [t for t in p["blocks"] if t in tiles or old_plot(*t)]
            assert all(coverage(*t) for t in p["blocks"])
        blocked.update(map(tuple, p["blocks"]))
    grid = Path("lib/stackacres/homestead-ground.ts")
    prefix, marker, _ = (root/grid).read_text().partition("export const HOMESTEAD_WALKABLE_ROWS")
    assert marker
    prefix = prefix.replace("no water, no treeline, nothing standing there", "including the repaired pier")
    rows = ["".join("0" if (x,y) in blocked else "1" for x in range(64)) for y in range(52)]
    (out/grid).parent.mkdir(parents=True, exist_ok=True)
    (out/grid).write_text(prefix + marker + ": readonly string[] = [\n" +
                          "".join(f'  "{row}",\n' for row in rows) + "];\n")
    (dest/"area.json").write_text(json.dumps(area, separators=(",",":")))


# Centre the scarecrow's arms over both rows of its existing plot footprint.
for prop in area["props"]:
    if prop["frame"] == "p112_0":
        prop["y"] += 14

texture()
masonry()
shadows()
planting()
repair_pier()
collisions()
ground.resize((2048,1664), Image.NEAREST).save(dest/"ground-0.png", optimize=True)
