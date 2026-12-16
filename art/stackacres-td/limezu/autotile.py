"""Blob-47 autotiler for LimeZu Modern Farm's Godot autotile sheet.

The sheet is 12x4 cells per terrain block (47 tiles). Rather than trust a layout table, each tile is
classified by sampling which of its 8 neighbours are terrain (vs background), then looked up by the
reduced 8-neighbour mask.
"""
import numpy as np
from PIL import Image

N, E, S, W, NE, SE, SW, NW = 1, 2, 4, 8, 16, 32, 64, 128
PROBES = {N: (8, 1), S: (8, 14), W: (1, 8), E: (14, 8), NW: (2, 2), NE: (13, 2), SW: (2, 13), SE: (13, 13)}


def reduce_mask(m):
    """drop corner bits whose two adjacent edges are not both set"""
    if not (m & N and m & E): m &= ~NE
    if not (m & S and m & E): m &= ~SE
    if not (m & S and m & W): m &= ~SW
    if not (m & N and m & W): m &= ~NW
    return m


class Block:
    def __init__(self, sheet_path, block_index, bg_override=None, by_alpha=False):
        """by_alpha: a block drawn over nothing (an overlay like tall grass): terrain is where the tile is opaque."""
        im = Image.open(sheet_path).convert("RGBA")
        self.img = im
        self.row0 = block_index * 4
        self.table = {}
        cells = []
        for r in range(4):
            for c in range(12):
                t = im.crop((c * 16, (self.row0 + r) * 16, c * 16 + 16, (self.row0 + r) * 16 + 16))
                a = np.asarray(t).astype(float)
                if (a[..., 3].mean() < 20) if by_alpha else (a[..., 3].mean() < 250):      # blank placeholder cell
                    continue
                cells.append(((c, r), a))
        # two colour clusters over all probes: background vs terrain fill
        samples = []
        for _, a in cells:
            for bit, (x, y) in PROBES.items():
                samples.append(a[y - 1:y + 2, x - 1:x + 2, :3].reshape(-1, 3).mean(0))
        samples = np.array(samples)
        c0 = samples[np.argmin(samples.sum(1))]
        c1 = samples[np.argmax(((samples - c0) ** 2).sum(1))]
        for _ in range(12):
            d0 = ((samples - c0) ** 2).sum(1); d1 = ((samples - c1) ** 2).sum(1)
            lab = d1 < d0
            if lab.all() or (~lab).all():
                break
            c0, c1 = samples[~lab].mean(0), samples[lab].mean(0)
        self.c = (c0, c1)
        # terrain fill = the cluster that holds the centre of the tile
        centres = np.array([a[6:10, 6:10, :3].reshape(-1, 3).mean(0) for _, a in cells])
        fill_is_c1 = ((centres - c1) ** 2).sum(1).mean() < ((centres - c0) ** 2).sum(1).mean()
        fill = c1 if fill_is_c1 else c0
        bg = c0 if fill_is_c1 else c1
        if bg_override is not None:
            bg = np.array(bg_override, float)
            fill = np.median(centres, axis=0)
        self.fill, self.bg = fill, bg
        if by_alpha:
            for (c, r), a in cells:
                m = 0
                for bit, (x, y) in PROBES.items():
                    if a[y - 1:y + 2, x - 1:x + 2, 3].mean() > 128: m |= bit
                self.table.setdefault(reduce_mask(m), []).append((c, r))
            self.nearest = True
            return
        for (c, r), a in cells:
            m = 0
            for bit, (x, y) in PROBES.items():
                if bg_override is not None and bit in (NE, SE, SW, NW):
                    cx = 0 if x < 8 else 12
                    cy = 0 if y < 8 else 12
                    px = a[cy:cy + 4, cx:cx + 4, :3].reshape(-1, 3)
                    nbg = (((px - bg) ** 2).sum(1) < ((px - fill) ** 2).sum(1)).sum()
                    if nbg < 3:
                        m |= bit
                    continue
                s = a[y - 1:y + 2, x - 1:x + 2, :3].reshape(-1, 3).mean(0)
                if ((s - fill) ** 2).sum() < ((s - bg) ** 2).sum():
                    m |= bit
            m = reduce_mask(m)
            # first come wins; prefer the tile with no stray decoration if duplicates appear
            self.table.setdefault(m, []).append((c, r))

    def tile(self, m, variant=0):
        m = reduce_mask(m)
        opts = self.table.get(m)
        if not opts and getattr(self, "nearest", False):
            # an overlay block lacks some corner pieces: use the one that differs in the fewest neighbours, never adding an edge
            key = min(self.table, key=lambda k: (bin((k ^ m) & m & 15).count("1") * 4 + bin(k ^ m).count("1")))
            opts = self.table[key]
        if not opts:
            return None
        c, r = opts[variant % len(opts)]
        return self.img.crop((c * 16, (self.row0 + r) * 16, c * 16 + 16, (self.row0 + r) * 16 + 16))

    def report(self):
        missing = [m for m in range(256) if reduce_mask(m) == m and m not in self.table]
        dup = {m: v for m, v in self.table.items() if len(v) > 1}
        return len(self.table), len(missing), len(dup)


def paint_padded(grid, block, out, pad=3):
    """paint a mask whose edges continue past the canvas (no shoreline at map borders)"""
    g2 = np.pad(grid, pad, mode='edge')
    big = paint(g2, block, None, None, True)
    out.alpha_composite(big.crop((pad * 16, pad * 16, pad * 16 + grid.shape[1] * 16, pad * 16 + grid.shape[0] * 16)))


def paint(grid, block, bg_tile, out=None, variants=True):
    """grid: 2D bool array (True = terrain). Returns RGBA image of tiles for terrain cells only."""
    h, w = grid.shape
    img = out or Image.new("RGBA", (w * 16, h * 16), (0, 0, 0, 0))

    def g(y, x):
        return 0 <= y < h and 0 <= x < w and grid[y, x]
    for y in range(h):
        for x in range(w):
            if not grid[y, x]:
                continue
            m = 0
            if g(y - 1, x): m |= N
            if g(y, x + 1): m |= E
            if g(y + 1, x): m |= S
            if g(y, x - 1): m |= W
            if g(y - 1, x + 1): m |= NE
            if g(y + 1, x + 1): m |= SE
            if g(y + 1, x - 1): m |= SW
            if g(y - 1, x - 1): m |= NW
            t = block.tile(m, (x * 7 + y * 13) % 3 if variants else 0)
            if t is not None:
                img.alpha_composite(t, (x * 16, y * 16))
    return img


if __name__ == "__main__":
    import sys
    sheet = sys.argv[1]
    for b in (0, 1, 2, 4, 8, 10, 12):
        bl = Block(sheet, b)
        print("block", b, "unique", bl.report()[0], "missing", bl.report()[1], "dups", bl.report()[2],
              "fill", bl.fill.round(), "bg", bl.bg.round())
