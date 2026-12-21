"""Finish both sides of the city gate once after roadside.py and streets.py, before overview.py.
python3 -I art/stackacres-td/limezu/approach.py <packs dir> <repo root>
"""
import json
import math
import random
import sys
from pathlib import Path

from PIL import Image, ImageChops, ImageDraw

packs, repo = map(Path, sys.argv[1:])
areas = repo / "public/stackacres-td/areas"
terrain = Image.open(packs / "mext/Modern_Exteriors_16x16/ME_Theme_Sorter_16x16/2_City_Terrains_16x16.png").convert("RGBA")


def country(pic):
    # The gate centres coincide at city y392 and roadside y152. Carry the
    # same kerb across the boundary, then narrow it into gravel wheel tracks.
    rng = random.Random(612)
    town = Image.open(areas / "city/ground-0.png").resize((1696, 1024), Image.NEAREST)
    dirt = pic.crop((163, 138, 211, 160))
    grass = pic.crop((174, 107, 190, 123))
    for x in range(576):
        t = min(1, max(0, (x-48)/246))
        centre = round(152 + 5*(1-math.cos(math.pi*t)) - 12*(1-math.cos(math.pi*max(0, (x-294)/282))))
        half = round(24 - 7*max(0, (x-362)/214))
        top, bottom = centre-half, centre+half
        for y in range(112, 192):
            if y < top or y >= bottom:
                if x < 96 or (128 <= y < 180 and pic.getpixel((x,y))[0] > 130):
                    pic.putpixel((x,y), grass.getpixel((x%16, y%16)))
                continue
            distance = abs(y-centre)
            blend = (x-384)/92 + (distance/half)**4*.58 + .07*math.sin(y*.8)
            if blend > rng.random():
                colour = dirt.getpixel((x%48,y%22))
                if 7 <= distance <= 10 and rng.random() < .82:
                    colour = tuple(c-13 for c in colour[:3])+(255,)
            else:
                colour = terrain.getpixel((x%80,64+y%64))
                if distance in (half-3,half-4) and x < 364:
                    colour = (168,161,151,255)
                if distance <= 1 and x%28 < 12 and x < 386 and not 124 <= x <= 155:
                    colour = (191,187,197,255)
            pic.putpixel((x,y),colour)
        for offset in range(16):
            if x < 200:
                pic.putpixel((x,top-16+offset),town.getpixel((1680+x%16,352+offset)))
            if x < 155:
                pic.putpixel((x,bottom+offset),town.getpixel((1680+x%16,416+offset)))
    # The existing stop pad faces the road. Stretch the pavement to the kerb.
    for x in range(200,365):
        for y in range(124,138):
            pic.putpixel((x,y),town.getpixel((1680+x%16,352+y%16)))
    # Paving joints, tactile pads, and reflective verge posts.
    draw = ImageDraw.Draw(pic)
    for x in range(0, 365, 16):
        t = min(1, max(0, (x-48)/246))
        top = round(128 + 5*(1-math.cos(math.pi*t)))
        draw.line((x,top-15,x,top-4),fill=(190,184,180))
    for x in range(128,154,4):
        for y in (117,120,177,180):
            draw.rectangle((x,y,x+1,y+1),fill=(187,143,69))
    for x in (368,407,449,498,550):
        y = round(133 - 12*(1-math.cos(math.pi*(x-294)/282)))
        draw.rectangle((x,y-8,x+3,y),fill=(76,65,69))
        draw.rectangle((x+1,y-8,x+2,y-1),fill=(225,218,200))
        draw.rectangle((x+1,y-6,x+2,y-5),fill=(192,95,55))
    for y in (124, 132, 140, 148, 156, 164):
        ImageDraw.Draw(pic).rectangle((128,y,153,y+3),fill=(205,200,210,255))


def town(pic):
    # Paved approach past the bakery, continuing into the market. Leave the
    # north-south supply truck turn clear. Paint is baked, with no new sprites.
    draw = ImageDraw.Draw(pic)
    # Turn south around the bakery wall, then west into the open plaza.
    for x in range(542,849):
        for y in range(378,445):
            if not (x >= 737 and y < 411 or 737 <= x < 771 or x < 771 and y >= 421):
                continue
            colour = (180,166,152) if (y-378)%8==0 or (x+8*(y//8%2))%16==0 else (207,192,174)
            draw.point((x,y),colour)
    draw.line([(736,420),(736,377),(848,377)], fill=(129,120,115))
    draw.line([(542,445),(771,445),(771,411),(848,411)],fill=(129,120,115))
    for x in range(851,896,8):
        draw.rectangle((x,379,x+3,409), fill=(205,200,210))
    for x,y in [(784,394),(672,433),(576,433)]:
        draw.polygon([(x,y),(x+6,y-6),(x+6,y-3),(x+12,y-3),
                      (x+12,y+3),(x+6,y+3),(x+6,y+6)],fill=(132,110,94))


def open_city(spec):
    # The civic expansion added an unbroken map border across the exit.
    # Old canopy coverage at the north edge is foliage, not a second trunk.
    spec["blocked"] = [[x,y] for x,y in spec["blocked"]
                       if not (x == 105 and 23 <= y <= 25 or 0 < x < 105 and 0 < y <= 5)]
    for p in spec["props"]:
        if not p["blocks"] or p.get("tag") or p.get("sway"):
            continue
        frame = p["frame"]
        if frame in ("c44_0","c104_0","c147_0"):
            # Orchard trees used to block the entire canopy, up to 15 tiles.
            p["blocks"] = [[p["x"]//16, (p["y"]-5)//16]]
        elif frame in ("c84_0","c87_0","n3_0","n5_0","c57_0","c121_0") or (
                p["w"] <= 32 and 16 < p["h"] <= 43):
            p["blocks"] = []  # pots, posts, crates and benches; keep fences, cars and buildings


def shade(pic, spec, folder):
    # Project the art silhouettes once onto the ground instead of adding
    # hundreds of transparent draws per frame. Overlaps use the darkest shade.
    atlas = json.loads((folder/"props.json").read_text())["frames"]
    sheet = Image.open(folder/"props.png").convert("RGBA")
    def alpha(key):
        f = atlas[key]["frame"]
        return sheet.crop((f["x"], f["y"], f["x"]+f["w"], f["y"]+f["h"])).getchannel("A")
    mask = Image.new("L",pic.size)
    for p in spec["props"]:
        if p.get("atlas") or p.get("revival") or p.get("flat") or p["frame"] not in atlas or p["h"] < 20:
            continue
        if p["frame"] == "street_Antenna" or p["y"] > 912:
            continue
        shape = alpha(p["frame"])
        if p.get("sway"):
            shape = ImageChops.lighter(shape,alpha(p["sway"]["frame"]))
        w,h = shape.size
        rise = max(3,round(h*.16))
        shape = shape.resize((w,rise),Image.NEAREST).transpose(Image.FLIP_TOP_BOTTOM)
        for i in range(rise):
            x = p["x"]-p["ax"]+i
            y = p["y"]-2+i
            rect = (x,y,x+w,y+1)
            line = shape.crop((0,i,w,i+1))
            mask.paste(ImageChops.lighter(mask.crop(rect),line),rect)
    pic.paste((35,34,65,255),(0,0,*pic.size),mask.point(lambda a: round(a*.24)))


for name in ("city","roadside"):
    folder = areas/name
    spec = json.loads((folder/"area.json").read_text())
    path = folder/"ground-0.png"
    base = Image.open(path).convert("RGBA")
    pic = base.resize((spec["width"]*16,spec["height"]*16),Image.NEAREST)
    if name == "city":
        open_city(spec)
        town(pic)
    else:
        country(pic)
        # Keep verge tufts and wildflowers off the new pavement.
        for p in spec["props"]:
            if p["frame"] in ("r27_0","r28_0","r40_0","r41_0","r42_0","r45_0","r46_0","r47_0","r43_0") and 110 <= p["y"] <= 176 and p["x"] < 390:
                p["y"] = 103 if p["x"] < 200 and p["y"] <= 128 else 192
        spec["blocked"] = [b for b in spec["blocked"] if b not in ([12,11],[13,11])]
    shade(pic,spec,folder)
    pic.resize(base.size,Image.NEAREST).save(path,optimize=True)
    (folder/"area.json").write_text(json.dumps(spec,separators=(",",":")))
