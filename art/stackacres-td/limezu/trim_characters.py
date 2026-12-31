"""Packs the townspeople's sheets tightly. Run after characters.py:

    python3 -I art/stackacres-td/limezu/trim_characters.py .

characters.py draws every frame in an 80 x 80 cell so that a tool has room to swing, and most of a cell is empty: a
townsperson's body is 16 x 23 of it. A sheet of 250 cells is 1440 x 800 and takes 4.4 MB of memory once the browser
unpacks it, and the city loads about fifty of them.

This cuts each frame down to the pixels it draws, shares one copy between frames that are the same picture, and packs
them into a small sheet. The .json says where in its 80 x 80 cell each cut-down frame belongs ("spriteSourceSize"),
which Phaser and the staff portraits (grocery-art.tsx) both read, so every frame is drawn exactly where it was.

Left alone, because other code reads them as a plain grid of cells:
  farmer  the wardrobe bakes the player's look over it cell by cell, and a stylesheet shows one cell of it
  iris    the first-sale card shows one cell of her from a stylesheet

The opening film draws Ray cell by cell too, from its own copy of his grid, public/stackacres/films/ray.png. If
characters.py changes how Ray is drawn, copy his fresh sheet there before running this.

Anything new that shows a character outside the map should read the frame from the .json, as grocery-art.tsx does.
A stylesheet cannot, so a character shown from one has to be added here.

The script checks its own work: every frame is rebuilt from the packed sheet and compared with the original cell.
It does nothing to a sheet that is already packed.
"""
import glob
import json
import os
import sys

import numpy as np
from PIL import Image

KEEP_AS_GRID = {"farmer", "iris"}
GAP = 2  # clear pixels between neighbours, so no frame can pick up another's edge
MAX_WIDTH = 512


def pack(sizes):
    """Shelves, tallest first. Returns each rectangle's corner and the sheet's size."""
    order = sorted(range(len(sizes)), key=lambda i: (-sizes[i][1], -sizes[i][0]))
    at = [None] * len(sizes)
    x = y = GAP
    shelf = 0
    width = 0
    for i in order:
        w, h = sizes[i]
        if x + w + GAP > MAX_WIDTH:
            x = GAP
            y += shelf + GAP
            shelf = 0
        at[i] = (x, y)
        x += w + GAP
        shelf = max(shelf, h)
        width = max(width, x)
    return at, (width, y + shelf + GAP)


def trim(path):
    name = os.path.basename(path)[:-4]
    meta_path = path[:-4] + ".json"
    data = json.load(open(meta_path))
    frames = data["frames"]
    if all(frame["trimmed"] for frame in frames.values()):
        return None
    if any(frame["trimmed"] for frame in frames.values()):
        raise SystemExit(f"{name}: some frames are packed and some are not; regenerate it with characters.py")
    sheet = np.asarray(Image.open(path).convert("RGBA"))
    before = sheet.shape[0] * sheet.shape[1] * 4

    pieces = []      # the distinct cut-down pictures
    index = {}       # picture bytes -> its place in `pieces`
    placed = {}      # frame name -> (piece, x in cell, y in cell, cell width, cell height)
    cells = {}
    for key, frame in frames.items():
        r = frame["frame"]
        cell = sheet[r["y"]:r["y"] + r["h"], r["x"]:r["x"] + r["w"]]
        cells[key] = cell
        solid = np.argwhere(cell[:, :, 3] > 0)
        if len(solid) == 0:
            cut, ox, oy = np.zeros((1, 1, 4), dtype=np.uint8), 0, 0
        else:
            (y0, x0), (y1, x1) = solid.min(0), solid.max(0)
            cut, ox, oy = cell[y0:y1 + 1, x0:x1 + 1], int(x0), int(y0)
        fingerprint = (cut.shape, cut.tobytes())
        if fingerprint not in index:
            index[fingerprint] = len(pieces)
            pieces.append(cut)
        placed[key] = (index[fingerprint], ox, oy, r["w"], r["h"])

    at, (width, height) = pack([(piece.shape[1], piece.shape[0]) for piece in pieces])
    packed = np.zeros((height, width, 4), dtype=np.uint8)
    for piece, (x, y) in zip(pieces, at):
        packed[y:y + piece.shape[0], x:x + piece.shape[1]] = piece

    for key, frame in frames.items():
        piece, ox, oy, cw, ch = placed[key]
        h, w = pieces[piece].shape[:2]
        x, y = at[piece]
        frame["frame"] = {"x": x, "y": y, "w": w, "h": h}
        frame["trimmed"] = True
        frame["spriteSourceSize"] = {"x": ox, "y": oy, "w": w, "h": h}
        frame["sourceSize"] = {"w": cw, "h": ch}
        # The check: put the cut-down picture back in an empty cell and it must be the cell we started with. Pixels
        # that draw nothing are compared by their alpha alone.
        rebuilt = np.zeros((ch, cw, 4), dtype=np.uint8)
        rebuilt[oy:oy + h, ox:ox + w] = packed[y:y + h, x:x + w]
        original = cells[key].copy()
        original[original[:, :, 3] == 0] = 0
        rebuilt[rebuilt[:, :, 3] == 0] = 0
        if not np.array_equal(rebuilt, original):
            raise SystemExit(f"{name}: frame {key} did not survive packing")

    data["meta"]["size"] = {"w": width, "h": height}
    Image.fromarray(packed).save(path, optimize=True)
    json.dump(data, open(meta_path, "w"), separators=(",", ":"))
    return before, width * height * 4, len(frames), len(pieces)


def main():
    repo = sys.argv[1] if len(sys.argv) > 1 else "."
    was = now = 0
    for path in sorted(glob.glob(f"{repo}/public/stackacres-td/characters/*.png")):
        name = os.path.basename(path)[:-4]
        if name in KEEP_AS_GRID:
            continue
        done = trim(path)
        if done is None:
            print(f"{name}: already packed")
            continue
        before, after, frames, pieces = done
        was += before
        now += after
        print(f"{name}: {frames} frames, {pieces} distinct, {before / 1048576:.1f} MB -> {after / 1048576:.2f} MB unpacked")
    if was:
        print(f"total {was / 1048576:.0f} MB -> {now / 1048576:.1f} MB unpacked")


if __name__ == "__main__":
    main()
