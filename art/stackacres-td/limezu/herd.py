"""Put the LimeZu Farm animals into the shared sprite atlas the scene draws the herd from.

Replaces the cattle, hog, sheep, hen and dog frames in public/stackacres-td/common/sprites.* and keeps
every other frame where it is. Safe to re-run. Run:

    python3 -I art/stackacres-td/limezu/herd.py <packs dir> <repo root>

<packs dir> holds the extracted Modern Farm pack as mfarm/."""
import json, os, sys
from PIL import Image

BASE, REPO = sys.argv[1], sys.argv[2]
A = f"{BASE}/mfarm/16x16/Animals_16x16"
OUT = f"{REPO}/public/stackacres-td/common"

# group order in every sheet: 6 frames facing right, up, left, down
RIGHT, LEFT = 0, 12
# frame name -> (sheet, cell w, cell h, row, first column)
FRAMES = {}
def both(pattern, sheet, fw, fh, row=1, right=RIGHT, left=LEFT):
    FRAMES[pattern.format(side="right")] = (sheet, fw, fh, row, right)
    FRAMES[pattern.format(side="left")] = (sheet, fw, fh, row, left)
both("cattle_{side}", "Cows/Cow_Caramel_16x16.png", 48, 48)
both("cattle_{side}_plain", "Cows/Cow_16x16.png", 48, 48)
both("cattle_{side}_hereford", "Cows/Cow_Big_Caramel_16x16.png", 48, 48)
both("hog_{side}", "Pigs/Pig_Pink_16x16.png", 32, 32)
both("sheep_{side}", "Sheeps/Sheep_White_16x16.png", 32, 32)
both("hen_{side}", "Chickens_and_Roosters/Chicken_Brown_16x16.png", 16, 16)
both("hen_{side}_peck", "Chickens_and_Roosters/Chicken_Brown_16x16.png", 16, 16, row=3, right=0, left=4)  # the hen settled low: that row has 2 frames a side
both("dog_{side}", "Dogs/Dog_Labrador_Brown_16x16.png", 48, 32, row=2)

atlas = json.load(open(f"{OUT}/sprites.json"))
sheet = Image.open(f"{OUT}/sprites.png").convert("RGBA")
old = {n: atlas["frames"].pop(n) for n in list(atlas["frames"]) if n in FRAMES or n.startswith(("cattle_", "hog_", "sheep_", "hen_", "dog_"))}
keep_bottom = max(f["frame"]["y"] + f["frame"]["h"] for f in atlas["frames"].values())
for f in old.values():
    r = f["frame"]
    sheet.paste((0, 0, 0, 0), (r["x"], r["y"], r["x"] + r["w"], r["y"] + r["h"]))
sheet = sheet.crop((0, 0, sheet.width, keep_bottom))

cut = {}
for name, (path, fw, fh, row, col) in FRAMES.items():
    im = Image.open(f"{A}/{path}").convert("RGBA").crop((col * fw, row * fh, col * fw + fw, row * fh + fh))
    bb = im.getbbox()
    if bb is None: raise SystemExit(f"{name}: empty cell {path} row {row} col {col}")
    cut[name] = im.crop(bb)

x = y = 0; rowh = 0; placed = {}
for name, im in cut.items():
    if x + im.width > sheet.width: x, y, rowh = 0, y + rowh + 1, 0
    placed[name] = (x, y); rowh = max(rowh, im.height); x += im.width + 1
canvas = Image.new("RGBA", (sheet.width, keep_bottom + y + rowh + 1), (0, 0, 0, 0))
canvas.alpha_composite(sheet, (0, 0))
for name, im in cut.items():
    px, py = placed[name]; py += keep_bottom + 1
    canvas.alpha_composite(im, (px, py))
    atlas["frames"][name] = {"frame": {"x": px, "y": py, "w": im.width, "h": im.height}, "rotated": False, "trimmed": False,
                             "spriteSourceSize": {"x": 0, "y": 0, "w": im.width, "h": im.height}, "sourceSize": {"w": im.width, "h": im.height}}
atlas["meta"]["size"] = {"w": canvas.width, "h": canvas.height}
canvas.save(f"{OUT}/sprites.png")
json.dump(atlas, open(f"{OUT}/sprites.json", "w"), separators=(",", ":"))
print("herd frames:", ", ".join(f"{n} {im.width}x{im.height}" for n, im in cut.items()))
