"""Build the farm animals' walking atlas from the LimeZu Modern Farm pack.

Writes public/stackacres-td/common/livestock.png and livestock.json. Run:

    python3 -I art/stackacres-td/limezu/livestock.py <packs dir> <repo root>

Each LimeZu animal sheet is 24 cells across: six frames each for right, up, left and down. Row 0 holds
the stills, then idle, walk and eat rows. Frames are named <breed>_<anim>_<dir>_<i>. The JSON's extra
"breeds" key gives each breed's cell size, frame counts and foot line (pixels from the cell top).
Run livestock_rest.py after it: that draws the frames of them lying down, which the pack has none of."""
import json, os, sys
import numpy as np
from PIL import Image

sys.path.insert(0, os.path.dirname(__file__))
from homestead_debris import cat_frames

BASE, REPO = sys.argv[1], sys.argv[2]
A = f"{BASE}/mfarm/16x16/Animals_16x16"
DIRS = ("right", "up", "left", "down")

# breed: (sheet, rows for idle, walk, eat, in cell heights; None means the generic 4-row sheet)
BREEDS = {
    "cow": ("Cows/Cow_16x16.png", None),
    "cow_caramel": ("Cows/Cow_Caramel_16x16.png", None),
    "steer": ("Cows/Cow_Big_Caramel_16x16.png", None),
    "sheep": ("Sheeps/Sheep_White_16x16.png", None),
    "sheep_yellow": ("Sheeps/Sheep_Yellow_16x16.png", None),
    "pig": ("Pigs/Pig_Pink_16x16.png", None),
    "hog": ("Pigs/Pig_Spotted_Pink_16x16.png", None),
    "piglet": ("Pigs/Piglet_Gray_16x16.png", None),
    "goat": ("Goats/Goat_Brown_16x16.png", None),
    "donkey": ("Donkeys/Donkey_16x16.png", None),
    "hen": ("Chickens_and_Roosters/Chicken_Brown_16x16.png", None),
    "hen_white": ("Chickens_and_Roosters/Chicken_White_16x16.png", None),
    "rooster": ("Chickens_and_Roosters/Rooster_Brown_16x16.png", None),
    "duck": ("Ducks/Duck_Brown_16x16.png", None),
    "rabbit": ("Rabbits/Rabbit_Brown_16x16.png", None),
    # The dog sheet has labelled bands, so its rows are given in 32px rows.
    "dog": ("Dogs/Dog_Basenji_Brown_16x16.png", (2, 4, 8)),
}

cells = []  # (name, image)
meta = {}
for breed, (path, rows) in BREEDS.items():
    sheet = Image.open(f"{A}/{path}").convert("RGBA")
    cw = sheet.width // 24
    ch = 32 if rows else sheet.height // 4
    rows = rows or (1, 2, 3)
    counts, foot = {}, 0
    for anim, row in zip(("idle", "walk", "eat"), rows):
        band = sheet.crop((0, row * ch, sheet.width, (row + 1) * ch))
        alpha = np.array(band)[..., 3]
        filled = [c for c in range(24) if alpha[:, c * cw:(c + 1) * cw].any()]
        per = len(filled) // 4
        counts[anim] = per
        for d, dname in enumerate(DIRS):
            for i in range(per):
                c = filled[d * per + i]
                im = band.crop((c * cw, 0, (c + 1) * cw, ch))
                a = np.array(im)[..., 3]
                if a.any(): foot = max(foot, int(np.where(a.any(axis=1))[0].max()) + 1)
                cells.append((f"{breed}_{anim}_{dname}_{i}", im))
    meta[breed] = {"w": cw, "h": ch, "foot": foot, **counts}

cat = Image.open(f"{A}/Cats/Cat_Kira.png").convert("RGBA").crop((0, 0, 32, 32))
extra, meta["cat"] = cat_frames(cat)
cells.extend(extra)

# shelf-pack, tallest first
cells.sort(key=lambda c: (-c[1].height, c[0]))
SHEET_W, x, y, shelf, frames, placed = 1024, 0, 0, 0, {}, []
for name, im in cells:
    if x + im.width > SHEET_W: x, y, shelf = 0, y + shelf, 0
    placed.append((im, x, y))
    frames[name] = {"frame": {"x": x, "y": y, "w": im.width, "h": im.height}, "rotated": False, "trimmed": False,
                    "spriteSourceSize": {"x": 0, "y": 0, "w": im.width, "h": im.height},
                    "sourceSize": {"w": im.width, "h": im.height}}
    x += im.width; shelf = max(shelf, im.height)
out = Image.new("RGBA", (SHEET_W, y + shelf))
for im, px, py in placed: out.alpha_composite(im, (px, py))
dest = f"{REPO}/public/stackacres-td/common"
out.save(f"{dest}/livestock.png", optimize=True)
json.dump({"frames": frames, "meta": {"image": "livestock.png", "size": {"w": out.width, "h": out.height}, "scale": "1"},
           "breeds": meta}, open(f"{dest}/livestock.json", "w"), separators=(",", ":"))
print("livestock:", len(frames), "frames,", out.size, {k: (v["w"], v["h"], v["idle"], v["walk"], v["eat"]) for k, v in meta.items()})
