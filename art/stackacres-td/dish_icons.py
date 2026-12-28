"""Shrink the cooking game's dish pictures into the farm's 16, 24 and 32 px item icons.

Run from the repository root: python3 art/stackacres-td/dish_icons.py
"""

from pathlib import Path

from PIL import Image

PUBLIC = Path(__file__).resolve().parents[2] / "public"
DISHES = (
    "bread biscuits cake pot_pie meat_pie stew venison_stew catfish_stew fish_chowder fish_fry salad coleslaw"
).split()

for dish in DISHES:
    art = Image.open(PUBLIC / f"stackacres/kitchen/{dish}.webp").convert("RGBA")
    art = art.crop(art.getbbox())
    for size in (16, 24, 32):
        small = art.copy()
        small.thumbnail((size, size), Image.LANCZOS)
        icon = Image.new("RGBA", (size, size))
        icon.paste(small, ((size - small.width) // 2, (size - small.height) // 2))
        icon.save(PUBLIC / f"stackacres-td/icons/dish-{dish}-{size}.png", optimize=True)
