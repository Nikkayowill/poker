"""Launch polish on three shipped pictures, from docs/stackacres-sprints.md ("Pixel art priorities").

- icons/seed-carrot-{16,24,32}.png: an orange rope at the neck, orange stitches on the sack, brighter leaves.
- areas/homestead/props.png: the barn's pale trim along the eaves of the small sheds, and a shadow under them.
- portraits/ray-happy.png and every frame of ray-sheet.png: warm light down the edge facing the sunrise.

It only recolours pixels that are already solid. No pixel is added or removed, so every atlas rectangle,
footprint and tap box stays as it was. The source packs are licensed and not in the repo, so this works on the
shipped files. Run it once on fresh exports: it refuses a file it has already polished.

    python3 -I art/stackacres-td/brand/launch_polish.py public/stackacres-td
"""
import json
import sys
from pathlib import Path

from PIL import Image

ROOT = Path(sys.argv[1])
MARK = "stackacres-launch-polish"
INK = (0x3A, 0x3A, 0x50)
ROPE = [(0x8F, 0x3F, 0x2C), (0xC8, 0x5A, 0x24), (0xE8, 0x7E, 0x0E), (0xFA, 0xA6, 0x3C)]  # dark to light, off the carrot


def load(name):
    image = Image.open(ROOT / name)
    if MARK in image.info:
        sys.exit(f"{name} is already polished")
    return image.convert("RGBA")


def save(image, name):
    from PIL.PngImagePlugin import PngInfo

    info = PngInfo()
    info.add_text(MARK, "1")
    image.save(ROOT / name, optimize=True, pnginfo=info)


def is_scarf(r, g, b):
    """The blue-grey cloth at the neck, but not the near-black outline."""
    return b - r >= 18 and b > 0x5A


# size: (rows of the neck cloth, columns, stitches down the front of the sack)
SEED = {
    16: (range(6, 9), range(3, 9), [(3, 11), (3, 13), (6, 13)]),
    24: (range(7, 12), range(5, 19), [(4, 14), (4, 16), (4, 18), (6, 20), (8, 20)]),
    32: (range(10, 18), range(7, 22), [(6, 21), (6, 23), (6, 25), (8, 27), (24, 21), (24, 23), (24, 25), (22, 27)]),
}


def seeds():
    for size, (rows, cols, stitches) in SEED.items():
        name = f"icons/seed-carrot-{size}.png"
        image = load(name)
        for y in rows:
            for x in cols:
                r, g, b, a = image.getpixel((x, y))
                if a == 255 and is_scarf(r, g, b):
                    shade = 0 if b < 0x66 else 1 if b < 0x78 else 2 if b < 0xA0 else 3
                    image.putpixel((x, y), (*ROPE[shade], 255))
        for at in stitches:
            if image.getpixel(at)[3] == 255:
                image.putpixel(at, (*ROPE[2], 255))
        if size == 16:  # the leaves have to read at a glance: lift their inner darks, keep the outline
            for at in ((9, 9), (11, 9), (11, 8), (11, 10)):
                image.putpixel(at, (0x4C, 0xA9, 0x2A, 255))
        save(image, name)


# frame: (the eave's last lit row, rows of shadow under it, whether the board runs over dark roof pixels too)
SHEDS = {"p82_0": (34, 3, False), "p47_0": (34, 3, False), "p76_0": (36, 4, False), "p79_0": (27, 3, True)}
TRIM = [(0xC6, 0xBD, 0xD5), (0x98, 0x9E, 0xBE)]  # the barn's own trim, light over dark


def props():
    name = "areas/homestead/props.png"
    image = load(name)
    frames = json.loads((ROOT / "areas/homestead/props.json").read_text())["frames"]
    for key, (eave, depth, solid_board) in SHEDS.items():
        f = frames[key]["frame"]
        for x in range(f["x"], f["x"] + f["w"]):
            for row, colour in ((eave - 1, TRIM[0]), (eave, TRIM[1])):
                at = (x, f["y"] + row)
                r, g, b, a = image.getpixel(at)
                inside = f["x"] + 1 < x < f["x"] + f["w"] - 2
                if a == 255 and ((r, g, b) != INK or (solid_board and inside)):
                    image.putpixel(at, (*colour, 255))
            for row in range(eave + 2, eave + 2 + depth):
                at = (x, f["y"] + row)
                r, g, b, a = image.getpixel(at)
                if a == 255 and (r, g, b) != INK:
                    image.putpixel(at, tuple(round(c * 0.66 + i * 0.34) for c, i in zip((r, g, b), INK)) + (255,))
    save(image, name)


CELL, FACE = 3, 64  # the portraits are drawn in 3 px squares on a 64 px frame
OUTLINE = {(0x35, 0x35, 0x56), (0x40, 0x40, 0x64), (0x4F, 0x53, 0x79)}
SUN = (0xFF, 0xC4, 0x6B)


def rim(image, left, top):
    """Warms the squares just inside the outline on the right and the top right."""
    face = image.crop((left, top, left + FACE, top + FACE))
    solid = lambda x, y: 0 <= x < FACE and 0 <= y < FACE and face.getpixel((x, y))[3] == 255
    for y in range(FACE):
        for x in range(FACE):
            r, g, b, a = face.getpixel((x, y))
            if a != 255 or (r, g, b) in OUTLINE or (r, g, b) == (0xF8, 0xF8, 0xF8):
                continue
            # The outline is one square thick, so the open air is one to two squares past the face.
            if x > FACE * 0.45 and any(not solid(x + d, y) for d in range(1, 2 * CELL + 1)):
                share = 0.5
            elif x > FACE * 0.45 and any(not solid(x, y - d) for d in range(1, 2 * CELL + 1)):
                share = 0.35
            else:
                continue
            image.putpixel((left + x, top + y), tuple(round(c * (1 - share) + s * share) for c, s in zip((r, g, b), SUN)) + (255,))


def ray():
    still = load("portraits/ray-happy.png")
    rim(still, 0, 0)
    save(still, "portraits/ray-happy.png")
    sheet = load("portraits/ray-sheet.png")
    # Every frame, not only the first: he talks and nods through all of them, and one lit frame would flicker.
    for top in range(0, sheet.height, FACE):
        for left in range(0, sheet.width, FACE):
            rim(sheet, left, top)
    save(sheet, "portraits/ray-sheet.png")


seeds()
props()
ray()
