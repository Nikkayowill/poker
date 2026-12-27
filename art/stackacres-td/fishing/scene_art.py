#!/usr/bin/env python3
"""What is under the water while a fish is being fought: weeds, rocks, wrecks, the net and the bubbles.

Everything is worked out in code on whole pixels from short ramps, the same way fish_art.py draws the fish, and
packed into public/stackacres-td/fishing/water.png + water.json. The water itself (its colour, the light coming
down through it) is painted by the scene, because it depends on the hour and the size of the screen
(components/arcade/stackacres/fishing-water.ts).

    python3 scene_art.py                  # write the sheet
    python3 scene_art.py --preview x.png  # and a contact sheet
"""
import json
import math
import os
import sys

import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.abspath(os.path.join(HERE, "..", "..", ".."))
OUT = os.path.join(REPO, "public", "stackacres-td", "fishing")
SWAY = 6
SPRITES = {}


def hx(v):
    return (int(v[1:3], 16), int(v[3:5], 16), int(v[5:7], 16), 255)


def rng(seed):
    return np.random.default_rng(seed)


class Pad:
    """A small canvas that only knows whole pixels."""

    def __init__(self, w, h):
        self.w, self.h = w, h
        self.a = np.zeros((h, w, 4), np.uint8)

    def put(self, x, y, c):
        x, y = int(math.floor(x)), int(math.floor(y))
        if 0 <= x < self.w and 0 <= y < self.h:
            self.a[y, x] = hx(c) if isinstance(c, str) else c

    def rect(self, x, y, w, h, c):
        for j in range(h):
            for i in range(w):
                self.put(x + i, y + j, c)

    def outline(self, c):
        s = self.a[..., 3] > 0
        r = np.zeros_like(s)
        r[1:, :] |= s[:-1, :]
        r[:-1, :] |= s[1:, :]
        r[:, 1:] |= s[:, :-1]
        r[:, :-1] |= s[:, 1:]
        self.a[r & ~s] = hx(c)
        return self


def add(name, pad):
    SPRITES[name] = pad.a if isinstance(pad, Pad) else pad


# ------------------------------------------------------------------ plants

def eelgrass(seed, w, h, blades, ramp, edge):
    r = rng(seed)
    specs = [(w / 2 + (i - (blades - 1) / 2) * (w - 14) / blades + r.uniform(-1, 1), h * r.uniform(.5, .97), r.uniform(-5, 5), r.uniform(0, 6), int(r.integers(0, 3))) for i in range(blades)]
    for f in range(SWAY):
        a = f / SWAY * 2 * math.pi
        p = Pad(w, h)
        for x0, tall, lean, ph, tone in sorted(specs, key=lambda s: -s[1]):
            for i in range(int(tall)):
                t = i / tall
                x = x0 + lean * t ** 1.5 + math.sin(a + ph + t * 3.4) * 2.6 * t ** 1.3
                wide = 3 if t < .55 else 2 if t < .9 else 1
                for k in range(wide):
                    shade = tone + (1 if k == 0 else 0) + (1 if t > .72 else 0)
                    p.put(x + k, h - 1 - i, ramp[min(len(ramp) - 1, shade)])
        add(f"grass{seed}_{f}", p.outline(edge))


def kelp(seed, w, h, ramp, edge):
    r = rng(seed)
    ph = r.uniform(0, 6)
    for f in range(SWAY):
        a = f / SWAY * 2 * math.pi
        p = Pad(w, h)

        def spine(i):
            t = i / h
            return w / 2 + math.sin(a + ph + t * 4.2) * 4.2 * t + math.sin(t * 7 + ph) * 2.0

        for i in range(4, h - 6, 7):
            side = 1 if (i // 7) % 2 else -1
            x0, y0 = spine(i), h - 1 - i
            size = 10 + 3 * math.sin(i * .9 + ph)
            for j in range(int(size)):
                t = j / size
                thick = 2.6 * math.sin(math.pi * min(1, t * .9 + .12))
                y = y0 - j * .55 + math.sin(a + t * 2.6 + i) * 1.4 * t
                for k in range(-int(thick), int(thick) + 1):
                    c = ramp[3] if k < 0 else ramp[2] if k == 0 else ramp[1]
                    p.put(x0 + side * (j + 1), y + k, c)
            p.rect(int(x0 + side), int(y0), 2, 2, ramp[4])
        for i in range(h - 3):
            p.put(spine(i), h - 1 - i, ramp[1])
            p.put(spine(i) + 1, h - 1 - i, ramp[2])
        add(f"kelp{seed}_{f}", p.outline(edge))


def lily(seed, w, h, flower):
    """A pad seen from under the water, with its stem going down. The top row sits on the surface."""
    r = rng(seed)
    ph = r.uniform(0, 6)
    pw = w - 8
    for f in range(SWAY):
        a = f / SWAY * 2 * math.pi
        p = Pad(w, h)
        for i in range(6, h):
            t = (i - 6) / (h - 6)
            x = w / 2 + math.sin(a + ph + t * 4) * 2.2 * math.sin(math.pi * min(1, t + .1)) + t * 5
            p.put(x, i, "#3f6b45")
            p.put(x + 1, i, "#2c4f3a")
        for x in range(pw):
            t = abs((x + .5) / pw * 2 - 1)
            d = int(3.2 * math.sqrt(max(0, 1 - t * t)) + .6)
            for y in range(d + 1):
                p.put(4 + x, 4 + y, ["#7fae4e", "#5a8f48", "#3f6f43", "#2e5440"][min(3, y)])
        if flower:
            for dx, dy, c in ((0, 0, "#fff0f3"), (-2, 1, "#f5b7c8"), (2, 1, "#f5b7c8"), (0, 1, "#f7d774"), (-1, 1, "#ffdbe4"), (1, 1, "#ffdbe4"), (-3, 2, "#e58fa9"), (3, 2, "#e58fa9"), (-1, 2, "#f5b7c8"), (1, 2, "#f5b7c8"), (0, 2, "#ffdbe4")):
                p.put(w / 2 + dx - 3, 1 + dy, c)
        add(f"lily{seed}_{f}", p.outline("#1c3430"))


# ------------------------------------------------------- rocks and wreckage

def rock(name, seed, w, h, ramp, moss, edge):
    r = rng(seed)
    yy, xx = np.mgrid[0:h, 0:w]
    best = np.full((h, w), -1.0)
    light = np.zeros((h, w))
    n = 3 + int(w / 14)
    for i in range(n):
        cx = w * (.18 + .64 * (i + .5) / n) + r.uniform(-2, 2)
        rx = w * r.uniform(.17, .27)
        ry = h * r.uniform(.55, .97) * (1 - .45 * abs(cx / w * 2 - 1))
        cy = h
        d = 1 - ((xx + .5 - cx) / rx) ** 2 - ((yy + .5 - cy) / ry) ** 2
        z = np.sqrt(np.clip(d, 0, None)) + i * .01
        nx, ny = (xx + .5 - cx) / rx, (yy + .5 - cy) / ry
        li = -nx * .45 - ny * .85
        take = (d > 0) & (z > best)
        best[take] = z[take]
        light[take] = li[take]
    # Facets: the light is read off a coarser grid so the face breaks into planes.
    jag = (np.sin(xx * .9 + np.floor(yy / 3) * 1.7) + np.sin(yy * 1.1 + np.floor(xx / 4) * 2.3)) * .10
    idx = np.clip(((light + jag) * .62 + .30) * len(ramp), 0, len(ramp) - 1).astype(int)
    p = Pad(w, h)
    for y in range(h):
        for x in range(w):
            if best[y, x] >= 0:
                p.put(x, y, ramp[idx[y, x]])
                if moss and light[y, x] > .62 + .16 * math.sin(x * .8 + seed):
                    p.put(x, y, moss[0 if light[y, x] > .82 else 1])
    add(name, p.outline(edge))


def log(name, w, h):
    p = Pad(w, h)
    bark = ["#8a6a46", "#6d5038", "#54402f", "#3e3028", "#30262a"]
    top = 8
    for x in range(7, w - 2):
        for y in range(top, h - 1):
            t = (y - top) / (h - 1 - top)
            c = 0 if t < .16 else 1 if t < .42 else 2 if t < .72 else 3
            if math.sin(x * .35 + y * 2.1) > .82 or (y % 4 == 1 and math.sin(x * .8 + y) > .3):
                c = min(4, c + 1)
            p.put(x, y, bark[c])
    cy, ry = (top + h - 1) / 2, (h - 1 - top) / 2
    for y in range(h):
        for x in range(0, 14):
            d = math.hypot((x - 7) / 6, (y + .5 - cy) / ry)
            if d <= 1:
                p.put(x, y, "#2a2126" if d < .42 else "#b08a5a" if d < .62 else "#8f6c47" if d < .82 else "#6d5038")
    for i in range(9):
        p.rect(int(w * .62) + i // 3, top - i, 4 - i // 4, 1, bark[1])
        p.put(int(w * .62) + i // 3, top - i, bark[0])
    for x in range(16, w - 4):
        if math.sin(x * .31) > .1:
            p.put(x, top, "#6f9a4a")
            p.put(x, top - 1, "#8fb95c")
            if math.sin(x * 1.3) > .4:
                p.put(x, top + 1, "#4f7a42")
                p.put(x, top + 2, "#4f7a42")
    add(name, p.outline("#1c1719"))


def rowboat(name, w, h):
    """An old boat on its side, half in the mud, its ribs showing where the planks have gone."""
    p = Pad(w, h)
    tones = ["#96765a", "#7a5c48", "#5f483d", "#483735"]
    for x in range(w):
        t = x / (w - 1)
        sheer = 6 + 11 * (2 * t - 1) ** 2 * (-1 if t > .5 else -.7) + 6
        keel = h + 8 - 20 * abs(2 * t - 1) ** 3
        for y in range(h):
            if y < sheer or y > keel:
                continue
            row = int((y - sheer) // 5)
            c = min(3, row // 2 + (1 if (y - sheer) % 5 > 3.4 else 0) + (1 if (y - sheer) % 5 < 1 and row else 0))
            gone = .30 < t < .60 and 1 <= row <= 3 and not (int(x) % 11 in (0, 1, 2))
            jag = .33 + .02 * math.sin(y * 1.9) < t < .57 + .025 * math.sin(y * 1.3)
            if gone and jag:
                p.put(x, y, "#211d28" if y > sheer + 7 else "#2c2731")
            else:
                p.put(x, y, tones[c])
        p.put(x, sheer, "#b9966d")
        p.put(x, sheer + 1, "#96765a")
        if math.sin(x * .4) > .45:
            p.put(x, sheer - 1, "#7fa858")
            p.put(x, sheer, "#5d8a4b")
    add(name, p.outline("#1d191f"))


def barrel(name):
    w, h = 26, 24
    p = Pad(w, h)
    tones = ["#a27a4e", "#80603f", "#614834", "#46352d"]
    for y in range(1, h):
        t = (y - 1) / (h - 2)
        half = 9 + 2.6 * math.sin(math.pi * t)
        for x in range(w):
            k = (x + .5 - w / 2) / half
            if abs(k) > 1:
                continue
            c = 0 if k < -.45 else 1 if k < .1 else 2 if k < .62 else 3
            if x % 5 == 0:
                c = min(3, c + 1)
            if y in (5, 6, 17, 18):
                p.put(x, y, ["#8a8f94", "#6a7078", "#4d525c", "#383b46"][c])
            else:
                p.put(x, y, tones[c])
    for x in range(5, w - 6):
        p.put(x, 1, "#7fa858" if x % 3 else "#5d8a4b")
    add(name, p.outline("#1d191f"))


def anchor(name):
    w, h = 36, 44
    p = Pad(w, h)
    a, b, c = "#9aa3a8", "#6f7a83", "#4c5560"

    def bar(x, y, ww, hh):
        p.rect(x, y, ww, hh, b)
        p.rect(x, y, 1, hh, a)
        p.rect(x + ww - 1, y, 1, hh, c)
    for t in range(60):
        g = t / 60 * 2 * math.pi
        p.put(18 + 4 * math.cos(g), 5 + 4 * math.sin(g), a if g > math.pi else b)
        p.put(18 + 3.2 * math.cos(g), 5 + 3.2 * math.sin(g), b)
    bar(16, 9, 5, 28)
    p.rect(9, 13, 19, 3, b)
    p.rect(9, 13, 19, 1, a)
    for i in range(120):
        g = .12 * math.pi + i / 120 * .76 * math.pi
        for rr, col in ((15, c), (14, b), (13, b), (12, a)):
            p.put(18 + rr * math.cos(g) * 1.05, 26 + rr * math.sin(g), col)
    for s in (-1, 1):
        for i in range(6):
            p.rect(18 + s * 14 - (0 if s > 0 else i) - (i if s > 0 else 0) * 0 - (0 if s > 0 else 0), 25 + i, max(1, i), 1, b)
    for x, y in ((17, 20), (18, 27), (10, 14), (24, 14), (30, 33), (8, 34)):
        p.rect(x, y, 2, 1, "#a9603a")
    add(name, p.outline("#20242c"))


def chest(name):
    p = Pad(28, 20)
    p.rect(2, 8, 24, 11, "#80603f")
    p.rect(2, 1, 24, 8, "#96765a")
    p.rect(3, 0, 22, 1, "#a27a4e")
    for x in (2, 9, 18, 25):
        p.rect(x, 1, 2 if x not in (2, 25) else 1, 18, "#6a5a3c")
    p.rect(2, 8, 24, 1, "#46352d")
    p.rect(2, 16, 24, 3, "#614834")
    p.rect(12, 7, 5, 5, "#e5b84a")
    p.rect(12, 11, 5, 1, "#a87b28")
    p.rect(14, 9, 1, 2, "#3b2a20")
    for x in range(4, 24):
        if math.sin(x * .9) > .3:
            p.put(x, 0, "#7fa858")
    add(name, p.outline("#1d191f"))


def coral(name, seed, w, h, ramp, edge):
    r = rng(seed)
    p = Pad(w, h)

    def grow(x, y, ang, size, thick):
        if size < 3:
            return
        for i in range(int(size)):
            x += math.cos(ang)
            y -= math.sin(ang)
            ang += r.uniform(-.06, .06)
            for k in range(int(thick)):
                p.put(x + k - thick / 2, y, ramp[0] if k == 0 else ramp[1] if k < thick - 1 else ramp[2])
        p.put(x - thick / 2 + 1, y - 1, ramp[3])
        for s in (-1, 1):
            grow(x, y, ang + s * r.uniform(.35, .7), size * r.uniform(.60, .80), max(2, thick - 1))
    grow(w / 2, h, math.pi / 2, h * .30, 5)
    add(name, p.outline(edge))


def seafan(name, w, h, ramp, edge):
    p = Pad(w, h)
    for y in range(h - 5):
        for x in range(w):
            dx, dy = (x + .5 - w / 2) / (w / 2), (y - (h - 6)) / (h - 6)
            d = math.hypot(dx, dy)
            if d > 1 + .05 * math.sin(math.atan2(dy, dx) * 9):
                continue
            ang = math.atan2(-dy, dx)
            rib = abs(math.sin(ang * 9)) > .86
            ring = int(d * (h - 6)) % 4 == 0
            p.put(x, y, ramp[0] if rib else ramp[1] if ring else ramp[2])
    p.rect(w // 2 - 1, h - 9, 3, 9, ramp[2])
    add(name, p.outline(edge))


def starfish(name, ramp, edge):
    p = Pad(15, 11)
    for y in range(11):
        for x in range(15):
            dx, dy = (x + .5 - 7.5), (y + .5 - 6) * 1.35
            ang = math.atan2(dy, dx) + math.pi / 2
            rr = 3.0 + 4.0 * (.5 + .5 * math.cos(ang * 5)) ** 1.6
            d = math.hypot(dx, dy)
            if d < rr:
                p.put(x, y, ramp[0] if d < rr * .35 else ramp[1] if dy < 1 else ramp[2])
    add(name, p.outline(edge))


# --------------------------------------------------------- floors and ridges

def bed(name, seed, w, h, ramp, bits):
    """A stretch of lake or sea floor that joins to itself left to right."""
    r = rng(seed)
    p = np.zeros((h, w, 4), np.uint8)
    tau = 2 * math.pi / w
    for x in range(w):
        top = 5 + 2.2 * math.sin(x * tau * 2 + seed) + 1.6 * math.sin(x * tau * 5 + 1)
        for y in range(h):
            if y < top:
                continue
            d = y - top
            ripple = math.sin(x * tau * 9 + y * 1.35 + 1.6 * math.sin(x * tau * 3)) * 1.7
            i = 0 if d < 1.2 else 1 if d + ripple < 5.5 else 2 if d + ripple < 13 else 3 if d + ripple < 23 else 4
            p[y, x] = hx(ramp[i])
    for _ in range(int(w * h / 70)):
        x, y = int(r.integers(0, w)), int(r.integers(9, h - 2))
        light, dark = bits[int(r.integers(0, len(bits)))]
        ww = int(r.integers(1, 4))
        for i in range(ww + 1):
            p[y, (x + i) % w] = hx(light)
            p[min(h - 1, y + 1), (x + i) % w] = hx(dark)
    add(name, p)


def ridge(name, seed, w, h, rough, weeds):
    """A far bank as a white shape the scene tints. Joins to itself."""
    r = rng(seed)
    p = np.zeros((h, w, 4), np.uint8)
    tau = 2 * math.pi / w
    ph = r.uniform(0, 6, 5)
    tops = []
    for x in range(w):
        t = h * .52 - h * .22 * math.sin(x * tau + ph[0]) - h * .12 * math.sin(x * tau * 3 + ph[1]) - rough * math.sin(x * tau * 8 + ph[2])
        tops.append(t)
        p[max(0, int(t)):, x] = (255, 255, 255, 255)
    for _ in range(weeds):
        x0, tall, lean, q = r.uniform(0, w), r.uniform(.25, .5) * h, r.uniform(-4, 4), r.uniform(0, 6)
        base = tops[int(x0) % w] + 2
        for i in range(int(tall)):
            t = i / tall
            x = x0 + lean * t + math.sin(t * 5 + q) * 2 * t
            for k in range(2 if t < .8 else 1):
                y = int(base - i)
                if 0 <= y < h:
                    p[y, int(x + k) % w] = (255, 255, 255, 255)
    add(name, p)


def caustic(name, w, h, seed):
    """The net of light on the floor, white, three brightnesses."""
    r = rng(seed)
    pts = [(r.uniform(0, w), r.uniform(0, h * 2)) for _ in range(16)]
    p = np.zeros((h, w, 4), np.uint8)
    for y in range(h):
        for x in range(w):
            ds = sorted(math.hypot(min(abs(x - a), w - abs(x - a)), min(abs(y * 2 - b), h * 2 - abs(y * 2 - b)) * 1.1) for a, b in pts)
            e = ds[1] - ds[0]
            if e < 2.2:
                p[y, x] = (255, 255, 255, 255 if e < .8 else 130)
    add(name, p)


# ---------------------------------------------------------------- the tackle

def tackle():
    # The net's head rope: a cork every 16px on a twisted line. Tiles along x.
    p = Pad(16, 9)
    for x in range(16):
        p.put(x, 4, "#f0dfb4" if (x // 2) % 2 else "#c9ab72")
        p.put(x, 5, "#a88650")
    for y in range(9):
        for x in range(3, 13):
            d = ((x + .5 - 8) / 5.2) ** 2 + ((y + .5 - 4.5) / 4.6) ** 2
            if d <= 1:
                c = "#f6c069" if y < 2 else "#e59a45" if y < 4 else "#c9742f" if y < 7 else "#9a4f24"
                p.put(x, y, c)
    for y in (1, 2, 3, 4, 5, 6, 7):
        p.put(7, y, "#fff2d4" if y < 5 else "#e2cfa4")
        p.put(8, y, "#e2cfa4" if y < 5 else "#bfa676")
    for x in range(5, 7):
        p.put(x, 1, "#ffe2a6")
    add("cork", p)
    # The foot rope: the same line with lead weights.
    p = Pad(16, 7)
    for x in range(16):
        p.put(x, 2, "#d9bf88" if (x // 2) % 2 else "#a88650")
        p.put(x, 3, "#7e6238")
    p.rect(5, 0, 6, 6, "#7f8a96")
    p.rect(5, 0, 6, 1, "#c3ccd4")
    p.rect(5, 1, 1, 4, "#a5b0ba")
    p.rect(10, 1, 1, 5, "#525c6b")
    p.rect(5, 5, 6, 1, "#525c6b")
    add("lead", p)
    # Mesh: a diamond that tiles both ways. White, tinted by the scene.
    p = Pad(12, 12)
    for i in range(12):
        p.put(i, i, (255, 255, 255, 255))
        p.put(11 - i, i, (255, 255, 255, 255))
    for x, y in ((5, 5), (6, 5), (5, 6), (6, 6), (0, 0), (11, 0), (0, 11), (11, 11)):
        p.put(x, y, (255, 255, 255, 255))
    add("mesh", p)
    # The pole on each end of the net: a stretch that tiles, and its brass cap.
    p = Pad(5, 8)
    for y in range(8):
        for x, c in enumerate(("#3b2420", "#c98a4b", "#a96a37", "#7c4a2b", "#3b2420")):
            p.put(x, y, c)
        if y == 5:
            p.put(2, y, "#8a5530")
    add("pole", p)
    p = Pad(9, 7)
    for y, row in enumerate(("..ooooo..", ".oyyygbo.", "oyYyygbbo", "oyyyggbbo", "oyyggbbbo", ".ogggbbo.", "..ooooo..")):
        for x, ch in enumerate(row):
            if ch != ".":
                p.put(x, y, {"o": "#4a2c18", "y": "#f2c14e", "Y": "#fff0b8", "g": "#d59a34", "b": "#a86f24"}[ch])
    add("cap", p)
    # Hook, spark, bubbles.
    p = Pad(9, 12)
    for y, row in enumerate(("...oo....", "...ow....", "...ow....", "...ow....", "...ow....", "...ow..o.", "...ow.ow.", "o..ow..wo", "wo.ow..ow", "owoo..ow.", ".owwwow..", "..oooo...")):
        for x, ch in enumerate(row):
            if ch != ".":
                p.put(x, y, "#2b313b" if ch == "o" else "#dfe7ec")
    add("hook", p)
    for n, d in enumerate((3, 5, 8, 12)):
        p = Pad(d, d)
        for y in range(d):
            for x in range(d):
                q = math.hypot(x + .5 - d / 2, y + .5 - d / 2)
                if q <= d / 2:
                    if q > d / 2 - 1.05:
                        p.put(x, y, (232, 250, 255, 235))
                    elif d > 3:
                        p.put(x, y, (170, 225, 240, 60))
        if d > 4:
            p.put(d * .3, d * .3, (255, 255, 255, 255))
            p.put(d * .3 + 1, d * .3, (255, 255, 255, 255))
        if d > 7:
            p.put(d * .3, d * .3 + 1, (255, 255, 255, 255))
        add(f"bubble{n}", p)
    p = Pad(9, 9)
    for i in range(9):
        c = "#ffffff" if 2 < i < 6 else "#fff2b0"
        p.put(4, i, c)
        p.put(i, 4, c)
    for d in (-1, 1):
        for e in (-1, 1):
            p.put(4 + d, 4 + e, "#ffe27a")
    add("spark", p)
    p = Pad(1, 1)
    p.put(0, 0, "#ffffff")
    add("dot", p)
    # A minnow for the schools that pass behind: two frames of its tail.
    for f, tail in enumerate(((0, 4), (1, 3))):
        p = Pad(11, 5)
        for x in range(3, 11):
            half = 1.9 * math.sin(math.pi * (x - 2) / 9.5) + .3
            for y in range(5):
                if abs(y - 2) <= half:
                    p.put(x, y, "#ffffff")
        for y in range(tail[0], tail[1] + 1):
            p.put(1 if y in (tail[0], tail[1]) else 2, y, "#ffffff")
        add(f"minnow_{f}", p)
    # Rarity star, lit and unlit.
    rows = ("....o....", "...oyo...", "...oyo...", "oooyyyooo", "oyyyyygyo", ".oyyyygo.", "..oyygo..", ".oygogyo.", ".ogo.ogo.", ".oo...oo.")
    for name, m in (("star", {"o": "#6b3b14", "y": "#ffd75e", "g": "#e39a2c"}), ("star_off", {"o": "#3a2c30", "y": "#6d5a52", "g": "#5a4a46"})):
        p = Pad(9, 10)
        for y, row in enumerate(rows):
            for x, ch in enumerate(row):
                if ch != ".":
                    p.put(x, y, m[ch])
        add(name, p)
    # The catch gauge: a brass-bound glass tube cut in three, so it can be any height.
    glass, brass = "#14222f", ("#5b3414", "#f6cf6b", "#d79c39", "#9b6420")
    p = Pad(20, 14)
    p.rect(1, 1, 18, 13, brass[2])
    p.rect(0, 2, 20, 12, brass[0])
    p.rect(1, 0, 18, 14, brass[0])
    p.rect(1, 1, 18, 13, brass[2])
    p.rect(2, 1, 16, 1, brass[1])
    p.rect(1, 2, 2, 12, brass[1])
    p.rect(17, 2, 2, 12, brass[3])
    p.rect(4, 5, 12, 9, brass[0])
    p.rect(5, 4, 10, 1, brass[0])
    p.rect(5, 6, 10, 8, glass)
    p.rect(6, 5, 8, 1, glass)
    add("tube_top", p)
    p = Pad(20, 16)
    p.rect(0, 0, 20, 16, brass[0])
    p.rect(1, 0, 2, 16, brass[1])
    p.rect(3, 0, 1, 16, brass[2])
    p.rect(16, 0, 1, 16, brass[2])
    p.rect(17, 0, 2, 16, brass[3])
    p.rect(4, 0, 1, 16, brass[0])
    p.rect(15, 0, 1, 16, brass[0])
    p.rect(5, 0, 10, 16, glass)
    p.rect(12, 7, 3, 1, "#3c5366")
    p.rect(13, 15, 2, 1, "#2b3f50")
    add("tube_mid", p)
    p = Pad(20, 14)
    p.rect(0, 0, 20, 12, brass[0])
    p.rect(1, 0, 18, 14, brass[0])
    p.rect(1, 0, 18, 13, brass[2])
    p.rect(2, 11, 16, 2, brass[3])
    p.rect(1, 0, 2, 12, brass[1])
    p.rect(17, 0, 2, 12, brass[3])
    p.rect(4, 0, 12, 9, brass[0])
    p.rect(5, 9, 10, 1, brass[0])
    p.rect(5, 0, 10, 8, glass)
    p.rect(6, 8, 8, 1, glass)
    add("tube_bottom", p)
    # What fills it: a white block with a lit left edge, tinted green to gold by the scene.
    p = Pad(10, 4)
    for y in range(4):
        for x in range(10):
            v = 255 if x in (2, 3) else 226 if x < 6 else 196 if x < 8 else 164
            p.put(x, y, (v, v, v, 255))
    add("fill", p)


def piling(name):
    p = Pad(18, 32)
    tones = ["#8d6a4c", "#73553f", "#594235", "#42322e"]
    for y in range(32):
        for x in range(1, 17):
            k = x / 16
            c = 0 if k < .22 else 1 if k < .5 else 2 if k < .8 else 3
            if math.sin(x * 1.9) > .7 or (math.sin(x * 2.3 + y * 2 * math.pi / 16) > .93):
                c = min(3, c + 1)
            p.put(x, y, tones[c])
        p.put(0, y, "#241c1f")
        p.put(17, y, "#241c1f")
    r = rng(4)
    for _ in range(9):
        x, y = int(r.integers(2, 14)), int(r.integers(0, 32))
        g = ["#6f9a4a", "#4f7a42"][int(r.integers(0, 2))]
        for i in range(int(r.integers(2, 6))):
            p.a[(y + i) % 32, x] = hx(g)
            p.a[(y + i) % 32, x + 1] = hx("#3c6040")
    add(name, p)


def build():
    lake = ["#25503f", "#33704a", "#4c9152", "#79b559", "#b1d36c"]
    eelgrass(1, 44, 74, 9, lake, "#143229")
    eelgrass(2, 34, 46, 7, ["#3a5a2f", "#557a36", "#7b9c43", "#a8c057", "#d2dc7c"], "#1d3322")
    eelgrass(3, 26, 30, 6, ["#6b4a2c", "#8d6532", "#b0873e", "#cfad58"], "#33241c")
    lily(1, 40, 60, True)
    lily(2, 30, 46, False)
    kelp(1, 40, 128, ["#3b3a1c", "#5a5a22", "#7d7a2c", "#a69a3c", "#d6b852"], "#22240f")
    kelp(2, 36, 84, ["#27432f", "#386039", "#558245", "#80a553", "#c1cf6d"], "#152a20")
    stone = ["#2e3543", "#434c5b", "#5d6875", "#7e8a92", "#a9b3b3"]
    green = ("#8fb95c", "#5f8d4c")
    rock("rock0", 5, 58, 30, stone, green, "#1b202b")
    rock("rock1", 9, 36, 19, stone, green, "#1b202b")
    rock("rock2", 13, 22, 11, stone, None, "#1b202b")
    warm = ["#4a3a44", "#6a5054", "#8c6c66", "#b08e7c", "#d3b79a"]
    rock("reef0", 6, 64, 36, warm, ("#d986a0", "#a85a80"), "#2a1f2b")
    rock("reef1", 10, 38, 20, warm, ("#7cc0a4", "#4b8e84"), "#2a1f2b")
    log("log", 74, 26)
    rowboat("rowboat", 104, 42)
    barrel("barrel")
    anchor("anchor")
    chest("chest")
    coral("coral0", 3, 46, 44, ["#ff9a86", "#ee6a6a", "#b8405a", "#ffd2b8"], "#5a1c3c")
    coral("coral1", 8, 38, 34, ["#f8d06a", "#e09a3e", "#a8642c", "#fff0b0"], "#55301c")
    seafan("fan", 36, 34, ["#d98ae0", "#a95cc0", "#6d3b8c"], "#3a2054")
    starfish("star_sea", ["#ffd08a", "#f58a4a", "#c85a34"], "#6b2a20")
    bed("bed_lake", 2, 192, 44, ["#d9c88c", "#b39f66", "#8b7a50", "#675c44", "#4a4539"], [("#8f8d7e", "#5c5a54"), ("#c9b98a", "#6f6448"), ("#6d7a4e", "#4d5a3f")])
    bed("bed_sea", 7, 192, 44, ["#fff0bd", "#e8cf93", "#c8a970", "#a0835c", "#75624f"], [("#fff7dc", "#b39a70"), ("#e79a86", "#a8705c"), ("#d8d2bf", "#8f8570")])
    ridge("ridge_far", 3, 256, 72, 2.0, 0)
    ridge("ridge_near", 8, 256, 60, 1.6, 26)
    caustic("caustic", 96, 36, 5)
    piling("piling")
    tackle()


def pack(width=512):
    items = sorted(SPRITES.items(), key=lambda kv: (-kv[1].shape[0], kv[0]))
    x = y = shelf = 0
    spots = {}
    for name, a in items:
        h, w = a.shape[:2]
        if x + w > width:
            x, y, shelf = 0, y + shelf + 1, 0
        spots[name] = (x, y, w, h)
        x += w + 1
        shelf = max(shelf, h)
    out = np.zeros((y + shelf, width, 4), np.uint8)
    for name, (x, y, w, h) in spots.items():
        out[y:y + h, x:x + w] = SPRITES[name]
    return out, spots


if __name__ == "__main__":
    build()
    img, spots = pack()
    os.makedirs(OUT, exist_ok=True)
    Image.fromarray(img).save(os.path.join(OUT, "water.png"), optimize=True)
    with open(os.path.join(OUT, "water.json"), "w") as f:
        json.dump({"frames": {n: {"frame": {"x": x, "y": y, "w": w, "h": h}} for n, (x, y, w, h) in sorted(spots.items())},
                   "meta": {"image": "water.png", "scale": "1", "size": {"w": img.shape[1], "h": img.shape[0]}}}, f, separators=(",", ":"))
    print("wrote water.png", img.shape[1], "x", img.shape[0], len(spots), "sprites")
    if "--preview" in sys.argv:
        page = Image.new("RGBA", (img.shape[1], img.shape[0]), (36, 104, 138, 255))
        page.alpha_composite(Image.fromarray(img))
        page.resize((page.width * 3, page.height * 3), Image.NEAREST).save(sys.argv[sys.argv.index("--preview") + 1])
