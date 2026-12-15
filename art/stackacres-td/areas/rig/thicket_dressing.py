"""Hand-placed pixel art for the Deep Woods floor: ferns, fallen logs, leaf litter and moss, the trodden
earth and animal tracks that mark where the clearings are, plus the ground's dappled light and canopy shade.

The Homestead's props sheet has no ferns or logs, so these frames are drawn here and appended to the
thicket's own copy of that sheet. Each sprite is a handful of coordinates picked by hand, with a hard
dark outline put round whatever was drawn, the way the rest of the sheet reads.

thicket_compose.py calls add_frames() and dappled().
"""
import json

import numpy as np
from PIL import Image

OUTLINE = (24, 20, 28, 255)

PAL = {
    "d": "#1c5230",  # fern shade
    "m": "#2f7d2c",  # fern mid
    "l": "#52a838",  # fern light
    "h": "#8ccb4c",  # fern tip
    "s": "#6b7c2e",  # stem
    "B": "#5a3a28",  # bark shade
    "b": "#7f4c33",  # bark
    "c": "#a8764a",  # bark light
    "r": "#d9b75d",  # cut end
    "R": "#b98f45",  # cut end ring
    "M": "#35682a",  # moss
    "N": "#5c9a35",  # moss light
    "x": "#8a4a26",  # litter rust
    "y": "#c98a2c",  # litter gold
    "z": "#6a3e22",  # litter brown
    "k": "#2b4a22",  # damp soil
    "e": "#6b5233",  # trodden earth
    "E": "#8c6d40",  # trodden earth, dry
    "q": "#3f2c1b",  # print, pressed soil
    "g": "#b79a4a",  # flattened dry grass
    "u": "#9a7a48",  # soil thrown up at a print's edge
}


def rgb(ch):
    h = PAL[ch]
    return tuple(int(h[i:i + 2], 16) for i in (1, 3, 5)) + (255,)


class Canvas:
    def __init__(self, w, h):
        self.w, self.h = w, h
        self.cells = {}

    def px(self, x, y, ch):
        if 0 <= x < self.w and 0 <= y < self.h:
            self.cells[(x, y)] = ch

    def span(self, y, x0, x1, ch):
        for x in range(x0, x1 + 1):
            self.px(x, y, ch)

    def line(self, pts, ch):
        """A run of points joined one pixel at a time, so a curve stays one pixel wide."""
        for (x0, y0), (x1, y1) in zip(pts, pts[1:]):
            n = max(abs(x1 - x0), abs(y1 - y0), 1)
            for i in range(n + 1):
                self.px(round(x0 + (x1 - x0) * i / n), round(y0 + (y1 - y0) * i / n), ch)

    def image(self, outline=True):
        img = Image.new("RGBA", (self.w, self.h), (0, 0, 0, 0))
        for (x, y), ch in self.cells.items():
            img.putpixel((x, y), rgb(ch))
        if outline:
            for (x, y) in list(self.cells):
                for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                    nx, ny = x + dx, y + dy
                    if 0 <= nx < self.w and 0 <= ny < self.h and (nx, ny) not in self.cells:
                        img.putpixel((nx, ny), OUTLINE)
        return img


def frond(c, base, pts, tip_ch="h"):
    """One arching frond: a thin stem with leaflets combed off both sides, light above and dark under."""
    path = [base] + pts
    cells = []
    for (x0, y0), (x1, y1) in zip(path, path[1:]):
        n = max(abs(x1 - x0), abs(y1 - y0), 1)
        for i in range(n + 1):
            cells.append((round(x0 + (x1 - x0) * i / n), round(y0 + (y1 - y0) * i / n)))
    seen = []
    for cell in cells:
        if cell not in seen:
            seen.append(cell)
    total = len(seen)
    for i, (x, y) in enumerate(seen):
        c.px(x, y, "m")
        if i % 2 == 1 and 1 < i < total - 1:
            # Leaflets get shorter toward the tip.
            reach = 2 if i < total * 0.7 else 1
            for k in range(1, reach + 1):
                c.px(x, y - k, "h" if k == reach and k > 1 else "l")
                c.px(x, y + k, "d" if k == reach else "m")
    c.px(*seen[-1], tip_ch)


def fern(spread, lift):
    """A clump of fronds fanned from one root. `spread` widens them, `lift` stands them taller.

    Drawn at the sheet's own density (it is shown at half size, like the trees), so the points are
    1.5 times what a one-to-one sprite would use."""
    k = 1.5
    c = Canvas(42, 33)
    base = (21, 29)

    def p(x, y):
        return (round(21 + (x - 14) * k), round(29 + (y - 19) * k))

    frond(c, base, [p(10, 15 - lift), p(6, 13 - lift // 2), p(3, 14)], "h")
    frond(c, base, [p(18, 15 - lift), p(22, 13 - lift // 2), p(25, 14)], "h")
    frond(c, base, [p(11 - spread, 10 - lift), p(8 - spread, 7), p(7 - spread, 5)], "h")
    frond(c, base, [p(17 + spread, 10 - lift), p(20 + spread, 7), p(21 + spread, 5)], "h")
    frond(c, base, [p(14, 11 - lift), p(14, 7 - lift // 2), p(13, 3)], "h")
    for x, y in [(21, 30), (20, 30), (22, 30), (21, 29), (20, 31), (22, 31), (21, 31)]:
        c.px(x, y, "s" if x == 21 else "k")
    return c


def log(length, mossy):
    """A fallen trunk lying across the ground: a rounded cut end on the left, bark ridged along its length,
    and a ragged break at the right. One pixel of margin all round, so the outline closes."""
    h = 22
    c = Canvas(length, h)
    top, bot = 2, h - 3
    for y in range(top, bot + 1):
        ch = "c" if y < top + 4 else "b" if y < top + 11 else "B"
        left = 9 + (3 if y in (top, bot) else 2 if y in (top + 1, bot - 1) else 1 if y in (top + 2, bot - 2) else 0)
        right = length - 3 - (4 if y in (top, bot) else 2 if y in (top + 1, bot - 1) else 0) - (1 if y % 3 == 0 else 0)
        c.span(y, left, right, ch)
    # Ridges and a knot in the bark.
    for x in range(13, length - 8, 7):
        for y in range(top + 3, bot - 2):
            if (x + y) % 4 == 0:
                c.px(x, y, "B")
        c.px(x + 2, top + 2, "b")
    c.px(length // 2, top + 5, "B")
    c.px(length // 2 + 1, top + 5, "B")
    c.px(length // 2, top + 4, "c")
    # The cut end, rounded, with rings and a darker heart.
    cy = (top + bot) // 2
    for y in range(top, bot + 1):
        dy = abs(y - cy)
        half = 4 if dy > 7 else 5 if dy > 4 else 6
        ch = "R" if dy in (3, 6) else "r"
        c.span(y, 9 - half // 2 - (1 if dy < 6 else 0) - 1, 10, ch)
    c.span(cy, 6, 9, "B")
    c.span(cy - 1, 7, 8, "B")
    c.span(cy + 1, 7, 8, "B")
    # A broken branch stub on top.
    for x, y in [(length - 16, top - 1), (length - 15, top - 1), (length - 16, top), (length - 14, top)]:
        c.px(x, y, "b")
    c.px(length - 16, top - 1, "c")
    if mossy:
        for x in range(12, length - 8):
            if (x * 7) % 5 < 3:
                c.px(x, top, "M")
            if (x * 3) % 4 == 0:
                c.px(x, top + 1, "M")
            if (x * 5) % 9 == 0:
                c.px(x, top, "N")
        for x in range(length // 2, length - 10):
            if x % 3:
                c.px(x, top + 2, "M")
    return c


def litter(seed):
    """Leaf litter and damp soil on the flat ground: no outline, it is not a thing, it is floor."""
    rng = np.random.default_rng(seed)
    c = Canvas(56, 30)
    for _ in range(260):
        x, y = int(rng.integers(1, 54)), int(rng.integers(1, 28))
        d = ((x - 28) / 27) ** 2 + ((y - 15) / 14) ** 2
        if d > 1:
            continue
        ch = rng.choice(["x", "y", "z", "z", "k"])
        c.px(x, y, ch)
        if ch != "k" and rng.random() < 0.6:
            c.px(x + 1, y, ch)
    return c


def moss(seed):
    rng = np.random.default_rng(seed)
    c = Canvas(48, 26)
    for y in range(26):
        for x in range(48):
            d = ((x - 24) / 23.5) ** 2 + ((y - 13) / 12.5) ** 2
            if d + rng.random() * 0.35 < 1:
                c.px(x, y, "N" if rng.random() < 0.18 else "M")
    return c


def worn(seed):
    """Trodden ground where the animals come out into the open: packed earth, flattened grass, a ragged edge
    that lets the floor show through. No outline: it is floor, and it is the cue that this is a place to stalk."""
    rng = np.random.default_rng(seed)
    w, h = 176, 84
    c = Canvas(w, h)
    for y in range(h):
        for x in range(w):
            d = ((x - w / 2) / (w / 2 - 1)) ** 2 + ((y - h / 2) / (h / 2 - 1)) ** 2
            if d + rng.random() * 0.4 > 1:
                continue
            if d > 0.62 and rng.random() < d - 0.3:
                continue
            roll = rng.random()
            if d < 0.5 and roll < 0.14:
                ch = "q"
            elif roll < 0.22:
                ch = "E"
            elif d > 0.5 and roll < 0.28:
                ch = "g"
            else:
                ch = "e"
            c.px(x, y, ch)
    return c


def hoof():
    """A deer's cloven print, toes up: two narrow lobes, soil pushed up along the lower edge."""
    rows = [
        "..qq..qq..",
        ".qqq..qqq.",
        ".qqq..qqq.",
        ".qqq..qqq.",
        "..qq..qq..",
        "..uu..uu..",
    ]
    return rows


def boar_print():
    """Rounder and wider than a deer's, with the two dewclaw dots behind."""
    rows = [
        ".qqq...qqq.",
        "qqqqq.qqqqq",
        "qqqqq.qqqqq",
        ".qqq...qqq.",
        "..uu...uu..",
        "...q...q...",
    ]
    return rows


def rabbit_print():
    """A hop: two small fore prints, then the two long hind prints that land ahead of them."""
    rows = [
        "..q......q..",
        ".............",
        ".............",
        ".qq......qq.",
        ".qq......qq.",
        ".qq......qq.",
        ".uu......uu.",
    ]
    return rows


def print_sprite(rows):
    """Each cell of the sketch is a 2x2 block, so a print is as chunky as the rest of the sheet's pixels."""
    w, h = max(len(r) for r in rows) * 2 + 2, len(rows) * 2 + 2
    c = Canvas(w, h)
    for y, row in enumerate(rows):
        for x, ch in enumerate(row):
            if ch != ".":
                for dx in (0, 1):
                    for dy in (0, 1):
                        c.px(x * 2 + 1 + dx, y * 2 + 1 + dy, ch)
    return c


def sprites():
    """Name -> (image, anchor x, anchor y). Anchors sit at the foot, where the prop meets the ground."""
    out = {}
    for i, (spread, lift) in enumerate([(0, 2), (2, 0), (1, 4)]):
        c = fern(spread, lift)
        out[f"tf{i}"] = (c.image(), 21, 30)
    for i, (length, mossy) in enumerate([(88, True), (68, False)]):
        c = log(length, mossy)
        out[f"tl{i}"] = (c.image(), length // 2, 20)
    for i in range(2):
        out[f"tt{i}"] = (litter(40 + i).image(outline=False), 28, 0)
    for i in range(2):
        out[f"tm{i}"] = (moss(70 + i).image(outline=False), 24, 0)
    # The clearings: trodden earth, centred on its anchor, and the prints that lead across it.
    for i in range(3):
        out[f"tw{i}"] = (worn(90 + i).image(outline=False), 88, 42)
    for name, rows in (("th", hoof()), ("tb", boar_print()), ("tp", rabbit_print())):
        c = print_sprite(rows)
        out[f"{name}0"] = (c.image(outline=False), c.w // 2, c.h // 2)
    return out


def add_frames(sheet_path, json_path):
    """Appends the sprites to the bottom of the thicket's copy of the props sheet and its frame list."""
    sheet = Image.open(sheet_path).convert("RGBA")
    with open(json_path) as f:
        meta = json.load(f)
    made = sprites()
    row_h = max(img.height for img, _, _ in made.values()) + 2
    width = sheet.width
    x, y = 0, sheet.height
    placed = {}
    for name, (img, ax, ay) in made.items():
        if x + img.width > width:
            x, y = 0, y + row_h
        placed[name] = (x, y, img, ax, ay)
        x += img.width + 2
    out = Image.new("RGBA", (width, y + row_h), (0, 0, 0, 0))
    out.alpha_composite(sheet, (0, 0))
    for name, (px, py, img, ax, ay) in placed.items():
        out.alpha_composite(img, (px, py))
        frame = {"x": px, "y": py, "w": img.width, "h": img.height}
        meta["frames"][f"{name}_0"] = {
            "frame": frame,
            "rotated": False,
            "trimmed": False,
            "spriteSourceSize": {"x": 0, "y": 0, "w": img.width, "h": img.height},
            "sourceSize": {"w": img.width, "h": img.height},
        }
    meta["meta"]["size"] = {"w": out.width, "h": out.height}
    out.save(sheet_path, optimize=True)
    with open(json_path, "w") as f:
        f.write(json.dumps(meta, separators=(",", ":")))
    return {name: {"w": img.width, "h": img.height, "ax": ax, "ay": ay} for name, (img, ax, ay) in made.items()}


def value_noise(w, h, cell, rng):
    """Smooth noise that wraps, so the ground keeps tiling: a coarse random grid, blended up."""
    gw, gh = w // cell, h // cell
    grid = rng.random((gh, gw))
    ys = np.arange(h) / cell
    xs = np.arange(w) / cell
    y0 = np.floor(ys).astype(int) % gh
    x0 = np.floor(xs).astype(int) % gw
    y1, x1 = (y0 + 1) % gh, (x0 + 1) % gw
    fy = (ys - np.floor(ys))[:, None]
    fx = (xs - np.floor(xs))[None, :]
    fy = fy * fy * (3 - 2 * fy)
    fx = fx * fx * (3 - 2 * fx)
    top = grid[y0][:, x0] * (1 - fx) + grid[y0][:, x1] * fx
    bot = grid[y1][:, x0] * (1 - fx) + grid[y1][:, x1] * fx
    return top * (1 - fy) + bot * fy


def dappled(ground):
    """Canopy shade and the light that gets through it, as broad patches with ragged edges.

    Two noise fields at different scales: the big one decides where the shade lies, a finer one is added
    before the cut so the edges come out torn instead of smooth. A few shades only, picked by quantile.
    """
    rng = np.random.default_rng(1214)
    w, h = ground.size
    base = np.asarray(ground).astype(np.float32)
    big = value_noise(w, h, 160, rng)
    mid = value_noise(w, h, 64, rng)
    grain = value_noise(w, h, 8, rng)
    field = big * 0.62 + mid * 0.28 + grain * 0.10
    lo, hi = np.quantile(field, [0.26, 0.86])
    shade = field < lo
    light = field > hi
    out = base.copy()
    out[shade] *= np.array([0.72, 0.80, 0.78], dtype=np.float32)
    out[light] = out[light] * np.array([1.12, 1.12, 0.88], dtype=np.float32) + np.array([8, 10, 0], dtype=np.float32)
    # A second, deeper tone inside the shade, where two canopies overlap.
    deep = field < np.quantile(field, 0.10)
    out[deep] *= np.array([0.86, 0.9, 0.9], dtype=np.float32)
    return Image.fromarray(np.clip(out, 0, 255).astype(np.uint8), "RGB")
