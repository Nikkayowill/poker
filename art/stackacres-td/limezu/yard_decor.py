"""The trees and yard pieces a player sets out on the Homestead, drawn from the LimeZu packs.

Writes public/stackacres-td/common/yard-decor.png and yard-decor.json (a Phaser hash atlas). Each piece is one
pack drawing, trimmed, with its foot at the bottom centre of the frame. A piece that moves has one frame per
step: `campfire`, `campfire_1` and so on. Names, sizes and groups live in lib/stackacres/yard-decor.ts. Run:

    python3 -I art/stackacres-td/limezu/yard_decor.py <packs dir> <repo root>

<packs dir> holds the extracted Modern Farm pack as mfarm/ and Modern Exteriors as mext/."""
import json, sys
from PIL import Image

BASE, REPO = sys.argv[1], sys.argv[2]
FARM = f"{BASE}/mfarm/16x16/Single_Files_16x16"
EXT = f"{BASE}/mext/Modern_Exteriors_16x16"
OUT = f"{REPO}/public/stackacres-td/common"
PAD, SHEET_W = 2, 512


def farm(name, folder="Props_and_Buildings_16x16"): return Image.open(f"{FARM}/{folder}/{name}_16x16.png").convert("RGBA")
def tree(name): return farm(name, TREES)
def ext(theme, sheet, name): return Image.open(f"{EXT}/ME_Theme_Sorter_16x16/{sheet}_Singles_16x16/ME_Singles_{theme}_16x16_{name}.png").convert("RGBA")
def garden(name): return ext("Garden", "17_Garden", name)
def street(name): return ext("City_Props", "3_City_Props", name)
def camp(name): return ext("Camping", "11_Camping", name)
def villa(name): return ext("Villas", "7_Villas", name)
def sheet(name, box): return Image.open(f"{EXT}/ME_Theme_Sorter_16x16/{name}_16x16.png").convert("RGBA").crop(box)


def moving(name, cell):
    strip = Image.open(f"{EXT}/Animated_16x16/Animated_sheets_16x16/{name}_16x16.png").convert("RGBA")
    return [strip.crop((x, 0, x + cell, strip.height)) for x in range(0, strip.width, cell)]


TREES = "Fruit_Trees_16x16"

PIECES = {
    "apple-tree": tree("Fruit_Tree_Apple_Ripe"),
    "lemon-tree": tree("Fruit_Tree_Lemon_Ripe_Big"),
    "peach-tree": tree("Fruit_Tree_Peach_Ripe"),
    "orange-tree": tree("Fruit_Tree_Orange_Ripe"),
    "banana-tree": tree("Fruit_Tree_Banana_Ripe"),
    "shade-tree": street("Tree_12"),
    "cypress": street("Tree_6"),
    "swing-tree": villa("Tree_4"),
    "potted-apple": tree("Pot_Tree_Apple"),
    "potted-orange": tree("Pot_Tree_Orange"),
    "round-bush": garden("Bush_18"),
    "topiary": garden("Bush_Potted_1"),
    "flower-box": street("Flower_Bush_1"),
    "sunflower-pot": garden("Sunflower_Bench"),
    "flower-bucket": garden("Blue_Vase_1_Two_Flowers"),
    "hedge-bear": garden("Grass_Statue_7"),
    "hedge-elephant": garden("Grass_Statue_1"),
    "hay-bale": farm("Raw_Bale_Big"),
    "hay-pile": farm("Hay_Fresh_Pile_Rake_Yellow"),
    "log-pile": farm("Trunk_Load_Big_Vertical"),
    "feed-sacks": farm("Sack_Jute_Load_1"),
    "bucket": farm("Bucket_1_Single"),
    "crate": farm("Box_Single"),
    "milk-can": farm("Milk_Can_1"),
    "clay-pot": farm("Pot_Empty"),
    "stone-well": farm("Well_Usable_No_Handle"),
    "water-trough": farm("Drinking_Trough_Horizontal_Full"),
    "hay-trough": farm("Hay_Manger_Horizontal_Full"),
    "wood-sign": farm("Sign_1"),
    "cow-sign": farm("Cow_Sign"),
    "chalk-sign": farm("Sign_1_Market_Stand"),
    "cheese-rack": farm("Cheese_Shelf_Full_6"),
    "garden-cart": garden("Big_Wood_Cart_Full_1"),
    "watering-can": garden("Green_Watering_Can_Left_Empty"),
    "birdhouse": garden("Brown_Little_Bird_House"),
    "garden-shed": garden("Brown_Wood_Storage"),
    "park-bench": street("Bench_2"),
    "lamp-post": street("Street_Lamp_5"),
    "camp-lantern": camp("Lantern_1"),
    "campfire": moving("Campfire", 16),
    "cooking-fire": moving("Campfire_2", 48),
    "picnic-table": camp("Benched_Table_1"),
    "picnic-blanket": villa("Picnic_6"),
    "camp-chair": camp("Chair_1"),
    "tent": camp("Tent_1"),
    "signpost": camp("Sign_7"),
    "notice-board": camp("Wood_Board_3"),
    "washing-line": moving("Clothes_Hanging_1", 64),
    "swing-set": sheet("3_City_Props", (437, 21, 507, 63)),
    "sandbox": villa("Villa_Yard_Toy_Sand_Box_4"),
    "stone-basin": moving("Garden_Fountain_1", 32),
    "fountain": moving("Garden_Fountain_5", 64),
    "water-maiden": moving("Garden_Fountain_3", 48),
    "angel-statue": garden("Statue_Angel_1"),
    "small-statue": garden("Statue_Putto_1"),
    "stone-column": garden("Pillar_Modular_5"),
}
# Where a piece's foot is, in pixels from the left of its trimmed drawing, when that is not the middle.
FOOT = {"swing-tree": 56}


def trimmed(steps):
    boxes = [im.getbbox() for im in steps]
    box = (min(b[0] for b in boxes), min(b[1] for b in boxes), max(b[2] for b in boxes), max(b[3] for b in boxes))
    return [im.crop(box) for im in steps]


def footed(im, foot):
    """Even and centred on its foot, so it lands on whole pixels."""
    half = max(foot, im.width - foot)
    out = Image.new("RGBA", (half * 2, im.height), (0, 0, 0, 0))
    out.paste(im, (half - foot, 0))
    return out


def main():
    frames = {}
    for name, art in PIECES.items():
        steps = trimmed(art if isinstance(art, list) else [art])
        foot = FOOT.get(name, (steps[0].width + 1) // 2)
        for i, step in enumerate(steps):
            frames[name if i == 0 else f"{name}_{i}"] = footed(step, foot)
    at, x, y, row = {}, PAD, PAD, 0
    for name, im in sorted(frames.items(), key=lambda entry: -entry[1].height):
        if x + im.width + PAD > SHEET_W:
            x, y, row = PAD, y + row + PAD, 0
        at[name] = (x, y)
        x, row = x + im.width + PAD, max(row, im.height)
    height = y + row + PAD
    out = Image.new("RGBA", (SHEET_W, height), (0, 0, 0, 0))
    atlas = {"frames": {}, "meta": {"image": "yard-decor.png", "size": {"w": SHEET_W, "h": height}, "scale": "1"}}
    for name, im in frames.items():
        out.paste(im, at[name])
        w, h = im.size
        atlas["frames"][name] = {"frame": {"x": at[name][0], "y": at[name][1], "w": w, "h": h}, "rotated": False, "trimmed": False,
                                 "spriteSourceSize": {"x": 0, "y": 0, "w": w, "h": h}, "sourceSize": {"w": w, "h": h}}
    out.save(f"{OUT}/yard-decor.png", optimize=True)
    with open(f"{OUT}/yard-decor.json", "w") as f:
        json.dump(atlas, f, separators=(",", ":")); f.write("\n")
    print(f"{len(PIECES)} pieces, {len(frames)} frames, {out.size}")


main()
