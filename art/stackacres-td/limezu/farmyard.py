"""Finish a fresh homestead.py export once, before overview.py.
python3 -I art/stackacres-td/limezu/farmyard.py <repo root> [preview output root] [legacy city atlas directory]
Uses the town atlas from before the city rebuild for the flowers and pier planter.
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
width, height = area["width"] * area["tile"], area["height"] * area["tile"]
ground = Image.open(src / "ground-0.png").convert("RGBA").resize((width, height), Image.NEAREST)
density = width * height / (1024 * 832)
sheet = Image.open(src / "props.png").convert("RGBA")
frames = json.loads((src / "props.json").read_text())["frames"]
city = Path(sys.argv[3]) if len(sys.argv) > 3 else root / areas / "city"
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
        ((226, 175, 93, 255), ["#e6b460", "#dfaa58", "#eab968", "#dfa856"], 1350),
        (dirt, ["#b39862", "#b89b63", "#a98a57"], 520),
        (lake, ["#42a9b5", "#40a6b4"], 190),
    ]:
        for _ in range(round(count*density)):
            cx, cy = rng.randrange(width), rng.randrange(height)
            if px[cx, cy] != color:
                continue
            tint = tuple(bytes.fromhex(rng.choice(palette)[1:])) + (255,)
            for _ in range(12):
                x, y = int(rng.gauss(cx, 12)), int(rng.gauss(cy, 7))
                w, h = rng.randint(4, 15), rng.randint(2, 7)
                for dy in range(-h, h):
                    span = round(w * math.sqrt(1 - (dy/h)**2)) + rng.randrange(3)
                    for dx in range(-span, span):
                        if 0 <= x+dx < width and 0 <= y+dy < height and px[x+dx, y+dy] == color:
                            px[x+dx, y+dy] = tint
    draw = ImageDraw.Draw(ground)
    for _ in range(round(10000*density)):
        x, y = rng.randrange(width-4), rng.randrange(height-2)
        r, g, b, _ = px[x, y]
        if 68 <= r <= 83 and g >= 150:
            draw.line((x, y, x+2, y), rng.choice(["#63ad58", "#39884e"]))
            if rng.random() < .5:
                draw.point((x+1, y-1), "#75b95e")
        elif 223 <= r <= 234 and 168 <= g <= 185 and b <= 104:
            draw.line((x, y, x+rng.randrange(1, 5), y), rng.choice(["#ce914a", "#f3c675"]))
            if rng.random() < .23:
                draw.point((x+2, y+2), "#b97f44")
        elif 169 <= r <= 184 and g >= 138 and b <= 100:
            draw.line((x, y, x+rng.randrange(4), y), rng.choice(["#977750", "#c3a66c"]))
        elif b > 175 and g > 160 and r < 70:
            draw.line((x, y, x+rng.randrange(3, 13), y), "#59b7bf")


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
    # Leave lawns, greenhouses and the field free for saved crops.
    for cx, cy, radius in [(158,166,25), (195,331,16), (281,334,14), (334,338,10),
                           (441,307,15), (357,181,20), (494,462,16), (701,470,20),
                           (835,442,15), (990,299,18), (839,236,16), (190,573,13),
                           (316,532,11), (428,588,13), (805,354,12), (218,151,13)]:
        for x, y in sorted([(int(rng.gauss(cx, radius*.55)), int(rng.gauss(cy, 5)))
                            for _ in range(30)], key=lambda pt: pt[1]):
            if ground.getpixel((x, y))[1] > ground.getpixel((x, y))[0]:
                place(rng.choice(["c24","c26","c27","c28","c46","c78","c52"]), x, y)
    for x, y in [(194,334),(207,333),(219,335),(322,333),(335,336)]:
        place("c81", x, y)


def dress_pier():
    dock = next(p for p in area["props"] if p.get("tag") == "dock")
    rect = frames[dock["frame"]]["frame"]
    x, y = rect["x"], rect["y"]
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


texture()
shadows()
planting()
dress_pier()

ground.resize((2*width, 2*height), Image.NEAREST).save(dest/"ground-0.png", optimize=True)
