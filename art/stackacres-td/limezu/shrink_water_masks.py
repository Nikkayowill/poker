"""Stores each area's water mask at the size it was drawn. Run after any export that writes a water.png:

    python3 -I art/stackacres-td/limezu/shrink_water_masks.py .

homestead.py and farfield.py work the water out one square per map unit and then save the mask doubled, two pixels
to a unit, to match the ground picture. Every pixel is there four times. Unpacked, the Homestead's mask is 3,584 by
2,688 and takes 37 MB of memory; at the size it was drawn it takes 9.

The shader reads the mask by where a point is across it, not by counting pixels, so a mask at half the size gives
the same answer for every pixel on screen. This script only halves a mask when doing so loses nothing: it doubles
the half back up and compares it with the original, and leaves alone any mask that really has detail at two pixels
to a unit (the city's is already at one).
"""
import glob
import os
import sys

import numpy as np
from PIL import Image


def shrink(path):
    full = np.asarray(Image.open(path).convert("RGBA"))
    height, width = full.shape[:2]
    if height % 2 or width % 2:
        return None
    half = full[::2, ::2]
    if not np.array_equal(np.repeat(np.repeat(half, 2, axis=0), 2, axis=1), full):
        return None
    Image.fromarray(half).save(path, optimize=True)
    return width, height


def main():
    repo = sys.argv[1] if len(sys.argv) > 1 else "."
    for path in sorted(glob.glob(f"{repo}/public/stackacres-td/areas/*/water.png")):
        area = os.path.basename(os.path.dirname(path))
        done = shrink(path)
        if done is None:
            print(f"{area}: left as it is")
            continue
        width, height = done
        print(f"{area}: {width} x {height} -> {width // 2} x {height // 2}, "
              f"{width * height * 4 / 1048576:.1f} MB -> {width * height / 1048576:.1f} MB unpacked")


if __name__ == "__main__":
    main()
