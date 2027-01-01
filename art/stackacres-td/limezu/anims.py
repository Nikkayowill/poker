"""The looping animations each area plays on top of its props: fire in the grate, steam off a cup, boats rocking at
the quay, washing on the line, a cat asleep by the fire. Every frame is the pack's own animated sheet.

    python3 -I art/stackacres-td/limezu/anims.py <packs dir> <repo root>

writes public/stackacres-td/areas/<area>/anims.png and anims.json for every area: a Phaser hash atlas whose extra
`anims` list says where each loop sits (components/arcade/stackacres-td/ambient-anim.ts plays them). Run it after the
area exporters, because a loop laid over a prop finds that prop by its pixels in the area's props sheet.
"""
import json
import os
import sys

import numpy as np
from PIL import Image

sys.path.insert(0, os.path.dirname(__file__))
from homestead_debris import spring_oak

BASE, REPO = sys.argv[1], sys.argv[2]
T = 16
MI = f"{BASE}/mint/3_Animated_objects/16x16/spritesheets/animated_"
EA = f"{BASE}/mext/Modern_Exteriors_16x16/Animated_16x16/Animated_sheets_16x16/"
FA = f"{BASE}/mfarm/16x16/Animated_16x16/Animated_sheets_16x16/"
ES = f"{BASE}/mext/Modern_Exteriors_16x16/Modern_Exteriors_Complete_Singles_16x16/"
AREAS = ["homestead", "city", "empire", "roadside", "thicket", "barn", "workshop", "farmhouse", "grocery", "lounge", "gym", "postoffice", "elevator", "generalstore", "salebarn", "restaurant"]


def strip(path, fw, fh=None, row=0, take=None):
    """the frames of a horizontal strip, fw wide"""
    sheet = Image.open(path).convert("RGBA")
    fh = fh or sheet.height
    n = sheet.width // fw
    frames = [sheet.crop((i * fw, row * fh, i * fw + fw, row * fh + fh)) for i in range(n)]
    return frames[take[0]:take[1]] if take else frames


def same(a, b):
    """two pictures alike in every visible pixel (fully clear pixels may carry any colour)"""
    if a.size != b.size: return False
    A, B = np.asarray(a).copy(), np.asarray(b).copy()
    A[A[..., 3] == 0] = 0; B[B[..., 3] == 0] = 0
    return np.array_equal(A, B)


def union_box(frames):
    boxes = [f.getbbox() for f in frames if f.getbbox()]
    return min(b[0] for b in boxes), min(b[1] for b in boxes), max(b[2] for b in boxes), max(b[3] for b in boxes)


def trimmed(im):
    box = im.getbbox()
    return im.crop(box), box


def best_offset(S, A):
    """where frame A's canvas sits in static S's canvas so the most opaque pixels agree, and the share of the
    static's opaque pixels that agree there"""
    sh, sw = S.shape[:2]; ah, aw = A.shape[:2]
    sop = S[..., 3] > 0; aop = A[..., 3] > 0
    best = (0, 0, -1)
    for dy in range(-ah + 1, sh):
        for dx in range(-aw + 1, sw):
            y0, y1, x0, x1 = max(0, dy), min(sh, dy + ah), max(0, dx), min(sw, dx + aw)
            if y1 <= y0 or x1 <= x0: continue
            s_ = S[y0:y1, x0:x1]; a_ = A[y0 - dy:y1 - dy, x0 - dx:x1 - dx]
            both = (s_[..., 3] > 0) & (a_[..., 3] > 0)
            score = int((both & np.all(s_[..., :3] == a_[..., :3], axis=-1)).sum())
            if score > best[2]: best = (dx, dy, score)
    return best[0], best[1], best[2] / max(1, min(int(sop.sum()), int(aop.sum())))


class Area:
    def __init__(self, name):
        self.name = name
        self.dir = f"{REPO}/public/stackacres-td/areas/{name}"
        self.area = json.load(open(f"{self.dir}/area.json"))
        self.loops = []
        self.shakes = {}
        self._props = None

    def props_pictures(self):
        """each prop with its picture cut from the area's props sheet"""
        if self._props is None:
            sheet = Image.open(f"{self.dir}/props.png").convert("RGBA")
            atlas = json.load(open(f"{self.dir}/props.json"))["frames"]
            self._props = []
            for p in self.area["props"]:
                if p.get("atlas") or p["frame"] not in atlas: continue
                f = atlas[p["frame"]]["frame"]
                pic = sheet.crop((f["x"], f["y"], f["x"] + f["w"], f["y"] + f["h"]))
                if p.get("scale", 1) != 1: continue
                self._props.append((p, pic))
        return self._props

    def add(self, frames, left, top, base, ms, **kw):
        """a loop whose (union-trimmed) frames' top-left lands on map pixel (left, top), sorted at `base`"""
        box = union_box(frames)
        cut = [f.crop(box) for f in frames]
        w, h = cut[0].size
        x = int(round(left + w / 2))
        self.loops.append({"pics": cut, "x": x, "y": int(round(base)), "ax": x - int(round(left)), "ay": int(round(base)) - int(round(top)),
                           "ms": ms, **kw})

    def at(self, frames, cx, foot, ms, lift=0, z=0.0, **kw):
        """a free-standing loop, its bottom-middle on map pixel (cx, foot); `lift` raises it onto a table top"""
        box = union_box(frames)
        w, h = box[2] - box[0], box[3] - box[1]
        self.add(frames, cx - w / 2, foot - lift - h, foot + z, ms, **kw)

    def over(self, static, frames, ms, need=1, **kw):
        """lays the loop over every prop drawn with `static`, at the offset where its first frame best matches the
        static picture pixel for pixel; refuses a loop whose art doesn't match (share of the smaller picture's pixels)"""
        want, sbox = trimmed(static)
        dx, dy, share = best_offset(np.asarray(static), np.asarray(frames[0]))
        if share < 0.6:
            if need: raise SystemExit(f"{self.name}: the loop's first frame matches only {share:.0%} of {static.size} static")
            print(f"  {self.name}: skipped a loop matching only {share:.0%} of its {static.size} static"); return 0
        box = union_box(frames)
        hits = 0
        for p, pic in self.props_pictures():
            got, gbox = trimmed(pic)
            if not same(got, want): continue
            canvas_l = p["x"] - p["ax"] + gbox[0] - sbox[0]
            canvas_t = p["y"] - p["ay"] + gbox[1] - sbox[1]
            self.add(frames, canvas_l + dx + box[0], canvas_t + dy + box[1], p["y"] + 0.5, ms, **kw); hits += 1
        if hits < need: raise SystemExit(f"{self.name}: found {hits} props to animate, wanted {need}")
        print(f"  {self.name}: {hits} over {static.size}, offset {dx},{dy}, match {share:.0%}")
        return hits

    def shakes_for_trees(self, folder, sheets):
        """the pack's shake frames for every tree picture on the map, keyed by its props-sheet frame, cropped and
        flipped to sit exactly where that picture does: played once when the tree is struck"""
        atlas = json.load(open(f"{self.dir}/props.json"))["frames"]
        sheet = Image.open(f"{self.dir}/props.png").convert("RGBA")
        def cut(name):
            r = atlas[name]["frame"]; return sheet.crop((r["x"], r["y"], r["x"] + r["w"], r["y"] + r["h"]))
        pics = {}
        timber = [p for zone in self.area.get("timber", {}).values() for p in zone]
        for p in self.area["props"] + timber:
            if p.get("atlas") or p["frame"] in pics: continue
            whole = cut(p["frame"])
            if p.get("sway"):                                   # trunk and crown are drawn apart: put them back together
                crown = cut(p["sway"]["frame"])
                if crown.size != whole.size: continue
                whole = whole.copy(); whole.alpha_composite(crown)
            pics[p["frame"]] = whole
        for tree in sheets:
            path = f"{FA}Trees_{tree}_Shake_16x16.png"
            if not os.path.exists(path): continue
            static = Image.open(f"{folder}/Tree_{tree}_16x16.png").convert("RGBA")
            frames = strip(path, static.width, static.height)
            if self.name == "homestead" and tree == "Oak_Brown_Big":
                static = spring_oak(static)
                frames = [spring_oak(frame) for frame in frames]
            for flip in (False, True):
                st = static.transpose(Image.FLIP_LEFT_RIGHT) if flip else static
                fr = [f.transpose(Image.FLIP_LEFT_RIGHT) for f in frames] if flip else frames
                for name, pic in pics.items():                  # trees go on the map on their whole canvas, untrimmed
                    if same(pic, st):
                        self.shakes[name] = fr
        print(f"  {self.name}: shake frames for {len(self.shakes)} tree pictures")

    def write(self):
        pics, specs, x, rowh = [], [], 0, 0
        names = {}
        for i, loop in enumerate(self.loops):
            ids = []
            for j, pic in enumerate(loop.pop("pics")):
                key = pic.tobytes() + bytes(pic.size)
                if key not in names:
                    names[key] = f"a{len(names)}"; pics.append((names[key], pic))
                ids.append(names[key])
            specs.append({"frames": ids, **loop})
        shakes = {}
        for prop_frame, frames_ in self.shakes.items():
            ids = []
            for pic in frames_:
                key = pic.tobytes() + bytes(pic.size)
                if key not in names:
                    names[key] = f"a{len(names)}"; pics.append((names[key], pic))
                ids.append(names[key])
            shakes[prop_frame] = ids
        SHEET_W, place, y = 2048, {}, 0
        for name, pic in sorted(pics, key=lambda q: -q[1].height):
            if x + pic.width > SHEET_W: x, y, rowh = 0, y + rowh + 1, 0
            place[name] = (x, y); x += pic.width + 1; rowh = max(rowh, pic.height)
        sheet = Image.new("RGBA", (SHEET_W if y else max(1, x), max(1, y + rowh)))
        frames = {}
        for name, pic in pics:
            px, py = place[name]
            sheet.paste(pic, (px, py))
            frames[name] = {"frame": {"x": px, "y": py, "w": pic.width, "h": pic.height}, "rotated": False, "trimmed": False,
                            "spriteSourceSize": {"x": 0, "y": 0, "w": pic.width, "h": pic.height}, "sourceSize": {"w": pic.width, "h": pic.height}}
        sheet.save(f"{self.dir}/anims.png", optimize=True)
        json.dump({"frames": frames, "meta": {"image": "anims.png", "size": {"w": sheet.width, "h": sheet.height}}, "anims": specs, "shakes": shakes},
                  open(f"{self.dir}/anims.json", "w"), separators=(",", ":"))
        print(f"{self.name}: {len(specs)} loops, {len(pics)} frames, sheet {sheet.width}x{sheet.height}")


NIGHT = [18, 7]
fire = lambda: strip(f"{EA}Flame_1_16x16.png", 16)
cat = lambda: strip(f"{MI}cat.png", 48)
coffee = lambda: strip(f"{MI}coffee.png", 16)
lantern = lambda: strip(f"{EA}Camping_Lantern_1.png", 48)
wall_candle = lambda: strip(f"{MI}wall_candle.png", 16)
candle = lambda: strip(f"{MI}candle.png", 16)


def farmhouse(a):
    """Each loop belongs to a piece the player can move (`on`), so it is placed from that piece's top left square."""
    a.at(fire(), T, 13, 120, z=1, on="fireplace")                         # the fire in the grate
    a.at(coffee(), T + 8, T - 1, 180, lift=11, z=3, on="counter")         # a cup steaming on the kitchen counter


def barn(a):
    a.at(cat(), 15 * T + 8, 6 * T - 2, 260)                               # the barn cat in the aisle
    a.at(lantern(), 19 * T + 4, 7 * T - 1, 160, lift=11, z=3, hours=NIGHT)  # a lantern on Ray's counter after dark


def workshop(a):
    a.at(coffee(), 12 * T + 8, 4 * T - 1, 180, lift=8, z=3)              # a cup going cold on the paint bench
    a.at(lantern(), 13 * T + 6, 9 * T - 1, 160, lift=11, z=3, hours=NIGHT)  # the work lamp on the cutting bench


def lounge(a):
    a.at(fire(), 13 * T, 2 * T + 13, 120, z=1)                            # the fire in the grate, on the door's axis
    for x in (13 * T - 56, 13 * T + 56): a.at(wall_candle(), x, 2 * T - 2, 220, depth=2 * T)   # sconces either side


def grocery(a):
    # Placeholder cells for the LPC clerk. export.py redraws this loop from June.
    placeholders = []
    for i in range(6):
        frame = Image.new("RGBA", (16, 32))
        frame.paste((i, 1, 1, 255), (0, 0, 16, 26))
        placeholders.append(frame)
    a.at(placeholders, 5*T, 21*T, 210)
    a.at(strip(f"{MI}grocery_store_ticket_machine.png", 16), 10*T+8, 22*T, 330)
    a.at(coffee(), 25 * T, 17 * T - 1, 180, lift=11, z=3)                 # the manager's cup on the desk


def elevator(a):
    a.at(coffee(), 13 * T, 7 * T - 1, 180, lift=11, z=3)                  # the miller's cup on the counter
    a.at(cat(), 2 * T + 8, 5 * T - 2, 260)                                # the mill cat, watching the grain bins
    a.at(lantern(), 6 * T + 4, 7 * T - 1, 160, lift=11, z=3, hours=NIGHT)  # a lantern by the ledger after dark
    for x in (3 * T, 16 * T): a.at(wall_candle(), x, 2 * T - 2, 220, depth=2 * T)


def generalstore(a):
    a.at(coffee(), 13.4 * T, 7 * T - 1, 180, lift=11, z=3)                # a cup beside the till
    for x in (7 * T, 13 * T): a.at(wall_candle(), x, 2 * T - 2, 220, depth=2 * T)


def salebarn(a):
    # Idle bands from Modern Farm, one animal in each sale pen.
    for x, breed, size, direction, speed in ((2.5, "Pigs/Pig_Pink", 32, 0, 235),
                                             (6.5, "Cows/Cow_Caramel", 48, 3, 280),
                                             (10.5, "Pigs/Pig_Spotted_Pink", 32, 2, 210)):
        first = 6 * direction
        frames = strip(f"{BASE}/mfarm/16x16/Animals_16x16/{breed}_16x16.png", size, size, 1, (first, first + 6))
        a.at([frame for frame in frames if frame.getbbox()], int(x * T), 5 * T + 5, speed)
    a.at(cat(), 15 * T + 8, 6 * T - 2, 260)                               # the barn cat in the aisle
    a.at(lantern(), 19 * T + 4, 7 * T - 1, 160, lift=11, z=3, hours=NIGHT)  # a lantern on the dealer's counter after dark


def restaurant(a):
    a.at(strip(f"{MI}fishmonger_fish_tank.png", 48), 38*T+8, 17*T, 240)
    a.at(coffee(), 21 * T, 20 * T - 1, 180, lift=11, z=3)                 # the owner's cup on the desk


ME = f"{BASE}/mext/Modern_Exteriors_16x16/ME_Theme_Sorter_16x16"
SF = f"{BASE}/mfarm/16x16/Single_Files_16x16"
def single(theme, name): return Image.open(f"{ME}/{theme}/ME_Singles_{name}.png").convert("RGBA")


def homestead(a):
    a.shakes_for_trees(f"{SF}/Trees_16x16", [f"{k}_{c}_{s}" for k in ("Oak", "Pine", "Birch") for c in ("Green", "Blue_Green", "Dark_Green", "Brown", "Yellow", "Blue")
                                             for s in ("Small", "Medium", "Big", "Huge")])


def city(a):
    # Reuse the prop image itself for opaque moving silhouettes (no static rotor,
    # old hull or statue showing through the transparent parts of later frames).
    def replace(frame, sheet, width, ms):
        for p in a.area["props"]:
            if p["frame"] == frame:
                a.at(strip(f"{EA}{sheet}_16x16.png", width), p["x"], p["y"], ms, replaces=frame)

    replace("c108_0", "Garden_Fountain_4", 48, 145)
    replace("district-mill", "Additional_Houses_Wind_Mill", 64, 155)
    replace("c168_0", "Boat_1_right_1", 64, 210)
    replace("c170_0", "Fishing_Boat_left", 80, 225)
    replace("c166_0", "Buoy_1", 16, 185)
    # These three effects ship on opaque teal backgrounds. Preserve
    # the moving pixels over the actual river, including its reflections.
    def river_frames(name,width):
        result = []
        for pic in strip(f"{EA}{name}.png",width):
            pixels = np.array(pic)
            pixels[(pixels[:,:,:3]==[60,163,178]).all(axis=2),3] = 0
            result.append(Image.fromarray(pixels))
        return result

    fall = next(p for p in a.area["props"] if p["frame"]=="district-falls")
    falling = river_frames("Waterfall_16x16",48)
    left,top,_,_ = union_box(falling)
    a.add(falling,fall["x"]-fall["ax"]+left,fall["y"]-fall["ay"]+top,fall["y"],125,replaces=fall["frame"])
    lamps = strip(f"{EA}Street_Lamp_2_16x16.png", 80)

    def spots(sheet, width, ms, coords, **kw):
        frames = river_frames(sheet,width) if sheet.startswith(("Fishes_","Bubbles_")) else strip(f"{EA}{sheet}.png",width)
        for x, y in coords:
            a.at(frames, x, y, ms, **kw)

    # The clock tower overlooks the market. Sheets begin at one
    # o'clock, and the pivot is pixel (32, 24) before trimming.
    for hand in ("Hours", "Minutes"):
        frames = strip(f"{EA}School_Clock_Tower_Hand_{hand}_16x16.png", 64)
        frames = frames[-1:] + frames[:-1]
        left, top, _, _ = union_box(frames)
        a.add(frames, 1112-32+left, 424-24+top, 560, 1000, clock=hand.lower())

    # The school plinth is wider than the fire station's pavement.
    for n, x in [(2, 1636), (1, 1874)]:
        flags = strip(f"{EA}School_Flag_{n}_16x16.png", 48)
        a.at([f.crop((0, 0, 48, 102)) for f in flags], x, 1440, 165)
    spots("Drinking_Fountain_2_loop_3-6", 32, 170, [(1040, 739)])
    spots("Beach_Floating_Rock_Moss_3_16x16", 16, 220,
          [(680, 982), (941, 987), (580, 331), (566, 1146), (850, 1750)])

    # Performers play on the two pedestrian plazas, clear of traffic.
    spots("Pigeon_16x16",16,160,[(848,616),(923,628),(754,850),(1694,1077)],hours=[6,19])
    spots("Pigeon_2_16x16",16,180,[(826,625),(762,851),(938,636)],hours=[6,19])
    spots("Crow_idle_Left_16x16",32,210,[(1636,143),(1247,237),(961,866)])
    spots("Subway_Busker_1_16x16",32,140,[(960,590)],hours=[9,19])
    spots("Graveyard_Candle_1_16x16",16,135,[(1240,240),(1280,244),(1217,294)],hours=NIGHT)
    spots("Billboard_1",80,245,[(1488,1188)])
    spots("Park_Swing_1",48,180,[(1500,1218)])
    spots("Spring_Swing_1",32,165,[(1432,1210)])
    spots("Spring_Swing_2",32,195,[(1500,420)])
    spots("Garden_Fountain_1_16x16",32,150,[(1642,1108)])
    spots("Bubbles_16x16", 16, 180, [(681, 965), (840, 975), (600, 244), (552, 1266)], flat=True)
    spots("Fishes_1_16x16", 32, 195, [(730, 986), (650, 569)], drift={"x": 30, "y": 5, "ms": 9200}, flat=True)
    spots("Fishes_2_16x16", 32, 160, [(903, 936), (740, 1430)], drift={"x": 22, "y": 6, "ms": 7300}, flat=True)
    spots("Beach_Water_Buoy_1_16x16", 32, 195, [(670, 923), (958, 970)])
    spots("Fishing_Boat_left_2_16x16", 80, 235, [(852, 1792)], drift={"x": 10, "y": 1, "ms": 11400})

    # A single traffic clock controls the pedestrian lights and the car's stop.
    lights = [single("3_City_Props_Singles_16x16", f"City_Props_16x16_Traffic_Light_{n}") for n in (4, 3, 2)]
    for x in (1322, 1714):
        a.at(lights, x, 826, 1000, signal=True)
    for index, colour in enumerate(("blue", "red", "grey")):
        car = Image.open(f"{EA}../Vehicles_16x16/Cars_16x16/Car_classic_{colour}_complete_.png").convert("RGBA")
        # Twelve headings, starting west and turning through south.
        frames = []
        for left, right, top in [(0,64,465),(64,128,465),(128,176,465),(208,240,465),
                                 (160,224,400),(96,160,400),(0,48,400)]:
            pic = car.crop((left, top, right, top+63))
            pic = pic.crop(pic.getbbox())
            canvas = Image.new("RGBA", (64, 64))
            canvas.paste(pic, ((64-pic.width)//2, (64-pic.height)//2))
            frames.append(canvas)
        down, up = frames[:4], frames[4:]
        frames = down + [f.transpose(Image.FLIP_LEFT_RIGHT) for f in down[2::-1]]
        frames += [f.transpose(Image.FLIP_LEFT_RIGHT) for f in up[:2]] + up[::-1]
        a.at(frames, 1968, 756, 100, traffic=index)

    # The pack numbers the terracotta coach 5 and its matching door 1.
    # Mirror the assembled coach so passengers board from the north curb.
    coach = single("10_Vehicles_Singles_16x16","Vehicles_16x16_Bus_Right_5")
    frames = []
    for door in strip(f"{EA}Bus_Door_1.png",48):
        pic = coach.copy()
        pic.alpha_composite(door,(48,16))
        frames.append(pic.transpose(Image.FLIP_LEFT_RIGHT))
    a.at(frames,1620,763,85,bus=True)

    gulls = strip(f"{EA}Beach_Seagull_Idle_Left_16x16.png", 32)
    for (x, y) in [(50.2, 57.2), (51.6, 61.0), (46.0, 53.0)]:                            # gulls on the pier and quay
        a.at(gulls, x * T, y * T, 240)

    # Native opening strips use their first half for opening, second for
    # closing. Drive the first half in both directions from the farmer's feet.
    for tag, name, width, left, top, base in [
        ("mall","Shopping_Center_Door_2_Left",64,1664,256,304),
        ("mall","Shopping_Center_Door_2",64,1760,256,304),
        ("bakery","Floor_Modular_Buildings_1_Door_Bakery_16x16",48,1736,624,656),
        ("grocery","Market_Door_1",16,1560,608,640),
        ("gym","Floor_Modular_Buildings_1_Door_Gym_16x16",48,1576,992,1024),
        ("restaurant","Floor_Modular_Buildings_1_Door_2_16x16",32,1256,560,592),
        ("generalstore","Floor_Modular_Buildings_1_Door_3_16x16",48,1160,1360,1392),
        ("elevator","Floor_Modular_Buildings_1_Door_3_16x16",48,1320,1344,1376),
        ("postoffice","Post_Office_Door_1_16x16",32,1325,289,320),
        ("postoffice","Post_Office_Door_1_16x16",32,1363,289,320),
    ]:
        frames = strip(f"{EA}{name}.png", width, take=(0,7))
        dx,dy,_,_ = union_box(frames)
        a.add(frames,left+dx,top+dy,base,65,door=tag,depth=base+.1)

    for n,width in [(1,32),(4,48),(5,64)]:
        replace(f"district-fountain-{n}",f"Garden_Fountain_{n}",width,145)
    spots("Garden_Fountain_2_16x16",32,155,[(722,445)])
    spots("Park_Swing_2",48,165,[(1472,1216)])
    spots("Spring_Swing_2",32,180,[(1480,1252)])
    spots("Subway_Busker_2_16x16",32,135,[(1662,367)],hours=[7,20])
    spots("Pigeon_2_16x16",16,190,[(1678,380),(1312,674),(998,536),(1512,1116),(322,704)])
    # Rooftop washing must paint after its host facade.
    washing = strip(f"{EA}Clothes_Hanging_1_16x16.png",64)
    for x,y in [(1168,932),(1168,972)]:
        a.at(washing,x,y,180,depth=1136.25)
    spots("Beach_Seagull_Idle_Right_16x16",32,205,[(965,1008),(660,1014)])
    spots("Billboard_1",80,315,[(1908,181),(1496,864)])
    for p in a.area["props"]:
        if p["frame"]=="district-Street_Lamp_2":
            x,y=p["x"],p["y"]
            a.add(lamps,x-38,y-73,y+.5,190,hours=NIGHT)


def empire(a):
    a.over(single("11_Camping_Singles_16x16", "Camping_16x16_Campfire_1"), strip(f"{EA}Campfire_16x16.png", 16), 120, need=0)
    a.over(single("11_Camping_Singles_16x16", "Camping_16x16_Lantern_1"), lantern(), 160, need=0, hours=NIGHT)


def thicket(a):
    pass


def roadside(a):
    pass


# The hanging bags interiors.py took out of the baked picture: the pack's swinging sheet and where its 32x32 frame sits. Same list as
# interiors.py's GYM_BAGS. Each rests on its first frame and swings for a few seconds after a session at the bag.
GYM_BAGS = [("left", (208, 16)), ("left_2", (240, 16)), ("left_3", (272, 16)), ("right_3", (16, 144))]


# The two treadmills interiors.py took out: the columns they covered, and the floor row their feet stand on. Same list as
# interiors.py's GYM_TREADMILLS.
GYM_TREADMILLS = [(53, 75), (85, 107)]
GYM_TREADMILL_FOOT = 185


def gym(a):
    treadmill = strip(f"{MI}treadmill.png", 48)
    box = union_box(treadmill)
    for x0, x1 in GYM_TREADMILLS:
        left = (x0 + x1) // 2 - (box[2] - box[0]) // 2
        top = GYM_TREADMILL_FOOT - (box[3] - box[1])
        a.add(treadmill, left, top, GYM_TREADMILL_FOOT, 120, trigger="gym-treadmill")
    for sheet, (x, y) in GYM_BAGS:
        frames = strip(f"{MI}punching_bag_{sheet}.png", 32)
        box = union_box(frames)
        a.add(frames, x + box[0], y + box[1], y + box[3] - 1, 110, trigger="gym-bag")


def postoffice(a):
    a.at(strip(f"{MI}cuckoo_clock.png", 16), 15 * T + 5, 2 * T, 285)


def critters():
    """the wandering critters ambient-life.ts moves about: butterflies, a crow crossing the sky, a falling leaf"""
    named = []
    for i, suffix in enumerate(["", "_2", "_3", "_4", "_5", "_6"], 1):
        for j, f in enumerate(strip(f"{MI}butterfly{suffix}.png", 16)): named.append((f"butterfly_{i}_{j}", f))
    for j, f in enumerate(strip(f"{EA}Crow_Flap_Right_16x16.png", 32)): named.append((f"bird_{j}", f))
    for j, f in enumerate(strip(f"{FA}Modern_Farm_vfx_Falling_Leaf_16x16.png", 16)): named.append((f"leaf_{j}", f))
    frames, x = {}, 0
    sheet = Image.new("RGBA", (sum(f.width + 1 for _, f in named), max(f.height for _, f in named)))
    for name, f in named:
        sheet.paste(f, (x, 0))
        frames[name] = {"frame": {"x": x, "y": 0, "w": f.width, "h": f.height}, "rotated": False, "trimmed": False,
                        "spriteSourceSize": {"x": 0, "y": 0, "w": f.width, "h": f.height}, "sourceSize": {"w": f.width, "h": f.height}}
        x += f.width + 1
    out = f"{REPO}/public/stackacres-td/common"
    sheet.save(f"{out}/critters.png", optimize=True)
    json.dump({"frames": frames, "meta": {"image": "critters.png", "size": {"w": sheet.width, "h": sheet.height}}},
              open(f"{out}/critters.json", "w"), separators=(",", ":"))
    print(f"critters: {len(frames)} frames")


# Optional area names allow a city-only export using just Modern Exteriors.
if len(sys.argv) == 3:
    critters()
for name in sys.argv[3:] or AREAS:
    area = Area(name)
    globals()[name](area)
    area.write()
