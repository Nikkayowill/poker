"""Copy only the LimeZu farm icons used by StackAcres chrome.

Run from the repository root with the source pack available at the default path,
or set STACKACRES_MFARM_ROOT. The generated files are intentionally named by
meaning, not by the vendor's long filenames.
"""

import os
import shutil
from pathlib import Path


ROOT = Path(os.environ.get(
    "STACKACRES_MFARM_ROOT",
    "/tmp/claude-1000/s/241384572657/scratchpad/dl/mfarm",
))
TARGET = Path(__file__).resolve().parents[3] / "public/stackacres-td/icons"
SIZES = {
    16: ROOT / "Icons/Icons_16x16/Icons_16x16_Singles",
    24: ROOT / "Icons/Icons_24x24/Icons_24x24_Singles",
    32: ROOT / "Icons/Icons_32x32/Icons_32x32",
}

# One row per semantic asset. The UI component chooses the smallest native
# size that can render the requested box without inventing art.
ASSETS = {
    "crop-carrot": ("Crops", "Carrot"),
    "crop-corn": ("Crops", "Corn"),
    "crop-onion": ("Crops", "Onion"),
    "crop-lettuce": ("Crops", "Lettuce"),
    "crop-radish": ("Crops", "Radish"),
    "crop-tomato": ("Crops", "Tomato"),
    "crop-pepper": ("Crops", "Chili_Pepper"),
    "crop-wheat": ("Crops", "Grain"),
    "seed-carrot": ("Seed_Bags", "Carrot"),
    "seed-corn": ("Seed_Bags", "Corn"),
    "seed-onion": ("Seed_Bags", "Onion"),
    "seed-lettuce": ("Seed_Bags", "Lettuce"),
    "seed-radish": ("Seed_Bags", "Radish"),
    "seed-tomato": ("Seed_Bags", "Tomato"),
    "seed-pepper": ("Seed_Bags", "Chili_Pepper"),
    "seed-wheat": ("Seed_Bags", "Grain"),
    "seed-empty": ("Seed_Bags", "Empty"),
    "food-bread": ("Food", "Baguette"),
    "food-cheese": ("Food", "Cheese"),
    "food-egg": ("Food", "Egg"),
    "food-grain": ("Food", "Grain_Bag"),
    "food-meat": ("Food", "Raw_Steak"),
    "food-cooked-meat": ("Food", "Steak"),
    "product-wool": ("Resources", "Wool_White"),
    "tool-bag": ("Tools", "Bag"),
    "tool-can": ("Tools", "Watering_Can"),
    "tool-rod": ("Tools", "Fishing_Rod"),
    "tool-milk": ("Tools", "Bucket_Milk"),
}


def find_icon(size: int, category: str, name: str) -> Path:
    folder = SIZES[size]
    needles = {
        f"{category}_{name}.png".replace(" ", "").casefold(),
        f"{category}_{name.replace('_', ' ')}.png".replace(" ", "").casefold(),
        f"{category}_{name.replace('Wool', 'Whool')}.png".replace(" ", "").casefold(),
    }
    matches = [
        path for path in folder.glob("*.png")
        if path.name.replace(" ", "").casefold().endswith(tuple(needles))
    ]
    if not matches:
        raise FileNotFoundError(f"No {size}px LimeZu icon for {category}/{name} in {folder}")
    return matches[0]


def main() -> None:
    TARGET.mkdir(parents=True, exist_ok=True)
    for output, (category, name) in ASSETS.items():
        for size in SIZES:
            source = find_icon(size, category, name)
            shutil.copyfile(source, TARGET / f"{output}-{size}.png")
    print(f"copied {len(ASSETS)} LimeZu icon families to {TARGET}")


if __name__ == "__main__":
    main()
