"""Lays an atlas's frames out again so the sheet has no waste. Run after buildings.py:

    python3 -I art/stackacres-td/limezu/repack_atlases.py .

buildings.py sets its twenty buildings side by side in one row, each as tall as it is, under the tallest. The sheet
came out 3,762 wide and three quarters empty: 6.5 MB of memory, and wider than the 2,048 pixels the oldest phones
can take as one picture.

Only where a frame sits changes. No frame is cut down, so anything that reads a frame's size or its pixels
(see-through.ts does, for the buildings) reads exactly what it did. Every frame is compared with the original
after the move.
"""
import json
import sys

import numpy as np
from PIL import Image

ATLASES = ["common/buildings"]
GAP = 2
MAX_WIDTH = 2048


def repack(base):
    data = json.load(open(base + ".json"))
    sheet = np.asarray(Image.open(base + ".png").convert("RGBA"))
    frames = data["frames"]
    names = sorted(frames, key=lambda name: (-frames[name]["frame"]["h"], -frames[name]["frame"]["w"], name))
    # The narrowest sheet under the limit that keeps the area smallest: try a few widths, keep the best.
    best = None
    widest = max(frames[name]["frame"]["w"] for name in names) + GAP * 2
    for limit in range(max(256, widest), MAX_WIDTH + 1, 64):
        at, x, y, shelf, width = {}, GAP, GAP, 0, 0
        for name in names:
            w, h = frames[name]["frame"]["w"], frames[name]["frame"]["h"]
            if x + w + GAP > limit:
                x, y, shelf = GAP, y + shelf + GAP, 0
            at[name] = (x, y)
            x += w + GAP
            shelf = max(shelf, h)
            width = max(width, x)
        height = y + shelf + GAP
        if best is None or width * height < best[0]:
            best = (width * height, width, height, at)
    _, width, height, at = best
    if width * height >= sheet.shape[0] * sheet.shape[1]:
        return None
    packed = np.zeros((height, width, 4), dtype=np.uint8)
    for name in names:
        r = frames[name]["frame"]
        x, y = at[name]
        cell = sheet[r["y"]:r["y"] + r["h"], r["x"]:r["x"] + r["w"]]
        packed[y:y + r["h"], x:x + r["w"]] = cell
        if not np.array_equal(packed[y:y + r["h"], x:x + r["w"]], cell):
            raise SystemExit(f"{base}: {name} did not survive the move")
        r["x"], r["y"] = x, y
    data["meta"]["size"] = {"w": width, "h": height}
    Image.fromarray(packed).save(base + ".png", optimize=True)
    json.dump(data, open(base + ".json", "w"), indent=1)
    return sheet.shape[1], sheet.shape[0], width, height


def main():
    repo = sys.argv[1] if len(sys.argv) > 1 else "."
    for atlas in ATLASES:
        done = repack(f"{repo}/public/stackacres-td/{atlas}")
        if done is None:
            print(f"{atlas}: already packed")
            continue
        w0, h0, w1, h1 = done
        print(f"{atlas}: {w0} x {h0} -> {w1} x {h1}, {w0 * h0 * 4 / 1048576:.1f} MB -> {w1 * h1 * 4 / 1048576:.1f} MB unpacked")


if __name__ == "__main__":
    main()
