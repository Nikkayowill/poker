"""Packs the generated quarry sheets into public/stackacres-td/hunting/.

Each animal source is a 2x2 sheet on flat green, facing right. The props, trees
rifle and bow are loose items on the same green. Frames are
brought down to true pixel size by taking the commonest colour in each block,
lined up on the standing frame so the animal doesn't jitter, and set with their
feet on the bottom of the cell.

The map also gets each animal coming toward the player and going away. Those
come from one standing drawing of each, and the steps are made here by drawing
up one side's legs and then the other's.

    python3 -I art/stackacres-td/hunting/pack.py
"""

import base64
import json
from pathlib import Path

import numpy as np
from PIL import Image

HERE = Path(__file__).resolve().parent
OUT = HERE.parents[2] / "public" / "stackacres-td" / "hunting"
SHEETS = ("graze", "walk", "flee")
# How long each animal stands, nose to tail, in art pixels: close up through the scope, and on the map.
# The small ones are drawn a little larger than life so they can be seen.
LENGTHS = {
    "rabbit": (40, 18), "kit": (27, 12), "squirrel": (34, 15), "turkey": (46, 20), "pheasant": (46, 20),
    "raccoon": (48, 21), "fox": (60, 27), "coyote": (68, 30),
    "buck": (88, 40), "doe": (84, 38), "fawn": (56, 26), "boar": (84, 36), "piglet": (54, 23),
    "elk": (112, 50), "elkcow": (102, 46), "calf": (64, 28), "bear": (100, 44), "cub": (46, 22),
}
CLOSE_UP = {kind: (kind, lengths[0]) for kind, lengths in LENGTHS.items()}
MAP = {kind: (kind, lengths[1]) for kind, lengths in LENGTHS.items()}
# Frames a bullet can go into. Nothing can be hit mid-bound.
HITTABLE = [f"{sheet}{i}" for sheet in ("graze", "walk") for i in range(4)]
SPRITES_TS = HERE.parents[2] / "lib" / "stackacres" / "hunt-sprites.ts"
COLOURS = 14
# Sheets that came back a different shade from the standing one.
OFF_COLOUR = {"calf": ("walk",)}


# Loose items on a sheet, in reading order, and how many source pixels make one of their art pixels.
CUTOUTS = {
    "props": (("grass", "tuft", "fern", "shrub", "bush", "berries", "log", "stump", "boulder", "flowers", "sapling"), 2752 / 480),
    "trees": (("pine", "fir", "oak", "birch"), 2752 / 384),
}
# What he holds, and how wide each is in art pixels.
HELD = {"rifle": 320, "bow": 300}


def read(path: Path):
    rgb = np.asarray(Image.open(path).convert("RGB")).astype(int)
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    return rgb, ~((g - np.maximum(r, b) > 60) & (g > 120))


def keyed(path: Path):
    """The sheet's four quarters as (rgb, opaque) pairs, in reading order."""
    rgb, opaque = read(path)
    h, w = opaque.shape
    for y in (0, h // 2):
        for x in (0, w // 2):
            yield rgb[y : y + h // 2, x : x + w // 2], opaque[y : y + h // 2, x : x + w // 2]


def unruled(opaque):
    """Without the dividing lines a sheet sometimes comes with: thin, straight and nearly the whole way across."""
    opaque = opaque.copy()
    for axis in (0, 1):
        share = opaque.mean(axis=axis)
        for at in np.nonzero(share > 0.7)[0]:
            beside = [share[i] for i in (at - 14, at + 14) if 0 <= i < len(share)]
            if min(beside, default=0) < 0.3:
                if axis == 0:
                    opaque[:, max(0, at - 1) : at + 2] = False
                else:
                    opaque[max(0, at - 1) : at + 2, :] = False
    return opaque


def cropped(rgb, opaque, ruled: bool = True):
    """Cut to the animal, leaving out specks cut off from it. `ruled` sheets may have dividing lines."""
    if ruled:
        opaque = unruled(opaque)
    rows = np.nonzero(opaque.sum(axis=1) > 6)[0]
    cols = np.nonzero(opaque.sum(axis=0) > 6)[0]
    box = (slice(rows[0], rows[-1] + 1), slice(cols[0], cols[-1] + 1))
    return rgb[box], opaque[box]


def shrunk(rgb, opaque, palette, step: float, trim: int = 5, cover: float = 0.5, dark: float = 1):
    """`trim` is the share of a block's edge left out (a fifth, or none at 0), and `cover` how much must be animal."""
    h, w = opaque.shape
    small_h, small_w = max(1, round(h / step)), max(1, round(w / step))
    nearest = np.argmin(((rgb[..., None, :] - palette[None, None, :, :]) ** 2).sum(axis=3), axis=2)
    nearest[~opaque] = len(palette)
    out = np.full((small_h, small_w), len(palette))
    darkest = int(np.argmin(palette.sum(axis=1)))
    ys = np.linspace(0, h, small_h + 1).astype(int)
    xs = np.linspace(0, w, small_w + 1).astype(int)
    for j in range(small_h):
        for i in range(small_w):
            # The middle of the block: its edges blur into the neighbours.
            y0, y1, x0, x1 = ys[j], ys[j + 1], xs[i], xs[i + 1]
            my, mx = ((y1 - y0) // trim, (x1 - x0) // trim) if trim else (0, 0)
            counts = np.bincount(nearest[y0 + my : y1 - my, x0 + mx : x1 - mx].ravel(), minlength=len(palette) + 1)
            solid = counts[:-1].sum()
            if solid >= cover * (solid + counts[-1]):
                out[j, i] = darkest if counts[darkest] >= dark * solid else int(np.argmax(counts[:-1]))
    rgba = np.zeros((small_h, small_w, 4), dtype=np.uint8)
    seen = out < len(palette)
    rgba[seen, :3] = palette[out[seen]]
    rgba[seen, 3] = 255
    return rgba


def palette_of(frames, colours: int = COLOURS):
    pixels = np.concatenate([rgb[opaque] for rgb, opaque in frames])[::7].astype(np.uint8)
    strip = Image.fromarray(pixels[None, :, :])
    quantised = strip.quantize(colours, method=Image.Quantize.MEDIANCUT)
    used = sorted({index for _, index in quantised.getcolors()})
    return np.array(quantised.getpalette()).reshape(-1, 3)[used].astype(int)


def shift_onto(frame, still) -> int:
    """How far right to move `frame` so its body sits where the standing one does."""
    a = frame[..., 3] > 0
    b = still[..., 3] > 0
    height = max(a.shape[0], b.shape[0])
    pad = lambda m: np.pad(m, ((height - m.shape[0], 0), (0, 0)))
    a, b = pad(a), pad(b)
    best, at = -1, 0
    for dx in range(-a.shape[1], b.shape[1]):
        lo, hi = max(0, dx), min(b.shape[1], dx + a.shape[1])
        if hi <= lo:
            continue
        score = np.logical_and(a[:, lo - dx : hi - dx], b[:, lo:hi]).sum()
        if score > best:
            best, at = score, dx
    return at


def true_step(opaque, still, step: float) -> float:
    """The step that draws this frame's hindquarters the size of the standing frame's.

    The sheets sometimes draw a head-down animal a little bigger than a head-up one.
    """
    rear = int(still.shape[1] * 0.4)
    height = still.shape[0] * 2
    pad = lambda m: np.pad(m, ((height - m.shape[0], 0), (0, max(0, rear - m.shape[1]))))[:, :rear]
    reference = pad(still[..., 3] > 0)
    mask = Image.fromarray(opaque)

    def overlap(scale: float) -> float:
        size = (round(mask.width / (step * scale)), round(mask.height / (step * scale)))
        small = pad(np.asarray(mask.resize(size, Image.NEAREST)))
        return np.logical_and(small, reference).sum() / max(1, np.logical_or(small, reference).sum())

    return step * max(np.arange(0.9, 1.21, 0.02), key=overlap)


def islands(opaque):
    """A box round each separate thing on a sheet, rows first, then left to right."""
    cell = 6
    h, w = opaque.shape[0] // cell, opaque.shape[1] // cell
    small = opaque[: h * cell, : w * cell].reshape(h, cell, w, cell).mean(axis=(1, 3)) > 0.15
    seen = np.zeros_like(small)
    boxes = []
    for start in zip(*np.nonzero(small)):
        if seen[start]:
            continue
        seen[start] = True
        stack, ys, xs = [start], [], []
        while stack:
            y, x = stack.pop()
            ys.append(y)
            xs.append(x)
            for ny in range(max(0, y - 1), min(h, y + 2)):
                for nx in range(max(0, x - 1), min(w, x + 2)):
                    if small[ny, nx] and not seen[ny, nx]:
                        seen[ny, nx] = True
                        stack.append((ny, nx))
        if len(ys) > 60:
            boxes.append((min(ys) * cell, (max(ys) + 1) * cell, min(xs) * cell, (max(xs) + 1) * cell))
    boxes.sort(key=lambda b: b[0])
    rows = []
    for box in boxes:
        middle = (box[0] + box[1]) / 2
        row = next((row for row in rows if row[0][0] < middle < row[0][1]), None)
        if row is None:
            rows.append([box])
        else:
            row.append(box)
    return [box for row in rows for box in sorted(row, key=lambda b: b[2])]


def pack_cutouts(name: str, names, step: float) -> None:
    rgb, opaque = read(HERE / "source" / f"{name}.png")
    # Sources are stored at half the size they were drawn.
    step = step / 2
    boxes = islands(opaque)
    if len(boxes) != len(names):
        raise SystemExit(f"{name}: expected {len(names)} things, found {len(boxes)}")
    pieces = []
    for label, (y0, y1, x0, x1) in zip(names, boxes):
        part = cropped(rgb[y0:y1, x0:x1], opaque[y0:y1, x0:x1])
        pieces.append((label, shrunk(*part, palette_of([part], 28), step)))
    width, x, y, row = 768, 0, 0, 0
    frames, placed = {}, []
    for label, art in pieces:
        h, w = art.shape[:2]
        if x + w > width:
            x, y, row = 0, y + row + 1, 0
        placed.append((art, x, y))
        box = {"x": x, "y": y, "w": w, "h": h}
        frames[label] = {"frame": box, "rotated": False, "trimmed": False, "sourceSize": {"w": w, "h": h}, "spriteSourceSize": {"x": 0, "y": 0, "w": w, "h": h}}
        x, row = x + w + 1, max(row, h)
    width = max(left + art.shape[1] for art, left, _ in placed)
    atlas = np.zeros((y + row, width, 4), dtype=np.uint8)
    for art, left, top in placed:
        atlas[top : top + art.shape[0], left : left + art.shape[1]] = art
    Image.fromarray(atlas).save(OUT / f"{name}.png", optimize=True)
    (OUT / f"{name}.json").write_text(json.dumps({"frames": frames, "meta": {"image": f"{name}.png", "size": {"w": width, "h": y + row}}}, indent=1) + "\n")
    print(f"{name}: {len(pieces)} frames")


def pack_held(name: str, width: int) -> None:
    rgb, opaque = read(HERE / "source" / f"{name}.png")
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    # The sheet drew bare wrists. The farmer's skin is the player's choice, so the sleeves cover them.
    skin = opaque & (r > 185) & (g > 115) & (b > 85) & (r - g > 30) & (g - b > 12)
    rgb[skin] = (122, 24, 38)
    step = rgb.shape[1] / width
    part = cropped(rgb, opaque)
    Image.fromarray(shrunk(*part, palette_of([part]), step)).save(OUT / f"{name}.png", optimize=True)
    print(name)


def silhouette(cell) -> str:
    """The frame's rows, top first, each as a count of runs and then their starts and ends."""
    out = bytearray()
    for row in cell[..., 3] > 0:
        edges = np.nonzero(np.diff(np.concatenate([[False], row, [False]]).astype(np.int8)))[0]
        out.append(len(edges) // 2)
        out.extend(int(e) for e in edges)
    return base64.b64encode(bytes(out)).decode()


def write_sprites(animals, frames, width: int, height: int) -> None:
    kinds = " | ".join(f'"{kind}"' for kind in animals)
    lines = [
        "// Made by art/stackacres-td/hunting/pack.py from the art. Do not edit.",
        "",
        f"export type SpriteKind = {kinds};",
        "",
        "export interface Sprite {",
        "  readonly w: number;",
        "  readonly h: number;",
        "  /** Where each frame is on the sheet, and for those that can be hit, its silhouette. */",
        "  readonly frames: Readonly<Record<string, { readonly x: number; readonly y: number; readonly mask?: string }>>;",
        "}",
        "",
        f'export const SPRITE_SHEET = {{ url: "/stackacres-td/hunting/quarry.png", width: {width}, height: {height} }};',
        "",
        "export const SPRITES: Readonly<Record<SpriteKind, Sprite>> = {",
    ]
    for kind, cells in animals.items():
        h, w = cells[0][1].shape[:2]
        lines.append(f"  {kind}: {{")
        lines.append(f"    w: {w},")
        lines.append(f"    h: {h},")
        lines.append("    frames: {")
        for label, cell in cells:
            box = frames[f"{kind}/{label}"]["frame"]
            mask = f', mask: "{silhouette(cell)}"' if label in HITTABLE else ""
            lines.append(f"      {label}: {{ x: {box['x']}, y: {box['y']}{mask} }},")
        lines.append("    },")
        lines.append("  },")
    lines.append("};")
    SPRITES_TS.write_text("\n".join(lines) + "\n")


def toned(frames, like):
    """The frames with their colours spread the way the `like` frames' are."""
    of = lambda group: np.concatenate([rgb[opaque] for rgb, opaque in group])
    theirs, ours = of(like), of(frames)
    scale = theirs.std(axis=0) / ours.std(axis=0)
    return [(np.clip((rgb - ours.mean(axis=0)) * scale + theirs.mean(axis=0), 0, 255).astype(int), opaque) for rgb, opaque in frames]


def stepped(still, side: int):
    """The standing frame with the feet on one side drawn up, as a step looks head-on."""
    h, w = still.shape[:2]
    legs, lift = max(3, round(h * 0.28)), max(1, round(h * 0.07))
    out = still.copy()
    half = slice(0, w // 2) if side == 0 else slice((w + 1) // 2, w)
    out[h - legs : h - lift, half] = still[h - legs + lift :, half]
    out[h - lift :, half] = 0
    return out


def views(source: str, height: int, palette):
    """Coming and going: standing, a step with each side, and off the ground."""
    rgb, opaque = read(HERE / "source" / f"{source}-stand.png")
    w = opaque.shape[1]
    # Front on the left, back on the right, with clear green between them.
    empty = np.nonzero(opaque.sum(axis=0) == 0)[0]
    filled = np.nonzero(opaque.sum(axis=0))[0]
    inside = empty[(empty > filled[0]) & (empty < filled[-1])]
    split = int(inside[np.argmin(np.abs(inside - w / 2))])
    out = []
    for view, (x0, x1) in (("toward", (0, split)), ("away", (split, w))):
        # Tall and narrow, a body here would be taken for a dividing line.
        part = cropped(rgb[:, x0:x1], opaque[:, x0:x1], ruled=False)
        # Narrow head-on, it loses its legs, ears and eyes if each block's edges and dark pixels don't count.
        still = shrunk(*part, palette, part[1].shape[0] / height, trim=0, cover=0.4, dark=0.34)
        hop = max(1, round(height * 0.1))
        bound = np.pad(still, ((0, hop), (0, 0), (0, 0)))
        for i, frame in enumerate((still, stepped(still, 0), stepped(still, 1), bound)):
            out.append((f"{view}{i}", frame))
    return out


def pack_quarry(animals_wanted, name: str, colours: int, directions: bool = False) -> None:
    animals = {}
    for animal, (source, length) in animals_wanted.items():
        raw = {sheet: [cropped(*q) for q in keyed(HERE / "source" / f"{source}-{sheet}.png")] for sheet in SHEETS}
        for sheet in OFF_COLOUR.get(source, ()):
            raw[sheet] = toned(raw[sheet], raw["graze"])
        # The standing, head-up frame sets the scale for all twelve.
        step = raw["graze"][0][1].shape[1] / length
        # The kit's walk and run sheets came back larger than its sitting one, so their size follows that one. Its
        # colour follows the run sheet's sandy fur, which tells a kit from a grown grey rabbit.
        odd = source == "kit"
        palette = palette_of([f for sheet, frames in raw.items() for f in frames if not odd or sheet == "flee"], colours)
        still = shrunk(*raw["graze"][0], palette, step)
        # Walking and bounding move the hind legs, so only the standing sheet is measured.
        area = {sheet: np.median([opaque.sum() for _, opaque in frames]) for sheet, frames in raw.items()}
        # A walk sheet drawn well larger or smaller than the standing one is brought to match, and the run with it.
        off = np.sqrt(area["walk"] / area["graze"])
        resize = off if odd or abs(off - 1) > 0.14 else 1
        sheet_step = {"graze": step, "walk": step * resize, "flee": step * resize}
        steps = {sheet: [true_step(opaque, still, step) if sheet == "graze" else sheet_step[sheet] for _, opaque in frames] for sheet, frames in raw.items()}
        small = {sheet: [shrunk(rgb, opaque, palette, steps[sheet][i]) for i, (rgb, opaque) in enumerate(frames)] for sheet, frames in raw.items()}
        placed = [(f"{sheet}{i}", frame, shift_onto(frame, still)) for sheet, frames in small.items() for i, frame in enumerate(frames)]
        middle = still.shape[1] / 2
        if directions:
            placed += [(label, frame, middle - frame.shape[1] / 2) for label, frame in views(source, still.shape[0], palette)]
        half = int(max(max(middle - dx, dx + frame.shape[1] - middle) for _, frame, dx in placed)) + 1
        height = max(frame.shape[0] for _, frame, _ in placed) + 1
        cells = []
        for label, frame, dx in placed:
            cell = np.zeros((height, half * 2, 4), dtype=np.uint8)
            left = int(round(half - middle + dx))
            left = max(0, min(half * 2 - frame.shape[1], left))
            cell[height - frame.shape[0] :, left : left + frame.shape[1]] = frame
            cells.append((label, cell))
        animals[animal] = cells

    width = max(cells[0][1].shape[1] for cells in animals.values()) * 4
    frames, placed, top = {}, [], 0
    for animal, cells in animals.items():
        h, w = cells[0][1].shape[:2]
        for i, (label, cell) in enumerate(cells):
            x, y = (i % 4) * w, top + (i // 4) * h
            placed.append((cell, x, y))
            box = {"x": x, "y": y, "w": w, "h": h}
            frames[f"{animal}/{label}"] = {
                "frame": box,
                "rotated": False,
                "trimmed": False,
                "sourceSize": {"w": w, "h": h},
                "spriteSourceSize": {"x": 0, "y": 0, "w": w, "h": h},
            }
        top += h * ((len(cells) + 3) // 4)

    atlas = np.zeros((top, width, 4), dtype=np.uint8)
    for cell, x, y in placed:
        atlas[y : y + cell.shape[0], x : x + cell.shape[1]] = cell
    OUT.mkdir(parents=True, exist_ok=True)
    if name == "quarry":
        write_sprites(animals, frames, width, top)
    Image.fromarray(atlas).save(OUT / f"{name}.png", optimize=True)
    (OUT / f"{name}.json").write_text(json.dumps({"frames": frames, "meta": {"image": f"{name}.png", "size": {"w": width, "h": top}}}, indent=1) + "\n")
    print(f"{name}: {len(frames)} frames, {width}x{top}")


def main() -> None:
    pack_quarry(CLOSE_UP, "quarry", COLOURS)
    # Fewer colours hold together better that small.
    pack_quarry(MAP, "quarry-map", 9, directions=True)
    for name, (names, step) in CUTOUTS.items():
        pack_cutouts(name, names, step)
    for name, width in HELD.items():
        pack_held(name, width)


if __name__ == "__main__":
    main()
