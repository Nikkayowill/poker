"""Cut the grocery's shopping carts from the LimeZu Modern Interiors animated objects.

    python3 -I art/stackacres-td/limezu/carts.py <packs dir> <repo root>

writes public/stackacres-td/common/shopping-cart.png: frames of 32 x 32, three to a row. Rows run by how full the
cart is (empty, then the pack's full1, full2, full3), and within each fullness by facing: down, up, left, right.
components/arcade/stackacres-td/worksite-crew.ts pushes one ahead of each customer.
"""
import sys
from PIL import Image

BASE, REPO = sys.argv[1], sys.argv[2]
SRC = f"{BASE}/mint/3_Animated_objects/16x16/spritesheets/animated_shopping_cart_green_"
FULL = ["empty", "full1", "full2", "full3"]


def strip(full, facing):
    """the pack's file for one cart: some names carry a stray underscore, and one is a gif (still a 96 x 32 strip)"""
    for name in (f"{full}_{facing}", f"{full}_{facing}_"):
        for ext in ("png", "gif"):
            try: return Image.open(f"{SRC}{name}.{ext}").convert("RGBA")
            except FileNotFoundError: pass
    raise FileNotFoundError(f"{full} {facing}")


sheet = Image.new("RGBA", (96, 32 * len(FULL) * 4))
for r, full in enumerate(FULL):
    for d, facing in enumerate(["down", "up", "left", "right"]):
        sheet.alpha_composite(strip(full, facing), (0, (r * 4 + d) * 32))
sheet.save(f"{REPO}/public/stackacres-td/common/shopping-cart.png", optimize=True)
print("shopping-cart.png", sheet.size)
