"""Only block a tile where something is drawn.

A prop's blocked tiles come from a rectangle under its bounding box (export.prop_blocks), or its whole plan for a
building. Either way the rectangle takes in tiles the pictures never reach, such as the bare strip beside a building
or the empty corner of a tree's box, and those read as invisible walls on open grass. This drops the blocked tiles
that have none of their prop's own art on them, counting every prop's base picture on the map (a canopy is overhead,
not stood on, so it does not count). It leaves buildings alone, since how they sort against people depends on their
footprint, and the outer ring of the map, which is the treeline. It only ever removes tiles. Shared by rich/export_rich.py and areas/rig/reblock.py, so re-exporting
a map and re-blocking a shipped one agree.
"""
import numpy as np
from PIL import Image

# Opaque pixels a tile needs before it counts as drawn on. A lamp post or a signpost is a few pixels wide and
# still clears it; a stray edge pixel does not.
MIN_ART_PIXELS = 6
ALPHA_SOLID = 40


def art_per_tile(props, frames, sheet, width, height, tile, canopies=False):
    """Opaque pixels of prop art in every tile, as an array [height][width]. `props` are area.json entries.
    A swaying canopy is drawn over people, not stood on, so it only counts when `canopies` is set."""
    solid = np.zeros((height * tile, width * tile), bool)
    for prop in props:
        names = [prop["frame"]] + ([prop["sway"]["frame"]] if canopies and prop.get("sway") else [])
        for name in names:
            f = frames[name]["frame"]
            scale = prop.get("scale", 1)
            picture = sheet.crop((f["x"], f["y"], f["x"] + f["w"], f["y"] + f["h"]))
            size = (max(1, round(f["w"] * scale)), max(1, round(f["h"] * scale)))
            if picture.size != size:
                picture = picture.resize(size, Image.NEAREST)
            opaque = np.array(picture.getchannel("A")) > ALPHA_SOLID
            left, top = prop["x"] - prop["ax"], prop["y"] - prop["ay"]
            x0, y0 = max(0, left), max(0, top)
            x1, y1 = min(width * tile, left + size[0]), min(height * tile, top + size[1])
            if x1 > x0 and y1 > y0:
                solid[y0:y1, x0:x1] |= opaque[y0 - top:y1 - top, x0 - left:x1 - left]
    return solid.reshape(height, tile, width, tile).sum(axis=(1, 3))


def is_walled_building(prop):
    """The engine's own test for a building (scene.ts cutBuilding, lib/stackacres-td/building-depth.ts): its footprint
    drives how the picture sorts against people beside it, so its blocks are left exactly as drawn."""
    tag = prop.get("tag") or ""
    natural = tag.startswith(("tree:", "stone:", "land:"))
    return (not natural and not prop.get("flat") and not prop.get("sway") and not prop.get("passable")
            and not prop.get("falls") and len(prop["frames"]) == 1 and len(prop["blocks"]) >= 6 and prop["h"] >= 32)


def drop_bare_blocks(props, frames, sheet, width, height, tile, ring=3):
    """Removes, in place, every blocked tile of a prop that has no art of its own on it, apart from buildings and the
    outer `ring` of tiles, which is the treeline walling the map in. Returns how many went."""
    counts = art_per_tile(props, frames, sheet, width, height, tile)
    dropped = 0
    for prop in props:
        if is_walled_building(prop):
            continue
        kept = [[tx, ty] for tx, ty in prop["blocks"]
                if min(tx, ty, width - 1 - tx, height - 1 - ty) < ring or counts[ty][tx] >= MIN_ART_PIXELS]
        dropped += len(prop["blocks"]) - len(kept)
        prop["blocks"] = kept
    return dropped


# A tile this far (px) from every pixel of its own prop's picture is an invisible wall, not a footprint.
FAR_FROM_ART = 8

# Bare ground blocked by the map itself (not by a prop), judged by the base art on it: boxes are
# (first tx, first ty, last tx, last ty), and a tile needs MIN_GROUND_ART opaque pixels of art to stay blocked.
# The City's row house is boxed one tile wider than it is drawn on the left, right and top.
GROUND_TRIMS = {"city": [(21, 32, 36, 36)]}
MIN_GROUND_ART = 48


def own_art_distance(prop, tx, ty, frames, sheet, tile):
    """Px from tile (tx, ty) to the nearest opaque pixel of this prop's own base picture; None when it has none."""
    f = frames[prop["frame"]]["frame"]
    scale = prop.get("scale", 1)
    picture = sheet.crop((f["x"], f["y"], f["x"] + f["w"], f["y"] + f["h"]))
    size = (max(1, round(f["w"] * scale)), max(1, round(f["h"] * scale)))
    if picture.size != size:
        picture = picture.resize(size, Image.NEAREST)
    ys, xs = np.nonzero(np.array(picture.getchannel("A")) > ALPHA_SOLID)
    if len(xs) == 0:
        return None
    xs = xs + prop["x"] - prop["ax"]
    ys = ys + prop["y"] - prop["ay"]
    dx = np.maximum(np.maximum(tx * tile - xs, xs - (tx * tile + tile - 1)), 0)
    dy = np.maximum(np.maximum(ty * tile - ys, ys - (ty * tile + tile - 1)), 0)
    return float(np.hypot(dx, dy).min())


def drop_far_blocks(props, frames, sheet, width, height, tile, ring=3):
    """Removes, in place, blocked tiles that sit FAR_FROM_ART or more from every pixel of the prop that blocks them,
    even when a neighbouring prop's art happens to cover the tile (drop_bare_blocks counts any prop's art).
    Buildings and the outer `ring` are left alone, as in drop_bare_blocks. Returns how many went."""
    dropped = 0
    for prop in props:
        if is_walled_building(prop) or prop.get("atlas") or prop["frame"] not in frames:
            continue
        kept = []
        for tx, ty in prop["blocks"]:
            if min(tx, ty, width - 1 - tx, height - 1 - ty) < ring:
                kept.append([tx, ty])
                continue
            far = own_art_distance(prop, tx, ty, frames, sheet, tile)
            if far is None or far < FAR_FROM_ART:
                kept.append([tx, ty])
        dropped += len(prop["blocks"]) - len(kept)
        prop["blocks"] = kept
    return dropped


def trim_trunks(props, tile):
    """Cuts every choppable tree's footprint (tag `tree:`) down to the one tile its trunk stands on, so the farmer
    walks right up to the trunk to swing. The tile is the one holding the tree's base point. Returns how many went."""
    dropped = 0
    for prop in props:
        if not (prop.get("tag") or "").startswith("tree:") or len(prop["blocks"]) <= 1:
            continue
        trunk = [prop["x"] // tile, (prop["y"] - 1) // tile]
        if trunk not in prop["blocks"]:
            trunk = min(prop["blocks"], key=lambda b: abs(b[0] - trunk[0]) + abs(b[1] - trunk[1]))
        dropped += len(prop["blocks"]) - 1
        prop["blocks"] = [trunk]
    return dropped


def drop_bare_ground(area_name, blocked, props, frames, sheet, width, height, tile):
    """Drops, from the map's own blocked list, the tiles inside GROUND_TRIMS[area_name] with under MIN_GROUND_ART pixels
    of art on them. `blocked` is a list of [tx, ty]; returns the new list."""
    boxes = GROUND_TRIMS.get(area_name)
    if not boxes:
        return blocked
    counts = art_per_tile(props, frames, sheet, width, height, tile)
    def bare(tx, ty):
        return any(x0 <= tx <= x1 and y0 <= ty <= y1 for x0, y0, x1, y1 in boxes) and counts[ty][tx] < MIN_GROUND_ART
    return [[tx, ty] for tx, ty in blocked if not bare(tx, ty)]
