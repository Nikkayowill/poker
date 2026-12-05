#!/usr/bin/env python3
"""The secret room: its floor, the portal and the mystery box.

    python3 art/stackdead/secret.py     # writes secret-room.png, portal.png and mystery-box.png into public/stackstrike/art/world

The room picture is drawn at twice its size in the game (400 x 180 here, 800 x 360 on the map). The portal is a flat
swirl that the game turns, and the box has the glow of its seams drawn in.
"""
import math
import os

from PIL import Image, ImageDraw

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "..", "..", "public", "stackstrike", "art", "world")

INK = (18, 16, 28, 255)


def room():
    w, h = 400, 180
    img = Image.new("RGBA", (w, h), INK)
    d = ImageDraw.Draw(img)
    # Floor: dark plates with a lit seam round each.
    for ty in range(0, h, 20):
        for tx in range(0, w, 20):
            shade = 44 + ((tx // 20 + ty // 20) % 2) * 6
            d.rectangle([tx, ty, tx + 19, ty + 19], fill=(shade, shade - 2, shade + 12, 255))
            d.line([tx, ty, tx + 19, ty], fill=(70, 66, 96, 255))
            d.line([tx, ty, tx, ty + 19], fill=(70, 66, 96, 255))
            d.point((tx + 3, ty + 3), fill=(92, 88, 126, 255))
            d.point((tx + 16, ty + 16), fill=(30, 28, 44, 255))
    # Wall along the top with a light strip.
    d.rectangle([0, 0, w, 22], fill=(26, 24, 40, 255))
    for x in range(0, w, 40):
        d.rectangle([x + 4, 6, x + 34, 16], fill=(34, 32, 52, 255), outline=(60, 56, 88, 255))
        d.rectangle([x + 12, 10, x + 26, 12], fill=(150, 110, 255, 255))
    d.line([0, 22, w, 22], fill=(150, 110, 255, 255))
    d.line([0, 23, w, 23], fill=(70, 50, 130, 255))
    # A glow ring on the floor round each thing that matters: the way back, and the box.
    for cx, cy, r in ((50, 90, 26), (300, 108, 30)):
        for ring, col in ((r, (70, 50, 130, 255)), (r - 3, (110, 80, 200, 255)), (r - 6, (60, 44, 110, 255))):
            d.ellipse([cx - ring, cy - ring * 0.62, cx + ring, cy + ring * 0.62], outline=col)
    # A border so the floor ends cleanly.
    d.rectangle([0, 0, w - 1, h - 1], outline=INK)
    d.rectangle([1, 1, w - 2, h - 2], outline=(36, 32, 56, 255))
    return img


PORTAL_RAMP = [(40, 20, 90), (88, 52, 190), (130, 90, 255), (110, 200, 255), (210, 245, 255)]


def portal():
    n = 64
    img = Image.new("RGBA", (n, n), (0, 0, 0, 0))
    px = img.load()
    c = (n - 1) / 2
    for y in range(n):
        for x in range(n):
            dx, dy = x - c, y - c
            r = math.hypot(dx, dy)
            if r > 30:
                continue
            theta = math.atan2(dy, dx)
            swirl = math.sin(3 * theta + r * 0.34)
            level = 0.55 * (1 - r / 30) + 0.45 * (swirl * 0.5 + 0.5)
            if r < 5:
                level = 1.0
            level = max(0.0, min(0.999, level))
            col = PORTAL_RAMP[int(level * len(PORTAL_RAMP))]
            alpha = 255 if r < 27 else 150
            px[x, y] = (*col, alpha)
    return img


def box():
    w, h = 44, 34
    img = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    wood, wood_l, wood_d = (126, 78, 44, 255), (168, 112, 64, 255), (80, 48, 30, 255)
    gold = (236, 190, 70, 255)
    # Body and lid.
    d.rectangle([2, 14, 41, 31], fill=wood, outline=INK)
    d.rectangle([2, 4, 41, 14], fill=wood_l, outline=INK)
    d.line([3, 5, 40, 5], fill=(214, 156, 96, 255))
    d.line([3, 29, 40, 29], fill=wood_d)
    # The seam between lid and body glows.
    d.rectangle([3, 14, 40, 15], fill=(190, 150, 255, 255))
    # Gold straps and corners.
    for x in (8, 33):
        d.rectangle([x, 4, x + 3, 31], fill=gold, outline=INK)
    # The lock and a question mark on the lid.
    d.rectangle([19, 15, 24, 21], fill=gold, outline=INK)
    d.point((21, 18), fill=INK)
    d.point((22, 18), fill=INK)
    q = [(18, 7), (19, 6), (20, 6), (21, 6), (22, 6), (23, 7), (23, 8), (22, 9), (21, 10), (21, 11)]
    for p in q:
        d.point(p, fill=(255, 250, 220, 255))
    d.point((21, 13), fill=(255, 250, 220, 255))
    return img


def build(out=OUT):
    os.makedirs(out, exist_ok=True)
    room().save(os.path.join(out, "secret-room.png"))
    portal().save(os.path.join(out, "portal.png"))
    box().save(os.path.join(out, "mystery-box.png"))


if __name__ == "__main__":
    build()
    print("secret room art built")
