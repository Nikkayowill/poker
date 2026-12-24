"""Turn the City plaza's empty ice cream shop into the restaurant a player can buy: a brick front with an arched double
door and a wide window under a red tile roof, a menu board beside the door (the sign), flowers and a table outside.

Run after places.py and before interiors.py (the room reads this door):

    python3 -I art/stackacres-td/limezu/restaurant_front.py <packs dir> [repo root]

It edits the City's area.json, props.json and props.png in place and can be run again: its pictures (named rest_*)
go beneath the old sheet the first time and are redrawn in the same squares after that."""
import json, os, sys
import numpy as np
from PIL import Image

PACKS = sys.argv[1]
REPO = sys.argv[2] if len(sys.argv) > 2 else os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", ".."))
CITY = os.path.join(REPO, "public/stackacres-td/areas/city")
ME = f"{PACKS}/mext/Modern_Exteriors_16x16/ME_Theme_Sorter_16x16"
T, PAD = 16, 2


def px(path):
    im = Image.open(path).convert("RGBA")
    return im.crop(im.getbbox())


def module(n): return px(f"{ME}/5_Floor_Modular_Building_Singles_16x16/ME_Singles_Floor_Modular_Building_16x16_{n}.png")
def garden(n): return px(f"{ME}/17_Garden_Singles_16x16/ME_Singles_Garden_16x16_{n}.png")
def farm(n): return px(f"{PACKS}/mfarm/16x16/Single_Files_16x16/Props_and_Buildings_16x16/{n}_16x16.png")


def stack(*parts):
    """floor modules from the roof down, each sitting on the next: one shopfront (as city.py does)"""
    def overhang(p):
        a = np.asarray(p)[..., 3] > 0
        return next((y for y in range(p.height) if a[y].mean() > .9), 0)
    tops = [0]
    for prev, p in zip(parts, parts[1:]): tops.append(tops[-1] + prev.height - overhang(p))
    out = Image.new("RGBA", (max(p.width for p in parts), tops[-1] + parts[-1].height), (0, 0, 0, 0))
    for p, y in zip(parts, tops): out.alpha_composite(p, ((out.width - p.width) // 2, y))
    return out


area = json.load(open(f"{CITY}/area.json"))
atlas = json.load(open(f"{CITY}/props.json"))
sheet = Image.open(f"{CITY}/props.png").convert("RGBA")

pictures = {
    "rest_front": stack(module("Roof_2"), module("Ground_Floor_Condo_3")),
    "rest_menu": farm("Sign_2_Market_Stand"),
    "rest_table": module("Ground_Floor_Ice_Cream_Shop_Props_3"),
    "rest_pot": garden("Big_Red_Flower_Vase"),
}
new = {n: im for n, im in pictures.items() if n not in atlas["frames"]}
if new:
    assert len(new) == len(pictures), "part of the restaurant is already in the City sheet"
    x, y, row, spots = 0, sheet.height + PAD, 0, {}
    for name, im in sorted(new.items(), key=lambda i: -i[1].height):
        if x + im.width + PAD > sheet.width: x, y, row = 0, y + row + PAD, 0
        spots[name] = (x, y); x += im.width + PAD; row = max(row, im.height)
    grown = Image.new("RGBA", (sheet.width, y + row), (0, 0, 0, 0)); grown.paste(sheet, (0, 0)); sheet = grown
    for name, (x, y) in spots.items():
        w, h = new[name].size
        atlas["frames"][name] = {"frame": {"x": x, "y": y, "w": w, "h": h}, "rotated": False, "trimmed": False,
                                 "spriteSourceSize": {"x": 0, "y": 0, "w": w, "h": h}, "sourceSize": {"w": w, "h": h}}
    atlas["meta"]["size"] = {"w": sheet.width, "h": sheet.height}
for name, im in pictures.items():
    f = atlas["frames"][name]["frame"]
    assert (f["w"], f["h"]) == im.size, f"{name} changed size"
    sheet.paste(im, (f["x"], f["y"]))

BX, BY = 778, 582                                  # where the ice cream shop stood: its middle and its doorstep
LEFT = BX - 56
DOOR = LEFT + 80                                   # the arched door's middle
old = [p for p in area["props"] if p["x"] == BX and p["y"] == BY and p["frame"] in ("c116_0", "rest_front")]
assert len(old) == 1
blocks = [[tx, ty] for tx in range(45, 52) for ty in range(28, 37)]
area["props"] = [p for p in area["props"] if p is not old[0] and not p["frame"].startswith("rest_")]


def place(name, cx, base, tag=None, blocks=()):
    w, h = pictures[name].size
    p = {"frame": name, "frames": [name], "x": cx, "y": base, "ax": w // 2, "ay": h, "w": w, "h": h, "scale": 1, "blocks": [list(b) for b in blocks]}
    if tag: p["tag"] = tag
    area["props"].append(p)


place("rest_front", BX, BY, tag="restaurant", blocks=[b for b in blocks if not (b[1] == 36 and b[0] in (DOOR // T - 1, DOOR // T))])
place("rest_menu", DOOR - 26, BY + 7, tag="restaurant")
place("rest_pot", LEFT + 7, BY + 3)
place("rest_table", LEFT - 8, BY + 27, blocks=[[(LEFT - 8) // T, (BY + 20) // T]])
area["exits"] = [e for e in area["exits"] if e["to"] != "restaurant"]
area["exits"].append({"to": "restaurant", "x": DOOR - T, "y": BY - 4, "w": 2 * T, "h": 12, "spawn": {"x": 13 * T, "y": 15 * T + 6}})
json.dump(area, open(f"{CITY}/area.json", "w"), separators=(",", ":"))
json.dump(atlas, open(f"{CITY}/props.json", "w"), separators=(",", ":"))
sheet.save(f"{CITY}/props.png", optimize=True)
print("restaurant front:", pictures["rest_front"].size, "door", DOOR)
