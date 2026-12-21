"""City finish pass, after civic.py. Reads the licensed Modern Exteriors tiles.

python3 -I art/stackacres-td/limezu/streets.py <packs dir> <repo root>
Run approach.py on fresh city and roadside exports for the connecting road, shadows and walkable tiles.
Then run anims.py with the same arguments and 'city', and overview.py.
All dimensions below are native 16px world coordinates. The ground is stored at 2x.
"""
import json
import numpy as np
import random
import sys
from pathlib import Path
from PIL import Image


def streets(packs, repo):
    theme = Path(packs) / "mext/Modern_Exteriors_16x16/ME_Theme_Sorter_16x16"
    out = Path(repo) / "public/stackacres-td/areas/city"
    spec = json.loads((out / "area.json").read_text())
    ground = Image.open(out / "ground-0.png").convert("RGBA")
    terrain = Image.open(theme / "2_City_Terrains_16x16.png").convert("RGBA")
    rng = random.Random(172)
    def cut(x, y, w, h):
        return terrain.crop((x, y, x+w, y+h))

    def stamp(pic, x, y):
        ground.alpha_composite(pic.resize((pic.width*2, pic.height*2), Image.NEAREST), (x*2, y*2))

    def prop(name):
        return Image.open(theme / f"3_City_Props_Singles_16x16/ME_Singles_City_Props_16x16_{name}.png").convert("RGBA")

    sidewalk = cut(144, 0, 32, 32)
    # A paved pocket park on the path to the future transit site.
    for y in range(480, 592, 16):
        for x in range(1416, 1552, 16):
            if y in (480, 576) or 1456 <= x < 1488 or (y >= 512 and y <= 544):
                stamp(sidewalk.crop((0, 0, 16, 16)), x, y)
    for x, y in [(1412, 511), (1412, 574), (1515, 511), (1515, 574),
                 (1090, 363), (1599, 363), (383, 382), (662, 145),
                 (365, 432), (456, 596), (567, 596)]:
        stamp(prop(f"Flower_Bush_{rng.randint(1, 3)}"), x, y-16)
    for x, y in [(1503, 509), (1404, 536), (1546, 548), (1377, 498),
                 (1559, 583), (1451, 556), (1486, 501), (1074, 338)]:
        stamp(prop(f"Flowers_{rng.randint(1, 5)}"), x, y)
    # Two lanes in front of the civic block taper to meet the three-tile gate.
    # Keep the original inbound truck centreline and the footpath to the south lot.
    asphalt = [cut(x, y, 16, 16) for y in (64, 80, 96, 112) for x in range(0, 80, 16)]
    for x in range(864, 1696, 16):
        if x >= 1072:
            stamp(sidewalk.crop((0, 0, 16, 16)), x, 352)
        for y in range(368, 416, 16):
            stamp(rng.choice(asphalt), x, y)
    for x in range(1088, 1616, 16):
        for y in (416, 432):
            stamp(rng.choice(asphalt), x, y)
    # Paving follows the curved ends, including the previously grass-only gate.
    for x in range(1040, 1696):
        width = max(0, min(32, (x-1040)//2, (1680-x)//2))
        if width:
            stamp(cut(x%64, 64, 1, width), x, 416)
        stamp(cut(144+x%32, 0, 1, 16), x, 416+width)
        stamp(cut(x%32, 48, 1, 6), x, 416+width)
    for p in spec["props"]:
        if p["frame"] == "c166_0" and p["x"] == 912:
            p["x"] = 945  # clear the fishing boat
        if p["frame"] == "n4_0" and p["y"] == 440:
            p["y"] = 469  # unblocked benches on the new south kerb

    # Pull the pack's worn road paint off its asphalt backing.
    def paint(x, y, w, h):
        pic = cut(x, y, w, h)
        rgba = np.array(pic)
        rgba[(rgba[..., 0] < 160) | (rgba[..., 2] <= rgba[..., 1])] = 0
        return Image.fromarray(rgba)

    dash = paint(416, 1104, 16, 16)
    def lines(x, y, count, vertical=False):
        for i in range(count):
            if vertical: stamp(dash.transpose(Image.ROTATE_90), x-8, y+28*i)
            else: stamp(dash, x+28*i, y-8)

    for args in [(72,344,2), (208,344,4), (373,232,7), (171,584,2), (690,648,4),
                 (910,392,5), (1156,408,1), (1240,408,7), (1484,408,4), (1640,392,2)]:
        lines(*args)
    for args in [(336,252,3), (336,391,1), (144,618,3), (872,425,2), (872,540,3)]:
        lines(*args, vertical=True)

    zebra = paint(112, 96, 32, 32)
    def crossing(x, y, length=48, vertical=False):
        # Stripes run in the direction pedestrians walk.
        for d in range(4, length-4, 20):
            piece = zebra.crop((0, 5, 32, 5+min(20, length-4-d)))
            if vertical: stamp(piece.transpose(Image.ROTATE_90), x+d, y)
            else: stamp(piece, x, y+d)

    for x, y in [(148,320), (568,208), (217,560), (798,624), (1024,368)]:
        crossing(x, y)
    for x in (1184, 1440): crossing(x, 368, 80)
    crossing(848, 492, vertical=True)
    crossing(320, 354, vertical=True)
    # Loading bay behind the shops and marked spaces beside the harbour green.
    for x in (643, 681):
        stamp(cut(0, 128, 48, 80).resize((38, 80), Image.NEAREST), x, 170)
    for x in (422, 460, 498):
        stamp(cut(0, 128, 38, 80).resize((38, 49), Image.NEAREST), x, 894)
    for x, y in [(213, 362), (390,250), (202,602), (733,666), (987,410), (1130,442),
                 (1300,442), (1520,442), (1580,370), (1660,410)]:
        stamp(prop("Grate_1"), x, y)
    for x, y in [(290,326), (320,256), (122,626), (852,558), (927,373),
                 (1122,388), (1394,425), (1590,378)]:
        stamp(prop("Manhole_1"), x, y)
    # Directional arrows either side of the two civic crossings.
    arrow = cut(267, 1104, 16, 16)
    for x in (1260, 1520):
        stamp(arrow.transpose(Image.ROTATE_90), x, 380)
        stamp(arrow.transpose(Image.ROTATE_270), x-12, 420)
    stamp(prop("Parking_Meter_1"), 404, 881)
    stamp(prop("EV_Charging_Station_2"), 666, 166)
    # Keep upright details in the scenery atlas so the farmer can walk in
    # front of them. Rebuild only our final row on subsequent exports.
    details = {
        "Traffic_Sign_18": [(145, 313), (262, 618), (841, 484), (1057, 364)],
        "Traffic_Sign_19": [(651, 167), (407, 882)],
        "Traffic_Sign_41": [(364, 323), (835, 619), (1063, 448)],
        "Traffic_Sign_9": [(1603, 358)],
        "Mailbox_1": [(194, 285), (325, 553), (971, 339), (136, 971)],
        "Antenna": [(1268, 220), (1563, 141)],
        "Hydrant_1": [(353, 424), (666, 614), (1088, 462)],
        "Cone_10": [(1454, 343), (1523, 343)],
        "Trashbin_1": [(438, 614), (594, 190), (1178, 464), (1465, 619)],
        "Flower_Bush_1": [(423, 192), (612, 191), (260, 556), (548, 621),
                          (749, 365), (790, 365), (1017, 356), (1501, 617)],
        "Blue_Closed_Trash_Can": [(707, 230)],
        "Barrel_1": [(670, 899), (947, 898)],
        "Candies_Cart_1": [(1480, 514)],
    }
    atlas = json.loads((out / "props.json").read_text())
    frames = atlas["frames"]
    old = Image.open(out / "props.png").convert("RGBA")
    row = min((entry["frame"]["y"] for key, entry in frames.items()
               if key.startswith("street_")), default=old.height + 1)
    atlas["frames"] = {k: v for k, v in frames.items() if not k.startswith("street_")}
    spec["props"] = [p for p in spec["props"] if not p["frame"].startswith("street_")]
    sheet = Image.new("RGBA", (old.width, row + 64))
    sheet.paste(old.crop((0, 0, old.width, row - 1)))
    left = 0
    for name, anchors in details.items():
        pic = prop(name)
        pic = pic.crop(pic.getbbox())
        w, h = pic.size
        key = "street_" + name
        sheet.alpha_composite(pic, (left, row))
        atlas["frames"][key] = {
            "frame": dict(x=left, y=row, w=w, h=h), "rotated": False, "trimmed": False,
            "spriteSourceSize": dict(x=0, y=0, w=w, h=h), "sourceSize": dict(w=w, h=h),
        }
        left += w + 1
        for x, y in anchors:
            # Roof dishes sort with the building front rather than behind it.
            depth = 353 if name == "Antenna" else y
            spec["props"].append(dict(frame=key, frames=[key], x=x, y=depth, ax=w//2, ay=h+depth-y,
                                      w=w, h=h, scale=1, blocks=[]))
    atlas["meta"]["size"]["h"] = sheet.height
    sheet.save(out / "props.png", optimize=True)
    (out / "props.json").write_text(json.dumps(atlas, separators=(",", ":")))
    ground.save(out / "ground-0.png", optimize=True)
    (out / "area.json").write_text(json.dumps(spec, separators=(",", ":")))


if __name__ == "__main__":
    streets(*sys.argv[1:])
