#!/usr/bin/env python3
"""Drops, from every prop in the shipped area.json files, the blocked tiles with no art on them (blocks.drop_bare_blocks),
the ones far from their own prop's art, a choppable tree's footprint beyond its trunk tile, and the map's own bare
tiles listed in blocks.GROUND_TRIMS, reading the props atlas beside each map, so the maps pick this up without re-rendering any art.

Usage: python3 reblock.py [--check] [area ...]   (default: every area under public/stackacres-td/areas)
  --check  print what would change and write nothing
"""
import json
import os
import sys

from PIL import Image

from blocks import drop_bare_blocks, drop_bare_ground, drop_far_blocks, trim_trunks

HERE = os.path.dirname(os.path.abspath(__file__))
AREAS = os.path.abspath(os.path.join(HERE, "..", "..", "..", "..", "public", "stackacres-td", "areas"))


def reblock(name, write):
    folder = os.path.join(AREAS, name)
    with open(os.path.join(folder, "area.json")) as fh:
        data = json.load(fh)
    with open(os.path.join(folder, "props.json")) as fh:
        frames = json.load(fh)["frames"]
    sheet = Image.open(os.path.join(folder, "props.png")).convert("RGBA")
    dropped = drop_bare_blocks(data["props"], frames, sheet, data["width"], data["height"], data["tile"])
    far = drop_far_blocks(data["props"], frames, sheet, data["width"], data["height"], data["tile"])
    trunks = trim_trunks(data["props"], data["tile"])
    before = len(data["blocked"])
    data["blocked"] = drop_bare_ground(name, data["blocked"], data["props"], frames, sheet, data["width"], data["height"], data["tile"])
    print(f"{name}: {dropped} no-art, {far} far-from-art, {trunks} trunk-width tiles and {before - len(data['blocked'])} bare map tiles dropped")
    if write:
        with open(os.path.join(folder, "area.json"), "w") as fh:
            json.dump(data, fh, separators=(",", ":"))


if __name__ == "__main__":
    args = [a for a in sys.argv[1:] if a != "--check"]
    names = args or sorted(d for d in os.listdir(AREAS) if os.path.isfile(os.path.join(AREAS, d, "area.json")))
    for n in names:
        reblock(n, "--check" not in sys.argv)
