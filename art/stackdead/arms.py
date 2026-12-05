#!/usr/bin/env python3
"""The survivor's arms, drawn pixel by pixel in the colours of the LPC sleeve and hand.

    python3 art/stackdead/arms.py        # writes public/stackstrike/art/arm-upper.png, arm-fore.png, arm-fist.png

The survivor's sheet has no arms. The game draws two for every shot position: an upper arm, a forearm and a
fist each, bent at the elbow so both hands stay on the gun. Each piece points straight down and is turned
by the game, so it joins its neighbour at the top (the pivot) and ends where the next piece begins.
"""
import os

from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "..", "..", "public", "stackstrike", "art")

PALETTE = {
    "O": (62, 38, 19, 255),     # outline
    "D": (104, 68, 21, 255),    # shaded sleeve
    "T": (183, 140, 65, 255),   # sleeve
    "H": (207, 197, 135, 255),  # lit sleeve
    "S": (249, 213, 186, 255),  # skin
    "s": (222, 170, 148, 255),  # shaded skin
    "k": (153, 66, 60, 255),    # knuckle line
}

PIECES = {
    "upper": [
        ".OOOO.",
        "OHHTDO",
        "OHTTDO",
        "OHTTDO",
        "OTTTDO",
        "OTTTDO",
        "OTTDDO",
        "OTTDDO",
        ".OTDDO",
        ".OOOO.",
    ],
    "fore": [
        ".OOOO.",
        "OHTTDO",
        "OTTTDO",
        "OTTDDO",
        "OTTDDO",
        "OOOOOO",
    ],
    "fist": [
        ".OOOO.",
        "OSSSsO",
        "OSSssO",
        "OSsskO",
        ".OOOO.",
    ],
}


def draw(rows):
    img = Image.new("RGBA", (len(rows[0]), len(rows)))
    for y, row in enumerate(rows):
        for x, ch in enumerate(row):
            if ch in PALETTE:
                img.putpixel((x, y), PALETTE[ch])
    return img


def build(out=OUT):
    os.makedirs(out, exist_ok=True)
    for name, rows in PIECES.items():
        draw(rows).save(os.path.join(out, f"arm-{name}.png"))


if __name__ == "__main__":
    build()
    print("built arms")
