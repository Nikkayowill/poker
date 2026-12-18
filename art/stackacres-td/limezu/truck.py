"""Cut the Supply Truck's sheet from the LimeZu Modern Exteriors pack.

    python3 -I art/stackacres-td/limezu/truck.py <packs dir> <repo root>

writes public/stackacres-td/common/delivery-truck.png: 24 frames of 144 x 144, six each facing right, up, left and
down (the pack's Delivery_Truck sheet, second row). components/arcade/stackacres-td/supply-bus-rig.ts drives it.
"""
import sys
from PIL import Image

BASE, REPO = sys.argv[1], sys.argv[2]
sheet = Image.open(f"{BASE}/mext/Modern_Exteriors_16x16/Animated_16x16/Vehicles_16x16/Delivery_Truck_16x16.png").convert("RGBA")
row = sheet.crop((0, 144, 24 * 144, 288))
row.save(f"{REPO}/public/stackacres-td/common/delivery-truck.png", optimize=True)
print("delivery-truck.png", row.size)
