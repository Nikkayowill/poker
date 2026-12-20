"""The kit HUD's art, cut from LimeZu's Modern User Interface (Style 1, 16 x 16 sheet) and the Icons folder of
Modern Farm (its Icons folder and three props). One family of wooden plates, tool icons, glyphs, brackets and a water bar, so the key, the drawer, the
bag and the seed wheel all read as one set.

It also writes what the older menus draw with, so every frame, button and HUD icon is one family:
the 9-slice frames (panel, chip, tab, card, plaque, meter, buttons) and icons/ in public/stackacres-td/ui, cut at 1x
and shown at 2x by app/styles/52-stackacres.css. The joystick is the one piece of brand/ui.py still drawn by hand.

The packs are licensed and are not kept in the repo:

    python3 -I art/stackacres-td/brand/mui.py "<unzipped modern ui>/16x16/Modern_UI_Style_1.png" \
        "<unzipped modern farm>" public/stackacres-td/ui/mui

Plates and glyphs are cut at 1x and written at 2x, the scale the speech box uses. Tool icons are the pack's own 32 x 32
hand-drawn set, written at 1x. The hammer (the Mine's pick), the sprinkler and the fence are Modern Farm props.
"""
import os
import sys
from collections import deque
from PIL import Image

SHEET, FARM, OUT = sys.argv[1], sys.argv[2], sys.argv[3]
UI = os.path.dirname(OUT.rstrip("/"))
os.makedirs(OUT, exist_ok=True)
os.makedirs(f"{UI}/icons", exist_ok=True)
sheet = Image.open(SHEET).convert("RGBA")
alpha = sheet.getchannel("A").load()
W, H = sheet.size


def blob(x, y):
    """The box of everything touching the pixel at (x, y), corners included."""
    assert alpha[x, y] > 0, (x, y)
    seen, queue = {(x, y)}, deque([(x, y)])
    x0 = x1 = x
    y0 = y1 = y
    while queue:
        cx, cy = queue.popleft()
        x0, x1, y0, y1 = min(x0, cx), max(x1, cx), min(y0, cy), max(y1, cy)
        for dx in (-1, 0, 1):
            for dy in (-1, 0, 1):
                nx, ny = cx + dx, cy + dy
                if 0 <= nx < W and 0 <= ny < H and (nx, ny) not in seen and alpha[nx, ny] > 0:
                    seen.add((nx, ny))
                    queue.append((nx, ny))
    return (x0, y0, x1 + 1, y1 + 1)


def save(img, name, scale=2):
    img = img.resize((img.width * scale, img.height * scale), Image.NEAREST) if scale != 1 else img
    img.save(f"{OUT}/{name}.png", optimize=True)
    print(name, img.size)


# --- plates: the cream wooden plate with an orange rim, in the sizes the HUD needs
for name, seed in {
    "plate-panel": (72, 264),
    "plate-dim": (24, 264),
    "plate-slot": (24, 312),
    "plate-slot-down": (72, 313),
}.items():
    save(sheet.crop(blob(*seed)), name)


# --- brackets: the pack draws a selection frame as four loose corners; put them on a 16 x 16 tile (for the map) and on a slot
CORNERS = [(170, 297, 175, 303), (177, 297, 182, 303), (170, 305, 175, 311), (177, 305, 182, 311)]
tl, tr, bl, br = (sheet.crop(box) for box in CORNERS)


def bracket(size):
    frame = Image.new("RGBA", (size, size))
    frame.alpha_composite(tl, (0, 0))
    frame.alpha_composite(tr, (size - tr.width, 0))
    frame.alpha_composite(bl, (0, size - bl.height))
    frame.alpha_composite(br, (size - br.width, size - br.height))
    return frame


save(bracket(16), "bracket-tile", 1)
save(bracket(24), "bracket-slot")

# --- the water bar: the blue trough, and the strip that fills it
save(sheet.crop((336, 277, 352, 285)), "bar-trough")
save(sheet.crop((336, 293, 353, 301)), "bar-water-fill")
# The pack's plain fill strips, stretched to the bar they fill (energy, and the can when it runs low).
save(sheet.crop((319, 410, 337, 416)), "bar-gold", 1)
save(sheet.crop((319, 389, 337, 395)), "bar-red", 1)
save(sheet.crop((271, 410, 289, 416)), "bar-green", 1)

# --- glyphs: cell (col, row) of the dark button sheet; the tan glyph alone sits 80 rows down. Recoloured to the pack's ink so they
# read on a cream plate.
INK, WOOD = (58, 53, 82, 255), (138, 90, 56, 255)


def glyph(col, row):
    cell = sheet.crop((384 + 16 * col, 96 + 16 * row, 400 + 16 * col, 112 + 16 * row))
    out = Image.new("RGBA", cell.size)
    src, dst = cell.load(), out.load()
    for y in range(cell.height):
        for x in range(cell.width):
            r, g, b, a = src[x, y]
            if a:
                dst[x, y] = INK if r + g + b > 480 else WOOD
    box = out.getbbox()
    return out.crop(box) if box else out


GLYPHS = {
    "shop": (5, 4), "open": (6, 0), "read": (7, 0), "build": (2, 1), "lift": (8, 0), "talk": (4, 0),
    "play": (4, 2), "cobble": (2, 0), "close": (1, 1),
}
for name, (col, row) in GLYPHS.items():
    save(glyph(col, row), f"glyph-{name}")

# --- items drawn in the same set: the bed (Sleep), the magnifier (Search), the open glove (the hand)
save(sheet.crop((225, 1, 239, 16)), "item-bed")
save(sheet.crop((227, 147, 238, 157)), "item-search")
save(sheet.crop((211, 324, 224, 336)), "cursor-hand")

# --- the tools: Modern Farm's own hand-drawn 32 x 32 icons
ICONS = {
    "can": "Tools_Watering_Can", "hoe": "Tools_Shovel", "axe": "Tools_Axe", "rod": "Tools_Fishing_Rod",
    "bag": "Tools_Bag", "seed-bag": "Seed_Bags_Empty",
}
for name, file in ICONS.items():
    save(Image.open(f"{FARM}/Icons/Icons_32x32/Icons_32x32/Singles_Icons_32x32_{file}.png").convert("RGBA"), f"tool-{name}", 1)
PROPS = f"{FARM}/32x32/Single_Files_32x32"
for name, path in {
    "pick": "Props_and_Buildings_32x32/Hammer_1_Woodwork_Crafting_Table_32x32.png",
    "sprinkler": "Props_and_Buildings_32x32/Sprinkler_32x32.png",
    "fence": "Fences_32x32/Wooden_Fence_Type_1_Brown_1_32x32.png",
}.items():
    save(Image.open(f"{PROPS}/{path}").convert("RGBA"), f"tool-{name}", 1)


# --- the older menus' frames, at 1x. Each is the pack's own piece; the CSS slice is in the comment.
FRAMES = {  # name: (seed on the sheet, slice)
    "panel": ((72, 264), 5),
    "chip": ((24, 312), 5),
    "chip-down": ((72, 313), 5),
    "card": ((24, 312), 5),
    "card-sel": ((72, 313), 5),
    "tab": ((72, 264), 5),
    "tab-on": ((24, 264), 5),
    "plaque": ((72, 376), 5),
    "btn-green": ((288, 434), 5),
    "btn-green-down": ((256, 434), 5),
    "btn-wash": ((288, 418), 5),
    "btn-wash-down": ((256, 418), 5),
}
for name, (seed, _slice) in FRAMES.items():
    save(sheet.crop(blob(*seed)), f"../{name}", 1)
save(sheet.crop((336, 277, 352, 285)), "../meter", 1)  # slice 3


# --- the HUD icons: 14 px for the small ones, 16 px for the large ones (the CSS draws them at 2x)
def centred(img, size):
    out = Image.new("RGBA", (size, size))
    out.alpha_composite(img, ((size - img.width) // 2, (size - img.height) // 2))
    return out


def small(img):
    return centred(img, 14)


ICON_SMALL = {
    "coin": sheet.crop(blob(213, 371)),
    "energy": sheet.crop((164, 162, 173, 175)),
    "water": sheet.crop(blob(292, 498)),
}
GLYPH_SMALL = {
    "back": (5, 1), "close": (1, 1), "more": (7, 0), "plus": (2, 1), "minus": (3, 1),
    "sound": (6, 3), "mute": (7, 3), "map": (2, 0), "journal": (4, 4), "workers": (4, 0),
}
for name, img in ICON_SMALL.items():
    save(small(img), f"../icons/{name}", 1)
for name, (col, row) in GLYPH_SMALL.items():
    save(small(glyph(col, row)), f"../icons/{name}", 1)

SMALL_FARM = f"{FARM}/Icons/Icons_16x16/Icons_16x16_Singles/Icons_16x16_"
LARGE = {
    "hoe": "Tools_Shovel", "can": "Tools_Watering_Can", "bag": "Tools_Bag", "pouch": "Seed_Bags_Empty",
    "sack": "Food_Grain_Bag", "wood": "Resources_Trunk_1",
}
for name, file in LARGE.items():
    save(Image.open(f"{SMALL_FARM}{file}.png").convert("RGBA"), f"../icons/{name}", 1)
save(centred(sheet.crop((211, 324, 224, 336)), 16), "../icons/hand", 1)
save(centred(glyph(2, 1), 16), "../icons/build", 1)

if len(sys.argv) > 4 and sys.argv[4] == "probe":
        # Print every part in a region, to choose seeds from.
        x0, y0, x1, y1 = map(int, sys.argv[5:9])
        seen = set()
        for y in range(y0, y1):
            for x in range(x0, x1):
                if alpha[x, y] > 0 and (x, y) not in seen:
                    box = blob(x, y)
                    for yy in range(box[1], box[3]):
                        for xx in range(box[0], box[2]):
                            seen.add((xx, yy))
                    print("part", (x, y), box, (box[2] - box[0], box[3] - box[1]))
