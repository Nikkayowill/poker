"""Cuts the shop and HUD item pictures out of art that is already in the game, plus the three spades from Modern Farm's shovel.

    python3 -I items.py <public/stackacres-td/common> <unzipped Modern Farm root> <out dir>

Crops and animals come off the map's own atlas (common/sprites.png), so an icon and the thing on the map are the same
picture. Writes crop-<crop>.png, animal-<name>.png and tool-<tier>.png at 2x, nearest neighbour.
"""
import json
import sys

from PIL import Image

COMMON, FARM, OUT = sys.argv[1], sys.argv[2], sys.argv[3]
atlas = Image.open(f"{COMMON}/sprites.png").convert("RGBA")
frames = json.load(open(f"{COMMON}/sprites.json"))["frames"]


def frame(name):
    f = frames[name]["frame"]
    return atlas.crop((f["x"], f["y"], f["x"] + f["w"], f["y"] + f["h"]))


def save(img, name):
    img = img.resize((img.width * 2, img.height * 2), Image.NEAREST)
    img.save(f"{OUT}/{name}.png", optimize=True)
    print(name, img.size)


# The sprite names the code uses against the atlas frames.
CROPS = {
    "bell_pepper": "bell_pepper", "broccoli": "broccoli", "cabbage": "cabbage", "carrot": "carrot", "celery": "celery",
    "corn": "corn", "eggplant": "eggplant", "green_bean": "green_bean", "lettuce": "lettuce", "onion": "onion",
    "pepper": "pepper", "potato": "potato", "radish": "radish", "spinach": "spinach", "tomato": "tomato",
    "wheat": "wheatsheaf",
}
for crop, key in CROPS.items():
    save(frame(f"crop_{key}_2"), f"crop-{crop}")

ANIMALS = {"cow": "cattle_right", "ox": "cattle_right_hereford", "hen": "hen_right", "sheep": "sheep_right", "hog": "hog_right"}
for name, key in ANIMALS.items():
    save(frame(key), f"animal-{name}")

# One shovel in the pack; the three tiers are the same tool with the blade recoloured, handle untouched.
shovel = Image.open(f"{FARM}/Icons/Icons_32x32/Icons_32x32/Singles_Icons_32x32_Tools_Shovel.png").convert("RGBA")
RAMPS = {
    "trowel": [(74, 44, 36), (120, 70, 50), (168, 104, 70), (210, 150, 100)],
    "iron-shovel": None,
    "golden-spade": [(90, 56, 16), (150, 100, 24), (214, 160, 40), (255, 222, 110)],
}
for tier, ramp in RAMPS.items():
    img = shovel.copy()
    if ramp:
        px = img.load()
        for y in range(img.height):
            for x in range(img.width):
                r, g, b, a = px[x, y]
                if a and b >= r:  # the blade is blue-grey; the handle is brown
                    lum = (r * 3 + g * 4 + b * 2) / 9
                    px[x, y] = (*ramp[min(3, max(0, int((lum - 55) / 38)))], a)
    img.resize((64, 64), Image.NEAREST).save(f"{OUT}/tool-{tier}.png", optimize=True)
    print("tool", tier)
