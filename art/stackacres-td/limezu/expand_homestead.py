"""Extend the generated Homestead without rewriting the original 64 x 52 save canvas.

The first release of the clearing is deliberately kept byte-for-byte in the northwest corner.
This adds an owned, open 32 x 20 tile building canvas to the east and south. The server deals
the starting trees from stable ids in ``YARD_DEBRIS`` so they can be chopped and remembered.
"""

import json
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[3]
AREA = ROOT / "public/stackacres-td/areas/homestead"
TILE = 16
OLD_W, OLD_H = 64, 52
NEW_W, NEW_H = 96, 72


def expand_ground() -> None:
    old = Image.open(AREA / "ground-0.png").convert("RGBA")
    grass = old.crop((700, 700, 716, 716))
    ground = Image.new("RGBA", (NEW_W * TILE, NEW_H * TILE))
    for y in range(0, NEW_H * TILE, TILE):
        for x in range(0, NEW_W * TILE, TILE):
            ground.alpha_composite(grass, (x, y))
    ground.alpha_composite(old, (0, 0))
    ground.save(AREA / "ground-0.png", optimize=True)


def add_preview_trees() -> None:
    """Show the initial woodland in the asset preview. Runtime trees remain server-dealt."""
    area = json.loads((AREA / "area.json").read_text())
    atlas = json.loads((AREA / "props.json").read_text())["frames"]
    sheet = Image.open(AREA / "props.png").convert("RGBA")
    source = next((prop for prop in area["props"] if prop.get("sway") and prop["h"] >= 60), None)
    if source is None:
        return
    frame = atlas[source["frame"]]["frame"]
    tree = sheet.crop((frame["x"], frame["y"], frame["x"] + frame["w"], frame["y"] + frame["h"]))
    crown_frame = atlas[source["sway"]["frame"]]["frame"]
    crown = sheet.crop((crown_frame["x"], crown_frame["y"], crown_frame["x"] + crown_frame["w"], crown_frame["y"] + crown_frame["h"]))
    tree.alpha_composite(crown)
    ground = Image.open(AREA / "ground-0.png").convert("RGBA")
    for ty in range(7, 70, 4):
        for tx in range(7, 94, 5):
            if tx < 64 and ty < 53:
                continue
            if (tx * 37 + ty * 61 + tx * ty * 11) % 100 >= 58:
                continue
            x = tx * TILE - tree.width // 2
            y = (ty + 1) * TILE - tree.height
            ground.alpha_composite(tree, (x, y))
    ground.save(AREA / "ground-0.png", optimize=True)


def expand_rows() -> None:
    path = ROOT / "lib/stackacres/homestead-ground.ts"
    source = path.read_text()
    rows = {}
    for name in ("HOMESTEAD_HOEABLE_ROWS", "HOMESTEAD_WILD_ROWS", "HOMESTEAD_WALKABLE_ROWS"):
        start = source.index(f"export const {name}")
        start = source.index("= [", start) + 3
        end = source.index("];", start)
        rows[name] = [line.strip().strip('",') for line in source[start:end].splitlines() if '"' in line]

    def extend(old_rows: list[str], fill: str) -> list[str]:
        out = [row + fill * (NEW_W - OLD_W) for row in old_rows]
        out += [fill * NEW_W for _ in range(NEW_H - OLD_H)]
        for y in range(NEW_H):
            if y in (0, NEW_H - 1):
                out[y] = "0" * NEW_W
            elif y >= OLD_H:
                out[y] = "0" + out[y][1:-1] + "0"
            else:
                out[y] = out[y][:-1] + "0"
        return out

    sections = []
    for name, fill in (("HOMESTEAD_HOEABLE_ROWS", "1"), ("HOMESTEAD_WILD_ROWS", "0"), ("HOMESTEAD_WALKABLE_ROWS", "1")):
        extended = extend(rows[name], fill)
        if name == "HOMESTEAD_WALKABLE_ROWS":
            area = json.loads((AREA / "area.json").read_text())
            blocked = {tuple(tile) for tile in area["blocked"]}
            blocked.update(tuple(tile) for prop in area["props"] for tile in prop["blocks"])
            extended = ["".join("0" if (x, y) in blocked else "1" for x in range(NEW_W)) for y in range(NEW_H)]
        body = ",\n".join(f'  "{row}"' for row in extended)
        sections.append((name, body))
    for name, body in sections:
        start = source.index(f"export const {name}")
        open_bracket = source.index("= [", start) + 2
        close = source.index("];", open_bracket) + 2
        source = source[:open_bracket + 1] + "\n" + body + "\n];" + source[close:]
    source = source.replace("export const HOMESTEAD_MAP_WIDTH = 64;", f"export const HOMESTEAD_MAP_WIDTH = {NEW_W};")
    source = source.replace("export const HOMESTEAD_MAP_HEIGHT = 52;", f"export const HOMESTEAD_MAP_HEIGHT = {NEW_H};")
    path.write_text(source)


def expand_area() -> None:
    path = AREA / "area.json"
    area = json.loads(path.read_text())
    area["width"], area["height"] = NEW_W, NEW_H
    blocked = {tuple(tile) for tile in area["blocked"]}
    blocked.update({(x, 0) for x in range(NEW_W)})
    blocked.update({(x, NEW_H - 1) for x in range(NEW_W)})
    blocked.update({(0, y) for y in range(OLD_H, NEW_H)})
    blocked.update({(NEW_W - 1, y) for y in range(NEW_H)})
    # The east gate cuts through the new perimeter fence.
    blocked.difference_update({(NEW_W - 1, y) for y in range(32, 36)})
    area["blocked"] = [list(tile) for tile in sorted(blocked, key=lambda tile: (tile[1], tile[0]))]
    area["ambient"]["meadow"] += [[x, y] for y in range(OLD_H, NEW_H - 1) for x in range(OLD_W, NEW_W - 1)]
    for exit_ in area["exits"]:
        if exit_["to"] == "empire":
            exit_["x"] = NEW_W * TILE - 10
        if exit_["to"] == "thicket":
            exit_["x"] = NEW_W * TILE - 40
    path.write_text(json.dumps(area, separators=(",", ":")))


expand_ground()
expand_area()
expand_rows()
add_preview_trees()
