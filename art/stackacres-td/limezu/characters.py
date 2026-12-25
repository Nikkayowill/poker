"""Every StackAcres person, built from LimeZu's two character generators, and the mirror's wardrobe.

    python3 -I art/stackacres-td/limezu/characters.py <packs dir> <repo root>

Farm hands (anyone who chops, waters, harvests or fishes) and the farmer come from the Modern Farm Farmer
Generator, whose sheets have the farming rows and a matching tool layer for each. Townsfolk come from the Modern
Interiors Character Generator, whose sheets have the social rows (gift, pick up, sit, flinch). Both draw a person
16 x 32 and lay a sheet out the same way: a row per animation, each row right, up, left, down.

Every frame is an 80 x 80 cell with the body's 16 x 32 at (32, 24), so the feet sit 56 px down (FEET_Y) and a
fishing line or axe swing has room. Writes:
- public/stackacres-td/characters/<name>.png + .json: Aseprite-format atlases with the same tag names, in the
  same order, as before (frames 0-15 are the four standing frames per facing, down/up/left/right).
- public/stackacres-td/wardrobe/: catalogue.json, bake.json and a sheet per pickable layer, each laid out exactly
  like farmer.png so the browser bakes a look by stacking them (lib/stackacres/wardrobe/bake.ts).
- Dialogue portraits are not made here: art/stackacres-td/portraits/portraits.py builds them from the Modern UI Portrait Generator.
"""
import json
import os
import subprocess
import sys

import numpy as np
from PIL import Image

BASE, REPO = sys.argv[1], sys.argv[2]
ONLY = set(sys.argv[3:])                  # build just these people, leaving every other sheet and the wardrobe alone
FG = f"{BASE}/mfarm/Farmer_Generator_Pieces/"
FP = FG + "Character Pieces/"
CG = f"{BASE}/mint/2_Characters/Character_Generator/"
OUT = f"{REPO}/public/stackacres-td"
CELL, BX, BY = 80, 32, 24
FEET_Y = BY + 32
SRC_DIR = {"right": 0, "up": 1, "left": 2, "down": 3}
OUT_DIRS = ["down", "up", "left", "right"]

_c = {}
def img(p):
    if p not in _c: _c[p] = Image.open(p).convert("RGBA")
    return _c[p]


# ---- what each tag plays: (sheet row, frames per facing, ms a frame, tool or None). A facing can borrow
# another's frames where the pack draws fewer facings (the Interiors sit has only right and left).
# Where the body's 16 x 32 stands in a tool's cell: (cw - 16) / 2 across, but 8 px above the middle, not in it. Measured
# off the pack's ANIMATIONS_GUIDE_TOOLS.png, which draws the body behind every tool.
TOOL_RISE = 8
TOOLS = {"shovel": ("Tool_Shovel", 48, 96), "axe": ("Tool_Axe", 48, 96), "can": ("Tool_Watering_Can", 48, 96),
         "rod": ("Tool_Fishing_Rod", 80, 96), "rod-wait": ("Tool_Fishing_Rod", 80, 176),
         "rod-pull": ("Tool_Fishing_Rod", 80, 256), "rod-caught": ("Tool_Fishing_Rod", 80, 336)}
FARM = {
    "idle": (1, 6, 160, None), "walk": (2, 6, 100, None),
    # bend to the plant (grip on the 4th frame), pull it free (6th), straighten with it in his hands (8th)
    "harvest": (3, 9, [50, 50, 60, 90, 90, 80, 90, 100, 110], None),
    # swings: three frames, then the blade lands (lib/stackacres-td/swing.ts). The spade bites on the dig row's
    # 4th frame; the axe swing starts at the top of its lift (frame 5 of 10) and lands on the blur.
    "hoe": (4, 9, 80, "shovel"), "pick": (4, 9, 80, "shovel"),
    "chop": (6, 10, 80, "axe", [4, 5, 6, 7, 8, 9]), "axe": (6, 10, 80, "axe", [4, 5, 6, 7, 8, 9]),
    # four beats, the can tipping on the last (lib/stackacres-td/water-pour.ts): lift, raise, tilt, pour
    "water": (5, 14, [120, 120, 120, 160], "can", [2, 4, 5, 7]),
    # the cast's four beats (lib/stackacres-td/fishing-cast.ts): wind-up, swing, release, rod out. The pack's
    # rod draws its own line and float; the game draws the line from the rod tip, so the rod is drawn bare.
    "fish": (7, 9, 110, "rod", [1, 3, 5, 8]),
    # the pack's whole fishing set, a row each: the throw, waiting on the float, pulling with a fish on, bringing it in
    "throw": (7, 9, 90, "rod"), "wait": (8, 6, 170, "rod-wait"), "pull": (9, 2, 110, "rod-pull"), "caught": (10, 9, 100, "rod-caught"),
    # a catch held in both hands in front of him: the harvest's last four frames (lib/stackacres-td/fish-catch.ts)
    "hold": (3, 9, [140, 90, 90, 600], None, [5, 6, 7, 8]),
    "shoot": (7, 9, 90, None),                                       # the cast's arm swing with nothing in hand
    "carry": (2, 6, 100, None),
    # social tags on a farm hand who also fishes: the nearest farm rows
    "basket": (2, 6, 100, None), "give": (3, 9, 80, None), "reach": (3, 9, 80, None), "despair": (1, 6, 220, None),
}
TOWN = {
    "idle": (1, 6, 160, None), "walk": (2, 6, 100, None),
    "give": (10, 10, 90, None),        # the gift row: holds something out
    "reach": (9, 12, 80, None),        # the pick-up row: bends for it
    "scan": (9, 12, 80, None),         # a cashier lifting goods past the till
    "despair": (13, 6, 110, None),     # the hit row: a flinch
    "carry": (2, 6, 100, None),
    "basket": (8, 6, 100, None),       # the push cart row: both hands out on the handle (worksite-crew.ts)
    "sit": (4, 6, 200, None),
}
SIT_FACING = {"right": 0, "left": 1, "down": 0, "up": 1}   # row 4 is six frames facing right, then six left


def source_frames(table, tag, facing):
    """the (row, column, tool) of each frame a tag plays for a facing, and each frame's ms"""
    row, per, ms, tool, *pick = table[tag]
    offsets = pick[0] if pick else list(range(per))
    start = (SIT_FACING[facing] if table is TOWN and tag == "sit" else SRC_DIR[facing]) * per
    durations = ms if isinstance(ms, list) else [ms] * len(offsets)
    return [(row, start + i, tool) for i in offsets], durations


LINE = {(235, 228, 242), (216, 208, 224), (198, 189, 213), (178, 174, 203)}
# where each row of the rod sheet starts in Tool_Fishing_Rod_No_Hook.png, whose 48 px cells are the middle of the 80 px ones
NO_HOOK = {96: 96, 176: 128, 256: 176, 336: 208}


def bare_rod(col, ty):
    """the rod with no line or float, for one 80 px cell: the hookless sheet's pixels, wherever the full sheet draws anything"""
    full = np.asarray(img(FG + "Tools/16x16/Tool_Fishing_Rod.png").crop((col * 80, ty, col * 80 + 80, ty + 80)))
    top = NO_HOOK[ty]
    out = np.zeros_like(full)
    # the two frames of the pull facing away sit 2 px up and left in the hookless sheet
    o = 18 if ty == 256 and col in (2, 3) else 16
    out[o:o + 48, o:o + 48] = np.asarray(img(FG + "Tools/16x16/Tool_Fishing_Rod_No_Hook.png").crop((col * 48, top, col * 48 + 48, top + 48)))
    out[full[..., 3] == 0] = 0
    return Image.fromarray(out)


def bare_can(cell_img):
    """the can alone: the game pours its own water, so the pack's is cleared by colour, then every stray drop"""
    a = np.asarray(cell_img).copy()
    rgb = a[..., :3].astype(int)
    a[rgb[..., 1] > rgb[..., 0] + 50] = 0
    op = a[..., 3] > 0
    seen = np.zeros(op.shape, bool); h, w = op.shape
    pieces = []
    for y in range(h):
        for x in range(w):
            if not op[y, x] or seen[y, x]: continue
            stack, piece = [(y, x)], []
            seen[y, x] = True
            while stack:
                cy, cx = stack.pop(); piece.append((cy, cx))
                for dy in (-1, 0, 1):
                    for dx in (-1, 0, 1):
                        ny, nx = cy + dy, cx + dx
                        if 0 <= ny < h and 0 <= nx < w and op[ny, nx] and not seen[ny, nx]:
                            seen[ny, nx] = True; stack.append((ny, nx))
            pieces.append(piece)
    for piece in sorted(pieces, key=len)[:-1]:
        for cy, cx in piece: a[cy, cx] = 0
    return Image.fromarray(a)


def cell(layers, key, with_tool=True):
    """one 80 x 80 frame: the body layers at (BX, BY), the tool's bigger cell centred on it"""
    row, col, tool = key
    out = Image.new("RGBA", (CELL, CELL))
    for layer in layers:
        out.alpha_composite(layer.crop((col * 16, row * 32, col * 16 + 16, row * 32 + 32)), (BX, BY))
    if tool and with_tool:
        name, cw, ty = TOOLS[tool]
        sheet = img(FG + f"Tools/16x16/{name}.png")
        piece = sheet.crop((col * cw, ty, col * cw + cw, ty + cw))
        if tool == "can": piece = bare_can(piece)
        if tool.startswith("rod"): piece = bare_rod(col, ty)
        out.alpha_composite(piece, (BX - (cw - 16) // 2, BY - (cw - 32) // 2 + TOOL_RISE))
    return out


def plan(table, tags):
    """the frame list (source keys, in order), each frame's ms, and the tags as (name, from, to)"""
    keys, durations, ranges = [], [], []
    for facing in OUT_DIRS:                                  # frames 0-15: standing, four per facing
        frames, ms = source_frames(table, "idle", facing)
        keys += frames[:4]; durations += ms[:4]
    for tag in tags:
        name, facing = tag.rsplit("_", 1)
        frames, ms = source_frames(table, name, facing)
        ranges.append((tag, len(keys), len(keys) + len(frames) - 1))
        keys += frames; durations += ms
    return keys, durations, ranges


def layout(keys):
    """one grid cell per distinct source key, in first-use order"""
    order = list(dict.fromkeys(keys))
    cols = 18
    return order, cols, {k: ((i % cols) * CELL, (i // cols) * CELL) for i, k in enumerate(order)}


def write_atlas(path, layers, table, tags):
    keys, durations, ranges = plan(table, tags)
    order, cols, at = layout(keys)
    rows = (len(order) + cols - 1) // cols
    sheet = Image.new("RGBA", (cols * CELL, rows * CELL))
    for k in order: sheet.alpha_composite(cell(layers, k), at[k])
    sheet.save(path + ".png", optimize=True)
    frames = {str(i): {"frame": {"x": at[k][0], "y": at[k][1], "w": CELL, "h": CELL}, "rotated": False, "trimmed": False,
                       "spriteSourceSize": {"x": 0, "y": 0, "w": CELL, "h": CELL}, "sourceSize": {"w": CELL, "h": CELL},
                       "duration": durations[i]} for i, k in enumerate(keys)}
    meta = {"app": "art/stackacres-td/limezu/characters.py", "image": os.path.basename(path) + ".png", "format": "RGBA8888",
            "size": {"w": sheet.width, "h": sheet.height}, "scale": "1",
            "frameTags": [{"name": n, "from": a, "to": b, "direction": "forward"} for n, a, b in ranges]}
    json.dump({"frames": frames, "meta": meta}, open(path + ".json", "w"), separators=(",", ":"))
    return keys, order, at, sheet


def old_tags(name):
    """the tag names, in frame order, the game had for this person"""
    raw = subprocess.run(["git", "-C", REPO, "show", f"f90e9be8:public/stackacres-td/characters/{name}.json"], capture_output=True, check=True).stdout
    tags = json.loads(raw)["meta"]["frameTags"]
    names = [t["name"] for t in sorted(tags, key=lambda t: t["from"])]
    if "fish_left" in names:                                 # last, so no frame the game already names moves
        names += [f"{beat}_{d}" for beat in FISHING for d in OUT_DIRS]
    return names


FISHING = ("throw", "wait", "pull", "caught")


def rod_tip(key):
    """the end of the rod the pack ties its line to, from his feet: the rod pixel touching the line, furthest from his hands"""
    _, col, tool = key
    name, cw, ty = TOOLS[tool]
    raw = np.asarray(img(FG + f"Tools/16x16/{name}.png").crop((col * cw, ty, col * cw + cw, ty + cw)))
    line = np.zeros(raw.shape[:2], bool)
    for c in LINE:
        line |= np.all(raw[..., :3] == c, axis=-1) & (raw[..., 3] > 0)
    near = np.zeros_like(line)
    for dy in (-1, 0, 1):
        for dx in (-1, 0, 1): near |= np.roll(np.roll(line, dy, 0), dx, 1)
    rod = np.asarray(bare_rod(col, ty))[..., 3] > 0
    ys, xs = np.nonzero(rod & near if (rod & near).any() else rod)
    if len(xs) == 0: return None
    dy = BY - (cw - 32) // 2 + TOOL_RISE - FEET_Y
    far = np.argmax((xs - cw // 2) ** 2 + (ys + dy + 10) ** 2)
    return {"x": int(xs[far] - cw // 2), "y": int(ys[far] + dy)}


# ---- the cast. Farm generator: (body, eyes, outfit, hair, hat). Town generator: (body, eyes, outfit, hair).
# Skin: 2 fair, 3 light, 7 tan, 5 olive, 1 brown, 4 deep (the farm pack's Body_1 is drawn at the wrong size, so farm hands skip it). Town hair is style_colour, colour 1 ginger, 2 light
# brown, 3 brown, 4 dark brown, 5 grey, 6 dark grey, 7 black. The grocery's staff wear the store's green: green
# aprons (23_04) at the tills and on produce, green work clothes for the stockers.
FARM_CAST = {
    "farmer": (3, "Blue", "Dungarees_Black", "Short_Brown_Light", "Straw_Hat_Green"),
    "ray": (4, "Brown", "Laborer_Red", "Balding_Gray", None),               # the old man: from East Preston, grey hair, red work shirt
    "earl": (4, "Brown", "Braces_Orange", "Short_Blue", None),             # the hired hand, in braces
    "dutch": (7, "Brown", "Vest_Brown", "Tuft_Brown_Dark", None),
    "ivy": (3, "Green", "Braces_Green", "Long_Brown_Light", "Straw_Hat_Red"),  # the forager
    "marlowe": (2, "Gray", "Laborer_Blue", "Short_Blue", None),
    "pierre": (3, "Brown", "Vest_Brown_Light", "Short_Gray", None),        # the cook
    "rocco": (7, "Brown", "Dungarees_Red", "Tuft_Blue", None),
    "hugo": (5, "Gray", "Vest_Brown", "Unkept_Gray", None),                # an old angler
    "sam": (4, "Brown", "Braces_Brown", "Unkept_Blue", None),
    "tilly": (7, "Brown", "Dungarees_Violet", "Long_Orange", "Straw_Hat_Violet"),
}
TOWN_CAST = {
    # kiko, maya and uma show as Kito, Mateo and Umar (Kayo's personality board, 2026-12-19): kept their ids, new looks.
    "ada": (4, 3, "01_07", "15_04"), "bruno": (3, 2, "01_04", "01_07"), "cole": (5, 3, "17_01", "03_04"),
    "cora": (7, 3, "03_03", "10_05"), "dale": (3, 2, "20_03", "05_01"), "dev": (7, 3, "16_01", "21_07"),
    "elsie": (2, 2, "14_01", "09_01"), "felix": (2, 5, "13_01", "06_01"), "gemma": (5, 3, "01_01", "24_03"),
    "gus": (3, 6, "01_03", "12_05"), "hank": (1, 3, "19_01", "14_04"), "ines": (7, 3, "23_04", "10_07"),
    "iris": (4, 3, "16_02", "17_07"), "jonah": (2, 2, "14_02", "07_02"), "june": (7, 3, "23_04", "04_03"),
    "kiko": (1, 2, "19_01", "12_07"), "kofi": (4, 3, "08_01", "13_07"), "lena": (2, 2, "13_02", "11_01"),
    "lucia": (3, 5, "23_04", "11_03"), "luis": (7, 3, "07_03", "16_07"), "mabel": (2, 2, "11_01", "11_05"),
    "maya": (7, 3, "33_01", "02_04"), "ned": (3, 2, "20_01", "12_06"), "nell": (3, 5, "23_04", "09_01"),
    "noor": (7, 3, "23_04", "08_07"), "olive": (1, 3, "14_05", "26_05"), "omar": (1, 3, "23_04", "02_07"),
    "otto": (3, 2, "08_01", "18_05"), "pablo": (5, 3, "01_10", "20_04"), "priya": (7, 3, "02_02", "26_07"),
    "quinn": (2, 5, "17_02", "21_01"), "ravi": (7, 3, "23_04", "06_07"), "rhea": (2, 5, "17_03", "15_01"),
    "rosa": (5, 5, "23_04", "11_04"), "sade": (4, 3, "23_04", "24_04"), "theo": (1, 3, "23_04", "06_03"),
    "tomas": (7, 3, "16_02", "07_01"), "uma": (4, 3, "18_01", "22_05"), "vince": (3, 6, "05_01", "22_02"),
    "winnie": (7, 3, "13_01", "17_05"), "wren": (3, 2, "20_03", "11_01"), "yusuf": (1, 3, "02_03", "23_07"),
    "zeke": (1, 3, "17_01", "16_04"),
    # the post office's postman: the Exteriors add-on's postman outfit, with its cap and bag. A role, no name or lines.
    "postman": (3, 2, "Outfit_Postman_16x16.png", "01_03", "Accessory_26_Postman_Hat_and_Bag_16x16.png"),
}


def farm_layers(body, eyes, outfit, hair, hat):
    parts = [FP + f"Bodies/16x16/Body_{body}.png", FP + f"Eyes/16x16/Eyes_{eyes}.png", FP + f"Outfits/16x16/Outfit_{outfit}.png",
             FP + f"Hairstyles/16x16/Hairstyle_{hair}.png"] + ([FP + f"Accessories/16x16/Accessory_{hat}.png"] if hat else [])
    return [img(p) for p in parts]


ADDONS = f"{BASE}/mext/Modern_Exteriors_16x16/Character_Generator_Addons_16x16/"


def town_layers(body, eyes, outfit, hair, *over):
    """the Interiors generator's pieces; `outfit` may be an Exteriors add-on file and `over` more add-on files drawn last"""
    cloth = ADDONS + outfit if outfit.endswith(".png") else CG + f"Outfits/16x16/Outfit_{outfit}.png"
    return [img(CG + f"Bodies/16x16/Body_{body:02d}.png"), img(CG + f"Eyes/16x16/Eyes_{eyes:02d}.png"),
            img(cloth), img(CG + f"Hairstyles/16x16/Hairstyle_{hair}.png")] + [img(ADDONS + f) for f in over]


# ---- the mirror's wardrobe: every Farmer Generator part, by slot. Colours are the pack's own files.
SKINS = {"fair": 2, "light": 3, "tan": 7, "olive": 5, "deep": 4}
SKIN_SWATCH = {"fair": "#ffcbb0", "light": "#ffb893", "tan": "#f0ae80", "olive": "#cdb57a", "deep": "#bb845c"}
EYE_SWATCH = {"Blue": "#4a7bd0", "Brown": "#7a4a2a", "Gray": "#8a8f98", "Green": "#4f9a4a", "Orange": "#d08a3a"}
HAIR_SWATCH = {"Blonde": "#e6c25a", "Blonde_Ash": "#c9b98a", "Blue": "#3a4a78", "Brown_Ash": "#7d6a5a", "Brown_Dark": "#4a3326",
               "Brown_Hazel": "#8a5a32", "Brown_Light": "#a87a4a", "Gray": "#a8a8b0", "Orange": "#e07a2a"}
CLOTH_SWATCH = {"Black": "#3a3f55", "Blue": "#4a6ad0", "Brown": "#7a5236", "Brown_Light": "#b08a5a", "Cyan": "#3ab0c0",
                "Green": "#4f9a4a", "Orange": "#e08a3a", "Red": "#c0443a", "Violet": "#8a5ac0", "Yellow": "#e0c040",
                "Brown_Dull": "#8a7560"}


def wardrobe(keys, order, at, width, height):
    """a layer sheet per part and colour, laid out cell for cell like farmer.png; the catalogue and bake map"""
    wdir = f"{OUT}/wardrobe"
    os.makedirs(f"{wdir}/layers", exist_ok=True)
    for f in os.listdir(f"{wdir}/layers"): os.remove(f"{wdir}/layers/{f}")
    files, items, colours = {}, [], {}

    def layer_sheet(path):
        sheet = Image.new("RGBA", (width, height))
        for k in order: sheet.alpha_composite(cell([img(path)], k, with_tool=False), at[k])
        return sheet

    def add(slot, item, label, colour_ids, path_of, price=None, earned=False):
        entry = {"id": item, "slot": slot, "label": label, "bodies": ["male", "female"], "colours": colour_ids, "price": price}
        if earned: entry["earned"] = True                 # never sold: only Town Revival gives it (lib/stackacres/wardrobe/earned.ts)
        items.append(entry)
        for cid in colour_ids:
            name = f"layers/{item}-{cid}.png"
            layer_sheet(path_of(cid)).save(f"{wdir}/{name}", optimize=True)
            files[f"{item}/{cid}"] = name

    for sid, swatch in SKIN_SWATCH.items(): colours[f"skin-{sid}"] = {"id": f"skin-{sid}", "label": sid.title(), "swatch": swatch}
    add("skin", "skin", "Skin", [f"skin-{s}" for s in SKINS], lambda cid: FP + f"Bodies/16x16/Body_{SKINS[cid[5:]]}.png")
    for e, swatch in EYE_SWATCH.items(): colours[f"eye-{e.lower()}"] = {"id": f"eye-{e.lower()}", "label": e, "swatch": swatch}
    add("eyes", "eyes", "Eyes", [f"eye-{e.lower()}" for e in EYE_SWATCH], lambda cid: FP + f"Eyes/16x16/Eyes_{cid[4:].title()}.png")
    for h, swatch in HAIR_SWATCH.items():
        hid = "hair-" + h.lower().replace("_", "-")
        colours[hid] = {"id": hid, "label": h.replace("_", " ").replace("Blue", "Blue-black"), "swatch": swatch}
    hair_files = sorted(os.listdir(FP + "Hairstyles/16x16"))
    for style in ("Short", "Long", "Tuft", "Unkept", "Balding"):
        avail = [h for h in HAIR_SWATCH if f"Hairstyle_{style}_{h}.png" in hair_files]
        add("hair", f"hair-{style.lower()}", style.replace("Unkept", "Unkempt"), ["hair-" + h.lower().replace("_", "-") for h in avail],
            lambda cid, style=style: FP + f"Hairstyles/16x16/Hairstyle_{style}_{next(h for h in HAIR_SWATCH if 'hair-' + h.lower().replace('_', '-') == cid)}.png")
    for c, swatch in CLOTH_SWATCH.items():
        cid = "cloth-" + c.lower().replace("_", "-")
        colours[cid] = {"id": cid, "label": c.replace("_", " "), "swatch": swatch}
    outfit_files = sorted(os.listdir(FP + "Outfits/16x16"))
    # skin, eyes, hair and the two starter outfits are free; the rest are mid-game Gold buys
    for style, label, price in (("Dungarees", "Dungarees", None), ("Braces", "Braces", None), ("Laborer", "Work shirt", 2000), ("Vest", "Vest", 2000)):
        avail = [c for c in CLOTH_SWATCH if f"Outfit_{style}_{c}.png" in outfit_files]
        add("outfit", f"outfit-{style.lower()}", label, ["cloth-" + c.lower().replace("_", "-") for c in avail],
            lambda cid, style=style: FP + f"Outfits/16x16/Outfit_{style}_{next(c for c in CLOTH_SWATCH if 'cloth-' + c.lower().replace('_', '-') == cid)}.png", price)
    hat_files = sorted(os.listdir(FP + "Accessories/16x16"))
    for style, label, price in (("Straw_Hat", "Straw hat", None), ("Bamboo_Hat", "Wide hat", 5000)):
        avail = [c for c in CLOTH_SWATCH if f"Accessory_{style}_{c}.png" in hat_files]
        add("hat", f"hat-{style.lower().replace('_', '-')}", label, ["cloth-" + c.lower().replace("_", "-") for c in avail],
            lambda cid, style=style: FP + f"Accessories/16x16/Accessory_{style}_{next(c for c in CLOTH_SWATCH if 'cloth-' + c.lower().replace('_', '-') == cid)}.png", price)
    # The pack's one piece the farmer could not wear yet: Fire & Police hand it out once their station is restored.
    add("hat", "hat-gas-mask", "Gas mask", ["cloth-black"], lambda cid: FP + "Accessories/16x16/Accessory_Gas_Mask.png", None, earned=True)
    tools = Image.new("RGBA", (width, height))
    for k in order: tools.alpha_composite(cell([], k), at[k])
    tools.save(f"{wdir}/layers/tools.png", optimize=True)

    default = {"body": "male", "picks": {"skin": {"item": "skin", "colour": "skin-light"}, "eyes": {"item": "eyes", "colour": "eye-blue"},
                                         "hair": {"item": "hair-short", "colour": "hair-brown-light"},
                                         "outfit": {"item": "outfit-dungarees", "colour": "cloth-black"},
                                         "hat": {"item": "hat-straw-hat", "colour": "cloth-green"}}}
    json.dump({"version": 3, "items": items, "colours": colours, "defaultLook": default}, open(f"{wdir}/catalogue.json", "w"), indent=1)
    json.dump({"version": 3, "cell": CELL, "width": width, "height": height, "order": ["skin", "eyes", "outfit", "hair", "hat"],
               "frames": [[at[k][0], at[k][1]] for k in keys], "layers": files, "tools": "layers/tools.png"}, open(f"{wdir}/bake.json", "w"), separators=(",", ":"))
    print(f"wardrobe: {len(items)} items, {len(files)} layer sheets")


os.makedirs(f"{OUT}/characters", exist_ok=True)
cast = {**{n: ("farm", v) for n, v in FARM_CAST.items()}, **{n: ("town", v) for n, v in TOWN_CAST.items()}}
for name, (gen, parts) in sorted(cast.items()):
    if ONLY and name not in ONLY: continue
    tags = old_tags("ada" if name == "postman" else name)       # a new person plays the tags every townsperson does
    if gen == "town" and not any(t.startswith("sit_") for t in tags):
        tags += [f"sit_{d}" for d in OUT_DIRS]                   # anyone in town can take a bench
    layers = farm_layers(*parts) if gen == "farm" else town_layers(*parts)
    keys, order, at, sheet = write_atlas(f"{OUT}/characters/{name}", layers, FARM if gen == "farm" else TOWN, tags)
    if name == "farmer":
        wardrobe(keys, order, at, sheet.width, sheet.height)
        tags = {n: (a, b) for n, a, b in plan(FARM, old_tags("farmer"))[2]}
        for facing in ("down", "up", "left", "right"):
            a, _ = tags[f"water_{facing}"]
            can = np.asarray(cell([], keys[a + 3]))[..., 3] > 0          # the tipped frame
            ys, xs = np.nonzero(can)
            if len(xs) == 0:
                print(f"  SPOUT {facing}: none, the can is behind him"); continue
            dx, dy = {"down": (0, 1), "up": (0, -1), "left": (-1, 0), "right": (1, 0)}[facing]
            tip = np.argmax(xs * dx + ys * dy)
            print(f"  SPOUT {facing}: x {xs[tip] - (BX + 8)}, y {ys[tip] - FEET_Y}")
        # the frames of each fishing beat and where the bare rod ends on each: lib/stackacres-td/fishing-cast.ts
        rig = {beat: {d: {"from": tags[f"{beat}_{d}"][0], "tips": [rod_tip(k) for k in keys[tags[f"{beat}_{d}"][0]:tags[f"{beat}_{d}"][1] + 1]]}
                      for d in OUT_DIRS} for beat in FISHING}
        json.dump(rig, open(f"{REPO}/lib/stackacres-td/fishing-rig.json", "w"), separators=(",", ":"))
    print(f"{name}: {gen}, {len(keys)} frames, {len(order)} cells")
