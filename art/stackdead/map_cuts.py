#!/usr/bin/env python3
"""Pieces for the new StackDead map that StackAcres already drew: the stone church, graves, stone wall, boulders,
scarecrow, rowboat, cattails, the draw-well and barrels, cut from the City prop sheet.

    python3 art/stackdead/map_cuts.py     # writes public/stackstrike/art/world/

Boxes are loose crops in the City sheet's pixel space, trimmed to the main object like world.py does.
"""
import os
import sys

from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from world import OUT, AREAS, keep_main_object, trim  # noqa: E402

CITY = os.path.join(AREAS, "city", "props.png")

CUTS = {
    "church": (210, 0, 432, 350),
    "cross-monument": (805, 1195, 872, 1318),
    "gravestones": (656, 1688, 704, 1720),
    "boulder-a": (726, 1585, 760, 1612),
    "boulder-b": (935, 1588, 980, 1630),
    "scarecrow": (985, 1585, 1016, 1630),
    "rowboat": (562, 1588, 598, 1648),
    "cattails": (540, 1588, 566, 1645),
    "well-sweep": (122, 1350, 198, 1480),
    "barrels": (268, 1590, 302, 1652),
    "stone-wall": (60, 1690, 160, 1722),
    "cottage-blue": (362, 942, 515, 1124),
}


def cut_all(only=None):
    sheet = Image.open(CITY).convert("RGBA")
    os.makedirs(OUT, exist_ok=True)
    for name, box in CUTS.items():
        if only and name not in only:
            continue
        piece = trim(keep_main_object(sheet.crop(box)))
        piece.save(os.path.join(OUT, f"{name}.png"))
        print(name, piece.size)
        if name == "stone-wall":
            # One block of the wall, for the sides of the plant where the wall runs up and down.
            piece.crop((24, 0, 52, piece.height)).save(os.path.join(OUT, "stone-block.png"))


if __name__ == "__main__":
    cut_all(sys.argv[1:] or None)
