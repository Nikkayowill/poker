#!/usr/bin/env python3
"""Every fish in StackAcres, drawn from one set of shapes at every size the game needs.

A fish here is a body outline (top and bottom edges as smooth curves), a colour ramp that runs back to belly,
a pattern, and fins. The same description is drawn:

  * big and swimming, for the fight and the catch card  (public/stackacres-td/fishing/fish.png + fish.json)
  * big and still, one file each, for the Fish Log      (public/stackacres-td/fishing/portraits/<id>.png)
  * one 32px cell each, for the farmer's hands, a marlin twice a bluegill  (public/stackacres-td/common/fish.png)
  * 16, 24 and 32px, for the bag and the shops           (public/stackacres-td/icons/fish-<id>-<size>.png)

Shapes are worked out at 4x and cut to whole pixels, and every colour comes off the fish's own short ramp, so
nothing is blurred or blended. The outline is the fish's own darkest tone, which is how the characters are drawn.

The order of FISH is the order of FISH_SPECIES in lib/stackacres/fishing.ts (lib/stackacres-td/fish-catch.test.ts
checks it).

    python3 fish_art.py                  # write every file
    python3 fish_art.py --preview x.png  # and a contact sheet
"""
import json
import math
import os
import sys

import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.abspath(os.path.join(HERE, "..", "..", ".."))
PUBLIC = os.path.join(REPO, "public", "stackacres-td")
SS = 4
FRAMES = 6
# The cell the farmer holds a fish in (FISH_CELL in lib/stackacres-td/fish-catch.ts).
HAND = 32


def hx(v):
    return tuple(int(v[i:i + 2], 16) for i in (1, 3, 5))


def curve(points):
    """A smooth monotone-ish curve through (u, value) points."""
    xs = np.array([p[0] for p in points], float)
    ys = np.array([p[1] for p in points], float)
    h = np.diff(xs)
    d = np.diff(ys) / h
    m = np.zeros_like(xs)
    m[1:-1] = np.where(d[:-1] * d[1:] <= 0, 0, 2 * d[:-1] * d[1:] / (d[:-1] + d[1:] + 1e-12))
    m[0], m[-1] = d[0], d[-1]

    def f(x):
        x = np.clip(x, xs[0], xs[-1])
        i = np.clip(np.searchsorted(xs, x, side="right") - 1, 0, len(h) - 1)
        t = (x - xs[i]) / h[i]
        return ((2 * t ** 3 - 3 * t ** 2 + 1) * ys[i] + (t ** 3 - 2 * t ** 2 + t) * h[i] * m[i]
                + (-2 * t ** 3 + 3 * t ** 2) * ys[i + 1] + (t ** 3 - t ** 2) * h[i] * m[i + 1])
    return f


def inside(poly, x, y):
    """Point in polygon, on whole arrays."""
    out = np.zeros(x.shape, bool)
    n = len(poly)
    for i in range(n):
        x0, y0 = poly[i]
        x1, y1 = poly[(i + 1) % n]
        cross = (y0 > y) != (y1 > y)
        with np.errstate(divide="ignore", invalid="ignore"):
            out ^= cross & (x < (x1 - x0) * (y - y0) / (y1 - y0 + 1e-12) + x0)
    return out


def noise(x, y, seed=0):
    """Repeatable per-cell noise, 0..1."""
    n = np.sin(np.floor(x) * 127.1 + np.floor(y) * 311.7 + seed * 74.7) * 43758.5453
    return n - np.floor(n)


# ---------------------------------------------------------------- the fish
#
# u runs 0 at the root of the tail to 1 at the snout; heights are in body lengths, up is positive.
# `ramp` runs from the back to the belly; `cuts` is where each colour starts, as a share of the way down.
# A fin is (kind, polygon): polygon points are (u, height). "back" fins sit behind the body, "side" in front.

FISH = []


def fish(id, length, **spec):
    FISH.append(dict(id=id, length=length, **spec))


fish(
    "bluegill", 42,
    top=[(0, .06), (.15, .10), (.4, .255), (.62, .27), (.82, .19), (.95, .07), (1, .015)],
    bottom=[(0, -.05), (.15, -.09), (.4, -.235), (.62, -.26), (.82, -.18), (.95, -.06), (1, -.01)],
    ramp=["#254a63", "#33698a", "#4b90ae", "#7dbccb", "#f2b64a", "#e0842c"], cuts=[0, .14, .30, .50, .66, .86],
    outline="#15242f", bars=("#2b5672", 6, .1, .62, .25, .8), eye=(.86, .055, 1.0), gill=.72, spot=(.70, .02, .042, "#101820"),
    fin="#3b7894", ray="#275268", tail=("fan", .20, .19), scales=.55,
    fins=[("back", [(.24, .12), (.30, .30), (.44, .37), (.60, .355), (.70, .25)]), ("back", [(.20, -.10), (.24, -.30), (.38, -.33), (.46, -.22)]),
          ("side", [(.66, -.03), (.50, .02), (.46, -.07), (.56, -.10)]), ("back", [(.60, -.22), (.52, -.36), (.66, -.25)])],
)
fish(
    "perch", 48,
    top=[(0, .045), (.2, .085), (.45, .185), (.62, .20), (.82, .12), (.95, .045), (1, .01)],
    bottom=[(0, -.04), (.2, -.07), (.45, -.135), (.62, -.145), (.82, -.105), (.95, -.045), (1, -.01)],
    ramp=["#4a5a22", "#7a8a2e", "#b9ab3a", "#e6cf5a", "#f6eaa0", "#d9c98a"], cuts=[0, .14, .30, .52, .74, .90],
    outline="#272a12", bars=("#4b5722", 6, .08, .74, .0, .74), eye=(.87, .035, 1.0), gill=.74,
    fin="#e4722d", ray="#ad4a1d", tail=("fork", .19, .17), scales=.4,
    fins=[("back:#6f7a33", [(.42, .17), (.48, .33), (.60, .335), (.72, .17)]), ("back:#6f7a33", [(.18, .09), (.24, .23), (.36, .24), (.40, .16)]),
          ("back", [(.18, -.07), (.20, -.21), (.32, -.12)]), ("side", [(.68, -.035), (.54, -.02), (.53, -.10)]), ("back", [(.62, -.13), (.54, -.27), (.68, -.14)])],
)
fish(
    "trout", 60,
    top=[(0, .042), (.2, .075), (.5, .135), (.72, .13), (.88, .085), (.97, .035), (1, .008)],
    bottom=[(0, -.04), (.2, -.068), (.5, -.122), (.72, -.12), (.88, -.078), (.97, -.035), (1, -.008)],
    ramp=["#3d5328", "#5f7a35", "#8fa352", "#e07c86", "#e9e6da", "#bfc3b8"], cuts=[0, .16, .32, .46, .62, .88],
    outline="#1c2613", spots=("#2a361a", .30, 0, .50, 3.0), eye=(.90, .028, 1.0), gill=.79,
    fin="#8b9a55", ray="#56682f", tail=("notch", .15, .155), scales=0,
    fins=[("back", [(.40, .12), (.44, .235), (.55, .21), (.60, .12)]), ("back", [(.13, .06), (.12, .115), (.18, .07)]),
          ("back:#d98a5c", [(.20, -.06), (.20, -.165), (.31, -.085)]), ("side:#d98a5c", [(.76, -.045), (.64, -.045), (.62, -.12)]), ("back:#d98a5c", [(.50, -.11), (.43, -.20), (.54, -.115)])],
)
fish(
    "bass", 66,
    top=[(0, .055), (.2, .09), (.45, .175), (.65, .185), (.84, .125), (.96, .05), (1, .02)],
    bottom=[(0, -.05), (.2, -.078), (.45, -.148), (.65, -.165), (.84, -.135), (.96, -.075), (1, -.03)],
    ramp=["#2c4a27", "#42693a", "#6d9150", "#a9bd72", "#eceacb", "#c9c7a2"], cuts=[0, .16, .32, .52, .68, .90],
    outline="#16240f", band=("#24391c", .47, .06, .04, .80), eye=(.86, .05, 1.0), gill=.71, mouth=.14,
    fin="#66854a", ray="#3b542b", tail=("notch", .16, .19), scales=.4,
    fins=[("back", [(.44, .16), (.48, .27), (.58, .285), (.68, .17)]), ("back", [(.20, .08), (.24, .24), (.36, .245), (.42, .16)]),
          ("back", [(.18, -.07), (.20, -.20), (.34, -.115)]), ("side", [(.66, -.045), (.52, -.03), (.52, -.12)]), ("back", [(.60, -.14), (.53, -.265), (.67, -.155)])],
)
fish(
    "carp", 70,
    top=[(0, .055), (.18, .095), (.42, .20), (.6, .215), (.8, .135), (.94, .06), (1, .02)],
    bottom=[(0, -.05), (.18, -.08), (.42, -.155), (.6, -.165), (.8, -.125), (.94, -.07), (1, -.03)],
    ramp=["#5b4021", "#80602c", "#ab8538", "#cfa94d", "#ecd48a", "#c7a65c"], cuts=[0, .14, .30, .54, .76, .92],
    outline="#2c1d0f", eye=(.885, .03, 1.0), gill=.745, barbel=("#5b4021", 2, .06),
    fin="#a9622c", ray="#6f3b1b", tail=("fork", .18, .21), scales=1.0,
    fins=[("back:#86632f", [(.22, .11), (.28, .245), (.50, .275), (.60, .30), (.64, .20)]), ("back", [(.15, -.065), (.17, -.20), (.27, -.10)]),
          ("side", [(.70, -.075), (.56, -.07), (.55, -.17)]), ("back", [(.46, -.15), (.38, -.265), (.52, -.16)])],
)
fish(
    "walleye", 68,
    top=[(0, .045), (.2, .075), (.45, .13), (.68, .14), (.86, .09), (.97, .035), (1, .012)],
    bottom=[(0, -.04), (.2, -.065), (.45, -.115), (.68, -.125), (.86, -.085), (.97, -.042), (1, -.018)],
    ramp=["#4b4420", "#6f6429", "#9f8d36", "#cdb552", "#efe8c4", "#cfc79c"], cuts=[0, .16, .34, .56, .74, .92],
    outline="#241f0f", bars=("#5a5022", 6, .06, .68, .0, .48), spots=("#e3cc67", .20, .12, .60, 2.0), eye=(.885, .035, 1.0, "#f3f0c9"), gill=.745, mouth=.12,
    fin="#a18c40", ray="#665824", tail=("fork", .16, .175), scales=.25,
    fins=[("back", [(.46, .12), (.50, .245), (.62, .25), (.72, .13)]), ("back", [(.18, .07), (.23, .19), (.36, .195), (.42, .12)]),
          ("back:#e8ddb0", [(.18, -.06), (.20, -.17), (.31, -.085)]), ("side", [(.70, -.035), (.57, -.03), (.57, -.105)]), ("back:#e8ddb0", [(.60, -.115), (.52, -.215), (.66, -.12)])],
)
fish(
    "catfish", 76,
    top=[(0, .045), (.2, .075), (.45, .118), (.68, .138), (.86, .112), (.96, .062), (1, .02)],
    bottom=[(0, -.045), (.2, -.075), (.45, -.125), (.68, -.128), (.86, -.085), (.96, -.045), (1, -.018)],
    ramp=["#3e3a3b", "#565153", "#746d6b", "#958b83", "#d8cdb8", "#b0a48e"], cuts=[0, .18, .36, .54, .70, .92],
    outline="#1b181b", spots=("#37312f", .10, .1, .62, 3.0), eye=(.885, .045, .8), gill=.74, whiskers="#2a2527", mouth=.07,
    fin="#5d5757", ray="#3a3536", tail=("fork", .16, .18), scales=0,
    fins=[("back", [(.56, .11), (.55, .25), (.60, .235), (.68, .13)]), ("back", [(.16, .06), (.14, .125), (.24, .08)]),
          ("back", [(.10, -.05), (.12, -.155), (.36, -.20), (.42, -.11)]), ("side", [(.73, -.07), (.60, -.095), (.58, -.165)]), ("back", [(.48, -.11), (.42, -.20), (.54, -.12)])],
)
fish(
    "pike", 90,
    top=[(0, .035), (.15, .058), (.35, .095), (.62, .10), (.78, .078), (.88, .048), (.97, .026), (1, .016)],
    bottom=[(0, -.032), (.15, -.054), (.35, -.088), (.62, -.092), (.78, -.068), (.88, -.045), (.97, -.03), (1, -.02)],
    ramp=["#2f4524", "#466230", "#6c8740", "#96a857", "#e6e2b8", "#c2bc8a"], cuts=[0, .18, .36, .56, .74, .92],
    outline="#18240f", spots=("#d6d68e", .34, .18, .74, 3.0), eye=(.835, .038, 1.0, "#f0d565"), gill=.72, mouth=.13,
    fin="#a56a35", ray="#6b3e1e", tail=("fork", .12, .13), scales=0,
    fins=[("back", [(.08, .045), (.09, .15), (.20, .165), (.27, .075)]), ("back", [(.08, -.042), (.10, -.14), (.20, -.145), (.25, -.07)]),
          ("side", [(.69, -.04), (.60, -.045), (.58, -.105)]), ("back", [(.42, -.085), (.36, -.15), (.47, -.09)])],
)
fish(
    "eel", 92,
    top=[(-.12, .004), (0, .022), (.25, .042), (.6, .052), (.85, .052), (.95, .036), (1, .01)],
    bottom=[(-.12, -.004), (0, -.02), (.25, -.04), (.6, -.05), (.85, -.045), (.95, -.03), (1, -.01)],
    ramp=["#2b3130", "#424c43", "#647057", "#8c9368", "#e3d796", "#bcae6e"], cuts=[0, .2, .4, .56, .70, .92],
    outline="#151a1a", eye=(.93, .016, .8), gill=.845, mouth=.05, sway=2.6, waves=1.35,
    fin="#3a443f", ray="#262e2b", tail=("none", 0, 0), scales=0,
    fins=[("back", [(-.14, .004), (.0, .055), (.3, .082), (.58, .088), (.66, .045)]), ("back", [(-.14, -.004), (.0, -.05), (.25, -.075), (.44, -.078), (.50, -.04)]),
          ("side", [(.83, -.005), (.77, .015), (.765, -.035)])],
)
fish(
    "koi", 64,
    top=[(0, .052), (.18, .09), (.42, .17), (.62, .18), (.82, .125), (.95, .055), (1, .018)],
    bottom=[(0, -.05), (.18, -.082), (.42, -.15), (.62, -.158), (.82, -.115), (.95, -.06), (1, -.025)],
    ramp=["#e8d8cc", "#f8efe6", "#fffaf3", "#fff4ea", "#f6e2d4", "#dcc0b2"], cuts=[0, .12, .28, .58, .78, .92],
    outline="#5b2a26", patches=[("#e8502c", "#c63a22", [(.92, .5, .10, .7), (.62, .12, .15, .50), (.33, .25, .13, .52), (.07, .4, .07, .6)]), ("#2c2630", "#1c1820", [(.47, .10, .045, .16), (.76, .22, .035, .14), (.20, .55, .035, .16)])],
    eye=(.885, .03, 1.0), gill=.75, barbel=("#c98f80", 1, .045),
    fin="#fbe3d3", ray="#e39a80", tail=("veil", .25, .23), scales=.35,
    fins=[("back", [(.24, .11), (.26, .26), (.42, .30), (.60, .27), (.66, .16)]), ("back", [(.15, -.07), (.12, -.23), (.27, -.10)]),
          ("side", [(.71, -.07), (.53, -.09), (.48, -.22), (.62, -.17)]), ("back", [(.46, -.14), (.33, -.29), (.52, -.15)])],
)
fish(
    "sturgeon", 118,
    top=[(0, .026), (.15, .045), (.4, .082), (.62, .098), (.76, .092), (.88, .052), (.96, .028), (1, .012)],
    bottom=[(0, -.024), (.15, -.040), (.4, -.066), (.62, -.075), (.76, -.066), (.88, -.034), (.96, -.006), (1, .002)],
    ramp=["#3a4148", "#525c64", "#74808a", "#99a4a8", "#ded9c8", "#b5af9e"], cuts=[0, .16, .36, .56, .72, .92],
    outline="#181c21", eye=(.865, .022, .9), gill=.745, scutes=("#d9d6c4", "#2c3238"), barbel=("#4a4f52", 4, .05),
    fin="#5f6a72", ray="#3b444b", tail=("shark", .15, .16), scales=0,
    fins=[("back", [(.12, .04), (.13, .145), (.19, .125), (.24, .055)]), ("back", [(.10, -.035), (.10, -.11), (.18, -.045)]),
          ("side", [(.73, -.045), (.60, -.065), (.565, -.135), (.66, -.105)]), ("back", [(.27, -.05), (.23, -.12), (.33, -.055)])],
)
# ------------------------------------------------------------ the harbour
fish(
    "herring", 44,
    top=[(0, .035), (.2, .075), (.5, .135), (.7, .13), (.88, .08), (.97, .035), (1, .008)],
    bottom=[(0, -.035), (.2, -.085), (.5, -.15), (.7, -.14), (.88, -.08), (.97, -.035), (1, -.012)],
    ramp=["#2d5876", "#4685a3", "#8fc4d2", "#d6e7e8", "#f4f7f2", "#b8ccd0"], cuts=[0, .14, .28, .42, .60, .88],
    outline="#182c3a", eye=(.87, .02, 1.0), gill=.76, fin="#7fa9b8", ray="#4f7c8f", tail=("fork", .18, .18), scales=.6,
    fins=[("back", [(.42, .12), (.45, .23), (.57, .125)]), ("back", [(.15, -.07), (.17, -.14), (.30, -.115)]), ("side", [(.74, -.06), (.63, -.075), (.62, -.12)])],
)
fish(
    "mackerel", 56,
    top=[(0, .022), (.15, .045), (.45, .118), (.68, .122), (.87, .076), (.97, .03), (1, .006)],
    bottom=[(0, -.022), (.15, -.045), (.45, -.112), (.68, -.115), (.87, -.07), (.97, -.03), (1, -.008)],
    ramp=["#1f5a5c", "#2f8c84", "#5fc0a8", "#cfe8df", "#f3f6ee", "#b9ccc6"], cuts=[0, .15, .32, .46, .60, .90],
    outline="#112c33", tiger="#173c47", eye=(.885, .022, 1.0), gill=.77,
    fin="#4a8f8a", ray="#2a5f62", tail=("moon", .15, .19), scales=0,
    fins=[("back", [(.52, .11), (.55, .215), (.68, .12)]), ("back", [(.26, .075), (.28, .155), (.38, .10)]), ("finlets", [(.03, .20)]),
          ("back", [(.24, -.07), (.26, -.15), (.36, -.09)]), ("side", [(.74, -.01), (.64, .0), (.645, -.055)])],
)
fish(
    "flounder", 58, flat=True,
    top=[(0, .05), (.12, .11), (.35, .24), (.58, .265), (.8, .185), (.94, .075), (1, .015)],
    bottom=[(0, -.05), (.12, -.11), (.35, -.24), (.58, -.26), (.8, -.17), (.94, -.065), (1, -.02)],
    ramp=["#6b5233", "#856742", "#a58455", "#a58455", "#8f7046", "#6b5233"], cuts=[0, .10, .24, .60, .82, .93],
    outline="#2f2214", spots=("#d9b981", .28, .08, .92, 4.0), rings="#5a4128", eye=(.87, .07, 1.0), eye2=(.80, .125, 1.0), gill=.70,
    fin="#94754a", ray="#5f482b", tail=("fan", .14, .13), scales=0,
    fins=[("back", [(.05, .06), (.10, .17), (.34, .335), (.58, .355), (.78, .27), (.90, .11)]), ("back", [(.05, -.06), (.10, -.17), (.34, -.33), (.58, -.35), (.74, -.27), (.82, -.15)]),
          ("side", [(.64, .0), (.50, .035), (.49, -.045)])],
)
fish(
    "striped_bass", 78,
    top=[(0, .042), (.2, .072), (.45, .138), (.66, .145), (.86, .092), (.97, .038), (1, .012)],
    bottom=[(0, -.04), (.2, -.068), (.45, -.125), (.66, -.132), (.86, -.09), (.97, -.045), (1, -.018)],
    ramp=["#3c5560", "#5d7d87", "#9fbac0", "#dfe9e6", "#f7f8f1", "#bccac8"], cuts=[0, .14, .28, .42, .68, .91],
    outline="#1b2a31", stripes=("#31434c", 5, .03, .74), eye=(.885, .035, 1.0), gill=.755, mouth=.10,
    fin="#7f99a0", ray="#4f6a73", tail=("fork", .16, .18), scales=.3,
    fins=[("back", [(.45, .13), (.49, .245), (.58, .24), (.68, .135)]), ("back", [(.18, .065), (.22, .185), (.35, .165), (.40, .12)]),
          ("back", [(.17, -.06), (.19, -.165), (.31, -.09)]), ("side", [(.70, -.045), (.57, -.045), (.57, -.115)]), ("back", [(.60, -.12), (.53, -.22), (.66, -.125)])],
)
fish(
    "snapper", 66,
    top=[(0, .055), (.2, .10), (.45, .20), (.66, .225), (.84, .16), (.95, .065), (1, .015)],
    bottom=[(0, -.05), (.2, -.08), (.45, -.14), (.66, -.155), (.84, -.13), (.95, -.075), (1, -.03)],
    ramp=["#8f1f2a", "#c43436", "#e65a4c", "#f28a72", "#fcd4bf", "#e09a8b"], cuts=[0, .14, .32, .56, .76, .92],
    outline="#47111c", eye=(.845, .06, 1.15, "#f6d75f"), gill=.70, mouth=.08,
    fin="#d8463f", ray="#94222c", tail=("fork", .18, .21), scales=.7,
    fins=[("back", [(.20, .10), (.24, .225), (.40, .27), (.58, .325), (.68, .22)]), ("back", [(.18, -.07), (.21, -.21), (.34, -.115)]),
          ("side:#f28a72", [(.68, -.03), (.48, .0), (.47, -.09), (.58, -.11)]), ("back", [(.62, -.145), (.52, -.27), (.68, -.15)])],
)
fish(
    "pufferfish", 46,
    top=[(0, .055), (.12, .11), (.32, .30), (.55, .345), (.76, .25), (.92, .10), (1, .03)],
    bottom=[(0, -.05), (.12, -.12), (.32, -.34), (.55, -.40), (.76, -.30), (.92, -.12), (1, -.035)],
    ramp=["#7a5a24", "#a88232", "#d6ae4a", "#f2e2ae", "#fff9ea", "#dcd3bd"], cuts=[0, .14, .30, .46, .58, .88],
    outline="#33230f", spots=("#5c411a", .34, .05, .46, 3.0), spikes="#fffdf4", eye=(.80, .105, 1.3, "#7fd0d6"), gill=0,
    fin="#e0b04c", ray="#9a6c25", tail=("fan", .16, .12), scales=0,
    fins=[("back", [(.12, .10), (.08, .25), (.22, .22)]), ("back", [(.12, -.10), (.08, -.24), (.22, -.24)]), ("side", [(.52, -.01), (.36, .06), (.35, -.09)])],
)
fish(
    "squid", 66, squid=True,
    top=[(0, .004), (.10, .055), (.3, .108), (.52, .118), (.62, .09), (.66, .075), (.72, .098), (.80, .09), (.84, .055)],
    bottom=[(0, -.004), (.10, -.055), (.3, -.108), (.52, -.118), (.62, -.09), (.66, -.075), (.72, -.098), (.80, -.09), (.84, -.055)],
    ramp=["#8c3b5c", "#b9577a", "#dd829a", "#f3b0b8", "#fbd8d6", "#d9939f"], cuts=[0, .16, .34, .56, .76, .92],
    outline="#421a35", spots=("#92385c", .30, .05, .72, 2.0), eye=(.735, .005, 1.35, "#f8edc2"), gill=0, sway=.8,
    fin="#cf6f8d", ray="#8c3b5c", tail=("none", 0, 0), scales=0, arms=("#e08fa3", "#a34a6c"),
    fins=[("back", [(-.01, .01), (.10, .19), (.24, .20), (.36, .10)]), ("back", [(-.01, -.01), (.10, -.19), (.24, -.20), (.36, -.10)])],
)
fish(
    "tuna", 94,
    top=[(0, .014), (.1, .032), (.35, .125), (.6, .158), (.82, .105), (.95, .042), (1, .008)],
    bottom=[(0, -.014), (.1, -.032), (.35, -.12), (.6, -.15), (.82, -.10), (.95, -.042), (1, -.01)],
    ramp=["#1b2c4f", "#294b7c", "#4a7fae", "#a9c8d8", "#eff4f3", "#b7c6cd"], cuts=[0, .18, .38, .50, .62, .90],
    outline="#0f182d", eye=(.90, .02, 1.0), gill=.775, fin="#33507c", ray="#1e3159", tail=("moon", .13, .20), scales=0,
    fins=[("back", [(.54, .145), (.555, .26), (.62, .20), (.70, .145)]), ("back:#e9b93b", [(.40, .125), (.335, .285), (.47, .145)]), ("back:#e9b93b", [(.36, -.115), (.29, -.275), (.43, -.13)]),
          ("finlets:#f0c23e", [(.04, .30)]), ("side", [(.76, -.02), (.55, .0), (.52, -.025), (.62, -.05)]), ("back", [(.66, -.14), (.60, -.20), (.70, -.14)])],
)
fish(
    "marlin", 126,
    top=[(0, .014), (.1, .03), (.35, .078), (.58, .104), (.72, .088), (.80, .05), (.835, .024), (.88, .012), (1, .002)],
    bottom=[(0, -.014), (.1, -.03), (.35, -.07), (.58, -.088), (.72, -.066), (.80, -.032), (.835, -.012), (.88, -.002), (1, -.001)],
    ramp=["#182a5e", "#26499a", "#3f7fce", "#9fcbe4", "#f1f5f2", "#b4c5cf"], cuts=[0, .20, .40, .52, .62, .90],
    outline="#0d1433", bars=("#69b3ea", 9, .1, .66, .06, .56), eye=(.765, .014, 1.05), gill=.665, bill="#26365f",
    fin="#2f58a8", ray="#1b2f6c", tail=("moon", .13, .19), scales=0,
    fins=[("back", [(.16, .045), (.20, .115), (.36, .15), (.50, .19), (.60, .275), (.655, .255), (.70, .092)]),
          ("back", [(.16, -.04), (.13, -.13), (.24, -.055)]), ("side", [(.66, -.04), (.50, -.10), (.47, -.15), (.60, -.09)]), ("back", [(.60, -.08), (.53, -.17), (.565, -.165), (.625, -.08)])],
)


# -------------------------------------------------------------- the drawing

def render(spec, length, phase=None, detail=True):
    """One frame as an RGBA array, plus where the mouth is. `phase` is 0..1 through the swim, None for still."""
    L = float(length)
    top, bottom = curve(spec["top"]), curve(spec["bottom"])
    umin = spec["top"][0][0]
    umax = spec["top"][-1][0]
    kind, tlen, thalf = spec["tail"]
    left = -(tlen + .03) if kind != "none" else umin - .05
    right = 1.16 if spec.get("arms") else 1.03
    hi = max([p[1] for p in spec["top"]] + [p[1] for f in spec["fins"] if not f[0].startswith("finlets") for p in f[1]] + [thalf])
    lo = min([p[1] for p in spec["bottom"]] + [p[1] for f in spec["fins"] if not f[0].startswith("finlets") for p in f[1]] + [-thalf])
    if spec.get("barbel"):
        lo = min(lo, -.12)
    sway = spec.get("sway", 1.0)
    room = 2 + math.ceil(L * .022 * sway)
    W = math.ceil((right - left) * L) + 4
    up = math.ceil(hi * L) + room
    H = up + math.ceil(-lo * L) + room
    ox = -left * L + 2

    yy, xx = np.mgrid[0:H * SS, 0:W * SS]
    px = (xx + .5) / SS
    py = (yy + .5) / SS
    u = (px - ox) / L
    h = (up - py) / L

    a = 0 if phase is None else phase * 2 * math.pi
    amp = 0 if phase is None else .024 * sway
    k = spec.get("waves", .75)
    reach = np.clip((1.02 - u), 0, 1.3) ** 1.7
    h = h - amp * reach * np.sin(a + (1 - u) * k * 2 * math.pi)
    squash = 1 if phase is None else 1 - .20 * (0.5 + 0.5 * math.sin(a + .6))
    ut = np.where(u < 0, u / squash, u) if kind != "none" else u

    T, B = top(u), bottom(u)
    body = (u >= umin) & (u <= umax) & (h <= T) & (h >= B)
    v = np.clip((T - h) / np.maximum(T - B, 1e-6), 0, 1)

    img = np.zeros((H * SS, W * SS, 3), np.int16)
    a_ = np.zeros((H * SS, W * SS), bool)

    def paint(mask, colour):
        img[mask] = hx(colour)
        a_[mask] = True

    def fin(poly, colour, ray, flap=0.0):
        """A fin with rays fanning from its root."""
        pts = [(x, y) for x, y in poly]
        if flap:
            bx, by = pts[0]
            c, s = math.cos(flap), math.sin(flap)
            pts = [(bx + (x - bx) * c - (y - by) * s, by + (x - bx) * s + (y - by) * c) for x, y in pts]
        m = inside(pts, u, h)
        paint(m, colour)
        if not detail:
            return m
        r0 = pts[0]
        r1 = pts[-1]
        width = math.hypot(r1[0] - r0[0], r1[1] - r0[1])
        n = max(2, int(round(width * L / 3)))
        # Rays lean back the way the fin does.
        cx = sum(p[0] for p in pts[1:-1]) / max(1, len(pts) - 2)
        cy = sum(p[1] for p in pts[1:-1]) / max(1, len(pts) - 2)
        mx, my = (r0[0] + r1[0]) / 2, (r0[1] + r1[1]) / 2
        dx, dy = cx - mx, cy - my
        along = u - mx - (h - my) * (dx / dy if abs(dy) > 1e-6 else 0)
        rays = m & ((np.floor(along * L * 1.0) % 3) == 0) & (n > 1)
        paint(rays, ray)
        return m

    def split(name):
        base, _, colour = name.partition(":")
        fc = colour or spec["fin"]
        rc = spec["ray"]
        if colour:
            r, g, b = hx(colour)
            rc = "#%02x%02x%02x" % (int(r * .68), int(g * .62), int(b * .62))
        return base, fc, rc

    # Tail
    if kind != "none":
        s, H2 = tlen, thalf
        root_t, root_b = top(np.array(0.0)) * .9, bottom(np.array(0.0)) * .9
        shapes = {
            "fan": [(.05, root_t), (-.4 * s, H2 * .75), (-.9 * s, H2), (-s, H2 * .55), (-s * 1.02, 0), (-s, -H2 * .55), (-.9 * s, -H2), (-.4 * s, -H2 * .75), (.05, root_b)],
            "notch": [(.05, root_t), (-.45 * s, H2 * .7), (-s, H2), (-.88 * s, 0), (-s, -H2), (-.45 * s, -H2 * .7), (.05, root_b)],
            "fork": [(.05, root_t), (-.4 * s, H2 * .62), (-s, H2), (-.9 * s, H2 * .5), (-.55 * s, 0), (-.9 * s, -H2 * .5), (-s, -H2), (-.4 * s, -H2 * .62), (.05, root_b)],
            "moon": [(.04, root_t), (-.35 * s, H2 * .55), (-1.0 * s, H2), (-.62 * s, H2 * .45), (-.42 * s, 0), (-.62 * s, -H2 * .45), (-1.0 * s, -H2), (-.35 * s, -H2 * .55), (.04, root_b)],
            "veil": [(.05, root_t), (-.4 * s, H2 * .8), (-.8 * s, H2), (-s, H2 * .72), (-.72 * s, H2 * .12), (-.62 * s, -.05 * H2), (-.8 * s, -H2 * .3), (-s, -H2 * .85), (-.75 * s, -H2), (-.35 * s, -H2 * .72), (.05, root_b)],
            "shark": [(.05, root_t), (-.5 * s, H2 * .62), (-1.0 * s, H2 * 1.05), (-.85 * s, H2 * .55), (-.45 * s, 0), (-.55 * s, -H2 * .62), (-.2 * s, -H2 * .45), (.05, root_b)],
        }
        m = inside(shapes[kind], ut, h)
        paint(m, spec["fin"])
        if detail:
            ang = np.arctan2(h, -(ut - .06))
            step = max(.12, 2.2 / (tlen * L) * 1.4)
            paint(m & ((np.floor(ang / step) % 2) == 0) & (ut < -.25 * s), spec["ray"])

    for name, poly in spec["fins"]:
        base, fc, rc = split(name)
        if base == "back":
            fin(poly, fc, rc)
        elif base == "finlets":
            u0, u1 = poly[0]
            n = 5
            for i in range(n):
                c = u0 + (u1 - u0) * (i + .5) / n
                t0, b0 = float(top(np.array(c))), float(bottom(np.array(c)))
                paint(inside([(c + .02, t0 - .01), (c - .022, t0 + .032), (c - .014, t0 - .01)], u, h), fc)
                paint(inside([(c + .02, b0 + .01), (c - .022, b0 - .032), (c - .014, b0 + .01)], u, h), fc)

    # A squid's arms, behind and in front of each other.
    if spec.get("arms"):
        light, dark = spec["arms"]
        for i in range(7):
            f = (i - 3) / 3
            wob = math.sin(a + i * 1.3) * .018
            curl = f * .115 + (h * 0)
            t = np.clip((u - .80) / .34, 0, 1)
            mid = f * .045 + curl * t ** 1.4 + (wob + .020 * np.sin(t * 6 + i + a)) * t
            wide = (.021 - .011 * t)
            m = (u > .80) & (u < (1.04 if i % 3 else 1.13)) & (np.abs(h - mid) < wide)
            paint(m, dark if i % 2 else light)

    # Body: the ramp, back to belly, with the edges of each colour broken up a little.
    ramp = spec["ramp"]
    cuts = spec["cuts"]
    # Everything below is worked out on whole art pixels so no detail is thinner than one.
    gx, gy = np.floor(px), np.floor(py)
    wobble = (noise(gx / 2, 0 * gy, 3) - .5) * .05
    shade = np.zeros(v.shape, int)
    for i, c in enumerate(cuts):
        shade[v + (wobble if 0 < i < len(cuts) - 1 else 0) >= c] = i
    for i, c in enumerate(ramp):
        paint(body & (shade == i), c)

    if spec.get("patches") and not detail:
        light, dark, blobs = spec["patches"][0]
        for cu, cv, ru, rv in blobs:
            paint(body & (((u - cu) / ru) ** 2 + ((v - cv) / rv) ** 2 < 1), light)
    if detail or L >= 20:
        if spec.get("bars"):
            colour, n, u0, u1, v0, v1 = spec["bars"]
            t = (u - u0) / (u1 - u0) * n
            lean = .16 * np.sin(v * 4)
            on = ((t + lean) % 1) < (.40 if L > 34 else .34)
            taper = v < v1 - .12 * (np.abs(((t + lean) % 1) - .2) * 5)
            paint(body & (u > u0) & (u < u1) & on & (v >= v0) & taper, colour)
        if spec.get("band"):
            colour, at, half, u0, u1 = spec["band"]
            j = (noise(gx / 3, 0 * gy, 8) - .5) * .10
            paint(body & (np.abs(v - at + j) < half + .03 * noise(gx / 4, 0 * gy, 5)) & (u > u0) & (u < u1), colour)
        if spec.get("stripes"):
            colour, n, u0, u1 = spec["stripes"]
            for i in range(n):
                at = .17 + i * .135
                gap = noise(gx / 5, 0 * gy + i, 21) > .10
                paint(body & (np.floor((v - at) * (T - B) * L) == 0) & (u > u0) & (u < u1) & gap, colour)
        if spec.get("tiger"):
            t = u * 13 + np.sin(v * 9) * .35
            paint(body & (v < .40) & ((t % 1) < .42) & (u < .80) & (u > .02), spec["tiger"])
        if spec.get("spots") and detail:
            colour, density, v0, v1, size = spec["spots"]
            cell = size + 1
            cx, cy = np.floor(gx / cell), np.floor((gy + (np.floor(gx / cell) % 2) * cell / 2) / cell)
            on = noise(cx, cy, 11) < density * 1.7
            fx, fy = gx - cx * cell, (gy + (cx % 2) * cell / 2) - cy * cell
            r = noise(cx, cy, 12)
            dot = (fx < np.where(r > .35, 2, 1)) & (fy < (np.where(r > .6, 2, 1) if size > 2 else 1))
            limit = (spec["gill"] - .02) if spec["gill"] and spec["gill"] > .7 else .93
            m = body & on & dot & (v >= v0) & (v <= v1) & (u < limit)
            paint(m, colour)
        if spec.get("rings") and detail:
            for cu, cv in ((.30, .34), (.56, .30), (.44, .68), (.20, .6)):
                d = np.hypot((u - cu) * L, (v - cv) * (T - B) * L)
                paint(body & (d > 2.2) & (d < 3.3), spec["rings"])
        if spec.get("patches") and detail:
            for light, dark, blobs in spec["patches"]:
                m = np.zeros(body.shape, bool)
                for cu, cv, ru, rv in blobs:
                    m |= ((u - cu) / ru) ** 2 + ((v - cv) / rv) ** 2 + (noise(gx / 2, gy / 2, 9) - .5) * .35 < 1
                paint(body & m, light)
                paint(body & m & (v > .52), dark)
        # Scales: a lit crescent on every other cell of the flank.
        if spec.get("scales") and detail and L >= 40:
            row = np.floor(gy / 2)
            col = gx + (row % 2) * 2
            crescent = (col % 4 == 0) & (gy % 2 == 0)
            flank = body & (v > .16) & (v < .80) & (u > .05) & (u < (spec["gill"] or .8) - .03)
            keep = noise(gx, gy, 31) < spec["scales"]
            m = flank & crescent & keep
            img[m] = np.clip(img[m] * 1.0 + (np.array([255, 250, 235]) - img[m]) * .30, 0, 255).astype(np.int16)
            m2 = flank & (((col + 1) % 4) == 0) & (gy % 2 == 1) & keep
            img[m2] = (img[m2] * .84).astype(np.int16)
        # The wet shine along the shoulder.
        if detail and L >= 34:
            thick = (T - B) * L
            line = np.abs((v - .235) * thick) < .5
            dash = (noise(gx / 3, 0 * gy, 17) > .30)
            m = body & line & dash & (u > .12) & (u < .92) & (thick > 7)
            img[m] = np.clip(img[m] + (np.array([255, 255, 255]) - img[m]) * .42, 0, 255).astype(np.int16)
        if spec.get("scutes"):
            light, dark = spec["scutes"]
            for at, n, u0, u1 in ((.015, 12, .10, .74), (.50, 15, .06, .72)):
                t = (u - u0) / (u1 - u0) * n
                f = t % 1
                on = (u > u0) & (u < u1) & (np.abs((v - at) * (T - B) * L) < 1.6 - 1.2 * np.abs(f - .5))
                paint(body & on & (f < .74), light)
                paint(body & on & (f >= .74), dark)
        if spec["gill"] and L >= 20:
            g = spec["gill"]
            mid = .5
            arc = g - .055 * (1 - ((v - mid) / .5) ** 2) + .04
            edge = np.floor((u - arc) * L)
            m = body & (edge == 0) & (v > .14) & (v < .90)
            img[m] = (img[m] * .60).astype(np.int16)
            if L >= 40:
                m = body & (edge == 1) & (v > .2) & (v < .75)
                img[m] = np.clip(img[m] + (255 - img[m]) * .28, 0, 255).astype(np.int16)
        if spec.get("spot"):
            cu, ch, r, colour = spec["spot"]
            paint(body & (np.hypot((u - cu), (h - ch) * .8) < r), colour)
        if spec.get("mouth"):
            m0 = spec["mouth"]
            slope = float(bottom(np.array(1.0))) * .35 + (u - 1) * .16
            m = body & (u > 1 - m0) & (np.floor((h - slope) * L) == 0)
            img[m] = (img[m] * .45).astype(np.int16)

    flap = 0 if phase is None else math.sin(a * 1 + 1.0) * .28
    for name, poly in spec["fins"]:
        base, fc, rc = split(name)
        if base == "side":
            m = fin(poly, fc, rc, flap)
            # A shadow under it, so it reads as standing off the body.
            sh = np.zeros_like(m)
            sh[SS:, :] = m[:-SS, :]
            sh &= ~m & body
            img[sh] = (img[sh] * .74).astype(np.int16)

    if spec.get("bill"):
        paint(body & (u > .845), spec["bill"])

    # Down to whole pixels: a pixel is on where the shape covers half of it, and takes its commonest colour.
    cover = a_.reshape(H, SS, W, SS).mean(axis=(1, 3))
    solid = cover >= .48
    blocks = img.transpose(0, 1, 2).reshape(H, SS, W, SS, 3).transpose(0, 2, 1, 3, 4).reshape(H, W, SS * SS, 3)
    ab = a_.reshape(H, SS, W, SS).transpose(0, 2, 1, 3).reshape(H, W, SS * SS)
    out = np.zeros((H, W, 4), np.uint8)
    for y, x in zip(*np.nonzero(solid)):
        cols = blocks[y, x][ab[y, x]]
        keys = cols[:, 0].astype(int) * 65536 + cols[:, 1].astype(int) * 256 + cols[:, 2]
        vals, counts = np.unique(keys, return_counts=True)
        c = vals[counts.argmax()]
        out[y, x] = (c >> 16, (c >> 8) & 255, c & 255, 255)

    def at(cu, ch):
        """The pixel a point on the still fish is on in this frame."""
        dy = amp * max(0, 1.02 - cu) ** 1.7 * math.sin(a + (1 - cu) * k * 2 * math.pi)
        return ox + cu * L, up - (ch + dy) * L

    def put(x, y, colour):
        x, y = int(math.floor(x)), int(math.floor(y))
        if 0 <= x < W and 0 <= y < H:
            out[y, x] = (*hx(colour), 255)

    # Spikes stand off the outline, so they go on before it.
    if spec.get("spikes") and detail:
        for i in range(15):
            cu = .22 + i * .045
            for edge, sgn in ((top, -1), (bottom, 1)):
                x, y = at(cu, float(edge(np.array(cu))))
                if i % 2 == (0 if sgn < 0 else 1):
                    put(x, y + sgn, spec["spikes"])
                    put(x, y, spec["spikes"])
            if i % 3 == 0:
                x, y = at(cu, float(bottom(np.array(cu))) * .55)
                put(x, y, spec["ramp"][5])

    # The outline: the fish's own darkest tone, one pixel round the silhouette.
    s = out[..., 3] > 0
    ring = np.zeros_like(s)
    ring[1:, :] |= s[:-1, :]
    ring[:-1, :] |= s[1:, :]
    ring[:, 1:] |= s[:, :-1]
    ring[:, :-1] |= s[:, 1:]
    ring &= ~s
    out[ring] = (*hx(spec["outline"]), 255)

    # Eyes last, on whole pixels.
    for key in ("eye", "eye2"):
        e = spec.get(key)
        if not e:
            continue
        x, y = at(e[0], e[1])
        x, y = int(math.floor(x)), int(math.floor(y))
        white = e[3] if len(e) > 3 else "#f6f1dc"
        big = L * e[2]
        if big >= 60:
            for dx, dy in ((0, -1), (1, -1), (-1, 0), (2, 0), (-1, 1), (2, 1), (0, 2), (1, 2)):
                put(x + dx, y + dy, white)
            for dx, dy in ((0, 0), (1, 0), (0, 1), (1, 1)):
                put(x + dx, y + dy, "#0f1118")
            put(x + 1, y, "#ffffff")
        elif big >= 34:
            for dx, dy in ((0, -1), (-1, 0), (-1, 1), (0, 2), (1, -1), (1, 2), (2, 0), (2, 1)):
                put(x + dx, y + dy, white if dx < 1 or big > 44 else white)
            for dx, dy in ((0, 0), (1, 0), (0, 1), (1, 1)):
                put(x + dx, y + dy, "#0f1118")
            put(x + 1, y, "#ffffff")
        elif big >= 19:
            put(x - 1, y, white)
            put(x, y, "#0f1118")
        else:
            put(x, y, "#0f1118")

    if spec.get("whiskers") and L >= 14:
        colour = spec["whiskers"]
        lag = 0 if phase is None else math.sin(a) * 1.2
        n = max(3, int(L * .13))
        for root, dy0, bend in ((.985, .02, -.55), (.975, -.025, .50), (.93, -.05, .85)):
            x, y = at(root, dy0)
            for j in range(n * 4):
                i, t = j / 4, j / 4 / n
                put(x + 1 + i * (.8 if bend < .8 else .35), y + 1 + bend * i * (.35 + t * .6) + lag * t, colour)
    if spec.get("barbel") and L >= 30:
        colour, n, size = spec["barbel"]
        for i in range(n):
            x, y = at(.965 - i * (.045 if n < 3 else .022), float(bottom(np.array(.965 - i * .03))))
            for j in range(max(2, int(L * size * .7))):
                put(x + (0 if n > 2 else j * .4), y + 1 + j, colour)

    mx, my = at(umax + (.14 if spec.get("arms") else 0) if not spec.get("bill") else .86, 0.0 if not spec.get("bill") else -.01)
    cx, cy = at(.5, 0)
    return out, (mx, my), (cx, cy)


def crop(img, pad=0):
    ys, xs = np.nonzero(img[..., 3])
    y0, y1, x0, x1 = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1
    return img[y0:y1, x0:x1], (x0, y0)


def fit(spec, box, margin=0):
    """The largest drawing of a fish that fits a square cell."""
    for length in range(box + 6, 6, -1):
        img, _, _ = render(spec, length, None, detail=length >= 26)
        c, _ = crop(img)
        if c.shape[0] <= box - margin and c.shape[1] <= box - margin:
            cell = np.zeros((box, box, 4), np.uint8)
            y, x = (box - c.shape[0]) // 2, (box - c.shape[1]) // 2
            cell[y:y + c.shape[0], x:x + c.shape[1]] = c
            return cell
    raise SystemExit("nothing fits")


def in_hand(spec):
    """One fish at the characters' own scale: 15px for a bluegill up to 30 for a marlin."""
    length = int(round(15 + (spec["length"] - 42) / 84 * 14))
    while True:
        img, _, _ = render(spec, length, None, detail=length >= 26)
        c, _ = crop(img)
        if max(c.shape[:2]) <= HAND:
            break
        length -= 1
    cell = np.zeros((HAND, HAND, 4), np.uint8)
    y, x = (HAND - c.shape[0]) // 2, (HAND - c.shape[1]) // 2
    cell[y:y + c.shape[0], x:x + c.shape[1]] = c
    return cell


def save(img, *path):
    out = os.path.join(PUBLIC, *path)
    os.makedirs(os.path.dirname(out), exist_ok=True)
    picture = Image.fromarray(img) if isinstance(img, np.ndarray) else img
    picture.save(out, optimize=True)
    return out


def sheet():
    rows = []
    for spec in FISH:
        frames = [render(spec, spec["length"], i / FRAMES) for i in range(FRAMES)]
        boxes = [np.nonzero(f[0][..., 3]) for f in frames]
        y0 = min(b[0].min() for b in boxes)
        y1 = max(b[0].max() for b in boxes) + 1
        x0 = min(b[1].min() for b in boxes)
        x1 = max(b[1].max() for b in boxes) + 1
        rows.append((spec, [f[0][y0:y1, x0:x1] for f in frames], [(f[1][0] - x0, f[1][1] - y0) for f in frames], (frames[0][2][0] - x0, frames[0][2][1] - y0)))
    width = max(r[1][0].shape[1] * FRAMES + FRAMES for r in rows)
    height = sum(r[1][0].shape[0] + 1 for r in rows)
    out = np.zeros((height, width, 4), np.uint8)
    frames, meta, y = {}, {}, 0
    for spec, cells, mouths, middle in rows:
        h, w = cells[0].shape[:2]
        for i, c in enumerate(cells):
            x = i * (w + 1)
            out[y:y + h, x:x + w] = c
            frames[f"{spec['id']}_{i}"] = {"frame": {"x": x, "y": y, "w": w, "h": h}}
        meta[spec["id"]] = {
            "w": w, "h": h,
            "mouth": [[round(m[0], 1), round(m[1], 1)] for m in mouths],
            "middle": [round(middle[0], 1), round(middle[1], 1)],
        }
        y += h + 1
    return out, frames, meta


def contact(path, scale=4):
    """Everything on one page, on water."""
    cols, cw, ch = 4, 156, 64
    rows = math.ceil(len(FISH) / cols)
    page = Image.new("RGBA", (cols * cw, rows * ch + 40), hx("#1f5f84") + (255,))
    for i, spec in enumerate(FISH):
        img, _, _ = render(spec, spec["length"], 1 / 6)
        c, _ = crop(img)
        im = Image.fromarray(c)
        page.alpha_composite(im, ((i % cols) * cw + (cw - im.width) // 2, (i // cols) * ch + (ch - im.height) // 2))
    x = 2
    for spec in FISH:
        for size in (32,):
            im = Image.fromarray(fit(spec, size))
            page.alpha_composite(im, (x, rows * ch))
        x += 31
    page.resize((page.width * scale, page.height * scale), Image.NEAREST).save(path)


if __name__ == "__main__":
    if "--preview" in sys.argv:
        contact(sys.argv[sys.argv.index("--preview") + 1])
        sys.exit()
    img, frames, meta = sheet()
    print("wrote", os.path.relpath(save(img, "fishing", "fish.png"), REPO), img.shape[1], "x", img.shape[0])
    with open(os.path.join(PUBLIC, "fishing", "fish.json"), "w") as f:
        json.dump({"frames": frames, "meta": {"image": "fish.png", "scale": "1", "size": {"w": img.shape[1], "h": img.shape[0]}}}, f, separators=(",", ":"))
    with open(os.path.join(REPO, "lib", "stackacres-td", "fish-art.json"), "w") as f:
        f.write("{\n" + ",\n".join(f'  "{k}": {json.dumps(v)}' for k, v in meta.items()) + "\n}\n")
    strip = np.zeros((HAND, HAND * len(FISH), 4), np.uint8)
    for i, spec in enumerate(FISH):
        still, _, _ = render(spec, spec["length"], None)
        save(crop(still)[0], "fishing", "portraits", f"{spec['id']}.png")
        for size in (16, 24, 32):
            save(fit(spec, size), "icons", f"fish-{spec['id']}-{size}.png")
        strip[:, i * HAND:(i + 1) * HAND] = in_hand(spec)
    save(strip, "common", "fish.png")
    print("wrote", len(FISH), "fish")
