"""Draw the world map's pictures: one small top-down thumbnail per outdoor area, and the names to write over them.

    python3 -I art/stackacres-td/limezu/overview.py <repo root>

Reads each area's own ground and props sheets, so run it last, after the area exporters. Writes
``public/stackacres-td/map/<area>.png`` (4 px to a tile) and ``public/stackacres-td/map/overview.json``: every
area's size in tiles, its labelled buildings and its gates, in tiles, for components/arcade/stackacres/stackacres-map-sheet.tsx.
The labels use the same names as lib/stackacres-td/landmark-names.ts."""
import json, os, sys
from PIL import Image

REPO = sys.argv[1]
AREAS = f"{REPO}/public/stackacres-td/areas"
OUT = f"{REPO}/public/stackacres-td/map"
PX = 4                                       # map pixels per tile
OUTDOOR = ["city", "roadside", "homestead", "empire", "thicket"]
# prop tag -> the name written on the map. Houses and stalls are left off: there are too many to read.
NAMES = {
    "farmhouse": "Your House", "barn": "Barn & Ray's Shop", "workshop": "Workshop", "dock": "Dock", "well": "Well",
    "grocery": "Market", "bakery": "Bakery", "tailor": "Tailor", "inn": "Lantern Lounge", "markethall": "Market Hall",
    "chapel": "Chapel", "mill": "Mill", "generalstore": "General Store", "elevator": "Grain Elevator",
    "salebarn": "Sale Barn", "restaurant": "Restaurant", "postoffice": "Post Office", "gym": "Gym", "firestation": "Fire Station",
    "policestation": "Police", "mall": "Shopping Centre", "bakeshop": "Bake Shop", "icecream": "Ice Cream",
}
os.makedirs(OUT, exist_ok=True)


def render(area):
    spec = json.load(open(f"{AREAS}/{area}/area.json"))
    atlas = json.load(open(f"{AREAS}/{area}/props.json"))["frames"]
    sheet = Image.open(f"{AREAS}/{area}/props.png").convert("RGBA")
    decor = {}
    if any(p.get("atlas") == f"decor:{area}" for p in spec["props"]):
        decor = json.load(open(f"{AREAS}/{area}/decor.json"))["frames"]
        decor_sheet = Image.open(f"{AREAS}/{area}/decor.png").convert("RGBA")
    T = spec["tile"]
    w, h = spec["width"] * T, spec["height"] * T
    canvas = Image.open(f"{AREAS}/{area}/ground-0.png").convert("RGBA").resize((w, h), Image.NEAREST)

    def cut(frame, frames=atlas, source=sheet):
        r = frames[frame]["frame"]
        return source.crop((r["x"], r["y"], r["x"] + r["w"], r["y"] + r["h"]))

    for p in sorted(spec["props"], key=lambda p: -5 if p.get("flat") else p["y"]):
        at = (p["x"] - p["ax"], p["y"] - p["ay"])
        if p.get("atlas") == f"decor:{area}":
            canvas.alpha_composite(cut(p["frame"], decor, decor_sheet), at)
            continue
        if p["frame"] not in atlas:
            continue
        canvas.alpha_composite(cut(p["frame"]), at)
        sway = p.get("sway")
        if sway and sway["frame"] in atlas:
            canvas.alpha_composite(cut(sway["frame"]), at)
    thumb = canvas.resize((spec["width"] * PX, spec["height"] * PX), Image.LANCZOS)
    if len(sys.argv) == 2 or area in sys.argv[2:]:
        thumb.save(f"{OUT}/{area}.png", optimize=True)

    labels = []
    doors = {"inn", *(e["to"] for e in spec["exits"])}
    for p in spec["props"]:
        name = NAMES.get(p.get("tag", ""))
        if name and p["frame"] != "rest_menu":
            labels.append({"text": name, "x": round(p["x"] / T + (3 if name.startswith("Barn") else 0), 1), "y": round((p["y"] - p["h"] * .55) / T, 1)})
            if area == "city" and p["tag"] in doors:
                labels[-1]["door"] = p["tag"]
    if area == "city":
        labels.extend([
            {"text": "Farmers’ Market", "x": 53, "y": 38},
            {"text": "Fishing pier", "x": 50, "y": 59},
            {"text": "Southbank", "x": 87, "y": 65},
            {"text": "Fountain Garden", "x": 90, "y": 78},
            {"text": "Cedar Court", "x": 19, "y": 76},
            {"text": "Allotments", "x": 19, "y": 60},
            {"text": "Garden Way", "x": 75, "y": 108},
            {"text": "Playground", "x": 139, "y": 61},
        ])
    for z in spec["zones"]:
        name = NAMES.get(z.get("tag", ""))
        if name:
            labels.append({"text": name, "x": round((z["x"] + z["w"] / 2) / T, 1), "y": round((z["y"] + z["h"] / 2) / T, 1)})
    # where each gate to another outdoor area sits, in tiles, so the map can line the areas up gate to gate
    gates = [{"to": e["to"], "x": round((e["x"] + e["w"] / 2) / T, 1), "y": round((e["y"] + e["h"] / 2) / T, 1)} for e in spec["exits"] if e["to"] in OUTDOOR]
    data = {"w": spec["width"], "h": spec["height"], "labels": labels, "gates": gates}
    if area == "city":
        data["homes"] = [{"id": z["tag"][5:], "x": (z["x"]+z["w"]/2)/T, "y": (z["y"]+z["h"])/T}
                         for z in spec["zones"] if z["tag"].startswith("door:")]
    return data


overview = {"px": PX, "areas": {a: render(a) for a in OUTDOOR}}
json.dump(overview, open(f"{OUT}/overview.json", "w"), separators=(",", ":"))
print({a: (v["w"], v["h"], len(v["labels"])) for a, v in overview["areas"].items()})
