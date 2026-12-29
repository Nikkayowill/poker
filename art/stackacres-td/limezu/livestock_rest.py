"""Draw the farm animals lying down, from their own standing frames.

The LimeZu pack has no lying pose. This folds the legs of each side-on standing frame under the body: the belly keeps
its own outline right across, where the legs used to run through it, and the knees and hooves show along the grass.
Adds <breed>_rest_<dir>_<i> (lying) and <breed>_kneel_<dir>_0 (half way down) to livestock.png and livestock.json. Run
after livestock.py, or by itself on the shipped atlas, which it replaces the same frames of:

    python3 -I art/stackacres-td/limezu/livestock_rest.py <repo root>

Every frame drawn here is set so its lowest row sits on the breed's "foot" line, like the standing ones that reach it."""
import json, sys
from PIL import Image

REPO = sys.argv[1]
DEST = f"{REPO}/public/stackacres-td/common"

# breed: (row the belly ends on, fore leg columns, hind leg columns, rows of leg left showing half way down), facing right
POSES = {
    "cow": (31, (28, 34), (6, 13), 3),
    "cow_caramel": (42, (28, 34), (6, 13), 3),
    "steer": (42, (28, 34), (5, 13), 3),
    "sheep": (22, (15, 20), (7, 12), 2),
    "sheep_yellow": (22, (15, 20), (7, 12), 2),
    "pig": (22, (16, 21), (6, 12), 2),
    "hog": (23, (16, 21), (6, 12), 2),
    "hen": (13, None, None, 1),
    "hen_white": (13, None, None, 1),
}
FRAMES = 6
SHEET_W = 1024


def luma(p):
    return p[0] * 0.3 + p[1] * 0.59 + p[2] * 0.11


def outline_of(im):
    """The darkest color with real use in the frame."""
    seen = {}
    for n, p in im.getcolors(4096):
        if p[3]: seen[p] = seen.get(p, 0) + n
    return min((p for p, n in seen.items() if n >= 4), key=luma)


def bottoms(im):
    px = im.load()
    out = []
    for x in range(im.width):
        rows = [y for y in range(im.height) if px[x, y][3]]
        out.append(max(rows) if rows else None)
    return out


def leg_colors(im, cols, top, foot):
    """Light and hoof, from the leg itself."""
    px = im.load()
    inside = [px[x, y] for y in range(top, foot) for x in range(*cols) if px[x, y][3]]
    inside.sort(key=luma)
    return inside[int(len(inside) * 0.8)], inside[int(len(inside) * 0.35)]


def folded(im, breed):
    """The body with its legs tucked under it, facing right. Lowest row is the ground."""
    belly, fore, hind, _ = POSES[breed]
    px = im.load()
    ink = outline_of(im)
    foot = max(b for b in bottoms(im) if b is not None) + 1
    out = Image.new("RGBA", im.size)
    op = out.load()
    for y in range(belly):
        for x in range(im.width): op[x, y] = px[x, y]
    # Close the belly: every column still filled at the cut gets the outline under it, and the corners come in a pixel.
    filled = [x for x in range(im.width) if op[x, belly - 1][3]]
    runs, run = [], []
    for x in filled:
        if run and x != run[-1] + 1: runs.append(run); run = []
        run.append(x)
    if run: runs.append(run)
    for run in runs:
        for x in run[1:-1] if len(run) > 2 else run: op[x, belly] = ink
        op[run[0], belly - 1] = ink
        op[run[-1], belly - 1] = ink
    if fore is None:
        return out, belly + 1
    big = im.width >= 48
    for (left, right), way in ((hind, 1), (fore, 1)):
        light, hoof = leg_colors(im, (left, right), belly + 1, foot)
        # A shin laid forward along the grass: two rows on a cow, one on a sheep, inked all round, the hoof at its end.
        long = 10 if big else 6
        rows = 2 if big else 1
        x0 = left + (1 if way else 0)
        top = belly - (1 if big else 0)
        for x in range(x0, x0 + long):
            if op[x, top - 1][3]: op[x, top - 1] = ink if x > x0 else op[x, top - 1]
            for r in range(rows): op[x, top + r] = hoof if x >= x0 + long - (3 if big else 2) else light
            op[x, top + rows] = ink
        for r in range(rows):
            op[x0 - 1, top + r] = ink
            op[x0 + long, top + r] = ink
    return out, max(b for b in bottoms(out) if b is not None) + 1


def kneeling(im, breed):
    """Half way down: the same body on legs most of the way folded."""
    belly, _, _, stub = POSES[breed]
    foot = max(b for b in bottoms(im) if b is not None) + 1
    out = Image.new("RGBA", im.size)
    out.paste(im.crop((0, 0, im.width, belly)), (0, 0))
    out.paste(im.crop((0, foot - stub, im.width, foot)), (0, belly))
    return out, belly + stub


def main():
    atlas = json.load(open(f"{DEST}/livestock.json"))
    sheet = Image.open(f"{DEST}/livestock.png").convert("RGBA")
    frames = {k: v for k, v in atlas["frames"].items() if "_rest_" not in k and "_kneel_" not in k}
    base_h = max(v["frame"]["y"] + v["frame"]["h"] for v in frames.values())

    def cell(name):
        r = frames[name]["frame"]
        return sheet.crop((r["x"], r["y"], r["x"] + r["w"], r["y"] + r["h"]))

    drawn = []
    for breed in POSES:
        meta = atlas["breeds"][breed]
        for i in range(FRAMES + 1):
            im = cell(f"{breed}_idle_right_{i % FRAMES}")
            body, low = folded(im, breed) if i < FRAMES else kneeling(im, breed)
            # Down onto the foot line, so the ground is where it is for every other frame.
            set_down = Image.new("RGBA", im.size)
            set_down.paste(body, (0, meta["foot"] - low))
            name = f"rest_%s_{i}" if i < FRAMES else "kneel_%s_0"
            drawn.append((f"{breed}_{name % 'right'}", set_down))
            drawn.append((f"{breed}_{name % 'left'}", set_down.transpose(Image.FLIP_LEFT_RIGHT)))
    drawn.sort(key=lambda c: (-c[1].height, c[0]))
    x, y, shelf, placed = 0, base_h, 0, []
    for name, im in drawn:
        if x + im.width > SHEET_W: x, y, shelf = 0, y + shelf, 0
        placed.append((im, x, y))
        size = {"w": im.width, "h": im.height}
        frames[name] = {"frame": {"x": x, "y": y, **size}, "rotated": False, "trimmed": False,
                        "spriteSourceSize": {"x": 0, "y": 0, **size}, "sourceSize": size}
        x += im.width; shelf = max(shelf, im.height)
    out = Image.new("RGBA", (SHEET_W, y + shelf))
    out.paste(sheet.crop((0, 0, SHEET_W, base_h)), (0, 0))
    for im, px, py in placed: out.paste(im, (px, py))
    out.save(f"{DEST}/livestock.png", optimize=True)
    for breed in atlas["breeds"]: atlas["breeds"][breed].pop("rest", None)
    for breed in POSES: atlas["breeds"][breed]["rest"] = FRAMES
    atlas["frames"] = frames
    atlas["meta"]["size"] = {"w": out.width, "h": out.height}
    json.dump(atlas, open(f"{DEST}/livestock.json", "w"), separators=(",", ":"))
    print("livestock:", len(drawn), "frames lying down,", out.size)


main()
