#!/usr/bin/env python3
"""The StackDead people and guns.

People come from the Universal LPC Spritesheet Character Generator through the compositor the
StackAcres cast already uses (art/stackacres-td/lpc/lpc.py), so the survivor and the zombies are the
same drawn-by-hand pixel people as the rest of the app: a face, hands, clothes and a walk.

    python3 art/stackdead/build.py        # writes public/stackstrike/art/people/ and guns/

One sheet per character, 64x64 frames, nine columns by four rows. The rows are up, left, down, right
(LPC's order); column 0 is the standing pose and columns 1 to 8 are the walk. The guns and muzzle flashes
are drawn in guns.py and the survivor's arms in arms.py (run either alone to redraw them); the game turns
them to the aim.
"""
import json
import os
import random
import sys

from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.abspath(os.path.join(HERE, "..", ".."))
sys.path.insert(0, os.path.join(REPO, "art", "stackacres-td", "lpc"))
sys.path.insert(0, HERE)
import lpc  # noqa: E402
import arms  # noqa: E402
import guns  # noqa: E402

OUT = os.path.join(REPO, "public", "stackstrike", "art")

BODY = ("body/body", None)
HEAD = ("heads_human_male_gaunt", None)
# LPC's own zombie head and wounds are share-alike only, which the app-store builds cannot ship, so a
# zombie is a gaunt human head and body in LPC's grey corpse skin, with blood added in `bloody`.
DEAD = {"body": "zombie_green", "eye": "red"}

CAST = {
    # The survivor: a hunter's leather vest over a tan shirt, and a red cap that stands out on grass.
    "survivor": dict(items=[BODY, ("heads_human_male", None), ("hair_plain", None),
                            ("torso_clothes_longsleeve", "tan"), ("torso_armour_leather", None),
                            ("legs_pants2", "gray"), ("feet_boots_revised", "black"), ("hat_cap_bonnie", "red")],
                     palette={"hair": "light_brown", "eye": "blue"}, armless=True),
    # Walkers: whatever they were wearing when it happened.
    "walker-0": dict(items=[BODY, HEAD, ("hair_plain", None), ("torso_clothes_longsleeve", "maroon"), ("legs_pants2", "navy"),
                            ("feet_boots_revised", "charcoal")], palette={**DEAD, "hair": "gray"}, blood=3),
    "walker-1": dict(items=[BODY, HEAD, ("hair_messy", None), ("torso_clothes_shortsleeve", "white"), ("legs_pants2", "brown")],
                     palette={**DEAD, "hair": "black"}, blood=5),
    "walker-2": dict(items=[BODY, HEAD, ("hair_balding", None), ("torso_clothes_longsleeve", "gray"), ("torso_jacket_santa", "brown"),
                            ("legs_pants2", "charcoal"), ("feet_boots_revised", "brown")], palette={**DEAD, "hair": "ash"}, blood=7),
    "walker-3": dict(items=[BODY, HEAD, ("hair_long_messy", None), ("torso_clothes_longsleeve", "tan"), ("torso_aprons_overalls", "blue"),
                            ("legs_pants2", "blue"), ("feet_boots_revised", "walnut")], palette={**DEAD, "hair": "dark_brown"}, blood=11),
    # Runners are thin and lose their shirts.
    "runner-0": dict(items=[BODY, HEAD, ("hair_buzzcut", None), ("torso_clothes_sleeveless", "forest"), ("legs_pants2", "gray")],
                     body="teen", palette={**DEAD, "body": "pale_green", "hair": "black"}, blood=13),
    "runner-1": dict(items=[BODY, HEAD, ("hair_messy", None), ("torso_clothes_shortsleeve", "red"), ("legs_pants2", "navy")],
                     body="teen", palette={**DEAD, "body": "pale_green", "hair": "ginger"}, blood=17),
    # The bloater is drawn bigger in the game.
    "bloater": dict(items=[BODY, HEAD, ("hair_balding", None), ("torso_clothes_longsleeve", "green"), ("torso_aprons_overalls", "brown"),
                           ("legs_pants2", "brown")], palette={**DEAD, "hair": "white"}, blood=19),
    # Riot gear: plate and a closed helm.
    "riot": dict(items=[BODY, HEAD, ("torso_clothes_longsleeve", "slate"), ("torso_armour_plate", None),
                        ("legs_armour", None), ("feet_boots_revised", "gray"), ("hat_helmet_close", None)], palette={**DEAD, "body": "zombie"}, blood=23),
}


BLOOD = ((122, 16, 22, 255), (168, 30, 34, 255))


def bloody(sheet, seed):
    """Dried blood on the clothes and hands: blots at the same place in every frame of a direction, only
    ever on pixels the character already covers, so it rides along with the walk."""
    rnd = random.Random(seed)
    px = sheet.load()
    for row in range(4):
        blots = [(32 + rnd.randint(-6, 6), rnd.randint(38, 46), rnd.randint(2, 3)) for _ in range(2)]
        for col in range(9):
            for cx, cy, r in blots:
                for x in range(cx - r, cx + r + 1):
                    for y in range(cy - r, cy + r + 1):
                        if (x - cx) ** 2 + (y - cy) ** 2 > r * r or rnd.random() < 0.12:
                            continue
                        at = (col * lpc.FRAME + x, row * lpc.FRAME + y)
                        if px[at][3] > 200:
                            px[at] = BLOOD[1] if (x + y) % 3 == 0 else BLOOD[0]


# The survivor has no arms in the sheet. The game draws two that follow the gun (arms.py).
# ARMS: where the arms hang, per row (up, left, down, right).
# Facing up or down the arms are erased from the body and sleeve layers of each walk frame, so the hips,
# trousers and boots stay as LPC drew them and the body keeps its bob.
# Facing left or right the arm swings across the torso, so the body is the standing pose without its arms
# and only the legs walk, handing over at SEAM.
ARMS = {0: [(0, 31, 24, 54), (40, 31, 64, 54)], 1: [(37, 31, 64, 52)], 2: [(0, 31, 24, 54), (40, 31, 64, 54)], 3: [(0, 31, 27, 52)]}
ARM_LAYERS = ("body/body", "torso_clothes_longsleeve")
SEAM = 50
LEGS = ("legs_pants2", "feet_boots_revised")


def frame_without_arms(c, row, col):
    """One walk frame with the arms erased from the layers they are drawn in."""
    drawn, _ = c._stack("walk")
    frame = Image.new("RGBA", (lpc.FRAME, lpc.FRAME))
    for _z, path, item, colour, stand in drawn:
        at = 0 if stand else col
        layer = lpc.sheet(path, c._mapping(item, colour), lpc.ONLY.get(colour)).crop((at * lpc.FRAME, row * lpc.FRAME, (at + 1) * lpc.FRAME, (row + 1) * lpc.FRAME))
        if item in ARM_LAYERS:
            for box in ARMS[row]:
                layer.paste((0, 0, 0, 0), box)
        frame.alpha_composite(layer)
    return frame


def armless(sheet, spec, c):
    """The survivor without arms."""
    legs, _ = build_sheet({"items": [item for item in spec["items"] if item[0] in LEGS], "palette": spec.get("palette")})
    out = Image.new("RGBA", sheet.size)
    for row in range(4):
        stand = sheet.crop((0, row * lpc.FRAME, lpc.FRAME, (row + 1) * lpc.FRAME))
        for box in ARMS[row]:
            stand.paste((0, 0, 0, 0), box)
        for col in range(9):
            at = (col * lpc.FRAME, row * lpc.FRAME)
            if row in (0, 2):
                out.alpha_composite(frame_without_arms(c, row, col), at)
                continue
            out.alpha_composite(stand.crop((0, 0, lpc.FRAME, SEAM)), at)
            out.alpha_composite(legs.crop((at[0], at[1] + SEAM, at[0] + lpc.FRAME, at[1] + lpc.FRAME)), (at[0], at[1] + SEAM))
    return out


def build_sheet(spec):
    c = lpc.Character(spec["items"], body=spec.get("body", "male"), palette=spec.get("palette"))
    problems = c.license_problems()
    if problems:
        raise SystemExit(f"licence problem: {problems}")
    sheet = Image.new("RGBA", (lpc.FRAME * 9, lpc.FRAME * 4))
    for row, direction in enumerate(lpc.DIRS):
        stand = c.frames("walk", direction)
        # LPC's walk column 0 is the standing pose and is not part of the cycle the compositor returns.
        full = Image.new("RGBA", (lpc.FRAME, lpc.FRAME))
        drawn, _ = c._stack("walk")
        sheets = {p: lpc.sheet(p, c._mapping(item, colour), lpc.ONLY.get(colour)) for _z, p, item, colour, _s in drawn}
        for _z, path, _item, _colour, _stand in drawn:
            full.alpha_composite(sheets[path].crop((0, row * lpc.FRAME, lpc.FRAME, (row + 1) * lpc.FRAME)))
        sheet.alpha_composite(full, (0, row * lpc.FRAME))
        for col, frame in enumerate(stand[:8]):
            sheet.alpha_composite(frame, ((col + 1) * lpc.FRAME, row * lpc.FRAME))
    if spec.get("blood"):
        bloody(sheet, spec["blood"])
    if spec.get("armless"):
        sheet = armless(sheet, spec, c)
    return sheet, c


def main():
    people = os.path.join(OUT, "people")
    os.makedirs(people, exist_ok=True)
    credits = {}
    for name, spec in CAST.items():
        sheet, character = build_sheet(spec)
        sheet.save(os.path.join(people, f"{name}.png"))
        for row in character.credits():
            credits[(row.get("file"), tuple(row.get("authors", [])))] = row
        print("built", name)

    guns.build(OUT)
    arms.build(OUT)

    with open(os.path.join(people, "CREDITS.md"), "w") as fh:
        fh.write("StackDead people, from the Universal LPC Spritesheet Character Generator "
                 "(https://github.com/LiberatedPixelCup/Universal-LPC-Spritesheet-Character-Generator).\n\n")
        for row in credits.values():
            authors = ", ".join(row.get("authors", []))
            licences = " / ".join(row.get("licenses", []))
            fh.write(f"- {row.get('file')}: {authors} ({licences})\n")


if __name__ == "__main__":
    main()
