"""Rebuilds the water masks of the two places you can fish from their painted ground, pixel for pixel, and clears
the squares of flat water out from behind the harbour's buoys and bubbles.

    python3 art/stackacres-td/fishing/water_mask.py

areas/<area>/water.png tells the water shader (components/arcade/stackacres-td/water-film.ts) where water shows:
red is water. The area builders (limezu/homestead.py, limezu/city.py) cut it in whole tiles, which left square
steps along the bank, so run this after either of them. The picture is exactly the area's water box, two pixels
to a map unit: any other size stretches the film (lib/stackacres-td/water-mask.test.ts).
"""
import json

import numpy as np
from PIL import Image

AREAS = "public/stackacres-td/areas"


def near(mask, reach=1):
    """Grows a mask by `reach` pixels, up, down and across."""
    for _ in range(reach):
        p = np.pad(mask, 1)
        mask = mask | p[:-2, 1:-1] | p[2:, 1:-1] | p[1:-1, :-2] | p[1:-1, 2:]
    return mask


for area in ("homestead", "city"):
    spec = json.load(open(f"{AREAS}/{area}/area.json"))
    box = spec["water"]
    x, y, w, h = (box[k] * 2 for k in "xywh")
    ground = np.asarray(Image.open(f"{AREAS}/{area}/ground-0.png").convert("RGB")).astype(int)[y : y + h, x : x + w]
    r, g, b = ground[..., 0], ground[..., 1], ground[..., 2]
    blue = (b > r + 45) & (g > r + 20) & (b > g - 8) & (g > 110)
    # Water runs right up to the bank's own dark edge. Specks (petals, a pail's shine) are not water.
    solid = ~near(~blue, 3)
    for _ in range(10):
        solid = near(solid) & blue
    # Only where the map says there is water, so nothing painted blue on land ever ripples.
    tiles = np.zeros((h // 32, w // 32), bool)
    for tx, ty in spec["ambient"]["pond"]:
        cx, cy = tx - box["x"] // 16, ty - box["y"] // 16
        if 0 <= cx < tiles.shape[1] and 0 <= cy < tiles.shape[0]:
            tiles[cy, cx] = True
    beside = near(np.kron(tiles, np.ones((32, 32), bool)), 34)
    wet = solid & beside
    out = np.zeros((h, w, 4), np.uint8)
    out[..., 0] = wet * 255
    out[..., 3] = 255
    Image.fromarray(out, "RGBA").save(f"{AREAS}/{area}/water.png", optimize=True)
    print(area, w, "x", h, f"{wet.mean():.0%} water")

# The harbour's buoys, bubbles and passing fish were cut out with a square of flat water behind them, which
# showed as a dull tile on the shimmer. That one colour comes out of any picture that is mostly it.
FLAT_WATER = (60, 163, 178)
for sheet in ("props", "anims"):
    path = f"{AREAS}/city/{sheet}.png"
    picture = np.asarray(Image.open(path).convert("RGBA")).copy()
    flat = (abs(picture[..., :3].astype(int) - FLAT_WATER).max(-1) < 9) & (picture[..., 3] > 0)
    cleared = []
    for name, entry in json.load(open(f"{AREAS}/city/{sheet}.json"))["frames"].items():
        f = entry["frame"]
        cut = (slice(f["y"], f["y"] + f["h"]), slice(f["x"], f["x"] + f["w"]))
        if flat[cut].mean() < 0.3:
            continue
        picture[cut][flat[cut]] = 0
        cleared.append(name)
    if cleared:
        Image.fromarray(picture, "RGBA").save(path, optimize=True)
    print("city", sheet, "water cleared out of", len(cleared), "pictures")
