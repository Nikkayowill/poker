"""The buildings a player places on the Far Field and the Homestead, drawn from the LimeZu packs.

Writes public/stackacres-td/common/buildings.png and buildings.json (a Phaser hash atlas) and a small picture
of each for the build tray. Each building is a LimeZu drawing with a few farm props set at its foot, shown by
the scene at half size, so the atlas holds them at twice the pack's pixels. Run:

    python3 -I art/stackacres-td/limezu/buildings.py <packs dir> <repo root>

<packs dir> holds the extracted Modern Farm pack as mfarm/. Footprints in tiles live in
lib/stackacres/empire-buildings.ts."""
import json, os, sys
import numpy as np
from PIL import Image

BASE, REPO = sys.argv[1], sys.argv[2]
SF = f"{BASE}/mfarm/16x16/Single_Files_16x16/Props_and_Buildings_16x16"
OUT = f"{REPO}/public/stackacres-td/common"
PAD = 2


def prop(name): return Image.open(f"{SF}/{name}_16x16.png").convert("RGBA")


# building -> (main drawing, [(prop, x from the building's left edge, pixels the prop's foot sits above the base)])
# Props that overlap the building are drawn in front of it.
PLANS = {
    "barn": ("Barn_Small", [("Milk_Can_1", 4, -2), ("Milk_Can_2", 14, -4), ("Hay_Dry_Pile_Rake_Red", 94, -2)]),
    "coop": ("Chicken_Coop", [("Egg_Stack_Box", 62, -2), ("Basket_Empty", -14, -2)]),
    "pen": ("Stable_Example_Outside", [("Hay_Dry_Pile_Rake_Red", 138, -2)]),
    "greenhouse": ("Small_Greenhouse", [("Basket_Empty", 4, -2), ("Milk_Can_1", 54, -2)]),
    "stall": ("Market_Stand_Yellow_Example", []),
    "woodshed": ("Canopy_Big", [("Trunk_Load_Vertical", 6, -1)]),
    "scarecrow": ("Scarecrow", []),
    "tractor": ("Tractor_Left_Side", []),
    "silo": ("Silos_1", []),
    "doghouse": ("Doghouse", []),
}
GREENHOUSE = f"{BASE}/mext/Modern_Exteriors_16x16/Modern_Exteriors_Complete_Singles_16x16/ME_Singles_Garden_16x16_Small_Greenhouse_Example.png"


def draw(name):
    main, extras = PLANS[name]
    body = Image.open(GREENHOUSE).convert("RGBA") if main == "Small_Greenhouse" else prop(main)
    canvas = Image.new("RGBA", (body.width + 80, body.height + 20), (0, 0, 0, 0))
    ox, base = 40, body.height + 10
    canvas.alpha_composite(body, (ox, base - body.height))
    for p, x, lift in extras:
        im = prop(p); bb = im.getbbox()
        canvas.alpha_composite(im, (ox + x - bb[0], base + lift - bb[3]))
    return canvas.crop(canvas.getbbox())


def shadow(width):
    """A soft band of shade along the base: wider than the building to the right, where the sun
    (top left) throws it, feathered at the ends and dithered at its edge like the Homestead's."""
    w, h = width + 40, 28
    a = np.zeros((h, w, 4), np.uint8)
    cx, cy = w / 2 + 10, h / 2
    for y in range(h):
        for x in range(w):
            d = ((x - cx) / (w / 2)) ** 2 + ((y - cy) / (h / 2)) ** 2
            if d > 1:
                continue
            alpha = 0.34 if d < 0.55 else 0.22
            if 0.55 <= d < 0.8 and (x + y) % 2:
                alpha = 0.34
            if d >= 0.8 and (x + y) % 2:
                continue
            a[y, x] = (20, 12, 28, int(alpha * 255))
    return Image.fromarray(a, "RGBA")


def main():
    frames, native = {}, {}
    for name in PLANS:
        art = draw(name)
        native[name] = art
        art2 = art.resize((art.width * 2, art.height * 2), Image.NEAREST)
        frames[name] = art2
        frames[f"{name}-shadow"] = shadow(art2.width)
    width = sum(img.width + PAD for img in frames.values()) + PAD
    height = max(img.height for img in frames.values()) + PAD * 2
    sheet = Image.new("RGBA", (width, height), (0, 0, 0, 0))
    atlas = {"frames": {}, "meta": {"image": "buildings.png", "size": {"w": width, "h": height}, "scale": "1"}}
    x = PAD
    for name, img in frames.items():
        sheet.alpha_composite(img, (x, PAD))
        atlas["frames"][name] = {"frame": {"x": x, "y": PAD, "w": img.width, "h": img.height}, "rotated": False, "trimmed": False,
                                 "spriteSourceSize": {"x": 0, "y": 0, "w": img.width, "h": img.height}, "sourceSize": {"w": img.width, "h": img.height}}
        x += img.width + PAD
    sheet.save(f"{OUT}/buildings.png", optimize=True)
    with open(f"{OUT}/buildings.json", "w") as f:
        json.dump(atlas, f, indent=1); f.write("\n")
    for name, art in native.items():
        art.save(f"{OUT}/building-{name}.png", optimize=True)
    print("buildings:", ", ".join(f"{n} {im.width}x{im.height}" for n, im in native.items()))


main()
