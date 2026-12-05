#!/usr/bin/env python3
"""The structures the new StackDead map needs that StackAcres never drew, pixel by pixel in art/stackdead/pix.py.

    python3 art/stackdead/map_props.py            # writes public/stackstrike/art/world/
    python3 art/stackdead/map_props.py silo       # just one

Native size matches the StackAcres props (a barn is about 205 px wide), and the game scales them the same way.
"""
import math
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from pix import (  # noqa: E402
    BRICK, CORN, GLASS, LEAF, ROCK, ROOF_BLUE, ROOF_RUST, STEEL, STONE, WOOD, Canvas, hexc, noise,
)
from world import OUT  # noqa: E402


def silo():
    c = Canvas(56, 132)
    # Stone footing, then the corrugated steel drum with a ring every ten rows.
    c.bricks(4, 120, 51, 130, STONE, 8, 4, seed=3, shade_cols=True)
    c.cylinder(8, 47, 30, 121, STEEL, seed=4, grain=0.05)
    for y in range(36, 120, 10):
        c.rect(8, y, 47, y, STEEL[4])
        c.rect(8, y + 1, 47, y + 1, STEEL[1])
    # Shade each ring's underside so the drum reads as round.
    for y in range(36, 120, 10):
        for x in range(8, 48):
            if c.get(x, y + 2)[3]:
                c.set(x, y + 2, STEEL[3])
    # The dome and its cap and vent.
    c.dome(27.5, 31, 21, 21, ROOF_BLUE)
    c.rect(25, 7, 30, 11, STEEL[2])
    c.rect(24, 6, 31, 7, STEEL[0])
    # A ladder up the front and a hatch low down.
    c.line(24, 40, 24, 118, STEEL[4])
    c.line(31, 40, 31, 118, STEEL[4])
    for y in range(42, 118, 4):
        c.line(24, y, 31, y, STEEL[3])
    c.rect(11, 104, 19, 118, STEEL[4])
    c.rect(12, 105, 18, 117, STEEL[3])
    c.rect(12, 105, 14, 117, STEEL[2])
    c.outline()
    return c


def windmill():
    c = Canvas(124, 156)
    cx = 62
    # Tapered stone tower, bricks masked to the trapezoid.
    top_y, base_y = 52, 146
    tower = Canvas(124, 156)
    tower.bricks(36, top_y, 88, base_y, STONE, 7, 4, seed=7)
    for y in range(top_y, base_y + 1):
        t = (y - top_y) / (base_y - top_y)
        half = 15 + 9 * t
        for x in range(124):
            if abs(x - cx) <= half:
                # Rounder shading: darker toward the right edge of the tapered width.
                u = (x - (cx - half)) / (2 * half)
                col = tower.get(x, y)
                if col[3]:
                    if u > 0.8:
                        col = STONE[min(4, STONE.index(col) + 1)] if col in STONE else col
                    c.set(x, y, col)
    # Stone footing ring.
    c.bricks(cx - 29, 146, cx + 29, 152, STONE, 8, 3, seed=9)
    # Wooden cap, a shaded cone.
    for y in range(26, 54):
        t = (y - 26) / 27
        half = 4 + 19 * t
        for x in range(int(cx - half), int(cx + half) + 1):
            u = (x - (cx - half)) / max(1, 2 * half)
            idx = 1 if u < 0.2 else 0 if u < 0.42 else 1 if u < 0.62 else 2 if u < 0.84 else 3
            c.set(x, y, WOOD[idx])
    c.rect(cx - 2, 20, cx + 2, 26, WOOD[3])
    for y in range(32, 54, 5):
        for x in range(cx - 22, cx + 23):
            if c.get(x, y) in WOOD:
                c.set(x, y, WOOD[3])
    # Door and window.
    c.rect(cx - 7, 128, cx + 6, 146, WOOD[4])
    c.rect(cx - 6, 124, cx + 5, 128, WOOD[4])
    c.rect(cx - 5, 129, cx + 4, 146, WOOD[2])
    c.line(cx, 129, cx, 146, WOOD[4])
    c.rect(cx - 4, 88, cx + 3, 98, STONE[4])
    c.rect(cx - 3, 89, cx + 2, 97, GLASS[2])
    c.line(cx - 3, 93, cx + 2, 93, STONE[4])
    # Four sails on a hub.
    hub = (cx, 66)
    for ang in (45, 135, 225, 315):
        a = math.radians(ang)
        dx, dy = math.cos(a), math.sin(a)
        px, py = -dy, dx
        for step in range(14, 108):
            r = step / 2
            for wi in range(-9, 10):
                w = wi / 2
                x = round(hub[0] + dx * r + px * w)
                y = round(hub[1] + dy * r + py * w)
                edge = abs(w) >= 4
                slat = int(r) % 6 == 0
                if edge or slat:
                    colour = WOOD[3]
                else:
                    colour = hexc("#e9dcc0") if w < 0 else hexc("#cfbf9f")
                c.set(x, y, colour)
    c.ellipse(hub[0], hub[1], 5, 5, WOOD[4])
    c.ellipse(hub[0], hub[1], 3, 3, WOOD[1])
    c.outline()
    return c


def guard_tower():
    c = Canvas(66, 124)
    # Back legs, front legs, bracing.
    c.rect(18, 50, 21, 110, WOOD[3])
    c.rect(45, 50, 48, 110, WOOD[3])
    c.rect(8, 50, 12, 116, WOOD[2])
    c.rect(8, 50, 9, 116, WOOD[1])
    c.rect(53, 50, 57, 116, WOOD[2])
    c.rect(56, 50, 57, 116, WOOD[3])
    c.line(12, 60, 53, 100, WOOD[3])
    c.line(13, 60, 54, 100, WOOD[3])
    c.line(53, 60, 12, 100, WOOD[3])
    c.line(52, 60, 11, 100, WOOD[3])
    for y in (82, 112):
        c.rect(8, y, 57, y + 2, WOOD[2])
    # Platform and railing.
    c.planks(4, 44, 61, 51, WOOD, 4, horizontal=True, seed=11)
    for x in range(5, 62, 8):
        c.rect(x, 34, x + 1, 44, WOOD[3])
    c.rect(4, 33, 61, 35, WOOD[2])
    c.rect(4, 33, 61, 33, WOOD[1])
    # The cabin, a corrugated roof and a searchlight.
    c.planks(14, 16, 51, 34, WOOD, 6, horizontal=False, seed=12)
    c.rect(20, 22, 44, 27, STEEL[4])
    c.rect(21, 23, 43, 26, GLASS[3])
    c.line(21, 23, 43, 23, GLASS[1])
    c.rect(24, 28, 40, 28, WOOD[4])
    for y in range(8, 17):
        inset = (16 - y) // 2
        for x in range(8 + max(0, inset), 58 - max(0, inset)):
            idx = 1 if (x // 2) % 2 == 0 else 2
            if y < 10:
                idx += 1
            c.set(x, y, ROOF_RUST[min(4, idx)])
    c.rect(56, 18, 62, 25, STEEL[3])
    c.rect(56, 18, 58, 25, STEEL[1])
    c.rect(61, 19, 62, 24, hexc("#fff3b0"))
    # A ladder at the front.
    c.line(30, 52, 30, 118, WOOD[4])
    c.line(35, 52, 35, 118, WOOD[4])
    for y in range(54, 118, 5):
        c.line(30, y, 35, y, WOOD[3])
    c.outline()
    return c


def smokestack():
    c = Canvas(44, 150)
    cx = 21
    top_y, base_y = 14, 128
    shape = Canvas(44, 150)
    shape.bricks(4, top_y, 40, base_y + 2, BRICK, 6, 3, seed=21)
    for y in range(top_y, base_y + 1):
        t = (y - top_y) / (base_y - top_y)
        half = 7 + 6 * t
        for x in range(44):
            if abs(x - cx) <= half:
                u = (x - (cx - half)) / (2 * half)
                col = shape.get(x, y)
                if col[3]:
                    if u > 0.78 and col in BRICK:
                        col = BRICK[min(4, BRICK.index(col) + 1)]
                    if u < 0.16 and col in BRICK:
                        col = BRICK[max(0, BRICK.index(col) - 1)]
                    c.set(x, y, col)
    # Painted bands near the top, iron rings below.
    for y, ramp_i in ((16, 0), (17, 0), (18, 0), (19, 0), (24, 4), (25, 4), (26, 4), (27, 4), (32, 0), (33, 0), (34, 0)):
        for x in range(44):
            if c.get(x, y)[3]:
                c.set(x, y, STONE[0] if ramp_i == 0 else hexc("#2f2a34"))
    for y in (58, 94):
        for x in range(44):
            if c.get(x, y)[3]:
                c.set(x, y, STEEL[4])
                if c.get(x, y - 1)[3]:
                    c.set(x, y - 1, STEEL[1])
    # The rim and a dark mouth.
    c.rect(cx - 9, 12, cx + 9, 14, BRICK[3])
    c.rect(cx - 8, 12, cx + 8, 12, BRICK[1])
    c.rect(cx - 6, 13, cx + 6, 13, hexc("#241f26"))
    # Footing block.
    c.bricks(6, 128, 36, 146, BRICK, 7, 4, seed=23)
    c.rect(6, 128, 36, 129, BRICK[4])
    c.outline()
    return c


def plant_factory():
    """The Calloway plant: a brick works with a sawtooth steel roof, two stacks and a big steel door."""
    c = Canvas(222, 152)
    c.bricks(6, 58, 215, 142, BRICK, 8, 4, seed=31)
    # Sawtooth roof: glass on the tall face, ribbed steel on the slope.
    for i in range(4):
        x0 = 6 + i * 52
        for x in range(52):
            top = 32 + int(26 * x / 52)
            for y in range(top, 59):
                rib = (x // 3) % 2
                depth = (y - top) // 6
                c.set(x0 + x, y, STEEL[min(4, 1 + rib + (1 if depth > 3 else 0))])
        c.rect(x0, 32, x0 + 4, 58, GLASS[2])
        c.rect(x0, 32, x0 + 1, 58, GLASS[0])
        c.rect(x0, 31, x0 + 5, 31, STEEL[4])
    c.rect(6, 56, 215, 58, STEEL[4])
    # Two stacks of iron pipe behind the roof.
    for x0, w, top in ((170, 10, 6), (192, 8, 16)):
        c.cylinder(x0, x0 + w, top, 58, STEEL, seed=33)
        for y in range(top + 8, 58, 14):
            c.rect(x0, y, x0 + w, y, STEEL[4])
        c.rect(x0 - 1, top - 1, x0 + w + 1, top + 1, STEEL[3])
    # A row of tall windows, three each side of the door.
    for x0 in (20, 54, 154, 188):
        c.rect(x0 - 1, 76, x0 + 15, 100, STONE[3])
        c.rect(x0, 77, x0 + 14, 99, GLASS[3])
        c.rect(x0, 77, x0 + 14, 80, GLASS[1])
        c.line(x0 + 7, 77, x0 + 7, 99, STONE[4])
        c.line(x0, 88, x0 + 14, 88, STONE[4])
        c.rect(x0 - 2, 100, x0 + 16, 102, STONE[1])
    # The big steel door under a hazard band.
    c.rect(86, 80, 136, 90, hexc("#e9c53a"))
    for x in range(86, 137):
        for y in range(80, 91):
            if ((x + y) // 5) % 2:
                c.set(x, y, hexc("#2b2630"))
    c.rect(86, 80, 136, 80, STEEL[4])
    c.rect(86, 91, 136, 142, STEEL[4])
    c.planks(88, 92, 134, 142, STEEL, 12, horizontal=False, seed=34)
    c.line(111, 92, 111, 142, STEEL[4])
    c.rect(107, 112, 109, 120, STEEL[4])
    c.rect(113, 112, 115, 120, STEEL[4])
    # A pipe run along the foot of the wall with a valve wheel.
    c.rect(6, 124, 82, 129, STEEL[3])
    c.rect(6, 124, 82, 125, STEEL[0])
    for x in range(14, 82, 22):
        c.rect(x, 122, x + 2, 131, STEEL[4])
    c.ellipse(42, 118, 5, 5, hexc("#b8332b"))
    c.ellipse(42, 118, 2, 2, hexc("#7a2420"))
    c.line(42, 123, 42, 124, STEEL[4])
    c.rect(138, 124, 213, 129, STEEL[3])
    c.rect(138, 124, 213, 125, STEEL[0])
    # Concrete apron.
    c.rect(6, 142, 215, 150, STONE[2])
    c.rect(6, 142, 215, 143, STONE[0])
    for x in range(6, 216, 24):
        c.rect(x, 144, x, 150, STONE[3])
    c.outline()
    return c


def mine_adit():
    """A cave mouth in a rock face, timbered, with rails running out of it."""
    c = Canvas(142, 104)
    cx = 70
    for y in range(6, 96):
        t = (y - 6) / 89
        half = 18 + 50 * math.sin(min(1.0, t * 1.15) * math.pi / 2) ** 0.8
        for x in range(int(cx - half), int(cx + half) + 1):
            u = (x - (cx - half)) / max(1, 2 * half)
            light = 0.55 - 0.5 * u - 0.35 * t + (noise(x // 2, y // 2, 41) - 0.5) * 0.5
            idx = 0 if light > 0.45 else 1 if light > 0.18 else 2 if light > -0.1 else 3 if light > -0.35 else 4
            if (y // 9) % 2 == 0 and noise(x, y, 43) < 0.12:
                idx = min(4, idx + 1)
            c.set(x, y, ROCK[idx])
    # The dark mouth with a ragged top.
    for y in range(44, 96):
        half = 21 if y > 56 else 21 - (56 - y) * 1.4
        for x in range(int(cx - half), int(cx + half) + 1):
            depth = 1 - (y - 44) / 52
            c.set(x, y, hexc("#14101a") if depth > 0.2 else hexc("#241d2b"))
    # Timber posts and lintel.
    c.planks(46, 56, 51, 96, WOOD, 6, horizontal=False, seed=45)
    c.planks(89, 56, 94, 96, WOOD, 6, horizontal=False, seed=46)
    c.planks(42, 46, 98, 56, WOOD, 5, horizontal=True, seed=47)
    c.rect(42, 46, 98, 46, WOOD[0])
    for x in (56, 84):
        c.line(x - 6, 56, x, 62, WOOD[3])
    # A lantern on the lintel.
    c.rect(68, 56, 72, 62, hexc("#ffd36a"))
    c.rect(67, 55, 73, 55, WOOD[4])
    c.rect(67, 63, 73, 63, WOOD[4])
    # Rails and ties running out of the dark.
    for x0, x1 in ((58, 52), (82, 88)):
        c.line(x0, 82, x1, 103, STEEL[2])
        c.line(x0 + 1, 82, x1 + 1, 103, STEEL[3])
    for y in range(86, 103, 5):
        spread = 7 + (y - 82) * 0.3
        c.rect(int(70 - spread - 6), y, int(70 + spread + 6), y + 1, WOOD[3])
    c.outline()
    return c


def _boulder(c, cx, cy, rx, ry, seed):
    """One rounded rock, lit from the top left, with a few cracks."""
    for y in range(int(cy - ry), int(cy + ry) + 1):
        for x in range(int(cx - rx), int(cx + rx) + 1):
            u, v = (x - cx) / rx, (y - cy) / ry
            if u * u + v * v > 1 + (noise(x, y, seed) - 0.5) * 0.25:
                continue
            light = 0.32 - 0.5 * u - 0.6 * v + (noise(x // 3, y // 3, seed + 1) - 0.5) * 0.3
            idx = 0 if light > 0.62 else 1 if light > 0.38 else 2 if light > 0.1 else 3 if light > -0.2 else 4
            c.set(x, y, ROCK[idx])
    c.line(int(cx - rx * 0.3), int(cy - ry * 0.2), int(cx + rx * 0.1), int(cy + ry * 0.35), ROCK[4])


def rockfall():
    """The quarry cut choked with fallen rock: a heap of boulders the width and height of the gap, with a snapped beam jammed through it."""
    c = Canvas(190, 176)
    seed = 11
    for row, base in enumerate(range(168, 20, -27)):
        count = 5 if row % 2 == 0 else 4
        for k in range(count):
            x = 18 + k * 38 + (0 if row % 2 == 0 else 19) + int((noise(row, k, 3) - 0.5) * 8)
            rx = 22 + int(noise(row, k, 4) * 6)
            ry = 19 + int(noise(row, k, 5) * 6)
            _boulder(c, x, base - ry * 0.55, rx, ry, seed)
            seed += 3
    # A snapped beam jammed across the heap, and loose rubble at its foot.
    c.planks(10, 96, 176, 108, WOOD, 4, horizontal=True, seed=71)
    c.line(10, 96, 176, 96, WOOD[0])
    for i in range(40):
        x, y = int(noise(i, 1, 5) * 180) + 4, 160 + int(noise(i, 2, 6) * 14)
        c.set(x, y, ROCK[int(noise(i, 3, 7) * 3)])
    c.outline()
    return c


def culvert():
    """A stone wall with an arched drain in it, where the creek goes into the hill and comes out of it."""
    c = Canvas(210, 74)
    c.bricks(0, 12, 209, 73, STONE, brick_w=14, brick_h=7, seed=31)
    # A lit cap along the top.
    c.rect(0, 6, 209, 12, STONE[1])
    c.rect(0, 5, 209, 5, STONE[0])
    c.rect(0, 12, 209, 12, STONE[3])
    # The arch: dark inside, with a ring of stones round it.
    cx, base = 105, 73
    for y in range(24, base + 1):
        half = 44 if y > 46 else math.sqrt(max(0.0, 44 ** 2 - (46 - y) ** 2 * 1.9))
        for x in range(int(cx - half), int(cx + half) + 1):
            depth = (y - 24) / 50
            c.set(x, y, hexc("#101a24") if depth > 0.25 else hexc("#1c2c3a"))
    for y in range(22, 47):
        half = 52 if y > 46 else math.sqrt(max(0.0, 52 ** 2 - (46 - y) ** 2 * 1.9))
        inner = 44 if y > 46 else math.sqrt(max(0.0, 44 ** 2 - (46 - y) ** 2 * 1.9))
        for x in range(int(cx - half), int(cx + half) + 1):
            if abs(x - cx) > inner:
                c.set(x, y, STONE[1] if (x + y) % 9 else STONE[3])
    # Moss and wet at the foot.
    for x in range(0, 210):
        if noise(x, 3, 9) < 0.45:
            c.set(x, 72, LEAF[3] if hasattr(LEAF, "__getitem__") else STONE[4])
    c.outline()
    return c


def plank_walk(length, width, with_posts=True, rails=True, seed=51):
    """A plank walkway seen from above: boards across the way, with a rail and posts down each side."""
    c = Canvas(length, width)
    margin = 8 if rails else 2
    c.planks(0, margin, length - 1, width - 1 - margin, WOOD, 6, horizontal=False, seed=seed)
    # Shadow under the planks so it sits over the water.
    for x in range(length):
        c.set(x, width - margin, (20, 28, 40, 90))
    if rails:
        for y0 in (0, width - 8):
            c.rect(0, y0 + 2, length - 1, y0 + 5, WOOD[2])
            c.rect(0, y0 + 2, length - 1, y0 + 2, WOOD[0])
            c.rect(0, y0 + 5, length - 1, y0 + 5, WOOD[4])
            if with_posts:
                for x in range(2, length, 22):
                    c.rect(x, y0, x + 4, y0 + 7, WOOD[3])
                    c.rect(x, y0, x + 1, y0 + 7, WOOD[1])
    c.outline()
    return c


def bridge():
    return plank_walk(108, 76, seed=52)


def bridge_broken():
    """The bridge before it is mended: the planks gone from the middle, the rails snapped, and a couple of boards hanging on."""
    c = bridge()
    w, h = c.img.size
    px = c.img.load()
    for x in range(w):
        for y in range(h):
            gone = 24 <= x <= 85 and 7 <= y <= h - 9 and not (48 <= x <= 53 and y > h // 2) and not (72 <= x <= 77 and y < h // 2 - 8)
            rail = 34 <= x <= 76 and (y < 8 or y >= h - 8)
            if gone or rail:
                px[x, y] = (0, 0, 0, 0)
    return c


def corn():
    """Three stalks of corn, tall and leafy, close together so a field of them reads as a crop."""
    c = Canvas(48, 66)
    for cx, base, top in ((10, 62, 12), (24, 64, 6), (38, 62, 14)):
        for dx in (0, 1):
            c.line(cx + dx, base, cx + dx, top, LEAF[3] if dx == 0 else LEAF[2])
        for y in range(top + 8, base - 8, 8):
            side = 1 if ((y - top) // 8) % 2 else -1
            for k in range(1, 15):
                lx = cx + side * k
                ly = y - int(k * 0.45) + int(k * k * 0.04)
                c.set(lx, ly, LEAF[0] if k < 5 else LEAF[1])
                c.set(lx, ly + 1, LEAF[1] if k < 8 else LEAF[2])
                c.set(lx, ly + 2, LEAF[3])
        c.ellipse(cx + 2, base - 24, 3.5, 7, LEAF[2])
        c.ellipse(cx + 2, base - 28, 2, 3, CORN[0])
        c.rect(cx - 2, top - 6, cx + 3, top, CORN[1])
        c.rect(cx - 1, top - 8, cx + 2, top - 6, CORN[0])
        c.line(cx, top - 10, cx, top - 8, CORN[2])
    c.outline()
    return c


def cellar_hatch():
    """A root cellar's slanted double doors set in a stone frame."""
    c = Canvas(76, 56)
    c.bricks(2, 26, 73, 52, STONE, 8, 4, seed=61)
    c.bricks(2, 48, 73, 54, STONE, 8, 3, seed=62)
    c.planks(8, 10, 37, 30, WOOD, 5, horizontal=False, seed=63)
    c.planks(39, 10, 68, 30, WOOD, 5, horizontal=False, seed=64)
    for x0, x1 in ((8, 37), (39, 68)):
        c.rect(x0, 10, x1, 11, WOOD[3])
        c.rect(x0, 28, x1, 29, WOOD[3])
        c.rect(x0, 16, x1, 17, STEEL[4])
        c.rect(x0, 23, x1, 24, STEEL[4])
    c.rect(35, 15, 36, 22, STEEL[4])
    c.rect(40, 15, 41, 22, STEEL[4])
    c.ellipse(34, 26, 2, 2, STEEL[2])
    c.ellipse(42, 26, 2, 2, STEEL[2])
    c.rect(5, 8, 71, 9, STONE[1])
    c.rect(5, 30, 71, 31, STONE[3])
    # Steps down in front.
    c.rect(24, 40, 52, 42, STONE[1])
    c.rect(20, 44, 56, 46, STONE[2])
    c.outline()
    return c


def plant_gate():
    """The plant's gate: two stone piers and a pair of steel bar gates with a hazard band."""
    c = Canvas(130, 78)
    c.bricks(2, 8, 20, 74, STONE, 6, 4, seed=71)
    c.bricks(108, 8, 126, 74, STONE, 6, 4, seed=72)
    c.rect(0, 4, 22, 9, STONE[1])
    c.rect(106, 4, 128, 9, STONE[1])
    for x0, x1 in ((24, 63), (66, 105)):
        c.rect(x0, 18, x1, 22, STEEL[3])
        c.rect(x0, 62, x1, 66, STEEL[3])
        for x in range(x0 + 2, x1, 6):
            c.rect(x, 18, x + 1, 66, STEEL[2])
            c.rect(x, 18, x, 66, STEEL[1])
    c.rect(24, 8, 105, 15, hexc("#e9c53a"))
    for x in range(24, 106):
        for y in range(8, 16):
            if ((x + y) // 5) % 2:
                c.set(x, y, hexc("#2b2630"))
    c.rect(62, 18, 67, 66, STEEL[4])
    c.rect(24, 68, 105, 74, STONE[2])
    c.outline()
    return c


def fence_rail():
    """A heavy fence section seen from above and a little in front: tall posts, two rails and a worn top."""
    c = Canvas(44, 26)
    for y0, y1 in ((8, 12), (17, 21)):
        c.rect(2, y0, 41, y1, WOOD[2])
        c.rect(2, y0, 41, y0, WOOD[0])
        c.rect(2, y1, 41, y1, WOOD[4])
        for x in range(2, 42):
            if noise(x, y0, 9) < 0.08:
                c.set(x, y0 + 2, WOOD[3])
    for x0 in (0, 38):
        c.rect(x0, 2, x0 + 5, 25, WOOD[3])
        c.rect(x0, 2, x0 + 1, 25, WOOD[1])
        c.rect(x0, 2, x0 + 5, 3, WOOD[0])
    c.outline()
    return c


def window_barricade():
    """A zombie window in the fence: two posts, a dark opening and boards nailed across, one hanging loose."""
    c = Canvas(52, 30)
    c.rect(6, 6, 45, 25, hexc("#1d1822"))
    for x in range(8, 44, 5):
        c.rect(x, 22, x + 1, 25, hexc("#2c2530"))
    for x0 in (0, 46):
        c.rect(x0, 0, x0 + 5, 29, WOOD[3])
        c.rect(x0, 0, x0 + 1, 29, WOOD[1])
        c.rect(x0, 0, x0 + 5, 1, WOOD[0])
    for y0, tilt, x_end in ((8, 0, 44), (14, 1, 40), (20, -1, 33)):
        for x in range(6, x_end):
            yy = y0 + (tilt * (x - 6)) // 14
            c.rect(x, yy, x, yy + 3, WOOD[2])
            c.set(x, yy, WOOD[0])
            c.set(x, yy + 3, WOOD[4])
    c.set(8, 11, STEEL[1])
    c.set(8, 17, STEEL[1])
    c.outline()
    return c


PIECES = {
    "fence-rail": fence_rail,
    "window-barricade": window_barricade,
    "silo": silo,
    "windmill": windmill,
    "guard-tower": guard_tower,
    "smokestack": smokestack,
    "plant-factory": plant_factory,
    "mine-adit": mine_adit,
    "bridge": bridge,
    "bridge-broken": bridge_broken,
    "corn": corn,
    "cellar-hatch": cellar_hatch,
    "plant-gate": plant_gate,
    "rockfall": rockfall,
    "culvert": culvert,
}


def build(only=None):
    os.makedirs(OUT, exist_ok=True)
    for name, make in PIECES.items():
        if only and name not in only:
            continue
        canvas = make()
        canvas.save(os.path.join(OUT, f"{name}.png"))
        print(name, canvas.img.size)


if __name__ == "__main__":
    build(sys.argv[1:] or None)
