"""Small pixel-art toolkit for the StackDead map props: a canvas, shaded ramps, brick and plank fills, and an outline pass.

Everything is drawn at native size (the same scale as the StackAcres props) and scaled in the game. Light comes from the
upper left, so ramps run light on the left and top to dark on the right and bottom.
"""
from PIL import Image

OUTLINE = (38, 32, 46, 255)


def hexc(value, alpha=255):
    value = value.lstrip("#")
    return (int(value[0:2], 16), int(value[2:4], 16), int(value[4:6], 16), alpha)


# Ramps run from highlight to deep shadow.
STONE = [hexc(c) for c in ("#cfcdd8", "#b2b0bf", "#8f8d9f", "#6d6b80", "#504e62")]
WOOD = [hexc(c) for c in ("#d99a5b", "#b87a42", "#8f5a30", "#6a4224", "#4a2d19")]
BRICK = [hexc(c) for c in ("#c4624a", "#a64d3a", "#873c2f", "#6a2e27", "#4d221f")]
STEEL = [hexc(c) for c in ("#c9d3dd", "#a3b1c0", "#7d8da0", "#5d6c80", "#43505f")]
ROOF_BLUE = [hexc(c) for c in ("#7a96c2", "#5f7dae", "#486693", "#364f77", "#273a58")]
ROOF_RUST = [hexc(c) for c in ("#c98a5a", "#a96d44", "#8a5636", "#6b4129", "#4e2f1e")]
ROCK = [hexc(c) for c in ("#b9b2a2", "#9c9584", "#7e786a", "#615c52", "#48443d")]
DIRT = [hexc(c) for c in ("#c9a36b", "#b48a55", "#977141", "#78582f", "#5a4023")]
CORN = [hexc(c) for c in ("#e7d36a", "#c2b349", "#9a9136", "#6f8a2d", "#4b6a22")]
LEAF = [hexc(c) for c in ("#a8d65a", "#7fb83c", "#5c9a2e", "#41772a", "#2d5722")]
GLASS = [hexc(c) for c in ("#9fc8e8", "#6f9fcf", "#466fa3", "#2d4a78", "#1c2f52")]


def noise(x, y, seed=0):
    n = (x * 374761393 + y * 668265263 + seed * 2147483647) & 0xFFFFFFFF
    n = (n ^ (n >> 13)) * 1274126177 & 0xFFFFFFFF
    return ((n ^ (n >> 16)) & 0xFFFF) / 65535.0


class Canvas:
    def __init__(self, w, h):
        self.w, self.h = w, h
        self.img = Image.new("RGBA", (w, h), (0, 0, 0, 0))
        self.px = self.img.load()

    def set(self, x, y, colour):
        if 0 <= x < self.w and 0 <= y < self.h:
            self.px[x, y] = colour

    def get(self, x, y):
        if 0 <= x < self.w and 0 <= y < self.h:
            return self.px[x, y]
        return (0, 0, 0, 0)

    def rect(self, x0, y0, x1, y1, colour):
        for y in range(y0, y1 + 1):
            for x in range(x0, x1 + 1):
                self.set(x, y, colour)

    def line(self, x0, y0, x1, y1, colour):
        steps = max(abs(x1 - x0), abs(y1 - y0), 1)
        for i in range(steps + 1):
            self.set(round(x0 + (x1 - x0) * i / steps), round(y0 + (y1 - y0) * i / steps), colour)

    def cylinder(self, x0, x1, y0, y1, ramp, seed=0, grain=0.0):
        """A vertical column shaded across its width, light on the left."""
        w = max(1, x1 - x0)
        for x in range(x0, x1 + 1):
            t = (x - x0) / w
            if t < 0.12:
                idx = 1
            elif t < 0.34:
                idx = 0
            elif t < 0.58:
                idx = 1
            elif t < 0.82:
                idx = 2
            else:
                idx = 3
            for y in range(y0, y1 + 1):
                i = idx
                if grain and noise(x, y, seed) < grain:
                    i = min(4, i + 1)
                self.set(x, y, ramp[i])

    def bricks(self, x0, y0, x1, y1, ramp, brick_w=8, brick_h=4, seed=1, shade_cols=True):
        """A brick or block wall with mortar lines and tone variety, shaded slightly toward the right."""
        mortar = ramp[4]
        width = max(1, x1 - x0)
        for y in range(y0, y1 + 1):
            row = (y - y0) // brick_h
            off = (brick_w // 2) if row % 2 else 0
            for x in range(x0, x1 + 1):
                col = (x - x0 + off) // brick_w
                if (y - y0) % brick_h == brick_h - 1 or (x - x0 + off) % brick_w == brick_w - 1:
                    self.set(x, y, mortar)
                    continue
                base = 1 + int(noise(col, row, seed) * 2.4)
                if shade_cols:
                    base += 1 if (x - x0) / width > 0.78 else 0
                    base -= 1 if (x - x0) / width < 0.12 and base > 0 else 0
                self.set(x, y, ramp[max(0, min(4, base))])

    def planks(self, x0, y0, x1, y1, ramp, plank=5, horizontal=True, seed=2):
        """Boards with a dark seam between each and a little grain."""
        for y in range(y0, y1 + 1):
            for x in range(x0, x1 + 1):
                a = (y - y0) if horizontal else (x - x0)
                idx = a // plank
                if a % plank == plank - 1:
                    self.set(x, y, ramp[3])
                    continue
                tone = 1 + int(noise(idx, 0, seed) * 2)
                if noise(x, y, seed + 5) < 0.06:
                    tone += 1
                if a % plank == 0:
                    tone = max(0, tone - 1)
                self.set(x, y, ramp[min(4, tone)])

    def ellipse(self, cx, cy, rx, ry, colour):
        for y in range(int(cy - ry) - 1, int(cy + ry) + 2):
            for x in range(int(cx - rx) - 1, int(cx + rx) + 2):
                if ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1:
                    self.set(x, y, colour)

    def dome(self, cx, base_y, rx, ry, ramp):
        """A half dome (a silo roof) shaded as a sphere from the upper left."""
        for y in range(int(base_y - ry), int(base_y) + 1):
            for x in range(int(cx - rx), int(cx + rx) + 1):
                u = (x - cx) / rx
                v = (base_y - y) / ry
                if u * u + v * v <= 1:
                    light = -0.6 * u + 0.7 * v
                    idx = 0 if light > 0.62 else 1 if light > 0.28 else 2 if light > -0.1 else 3 if light > -0.45 else 4
                    self.set(x, y, ramp[idx])

    def outline(self, colour=OUTLINE):
        """One-pixel dark rim round the whole drawing, on the outside."""
        edge = []
        for y in range(-1, self.h + 1):
            for x in range(-1, self.w + 1):
                if self.get(x, y)[3] == 0 and any(self.get(x + dx, y + dy)[3] > 0 for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1))):
                    edge.append((x, y))
        grown = Image.new("RGBA", (self.w + 2, self.h + 2), (0, 0, 0, 0))
        grown.paste(self.img, (1, 1))
        gp = grown.load()
        for x, y in edge:
            gp[x + 1, y + 1] = colour
        self.img, self.px = grown, grown.load()
        self.w, self.h = grown.size

    def save(self, path):
        self.img.save(path)
