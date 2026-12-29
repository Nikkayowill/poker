"""Build common/floors.png, the path and floor tiles a player lays outside.

    python3 -I art/stackacres-td/limezu/floors.py <packs dir>

<packs dir> holds the extracted packs as mfarm/, mext/ and mint/. One row per kind, in the order of PATH_KINDS
(lib/stackacres/cobblestone.ts), 16 frames of 32px each. Row 0 is rebuilt from common/cobble.png.
Grass-edged kinds have one frame per neighbour mask (north 1, east 2, south 4, west 8). Pavers have a 2x2 pattern
in frames 0 to 3."""
import os, sys
from PIL import Image

BASE = sys.argv[1]
COMMON = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "..", "public", "stackacres-td", "common")
T, F = 16, 32
NORTH, EAST, SOUTH, WEST = 1, 2, 4, 8


def load(path):
    return Image.open(f"{BASE}/{path}").convert("RGBA")


terrain = load("mfarm/16x16/1_Terrains_16x16.png")
outdoor = load("mext/Modern_Exteriors_16x16/ME_Theme_Sorter_16x16/1_Terrains_and_Fences_16x16.png")
rooms = load("mint/1_Interiors/16x16/Room_Builder_subfiles/Room_Builder_Floors_16x16.png")


def upscale(tile):
    return tile.resize((F, F), Image.NEAREST)


def edged(blob, fill):
    """Cut 16 neighbour frames from a ragged-edged island and its plain middle square, both at the same scale."""
    w, h = blob.size
    size = fill.width
    half = size // 2
    h_at = (w // 2 - half, w // 2)
    v_at = (h // 2 - half, h // 2)
    frames = []
    for mask in range(16):
        tile = fill.copy()
        for qy, up in enumerate((NORTH, SOUTH)):
            for qx, side in enumerate((WEST, EAST)):
                open_v, open_h = not mask & up, not mask & side
                if not open_v and not open_h:
                    continue
                x = (0 if qx == 0 else w - half) if open_h else h_at[qx]
                y = (0 if qy == 0 else h - half) if open_v else v_at[qy]
                tile.paste(blob.crop((x, y, x + half, y + half)), (qx * half, qy * half))
        frames.append(tile if size == F else upscale(tile))
    return frames


def pavers(sheet, x, y):
    return [upscale(sheet.crop((x + dx, y + dy, x + dx + T, y + dy + T))) for dy in (0, T) for dx in (0, T)]


def island(x, y, size):
    """The island drawn inside this window of the terrain sheet, trimmed to its opaque bounds."""
    window = terrain.crop((x, y, x + size, y + size))
    return window.crop(window.getbbox())


def plain(x, y):
    return terrain.crop((x, y, x + T, y + T))


# common/cobble.png holds corner, edge and middle pieces whose stones end halfway across the square. Each rim piece is
# pushed outward by RIM pixels, with the middle stones filling in behind it, so a one-square path is not all rim.
RIM = 8
cobble = Image.open(f"{COMMON}/cobble.png").convert("RGBA")
stones = [cobble.crop((i * F, 0, (i + 1) * F, F)) for i in range(16)]
paving = Image.new("RGBA", (3 * F, 3 * F), (0, 0, 0, 0))
for row, frames_across in enumerate(((0, 10, 8), (5, 15, 13), (1, 11, 9))):
    for column, frame in enumerate(frames_across):
        cell = stones[15].copy()
        cell.paste(stones[frame], ((column - 1) * RIM, (row - 1) * RIM))
        paving.paste(cell, (column * F, row * F))
rows = [
    edged(paving, stones[15]),  # cobblestone
    edged(island(328, 264, 32), plain(384, 288)),  # dirt
    edged(island(328, 392, 32), plain(384, 416)),  # red clay
    edged(island(384, 64, 48), plain(272, 80)),  # sand
    edged(island(328, 136, 32), plain(384, 160)),  # planks
    pavers(outdoor, 400, 144),  # flagstone
    pavers(outdoor, 432, 144),  # herringbone
    # Boards from the lower half of the floor swatch, clear of its drop shadow.
    [upscale(rooms.crop((x, 208, x + T, 208 + T))) for x in (16, 32, 16, 32)],  # decking
]
sheet = Image.new("RGBA", (16 * F, len(rows) * F), (0, 0, 0, 0))
for row, frames in enumerate(rows):
    for column, frame in enumerate(frames):
        sheet.paste(frame, (column * F, row * F))
sheet.save(f"{COMMON}/floors.png", optimize=True)
print("floors.png", sheet.size)
