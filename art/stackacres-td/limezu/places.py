"""Turn three of the City's buildings into the places the farm trades at: the quay row's dark shop (grain elevator) and red shop
(general store), and the feed barn (sale barn). Each gets its name tag and a door, and its doorstep is made walkable.

Run after civic.py and before interiors.py (the rooms read these doors):

    python3 -I art/stackacres-td/limezu/places.py

It edits public/stackacres-td/areas/city/area.json in place and can be run again."""
import json, os

REPO = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", ".."))
AREA = os.path.join(REPO, "public/stackacres-td/areas/city/area.json")
T = 16
# (room, prop frame, prop x, prop y, door x, door sill y, row of the doorstep tiles, where the room's floor starts him)
PLACES = [
    ("elevator", "c139_0", 920, 838, 920, 836, 52, (10 * T, 11 * T)),
    ("generalstore", "c140_0", 664, 841, 664, 839, 52, (10 * T, 11 * T)),
    ("salebarn", "c117_0", 1008, 617, 980, 611, 38, (13 * T, 11 * T + 6)),
]
area = json.load(open(AREA))
area["exits"] = [e for e in area["exits"] if e["to"] not in {p[0] for p in PLACES}]
for room, frame, px, py, dx, sill, row, inside in PLACES:
    prop = next(p for p in area["props"] if p["frame"] == frame and p["x"] == px and p["y"] == py)
    prop["tag"] = room
    steps = {dx // T - 1, dx // T, dx // T + 1}
    prop["blocks"] = [b for b in prop["blocks"] if not (b[1] == row and b[0] in steps)]
    area["exits"].append({"to": room, "x": dx - T, "y": sill, "w": 2 * T, "h": 12, "spawn": {"x": inside[0], "y": inside[1]}})
json.dump(area, open(AREA, "w"), separators=(",", ":"))
print("places:", ", ".join(p[0] for p in PLACES))
