#!/usr/bin/env python3
"""The StackDead people and guns.

People come from the Universal LPC Spritesheet Character Generator through the compositor the
StackAcres cast already uses (art/stackacres-td/lpc/lpc.py), so the survivor and the zombies are the
same drawn-by-hand pixel people as the rest of the app: a face, hands, clothes and a walk.

    python3 art/stackdead/build.py        # writes public/stackstrike/art/people/ and guns/

One sheet per character, 64x64 frames, nine columns by four rows. The rows are up, left, down, right
(LPC's order); column 0 is the standing pose and columns 1 to 8 are the walk. The guns are small
side-on pixel drawings facing right; the game turns them to the aim.
"""
import json
import os
import random
import sys

from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.abspath(os.path.join(HERE, "..", ".."))
sys.path.insert(0, os.path.join(REPO, "art", "stackacres-td", "lpc"))
import lpc  # noqa: E402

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
                     palette={"hair": "light_brown", "eye": "blue"}, aim=True),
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


# Rows above this line of the frame come from the bow-draw pose (front arm out at shoulder height, a gun arm);
# everything below is the walk, so the legs still stride. Lower than this the pose and the walk disagree about hands.
AIM_SPLIT = 53
AIM_FRAME = 12


def aim_upper(sheet, c):
    """Swaps every frame's head, chest and arms for the aiming pose, keeping the walking legs."""
    for row, direction in enumerate(lpc.DIRS):
        pose = c.frames("shoot", direction)[AIM_FRAME].crop((0, 0, lpc.FRAME, AIM_SPLIT))
        for col in range(9):
            sheet.paste((0, 0, 0, 0), (col * lpc.FRAME, row * lpc.FRAME, (col + 1) * lpc.FRAME, row * lpc.FRAME + AIM_SPLIT))
            sheet.alpha_composite(pose, (col * lpc.FRAME, row * lpc.FRAME))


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
    if spec.get("aim"):
        aim_upper(sheet, c)
    return sheet, c


INK = (22, 22, 28, 255)
PALETTE = {
    "m": (92, 98, 110, 255),   # metal
    "l": (150, 158, 172, 255),  # light metal
    "w": (148, 96, 48, 255),    # wood
    "d": (98, 62, 30, 255),     # dark wood
}

# Each part is (colour, x, y, w, h). Guns face right; `grip` is where the hand holds it and `muzzle` where the shot leaves.
GUNS = {
    "pistol": dict(parts=[("m", 1, 1, 11, 3), ("l", 2, 1, 9, 1), ("m", 2, 4, 6, 1), ("w", 3, 4, 3, 5)], grip=(4, 5), muzzle=(13, 2)),
    "smg": dict(parts=[("m", 7, 2, 14, 4), ("l", 8, 2, 12, 1), ("m", 21, 3, 6, 2), ("m", 11, 6, 3, 6), ("w", 8, 6, 3, 4), ("w", 0, 2, 7, 3), ("d", 0, 4, 6, 2)],
                grip=(9, 6), muzzle=(28, 4)),
    "shotgun": dict(parts=[("m", 12, 2, 20, 2), ("l", 12, 2, 20, 1), ("w", 15, 4, 8, 2), ("m", 8, 2, 5, 4), ("w", 0, 3, 9, 3), ("d", 0, 5, 8, 1)],
                    grip=(10, 4), muzzle=(33, 3)),
}


def draw_gun(spec):
    parts = spec["parts"]
    width = max(x + w for _c, x, _y, w, _h in parts) + 2
    height = max(y + h for _c, _x, y, _w, h in parts) + 2
    fill = {}
    for colour, x, y, w, h in parts:
        for dx in range(w):
            for dy in range(h):
                fill[(x + dx + 1, y + dy + 1)] = PALETTE[colour]
    img = Image.new("RGBA", (width, height))
    px = img.load()
    for (x, y), colour in fill.items():
        px[x, y] = colour
    for x, y in fill:
        for nx, ny in ((x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)):
            if (nx, ny) not in fill and 0 <= nx < width and 0 <= ny < height:
                px[nx, ny] = INK
    return img


def main():
    people = os.path.join(OUT, "people")
    os.makedirs(people, exist_ok=True)
    credits = {}
    for name, spec in CAST.items():
        sheet, character = build_sheet(spec)
        sheet.save(os.path.join(people, f"{name}.png"))
        if name == "survivor":
            # The fist that wraps the grip: the real one from the right-facing aim pose.
            sheet.crop((44, 3 * lpc.FRAME + 31, 50, 3 * lpc.FRAME + 37)).save(os.path.join(OUT, "fist.png"))
        for row in character.credits():
            credits[(row.get("file"), tuple(row.get("authors", [])))] = row
        print("built", name)

    guns = {}
    for name, spec in GUNS.items():
        img = draw_gun(spec)
        img.save(os.path.join(OUT, f"gun-{name}.png"))
        guns[name] = {"w": img.width, "h": img.height, "grip": {"x": spec["grip"][0] + 1, "y": spec["grip"][1] + 1},
                      "muzzle": {"x": spec["muzzle"][0] + 1, "y": spec["muzzle"][1] + 1}}
    with open(os.path.join(OUT, "guns.json"), "w") as fh:
        json.dump(guns, fh, indent=2)

    with open(os.path.join(people, "CREDITS.md"), "w") as fh:
        fh.write("StackDead people, from the Universal LPC Spritesheet Character Generator "
                 "(https://github.com/LiberatedPixelCup/Universal-LPC-Spritesheet-Character-Generator).\n\n")
        for row in credits.values():
            authors = ", ".join(row.get("authors", []))
            licences = " / ".join(row.get("licenses", []))
            fh.write(f"- {row.get('file')}: {authors} ({licences})\n")


if __name__ == "__main__":
    main()
