"""Move the City's people with the places they stand at after city.py redraws it.

city.py writes city-anchors.json with old and new landmark spots. Every City spot in the station files
moves by the nearest landmark's delta. Fishing spots move to the nearest matching pier bank. The
original spots come from the commit in BASE below, so repeated runs are stable. Run:

    python3 -I art/stackacres-td/limezu/move_city_spots.py <repo root>
"""
import json, math, os, re, subprocess, sys

REPO = sys.argv[1]
HERE = os.path.dirname(os.path.abspath(__file__))
data = json.load(open(os.path.join(HERE, "city-anchors.json")))
ANCHORS = [(a["old"], a["new"], a.get("how")) for a in data["anchors"]]
BANKS = data["banks"]

BASE = "f90e9be8"      # the last commit with the old City map

def head(path):
    return subprocess.run(["git", "-C", REPO, "show", f"{BASE}:{path}"], capture_output=True, text=True, check=True).stdout

AREA = json.load(open(f"{REPO}/public/stackacres-td/areas/city/area.json"))
SHUT = {tuple(b) for b in AREA["blocked"]} | {tuple(b) for p in AREA["props"] for b in p["blocks"]}

def walkable(x, y):
    """the spot itself if someone can stand there, else the nearest open tile centre"""
    if (x // 16, y // 16) not in SHUT: return x, y
    for r in range(1, 6):
        ring = [(dx, dy) for dy in range(-r, r + 1) for dx in range(-r, r + 1) if max(abs(dx), abs(dy)) == r]
        for dx, dy in sorted(ring, key=lambda d: math.hypot(*d)):
            tx, ty = x // 16 + dx, y // 16 + dy
            if (tx, ty) not in SHUT: return tx * 16 + 8, ty * 16 + 8
    return x, y

def move(x, y):
    """Move a spot by the nearest landmark's delta and optional scale or turn, onto ground someone can stand on."""
    old, new, how = min(ANCHORS, key=lambda a: math.hypot(a[0][0] - x, a[0][1] - y))
    dx, dy = x - old[0], y - old[1]
    if how == "turn": dx, dy = dy, dx / 4
    elif isinstance(how, (int, float)): dx, dy = dx * how, dy * how
    return walkable(int(round(new[0] + dx)), int(round(new[1] + dy)))

SPOT = re.compile(r"spot\((\d+), (\d+), \"(\w+)\"(, \"(\w+)\")?")
def move_spots(text):
    def one(m):
        x, y, facing, chore = int(m.group(1)), int(m.group(2)), m.group(3), m.group(5)
        if chore == "fish":
            bank = min((b for b in BANKS if b["side"] == facing), key=lambda b: math.hypot(b["x"] - x, b["y"] - y))
            nx, ny = bank["x"], bank["y"]
        else:
            nx, ny = move(x, y)
        return f'spot({nx}, {ny}, "{facing}"' + (f', "{chore}"' if chore else "")
    return SPOT.sub(one, text)

# townsfolk places and homes: every spot in the file is in the City
path = "lib/stackacres-td/npc-townsfolk.ts"
open(f"{REPO}/{path}", "w").write(move_spots(head(path)))

# station table: replace each City station's line with its HEAD line, moved
path = "lib/stackacres-td/npc-schedules.ts"
KEY = re.compile(r'^\s*"([\w-]+)": \{ area: "city"')
moved = {}
for line in head(path).splitlines():
    m = KEY.match(line)
    if m: moved[m.group(1)] = move_spots(line)
out = []
for line in open(f"{REPO}/{path}").read().splitlines():
    m = KEY.match(line)
    out.append(moved.get(m.group(1), line) if m else line)
open(f"{REPO}/{path}", "w").write("\n".join(out) + "\n")

# the fishing banks
path = "lib/stackacres-td/city-fishing.ts"
src = open(f"{REPO}/{path}").read()
banks = "\n".join(f'  {{ anchor: {{ x: {b["x"]}, y: {b["y"]} }}, side: "{b["side"]}", maxReach: {b["maxReach"]} }},' for b in BANKS)
src = re.sub(r"(export const CITY_BANKS: readonly FishingBank\[\] = \[\n).*?(\n\];)", lambda m: m.group(1) + banks + m.group(2), src, flags=re.S)
open(f"{REPO}/{path}", "w").write(src)

# the City's people where the map starts them
path = "public/stackacres-td/areas/city/area.json"
npcs = json.loads(head(path))["npcs"]
area = json.load(open(f"{REPO}/{path}"))
shut = {tuple(b) for b in area["blocked"]} | {tuple(b) for p in area["props"] for b in p["blocks"]}
def open_spot(x, y):
    """the nearest walkable tile centre to (x, y): where someone placed by the map can stand"""
    if (x // 16, y // 16) not in shut: return x, y
    for r in range(1, 6):
        for dy in range(-r, r + 1):
            for dx in range(-r, r + 1):
                tx, ty = x // 16 + dx, y // 16 + dy
                if (tx, ty) not in shut: return tx * 16 + 8, ty * 16 + 8
    return x, y
for n in npcs: n["x"], n["y"] = open_spot(*move(n["x"], n["y"]))
area["npcs"] = npcs
json.dump(area, open(f"{REPO}/{path}", "w"), separators=(",", ":"))
print("moved", len(moved), "stations,", len(npcs), "npcs,", len(BANKS), "banks")
