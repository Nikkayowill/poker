"""Put the LimeZu Farm crop drawings into the shared sprite atlas the scene draws beds from.

Replaces each covered crop's sprout, growing, ripe and withered frames in public/stackacres-td/common/sprites.*
and keeps every other frame where it is. The crops the pack has no art for keep their old frames. Safe to re-run. Run:

    python3 -I art/stackacres-td/limezu/crops.py <packs dir> <repo root>

<packs dir> holds the extracted Modern Farm pack as mfarm/.

Each growth sheet is 7 columns of 16px: column 0 the sprout, 1 to 3 growing, 4 to 6 ripe (a sway of three), with a
label band of the same height under them. The cells are 16px tall, or 32px for the tall crops (corn, onion, tomato)."""
import json, os, sys
from PIL import Image

BASE, REPO = sys.argv[1], sys.argv[2]
FARM = f"{BASE}/mfarm/16x16"
OUT = f"{REPO}/public/stackacres-td/common"

# game crop -> (growth sheet, rotten single, frame name used in the atlas)
CROPS = {
    "cabbage": ("Cabbage", "Cabbage", "cabbage"),
    "carrot": ("Carrot", "Carrot", "carrot"),
    "corn": ("Corn", "Corn", "corn"),
    "onion": ("Onion", "Onion", "onion"),
    "radish": ("Radish", "Radish", "radish"),
    "tomato": ("Tomato", "Tomato", "tomato"),
    "pepper": ("Pepper", "Chili_Pepper", "pepper"),
    "wheat": ("Wheat", "Grain", "wheatsheaf"),
}
STAGE_COLUMN = (0, 1, 4)   # sprout, growing, ripe: the resting frame of each

cut = {}
for sheet_name, rotten, name in CROPS.values():
    sheet = Image.open(f"{FARM}/Crops_Growth_16x16/{sheet_name}_Growth_Stages_16x16.png").convert("RGBA")
    body = sheet.height // 2
    for stage, col in enumerate(STAGE_COLUMN):
        cell = sheet.crop((col * 16, 0, col * 16 + 16, body))
        bb = cell.getbbox()
        if bb is None: raise SystemExit(f"{name} stage {stage}: empty cell")
        cut[f"crop_{name}_{stage}"] = cell.crop(bb)
    dead = Image.open(f"{FARM}/Single_Files_16x16/Crops_16x16/Crop_{rotten}_Rotten_16x16.png").convert("RGBA")
    cut[f"crop_{name}_withered"] = dead.crop(dead.getbbox())

atlas = json.load(open(f"{OUT}/sprites.json"))
sheet = Image.open(f"{OUT}/sprites.png").convert("RGBA")
old = {n: atlas["frames"].pop(n) for n in list(atlas["frames"]) if n in cut}
keep_bottom = max(f["frame"]["y"] + f["frame"]["h"] for f in atlas["frames"].values())
for f in old.values():
    r = f["frame"]
    sheet.paste((0, 0, 0, 0), (r["x"], r["y"], r["x"] + r["w"], r["y"] + r["h"]))
sheet = sheet.crop((0, 0, sheet.width, keep_bottom))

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
print("crop frames:", ", ".join(f"{n} {im.width}x{im.height}" for n, im in cut.items()))
