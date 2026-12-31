"""Town Revival props on the City: what each institution looks like at each stage (lib/stackacres/revival.ts).

    python3 -I art/stackacres-td/limezu/revival_props.py <packs dir> <repo root>

Every piece is a single from the Modern Exteriors theme sorter, added to the City's own props sheet in a band
below what is already there, and listed in area.json with a `revival` gate: {"institution", "from", "until"}. The
scene shows a gated prop while the institution's stage is at least `from` and below `until`
(components/arcade/stackacres-td/scene.ts, applyGates).

  stage 0   run down: work fences, cones, danger signs and rubbish in front of the building
  stage 1   repairs under way: stacked planks, a toolbox, a bucket
  stage 2+  looked after: benches, flower planters
  stage 3   one finishing touch each

None of them block: a stage changing never moves where anyone can walk.

Re-runnable: it takes out what an earlier run added (frames named rv*, props with a `revival` gate) before adding.
Run on the original City export before city_districts.py relocates the props and repacks the atlas.
Run again on the district export to place the shelter supper without reseeding the surrounding meadow.
"""

import json
import sys

from PIL import Image

BASE, REPO = sys.argv[1], sys.argv[2]
ME = f"{BASE}/mext/Modern_Exteriors_16x16/ME_Theme_Sorter_16x16"
CITY = f"{REPO}/public/stackacres-td/areas/city"
SHEET_W = 2048


def single(folder, theme, name):
    return Image.open(f"{ME}/{folder}/ME_Singles_{theme}_16x16_{name}.png").convert("RGBA")


WORK = lambda n: single("8_Worksite_Singles_16x16", "Worksite", n)
CITYP = lambda n: single("3_City_Props_Singles_16x16", "City_Props", n)
GARDEN = lambda n: single("17_Garden_Singles_16x16", "Garden", n)
CAMP = lambda n: single("11_Camping_Singles_16x16", "Camping", n)

atlas = json.load(open(f"{CITY}/props.json"))
area = json.load(open(f"{CITY}/area.json"))
sheet = Image.open(f"{CITY}/props.png").convert("RGBA")
chapel = next((p for p in area["props"] if p["frame"] == "district-chapel"), None)
if chapel:
    # city_districts.py seeds trees and flowers from the tiles left bare by the original props.
    # Move only the packed supper props, below the phone sign and clear of the chapel steps.
    def packed_picture(prop):
        f = atlas["frames"][prop["frame"]]["frame"]
        return sheet.crop((f["x"], f["y"], f["x"] + f["w"], f["y"] + f["h"])).convert("RGBa")

    supper = [p for p in area["props"] if p.get("revival") == {"institution": "shelter", "from": 3}]
    for name, dx, dy in [("Benched_Table_4", -42, 64), ("Hanging_Cooking_Pot_1", -52, 6)]:
        pic = CAMP(name)
        # Premultiply to ignore colour in transparent pixels when matching the licensed single.
        cropped = pic.crop(pic.getbbox()).convert("RGBa")
        matches = [p for p in supper if packed_picture(p).tobytes() == cropped.tobytes()]
        if len(matches) != 1:
            raise SystemExit(f"Expected one shelter {name} in the district atlas, found {len(matches)}")
        matches[0].update(x=chapel["x"] + dx, y=chapel["y"] + dy)
    json.dump(area, open(f"{CITY}/area.json", "w"), separators=(",", ":"))
    sys.exit(0)

# (institution, from, until, picture, x, y): x is the picture's centre and y its foot, in map units.
RUN_DOWN, REPAIRING, KEPT, DONE = (0, 1), (1, 2), (2, 9), (3, 9)
PLACES = [
    # The Town Shelter, in the chapel. Its door is at about (74, 720).
    ("shelter", *RUN_DOWN, WORK("Fence_1_1"), 20, 744),
    ("shelter", *RUN_DOWN, WORK("Fence_1_1"), 130, 744),
    ("shelter", *RUN_DOWN, CITYP("Cardboard_Trash_1"), 22, 702),
    ("shelter", *RUN_DOWN, CITYP("Box_Trash_1"), 124, 692),
    ("shelter", *RUN_DOWN, CITYP("Broken_Ladder_1"), 120, 648),
    ("shelter", *REPAIRING, WORK("Stacked_Material_1"), 24, 704),
    ("shelter", *REPAIRING, WORK("Tool_Box_2"), 124, 716),
    ("shelter", *REPAIRING, WORK("Bucket_1"), 42, 718),
    ("shelter", *KEPT, CITYP("Flower_Bush_1"), 24, 748),
    ("shelter", *KEPT, CITYP("Bench_1"), 24, 664),
    ("shelter", *DONE, CAMP("Benched_Table_4"), 28, 636),
    ("shelter", *DONE, CAMP("Hanging_Cooking_Pot_1"), 24, 708),
    # The City Grocery (the Market building at about (560, 400)).
    ("grocery", *RUN_DOWN, CITYP("Cardboard_Trash_2"), 500, 432),
    ("grocery", *RUN_DOWN, CITYP("Box_Trash_2"), 640, 432),
    ("grocery", *REPAIRING, WORK("Tool_Box_1"), 612, 434),
    ("grocery", *KEPT, CITYP("Flower_Bush_4"), 482, 440),
    ("grocery", *DONE, GARDEN("Big_Wood_Cart_Full_1"), 604, 478),
    # The Community Gym, lawn either side of its door at about (1160, 352).
    ("gym", *RUN_DOWN, WORK("Cone_1"), 1110, 362),
    ("gym", *RUN_DOWN, WORK("Cone_2"), 1128, 364),
    ("gym", *RUN_DOWN, CITYP("Danger_Sign_3"), 1202, 364),
    ("gym", *REPAIRING, WORK("Stacked_Material_3"), 1114, 364),
    ("gym", *REPAIRING, WORK("Tool_Box_3"), 1204, 364),
    ("gym", *KEPT, CITYP("Bench_2"), 1120, 366),
    ("gym", *DONE, CITYP("Drinking_Fountain_1"), 1206, 366),
    # Fire & Police: the police lawn and the fire station's sides, clear of the truck's apron.
    ("safety", *RUN_DOWN, WORK("Fence_1_1"), 1256, 366),
    ("safety", *RUN_DOWN, CITYP("Cardboard_Trash_3"), 1302, 364),
    ("safety", *RUN_DOWN, WORK("Cone_1"), 1452, 364),
    ("safety", *RUN_DOWN, CITYP("Danger_Sign_15"), 1630, 366),
    ("safety", *REPAIRING, WORK("Bucket_2"), 1256, 364),
    ("safety", *REPAIRING, WORK("Stacked_Material_6"), 1630, 364),
    ("safety", *KEPT, CITYP("Flower_Bush_2"), 1256, 366),
    ("safety", *KEPT, CITYP("Bench_1"), 1630, 366),
    ("safety", *DONE, GARDEN("Big_Red_Flower_Vase"), 1302, 364),
    ("safety", *DONE, GARDEN("Big_Yellow_Flower_Vase"), 1452, 364),
]

# Take out an earlier run.
atlas["frames"] = {k: v for k, v in atlas["frames"].items() if not k.startswith("rv")}
area["props"] = [p for p in area["props"] if "revival" not in p]
base_h = max(f["frame"]["y"] + f["frame"]["h"] for f in atlas["frames"].values())

# Pack the new pictures in a band below, left to right.
pictures = [img.crop(img.getbbox()) for *_, img, _x, _y in PLACES]
band_h, x, y, row_h, spots = 0, 0, base_h + 1, 0, []
for pic in pictures:
    if x + pic.width > SHEET_W:
        x, y, row_h = 0, y + row_h + 1, 0
    spots.append((x, y))
    x += pic.width + 1
    row_h = max(row_h, pic.height)
total_h = y + row_h
out = Image.new("RGBA", (SHEET_W, total_h))
out.alpha_composite(sheet.crop((0, 0, SHEET_W, base_h)), (0, 0))

for n, ((institution, start, until, _img, px, py), pic, (sx, sy)) in enumerate(zip(PLACES, pictures, spots)):
    name = f"rv{n}_0"
    out.alpha_composite(pic, (sx, sy))
    w, h = pic.width, pic.height
    atlas["frames"][name] = {"frame": {"x": sx, "y": sy, "w": w, "h": h}, "rotated": False, "trimmed": False,
                             "spriteSourceSize": {"x": 0, "y": 0, "w": w, "h": h}, "sourceSize": {"w": w, "h": h}}
    gate = {"institution": institution, "from": start}
    if until < 9: gate["until"] = until
    area["props"].append({"frame": name, "frames": [name], "x": px, "y": py, "ax": w // 2, "ay": h, "w": w, "h": h,
                          "scale": 1, "blocks": [], "revival": gate})

atlas["meta"]["size"] = {"w": SHEET_W, "h": total_h}
out.save(f"{CITY}/props.png", optimize=True)
json.dump(atlas, open(f"{CITY}/props.json", "w"), separators=(",", ":"))
json.dump(area, open(f"{CITY}/area.json", "w"), separators=(",", ":"))
print("revival props", len(PLACES), "sheet", SHEET_W, "x", total_h)
