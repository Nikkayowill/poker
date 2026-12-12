"""Cobblestone path pieces: 16 frames of 32px, one per neighbour mask.

Bit 1 north, 2 east, 4 south, 8 west is a neighbour that is also path (lib/stackacres/cobblestone.ts
`pathFrame`). Each frame is the LPC cobble block's tile for that shape (rich/lpc_ground.py), left on
transparency so the piece sits over whatever grass or dug earth is under it.

    python3 art/stackacres-td/rich/export_cobble.py [--out public/stackacres-td/common/cobble.png]
"""
import argparse
import os
import sys

import numpy as np
from PIL import Image

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import lpc_ground  # noqa: E402

TILE = lpc_ground.TILE


def build():
    sheet = np.zeros((TILE, TILE * 16, 4), np.uint8)
    for mask in range(16):
        n, e, s, w = bool(mask & 1), bool(mask & 2), bool(mask & 4), bool(mask & 8)
        patch = lpc_ground._tile(*lpc_ground._nine("cobble", n, e, s, w))
        sheet[:, mask * TILE:(mask + 1) * TILE] = patch.astype(np.uint8)
    return Image.fromarray(sheet, "RGBA")


if __name__ == "__main__":
    here = os.path.dirname(os.path.abspath(__file__))
    default = os.path.join(here, "..", "..", "..", "public", "stackacres-td", "common", "cobble.png")
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default=default)
    args = ap.parse_args()
    build().save(args.out)
    print("wrote", os.path.normpath(args.out))
