#!/usr/bin/env python3
"""Write the game's character sheets from LPC art.

The layout is not ours to choose: `components/arcade/stackacres-td/scene.ts` names standing frames
by index ("1", "5", "9", "13") and `lib/stackacres-td/fishing-cast.ts` names the fish and harvest
tags by index, so a sheet has to come out frame for frame like the one it replaces. 48x48 frames,
four to a row, feet on row 44, tags walk/harvest/water/chop/fish/shoot then idle, four frames each (twelve for the player’s rod),
per direction. A character with an eight frame walk appends it and points the walk tags at it, which
is how the player gets a real stride while frame 1 of walk stays the standing pose.

    python3 build.py            # every character in cast.py
    python3 build.py farmer ray # just these
"""
import json
import os
import sys

from PIL import Image, ImageChops

import cast
import hoe_head
import lpc

REPO = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", ".."))
OUT = os.path.join(REPO, "public", "stackacres-td", "characters")

SIZE, COLS, FEET_X, FEET_Y = 48, 4, 24, 44
DIRS = ["down", "up", "left", "right"]
# Where a character stands in an LPC frame: centred, feet on the row below the last one drawn.
GROUND = (32, 62)
# LPC draws people this tall from hat to boot, which is what cast.TARGET_HEIGHT scales down from.
LPC_HEIGHT = 50

# Shrinking 50px art to 31 blends thousands of tones out of LPC's forty, which triples the PNG and
# softens the pixels. Cutting back to a palette undoes both. Transparent pixels are keyed to a
# colour no sprite uses so the palette can carry one transparent index.
COLOURS, KEY = 48, (255, 0, 255)

# Frame holds, kept from the rig so actions keep the timing the game was tuned against.
DURATIONS = {"harvest": [110, 170, 170, 350], "water": [160, 160, 160, 160],
             "chop": [180, 120, 60, 260], "fish": [220, 90, 150, 500],
             "shoot": [150, 250, 200, 250]}
IDLE_MS = [700, 500, 700, 500]
WALK_MS = 150
# The stride's frame hold. At 60ms he plants a foot every 240ms, about Stardew's pace for a farmer
# who covers the same ground per second. At 100ms his feet slid.
STRIDE_MS = 60

# Which LPC animation and which of its frames each of the game's actions is cut from. `tools` are
# added to the character for that action alone, so the hoe only exists while he is hoeing.
ACTIONS = {
    "harvest": dict(poses="pick", tools=[]),
    "water": dict(anim="watering", cols=[0, 1, 4, 5], tools=[("tool_watering_can", None)]),
    "chop": dict(anim="thrust", cols=[1, 3, 5, 5], tools=[("tool_hoe", None)]),
    "fish": dict(custom="tool_rod", cols=[0, 2, 5, 8], tools=[("tool_rod", None)]),
    "shoot": dict(anim="shoot", cols=[1, 3, 6, 7], tools=[("weapon_ranged_bow_normal", None)]),
}
# Picking a crop has no LPC animation, so it is put together from poses LPC does draw: he bends down
# to the plant, grips it, rises with his hands still low as it comes up, and holds it at his chest (lib/stackacres-td/pull.ts
# times the crop to these frames). Facing us, LPC's hurt stumble is a real bend with the hands at the
# ground. Every other way, it is the thrust pose with the body dropped at the hips (`bent`) so the
# reaching hand goes down to the plant. Each entry is (animation, column, drop, lean) in LPC pixels;
# lean is toward the way he faces.
PICK = {
    "down": [("hurt", 1, 0, 0), ("hurt", 2, 0, 0), ("hurt", 1, 0, 0), ("thrust", 3, 0, 0)],
    "up": [("thrust", 4, 2, 0), ("thrust", 4, 5, 0), ("thrust", 4, 2, 0), ("thrust", 3, 0, 0)],
    "left": [("thrust", 4, 2, 1), ("thrust", 4, 5, 2), ("thrust", 4, 2, 1), ("thrust", 3, 0, 0)],
    "right": [("thrust", 4, 2, 1), ("thrust", 4, 5, 2), ("thrust", 4, 2, 1), ("thrust", 3, 0, 0)],
}
# Where LPC's legs start: everything above this row is the body that bends over them.
WAIST = 46


def bent(frame, drop, lean, facing):
    """The body above the hips lowered by `drop` and pushed `lean` toward where he faces."""
    if drop == 0 and lean == 0:
        return frame
    dx = -lean if facing == "left" else lean
    out = Image.new("RGBA", frame.size)
    out.alpha_composite(frame.crop((0, WAIST, frame.width, frame.height)), (0, WAIST))
    out.alpha_composite(frame.crop((0, 0, frame.width, WAIST)), (dx, drop))
    return out


# The overhead swings, all off LPC's one oversize swing sheet: the axe for trees and scrub, the
# pickaxe for rock, and the hoe for breaking ground (the pickaxe with one point cut off, see
# hoe_head.py). Keep the recovery after the strike so the motion streak
# doesn't hang in the air. Two rows per direction in the native grid.
SWING_MS = [80] * 8
SWINGS = {
    "hoe": dict(custom="tool_axe", tools=[("tool_pickaxe", None)], edit=hoe_head.cut),
    "axe": dict(custom="tool_axe", tools=[("tool_axe", None)]),
    "pick": dict(custom="tool_axe", tools=[("tool_pickaxe", None)]),
}
# Only the player swings.
SWINGERS = {"farmer"}
# The fish settles into cupped hands as the farmer straightens.
HOLD_DROP = [5, 3, 1, 0]
HOLD_MS = [140, 90, 90, 600]
HOLDERS = {"farmer"}
# Gather the mesh, spread both arms and lift the rim. In profile finish
# with the forward reach so the net leaves on the water side of the body.
NET_MS = [120, 130, 90, 120]
PLANT_MS = [100, 140, 120, 120]


def place(frame, height, ground=GROUND):
    """One LPC frame in the game's 48x48 box, shrunk to `height` and stood on row 44."""
    k = height / LPC_HEIGHT
    small = lpc.shrink(frame, max(1, round(frame.height * k)))
    x = FEET_X - round(ground[0] * k)
    y = FEET_Y + 1 - round(ground[1] * k)
    pad = Image.new("RGBA", (SIZE * 3, SIZE * 3))
    pad.alpha_composite(small, (SIZE + x, SIZE + y))
    return pad.crop((SIZE, SIZE, SIZE * 2, SIZE * 2))


# LPC's front and back walks barely move the legs, and shrunk to 31px the difference is gone. So
# those two directions keep LPC's upper body (its arm swing and dip) and redraw the legs from the
# standing pose: one leg lifts while the other presses down a pixel, half a cycle apart. Frames 0
# and 4 are the contacts, which is where the scene plays a footstep.
LIFT = ([0, 1, 2, 1, 0, 0, -1, 0], [0, 0, -1, 0, 0, 1, 2, 1])
# A little hop on every step, the way Stardew's farmer bounces: the whole sprite rises as a leg
# passes and lands on the contact frame. LPC's walk dips the body on those same frames instead,
# which is cancelled first (see `hopped`).
HOP = [0, -1, -2, -1, 0, -1, -2, -1]


def hip(stand):
    """The row the legs part at: the highest row from which the gap between them runs to the feet."""
    row = FEET_Y
    while row > 0 and stand.getpixel((FEET_X - 1, row - 1))[3] == 0 and stand.getpixel((FEET_X, row - 1))[3] == 0:
        row -= 1
    return row


def shifted(img, dy):
    out = Image.new("RGBA", img.size)
    out.alpha_composite(img, (0, dy))
    return out


def undipped(walk):
    """LPC's walk frames with its passing dip taken out, so every frame's head sits where frame 0's does."""
    top = walk[0].getbbox()[1]
    return [shifted(f, top - f.getbbox()[1]) for f in walk]


def stepped(walk, stand):
    """Eight 48px walk frames with the legs posed from `stand`, split down the middle at FEET_X."""
    out = []
    HIP = hip(stand)
    # Two rows above the hip come along so a leg pressed down leaves no gap under the hem, but only
    # over the legs themselves: his hands hang in those rows too, and would be drawn twice.
    legs = stand.copy()
    px = legs.load()
    for y in (HIP - 2, HIP - 1):
        for x in range(SIZE):
            if stand.getpixel((x, HIP))[3] == 0:
                px[x, y] = (0, 0, 0, 0)
    for y in range(HIP - 2):
        for x in range(SIZE):
            px[x, y] = (0, 0, 0, 0)
    for i, frame in enumerate(walk):
        upper = frame.crop((0, 0, SIZE, HIP))
        got = Image.new("RGBA", (SIZE, SIZE))
        for (x0, x1), lift in zip(((0, FEET_X), (FEET_X, SIZE)), (LIFT[0][i], LIFT[1][i])):
            got.alpha_composite(legs.crop((x0, HIP - 2, x1, SIZE)), (x0, HIP - 2 - lift))
        got.alpha_composite(upper)
        out.append(got)
    return out


# Only the player walks the map, and a sheet costs texture memory on a phone, so the eight frame
# stride is his. Everyone else keeps the 112 frame sheet the game already loads, except the grocery's
# people, who walk the shop floor all day and are only loaded where the shop is.
STORE_PEOPLE = set(cast.STORE_STAFF) | set(cast.STORE_SHOPPERS)
# The few townsfolk who fish the river from its bank (lib/stackacres-td/npc-townsfolk.ts): the only farm
# action a shopper's sheet carries.
ANGLERS = {"sam", "hugo", "tilly"}
ANGLING = ("fish",)
STRIDES = {"farmer"} | STORE_PEOPLE | set(cast.FARM_HANDS)

# What the grocery's people do, cut from LPC poses (lib/stackacres-td/work-board.ts `Act`): reaching out
# (stocking a shelf, picking produce, taking something off a shelf) is the thrust with the arm out; handing
# something over is the spellcast's hands forward; ringing items through is the hands working at the
# chest; a customer who gives up throws up their hands (emote). Each is (animation, columns, holds).
STORE_ACTS = {
    "reach": ("thrust", [0, 2, 3, 3], [120, 120, 260, 300]),
    "give": ("spellcast", [1, 2, 2, 2], [140, 160, 300, 300]),
    "scan": ("spellcast", [1, 2, 1, 2], [160, 160, 160, 160]),
    "despair": ("emote", [1, 2, 2, 1], [150, 260, 360, 200]),
}
SIT_MS = [900, 900, 900, 900]
INTERIOR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "interior")
# Where LPC's upper body ends and the legs begin, in its 64px frame.
LPC_WAIST = 46


def interior_piece(rel, tx, ty, scale=1.0):
    """A drawing off one of the LPC interior sheets (lpc/interior), trimmed and optionally shrunk."""
    img = Image.open(os.path.join(INTERIOR, rel)).convert("RGBA").crop((tx * 32, ty * 32, tx * 32 + 32, ty * 32 + 32))
    img = img.crop(img.getbbox())
    if scale != 1.0:
        img = img.resize((max(1, round(img.width * scale)), max(1, round(img.height * scale))), Image.LANCZOS)
    return img


def carried(kind):
    """What a member of staff carries in both arms: a crate of stock, or a basket of picked produce."""
    if kind == "crate":
        return interior_piece("Objects/Furniture/Crate.png", 2, 0, 0.8)
    basket = interior_piece("Objects/Small Items/Baskets A.png", 2, 0, 0.55)
    heap = interior_piece("Objects/Small Items/Food/Vegetables A.png", 4, 5, 0.45)
    # The produce sits down in the basket, just its top showing over the rim.
    rise = max(1, heap.height // 3)
    out = Image.new("RGBA", (max(basket.width, heap.width), basket.height + rise))
    out.alpha_composite(heap, ((out.width - heap.width) // 2, 0))
    out.alpha_composite(basket, ((out.width - basket.width) // 2, out.height - basket.height))
    return out


def held_walk(who, d, thing):
    """LPC walk frames with the arms held together at the chest (the spellcast's hands) and `thing` in
    them: in front of the body facing down or sideways, behind it walking away."""
    walk = who.frames("walk", d)
    hold = who.frames("spellcast", d)[2]
    x = {"down": 32, "up": 32, "left": 24, "right": 40}[d]
    out = []
    for frame in walk:
        f = Image.new("RGBA", (lpc.FRAME, lpc.FRAME))
        at = (x - thing.width // 2, LPC_WAIST - thing.height + 4)
        if d == "up":
            f.alpha_composite(thing, at)
        f.alpha_composite(frame.crop((0, LPC_WAIST, lpc.FRAME, lpc.FRAME)), (0, LPC_WAIST))
        f.alpha_composite(hold.crop((0, 0, lpc.FRAME, LPC_WAIST)), (0, 0))
        if d != "up":
            f.alpha_composite(thing, at)
        out.append(f)
    return out


def push_walk(who, d, height):
    """The cart is a separate sprite. Keep both hands level while the legs step."""
    frontal = d in ("down", "up")
    grip = who.frames("spellcast", d)[3] if frontal else who.frames("thrust", d)[5]
    upper = grip.crop((0, 0, lpc.FRAME, 53))  # include the trailing wrist below the waist
    stride = []
    for step in who.frames("walk", d):
        frame = step.copy()
        frame.paste(upper, (0, 0))
        stride.append(place(frame, height))
    if frontal:
        return stepped(stride, place(who.frames("idle", d)[0], height))
    return stride


def strided(frames64, stand64, d, height):
    """Eight 64px walk frames as the game's 48px stride: the dip taken out, front and back legs redrawn
    from the standing pose, and the little hop on every step (see `stepped` and HOP)."""
    stride = undipped([place(f, height) for f in frames64])
    if d in ("down", "up"):
        stride = stepped(stride, place(stand64, height))
    return [shifted(f, dy) for f, dy in zip(stride, HOP)]


def frames_for(name, height):
    """(tag, direction, frames, durations) for every tag the sheet carries, in sheet order."""
    spec = cast.CAST[name]
    base = cast.build(name)
    out = []

    def dressed(tools):
        if not tools:
            return base
        return lpc.Character(spec["items"] + list(tools), body=spec.get("body", "male"),
                             palette=spec.get("palette"))

    for d in DIRS:
        walk = dressed([]).frames("walk", d)          # LPC walk cycle, eight frames
        stand = dressed([]).frames("idle", d)[0]      # the pose he holds between steps
        pick = [walk[0], stand, walk[4], stand]
        out.append(("walk", d, [place(f, height) for f in pick], [WALK_MS] * 4))
    # The grocery's people never farm, so their sheets skip the farm's actions (the first sixteen frames,
    # the walk that holds the standing poses the scene names by index, stay where they are).
    for action, how in ACTIONS.items() if name not in STORE_PEOPLE else ((a, h) for a, h in ACTIONS.items() if a in ANGLING and name in ANGLERS):
        for d in DIRS:
            who = dressed(how["tools"])
            if how.get("poses") == "pick":
                got = [place(bent(who.frames(anim, d)[col].convert("RGBA"), drop, lean, d), height)
                       for anim, col, drop, lean in PICK[d]]
                out.append((action, d, got, DURATIONS[action]))
                continue
            src = (who.custom_frames(how["custom"], d) if "custom" in how
                   else who.frames(how["anim"], d))
            ground = (GROUND[0] + 32, GROUND[1] + 32) if "custom" in how else GROUND
            if action == "fish" and name in HOLDERS:
                # Keep the full LPC cast, including the backswing and recovery. Skip
                # column zero (empty hands). Twelve cells fill three native rows.
                out.append((action, d, [place(f, height, ground) for f in src[1:]], [65] * 12))
                continue
            got = [place(src[min(c, len(src) - 1)], height, ground) for c in how["cols"]]
            out.append((action, d, got, DURATIONS[action]))
    for d in DIRS:
        idle = dressed([]).frames("idle", d)
        out.append(("idle", d, [place(idle[i % len(idle)], height) for i in (0, 1, 0, 1)], IDLE_MS))
    if name in STRIDES:
        for d in DIRS:
            stride = undipped([place(f, height) for f in dressed([]).frames("walk", d)])
            if d in ("down", "up"):
                stride = stepped(stride, place(dressed([]).frames("idle", d)[0], height))
            stride = [shifted(f, dy) for f, dy in zip(stride, HOP)]
            out.append(("stride", d, stride, [STRIDE_MS] * len(stride)))
    if name in SWINGERS:
        for action, how in SWINGS.items():
            for d in DIRS:
                src = dressed(how["tools"]).custom_frames(how["custom"], d, how.get("edit"))
                ground = (GROUND[0] + 32, GROUND[1] + 32)
                out.append((action, d, [place(f, height, ground) for f in src[:8]], SWING_MS))
    if name in STORE_PEOPLE:
        who = dressed([])
        # The apron comes off for a sit down: LPC never drew one seated, and a break is a break.
        unaproned = lpc.Character([i for i in spec["items"] if not i[0].startswith("torso_aprons_apron")],
                                  body=spec.get("body", "male"), palette=spec.get("palette"))
        thing = carried(cast.STORE_STAFF[name]) if cast.STORE_STAFF.get(name) else None
        for d in DIRS:
            stand = who.frames("idle", d)[0]
            if thing is not None:
                out.append(("carry", d, strided(held_walk(who, d, thing), stand, d, height), [STRIDE_MS] * 8))
            if name in cast.STORE_SHOPPERS:
                out.append(("basket", d, push_walk(who, d, height), [STRIDE_MS] * 8))
            for act, (anim, cols, holds) in STORE_ACTS.items():
                if act == "scan" and name in cast.STORE_SHOPPERS:
                    continue                           # only a cashier rings things through
                src = who.frames(anim, d)
                out.append((act, d, [place(src[min(c, len(src) - 1)], height) for c in cols], holds))
            if name in cast.STORE_STAFF:               # shoppers don't take breaks on the staff chair
                sit = unaproned.frames("sit", d)
                out.append(("sit", d, [place(sit[0], height)] * 4, SIT_MS))
    if name in cast.FARM_HANDS:
        who = dressed([])
        thing = carried(cast.FARM_HANDS[name])
        for d in DIRS:
            stand = who.frames("idle", d)[0]
            out.append(("carry", d, strided(held_walk(who, d, thing), stand, d, height), [STRIDE_MS] * 8))
    if name in HOLDERS:
        grip = base.frames("spellcast", "down")[2]
        out.append(("hold", "down", [place(bent(grip, drop, 0, "down"), height) for drop in HOLD_DROP], HOLD_MS))
        for d in DIRS:
            arms = base.frames("spellcast", d)
            release = base.frames("thrust", d)[5] if d in ("left", "right") else arms[5]
            out.append(("net", d, [place(f, height) for f in [arms[2], arms[3], arms[4], release]], NET_MS))
        for d in DIRS:
            # Start with seed cupped, lower the hand, sow and rise again.
            reach = PICK[d][0]
            sow = PICK[d][1]
            cycle = [("spellcast", 2, 0, 0), reach, sow, reach]
            frames = [place(bent(base.frames(anim, d)[col], drop, lean, d), height)
                      for anim, col, drop, lean in cycle]
            out.append(("plant", d, frames, PLANT_MS))
    return out


def packed(frames, width=COLS * SIZE):
    """The grocery's crowd is thirty-odd people on screen at once, so their sheets are kept small: each
    frame cut down to what is drawn in it, a frame drawn twice stored once, and the pieces laid in rows.
    Returns the sheet and, per frame, its rect in the sheet and where the cut sits in the 48px frame, the
    trimmed-frame form Phaser reads from an atlas."""
    placed, seen, rects = [], {}, []
    x = y = row_h = 0
    for img in frames:
        box = img.getbbox() or (0, 0, 1, 1)
        cut = img.crop(box)
        key = (cut.size, cut.tobytes())
        if key not in seen:
            if x + cut.width > width:
                x, y, row_h = 0, y + row_h, 0
            seen[key] = (x, y, cut.width, cut.height)
            placed.append((cut, x, y))
            x += cut.width
            row_h = max(row_h, cut.height)
        rects.append((seen[key], box))
    sheet = Image.new("RGBA", (width, y + row_h))
    for cut, px, py in placed:
        sheet.alpha_composite(cut, (px, py))
    return sheet, rects


def write(name, blocks):
    """The sheet and its Aseprite-shaped JSON, in the layout Phaser's createFromAseprite reads."""
    frames, sheet_frames, tags, rows, row = [], {}, [], [], 0
    for action, d, imgs, holds in blocks:
        first = len(frames)
        for col, (img, ms) in enumerate(zip(imgs, holds)):
            i = len(frames)
            frames.append(img)
            sheet_frames[str(i)] = {
                "frame": {"x": col % COLS * SIZE, "y": (row + col // COLS) * SIZE, "w": SIZE, "h": SIZE},
                "rotated": False, "trimmed": False,
                "spriteSourceSize": {"x": 0, "y": 0, "w": SIZE, "h": SIZE},
                "sourceSize": {"w": SIZE, "h": SIZE}, "duration": ms}
            rows.append((i, col % COLS, row + col // COLS))
        row += -(-len(imgs) // COLS)
        tag = f"{'walk' if action == 'stride' else action}_{d}"
        existing = next((t for t in tags if t["name"] == tag), None)
        if existing:
            existing.update({"from": first, "to": len(frames) - 1})
        else:
            tags.append({"name": tag, "from": first, "to": len(frames) - 1,
                         "direction": "forward", "color": "#000000ff"})
    if name in STORE_PEOPLE:
        sheet, rects = packed(frames)
        for i, ((fx, fy, fw, fh), box) in enumerate(rects):
            sheet_frames[str(i)].update({
                "frame": {"x": fx, "y": fy, "w": fw, "h": fh}, "trimmed": True,
                "spriteSourceSize": {"x": box[0], "y": box[1], "w": fw, "h": fh}})
    else:
        sheet = Image.new("RGBA", (COLS * SIZE, row * SIZE))
        for i, c, r in rows:
            sheet.alpha_composite(frames[i], (c * SIZE, r * SIZE))
    os.makedirs(OUT, exist_ok=True)
    small, clear = paletted(sheet)
    small.save(os.path.join(OUT, f"{name}.png"), transparency=clear, optimize=True)
    with open(os.path.join(OUT, f"{name}.json"), "w") as fh:
        json.dump({"frames": sheet_frames,
                   "meta": {"image": f"{name}.png", "format": "RGBA8888",
                            "size": {"w": sheet.width, "h": sheet.height}, "scale": "1",
                            "frameTags": tags}}, fh, separators=(",", ":"))
    return len(frames), sheet.size


# The licence each piece is used under, most permissive first. Many LPC pieces are offered under
# several licences at once (OGA-BY or CC-BY-SA or GPL); we take the first of these a row offers.
USED_UNDER = ("CC0", "CC-BY 4.0", "CC-BY 3.0", "CC-BY", "OGA-BY 3.0", "OGA-BY-3.0")


def used_under(row):
    got = row.get("licenses", [])
    for want in USED_UNDER:
        for g in got:
            if g == want or g.startswith(want + "+") or (want == "CC-BY" and g == "CC-BY"):
                return g
    return ", ".join(got)


def wardrobe_rows():
    """Credit rows for everything the farmer can wear at the mirror (wardrobe_items.py), on every
    body it is offered on, whether or not the shipped farmer wears it."""
    import wardrobe_items
    rows = []
    for body in wardrobe_items.body_types():
        head = lpc.definition(wardrobe_items.head_for(body))["name"].replace(" ", "_")
        for item in wardrobe_items.all_lpc_items():
            rels = {rel for _z, rel, _c in lpc.layers(item, None, body, head)}
            rows += lpc.credits_for(item, rels)
    return rows


def credits(names):
    """Attribution for every piece of LPC art the built sheets and the farmer's wardrobe use.

    Required: the art is CC0, OGA-BY and CC-BY, and all but CC0 want the authors named somewhere a
    player can find. `components/info/credits-page.tsx` is where that happens; this is the long list
    it points at. Written next to the sheets so it ships."""
    rows = {}
    for name in names:
        spec = cast.CAST[name]
        tools = [t for how in list(ACTIONS.values()) + list(SWINGS.values()) for t in how["tools"]]
        who = lpc.Character(spec["items"] + tools, body=spec.get("body", "male"),
                            palette=spec.get("palette"))
        for row in who.credits():
            rows[row.get("file")] = row
    for row in wardrobe_rows():
        rows[row.get("file")] = row
    licences = {used_under(row) for row in rows.values()}
    authors = sorted({a for row in rows.values() for a in row.get("authors", [])})
    share_alike = sorted(f for f, row in rows.items() if not any(
        any(g.startswith(s) for s in lpc.SAFE_LICENSES) for g in row.get("licenses", [])))
    out = ["# Character art credits", "",
           "The StackAcres people, and everything the farmer can wear at the mirror, are built from the",
           "Universal LPC Spritesheet Character Generator",
           "(https://github.com/LiberatedPixelCup/Universal-LPC-Spritesheet-Character-Generator).",
           "Every layer used is listed below with its authors, the licences it is offered under, and the",
           "one we use it under.", "",
           "## Everyone who drew a piece of it", "", ", ".join(authors), "",
           "## Licences we use the art under", "", ", ".join(sorted(licences)), "",
           "Where a piece is offered under several licences (for example OGA-BY 3.0, CC-BY-SA 3.0 or",
           "GPL 3.0), we use it under the most permissive attribution-only licence it offers.", "",
           "## Changes we made", "",
           "The art is modified: layers are recoloured, composited into one character, shrunk from 64px",
           "frames to about 31px tall and cut to a 48-colour palette. Some frames are rearranged or edited:",
           "the harvest pose bends the body at the hips, the walk's legs are redrawn from the standing pose,",
           "and the overhead hoe swing is the pickaxe swing with one point of its head removed.",
           "Dialogue portraits are enlarged crops of the same LPC characters.", "",
           "## LPC Revised props carried by the cast", "",
           "- Crate: Eliza Wyatt (DeathsDarling), OGA-BY 3.0.",
           "- Baskets A: BlueCarrot16 and Eliza Wyatt (DeathsDarling), OGA-BY 3.0.",
           "  - https://opengameart.org/content/lpc-tailor",
           "- Vegetables A: BlueCarrot16 and Eliza Wyatt (DeathsDarling), OGA-BY 3.0 (CC0 original).",
           "  - https://opengameart.org/content/lpc-meals", ""]
    if share_alike:
        out += ["## Share-alike", "",
                "These are offered under share-alike licences only and are used under them: "
                + ", ".join(share_alike) + ".", ""]
    out += ["## Layer by layer", ""]
    for f, row in sorted(rows.items()):
        out.append(f"- **{f}** - {', '.join(row.get('authors', []))} - "
                   f"{', '.join(row.get('licenses', []))} - used under {used_under(row)}")
        for url in row.get("urls", []):
            out.append(f"  - {url}")
    text = "\n".join(out) + "\n"
    for path in (os.path.join(os.path.dirname(os.path.abspath(__file__)), "CREDITS.md"),
                 os.path.join(OUT, "CREDITS.md")):
        with open(path, "w") as fh:
            fh.write(text)
    return authors, licences


def paletted(img):
    """An RGBA sheet as a palette PNG with one transparent index."""
    alpha = img.getchannel("A").point(lambda v: 255 if v >= 128 else 0)
    rgb = img.convert("RGB")
    rgb.paste(KEY, mask=ImageChops.invert(alpha))
    out = rgb.quantize(colors=COLOURS, method=Image.MEDIANCUT, dither=Image.NONE)
    palette = out.getpalette()
    clear = min(range(COLOURS),
                key=lambda i: sum((palette[i * 3 + c] - KEY[c]) ** 2 for c in range(3)))
    return out, clear


def main(names):
    """Everyone in the cast, except the two LPC cannot dress unless they are asked for by name."""
    names = names or [n for n in cast.CAST if n not in cast.ODD_ONES]
    for name in names:
        count, size = write(name, frames_for(name, cast.TARGET_HEIGHT))
        print(f"{name:9s} {count:3d} frames  {size[0]}x{size[1]}")
    authors, licences = credits(names)
    print(f"\ncredits: {len(authors)} artists, licences {sorted(licences)}")
    strict = [n for n in names for p in [cast.build(n).license_problems()] if p]
    tools = lpc.Character([t for how in list(ACTIONS.values()) + list(SWINGS.values()) for t in how["tools"]])
    share_alike = tools.license_problems()
    if strict:
        print("share-alike only, in a wardrobe:", strict)
    if share_alike:
        print("share-alike only, in a tool:", share_alike)


if __name__ == "__main__":
    raise SystemExit("Run export.py to write LPC sprites in the live animation layout.")
