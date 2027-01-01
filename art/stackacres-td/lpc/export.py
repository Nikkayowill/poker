"""Lay LPC poses into the existing StackAcres animation contract and export portraits."""
import json
import tempfile
from pathlib import Path

from PIL import Image

import build
import cast
import wardrobe

ROOT = Path(build.REPO)
SPRITES = ROOT / "public/stackacres-td/characters"
PORTRAITS = SPRITES.parent / "portraits"
CELL = 80
COLUMNS = 18
FISH_PHASE = {"throw": (1, 2), "wait": (2, 2), "pull": (2, 3), "caught": (3, 3)}

# LPC tool_rod columns in playback order. Column 5 is the release, four
# ticks after the first moving frame. End in the same stance that starts wait.
FARMER_ROD = {
    "fish": [2, 3, 4, 5],
    "throw": [2, 2, 3, 3, 4, 5, 6, 7, 8],
    "wait": [8, 8, 7, 6, 6, 7],
    "pull": [9, 10],
    "caught": [9, 10, 11, 12, 2, 2, 2, 2, 2],
}

cast.CAST["postman"] = dict(
    items=[cast.BODY, ("heads_human_male", None), ("hair_plain", None),
           ("torso_clothes_longsleeve", "sky"), ("legs_pants2", "navy"),
           cast.BOOTS, ("hat_cap_bonnie", "blue")],
    body="male", palette={"body": "amber", "hair": "dark_brown", "eye": "brown"},
)
cast.STORE_SHOPPERS += ("postman",)
build.STORE_PEOPLE = set(build.STORE_PEOPLE) | {"postman"}


def paste_cell(sheet, frame, index):
    """Use the same scale and foot anchor for the entire cast."""
    sheet.alpha_composite(frame, (index % COLUMNS * CELL + 40 - build.FEET_X,
                                  index // COLUMNS * CELL + 56 - build.FEET_Y))


def farmer_motion(contract, native, tags):
    # The 48 old idle/walk cells fit four breaths and eight steps per direction.
    # Preserve the surrounding action IDs and the standing frames used by the UI.
    motion = [t for t in contract["meta"]["frameTags"] if t["name"].startswith(("idle_", "walk_"))]
    start, stop = motion[0]["from"], motion[-1]["to"] + 1
    for tag in motion:
        low, high = tags[tag["name"]]
        tag["from"] = start
        for pose in range(low, high + 1):
            contract["frames"][str(start)]["duration"] = native["frames"][str(pose)]["duration"]
            start += 1
        tag["to"] = start - 1
    assert start == stop

    # Append new actions without shifting the IDs used by the scene.
    for action, durations in (("net", build.NET_MS), ("plant", build.PLANT_MS)):
        for direction in build.DIRS:
            name = f"{action}_{direction}"
            tag = next((t for t in contract["meta"]["frameTags"] if t["name"] == name), None)
            if tag is None:
                first = len(contract["frames"])
                tag = {"name": name, "from": first, "to": first + len(durations) - 1, "direction": "forward"}
                contract["meta"]["frameTags"].append(tag)
            assert tag["to"] - tag["from"] + 1 == len(durations)
            for i, ms in enumerate(durations):
                contract["frames"][str(tag["from"] + i)] = dict(rotated=False, duration=ms)


def export_sprite(name, native_dir):
    contract_path = SPRITES / f"{name}.json"
    contract = json.loads(contract_path.read_text())
    native = json.loads((native_dir / f"{name}.json").read_text())
    source = Image.open(native_dir / f"{name}.png").convert("RGBA")
    tags = {tag["name"]: (tag["from"], tag["to"]) for tag in native["meta"]["frameTags"]}
    if name == "farmer":
        farmer_motion(contract, native, tags)
    frame_count = len(contract["frames"])
    sheet = Image.new("RGBA", (COLUMNS * CELL, ((frame_count + COLUMNS - 1) // COLUMNS) * CELL))
    mapping = list(range(16)) + [1] * (frame_count - 16)
    for tag in contract["meta"]["frameTags"]:
        action, direction = tag["name"].rsplit("_", 1)
        start, end = tag["from"], tag["to"]
        phase = FISH_PHASE.get(action)
        key = f"fish_{direction}" if phase else tag["name"]
        fallback = "walk" if action in {"carry", "basket"} else "idle"
        low, high = tags.get(key, tags[f"{fallback}_{direction}"])
        if name == "farmer" and action in FARMER_ROD:
            columns = FARMER_ROD[action]
            assert len(columns) == end - start + 1 and high - low == 11
            mapping[start:end + 1] = [low + col - 1 for col in columns]
            continue
        if name == "farmer" and action == "harvest":
            # Grip at 160 ms, rise at 340 ms and receive the crop at 510 ms.
            # The net's first pose is the empty two-hand hold in every direction.
            hold = tags[f"net_{direction}"][0]
            mapping[start:end + 1] = [low] * 3 + [low + 1] * 2 + [low + 2] * 2 + [hold] * 2
            continue
        if name == "farmer" and action in build.SWINGS:
            # Build anticipation, accelerate through the blur, hit at 240 ms,
            # then settle. Keep the original total time for each tool.
            durations = [120, 75, 45, 90, 70, 80] if action == "axe" else [120, 75, 45, 90, 70, 80, 80, 80, 80]
            for i, ms in enumerate(durations):
                contract["frames"][str(start + i)]["duration"] = ms
            columns = [0, 2, 4, 5, 6, 7] if action == "axe" else [0, 2, 4, 5, 6, 6, 7, 7, 7]
            assert len(columns) == end - start + 1
            mapping[start:end + 1] = [low + col for col in columns]
            continue
        if phase and key in tags:
            low, high = low + phase[0], min(high, low + phase[1])
        for i in range(start, end + 1):
            mapping[i] = low + int((high - low) * (i - start) / max(1, end - start) + .5)
    for index, ref in enumerate(mapping):
        rect = native["frames"][str(ref)]["frame"]
        frame = source.crop((rect["x"], rect["y"], rect["x"] + rect["w"], rect["y"] + rect["h"]))
        if native["frames"][str(ref)]["trimmed"]:
            offset = native["frames"][str(ref)]["spriteSourceSize"]
            untrimmed = Image.new("RGBA", (build.SIZE, build.SIZE))
            untrimmed.alpha_composite(frame, (offset["x"], offset["y"]))
            frame = untrimmed
        paste_cell(sheet, frame, index)
        old = contract["frames"][index] if isinstance(contract["frames"], list) else contract["frames"][str(index)]
        old.update(frame=dict(x=index % COLUMNS * CELL, y=index // COLUMNS * CELL, w=CELL, h=CELL),
                   trimmed=False, spriteSourceSize=dict(x=0, y=0, w=CELL, h=CELL),
                   sourceSize=dict(w=CELL, h=CELL))
    contract["meta"]["size"] = dict(w=sheet.width, h=sheet.height)
    contract_path.write_text(json.dumps(contract, separators=(",", ":")))
    sheet.save(SPRITES / f"{name}.png", optimize=True)
    if name == "ray":
        sheet.save(ROOT / "public/stackacres/films/ray.png", optimize=True)
    if name == "farmer":
        (SPRITES.parent / "wardrobe/lpc/frame-map.json").write_text(json.dumps(mapping))


def export_portrait(name):
    character = cast.build(name)
    def bust(direction, pose):
        source = character.frames("idle", direction)[pose].convert("RGBA")
        limit = source.getbbox()[1]
        # Centre face and shoulders in the existing dialogue frame at 2x pixel scale.
        return source.crop((16, limit, 48, limit + 32)).resize((64, 64), Image.Resampling.NEAREST)

    front = [bust("down", i) for i in (0, 1)]
    left, right = bust("left", 0), bust("right", 0)
    nod = (0, 0, 1, 2, 2, 1, 0, 1, 0, 0)
    shake = (0, -1, -1, 0, 1, 1, 0, -1, 0, 0)
    sheet = Image.new("RGBA", (640, 192))
    for col in range(10):
        sheet.alpha_composite(front[col % 2], (col * 64, 0))
        cell = Image.new("RGBA", (64, 64))
        cell.alpha_composite(front[0], (0, nod[col] * 2))
        sheet.alpha_composite(cell, (col * 64, 64))
        sheet.alpha_composite({-1: left, 0: front[0], 1: right}[shake[col]], (col * 64, 128))
    sheet.save(PORTRAITS / f"{name}-sheet.png", optimize=True)
    if name == "ray":
        for mood, image, shift in [
            ("neutral", front[0], 0), ("happy", front[0], -2), ("sad", front[1], 2),
            ("angry", left, 0), ("surprised", front[1], -2), ("tired", right, 2),
        ]:
            still = Image.new("RGBA", (64, 64))
            still.alpha_composite(image, (0, shift))
            still.save(PORTRAITS / f"ray-{mood}.png", optimize=True)


def export_clerk():
    folder = SPRITES.parent / "areas/grocery"
    atlas = json.loads((folder / "anims.json").read_text())
    animation = next(anim for anim in atlas["anims"] if (anim["x"], anim["y"]) == (80, 336))
    target = Image.open(folder / "anims.png").convert("RGBA")
    frames = cast.build("june").frames("idle", "down")
    for index, name in enumerate(dict.fromkeys(animation["frames"])):
        rect = atlas["frames"][name]["frame"]
        width, height = rect["w"], rect["h"]
        pose = frames[index % len(frames)].convert("RGBA")
        cropped = pose.crop(pose.getbbox())
        scale = min(width / cropped.width, height / cropped.height)
        cropped = cropped.resize((round(cropped.width * scale), round(cropped.height * scale)), Image.Resampling.NEAREST)
        cell = Image.new("RGBA", (width, height))
        cell.alpha_composite(cropped, ((width - cropped.width) // 2, height - cropped.height))
        target.paste(cell, (rect["x"], rect["y"]))
    target.save(folder / "anims.png", optimize=True)


def main():
    names = sorted(path.stem for path in SPRITES.glob("*.json"))
    with tempfile.TemporaryDirectory() as stage:
        build.OUT = stage
        wardrobe.OUT = str(SPRITES.parent / "wardrobe/lpc")
        wardrobe.FIXTURES = str(Path(stage) / "fixtures")
        build.main(names)
        wardrobe.main()
        (SPRITES / "CREDITS.md").write_text((Path(stage) / "CREDITS.md").read_text())
        for name in names:
            export_sprite(name, Path(stage))
            export_portrait(name)
        export_clerk()


if __name__ == "__main__":
    main()
