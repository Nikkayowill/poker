"""Cuts frames from the LimeZu Farm animal sheets, shared by the exporters that place or animate animals.

Every sheet is 24 columns: six frames facing right, then up, left and down. Row 0 is a legend, the rows below
are idle, walk and so on. Dog sheets have a label row above each action, so their idle row is 2."""
from PIL import Image

FACE = {"right": 0, "up": 6, "left": 12, "down": 18}
# kind -> (sheet under Animals_16x16, cell w, cell h, idle row)
KINDS = {
    "cow": ("Cows/Cow_16x16.png", 48, 48, 1),
    "cow_caramel": ("Cows/Cow_Caramel_16x16.png", 48, 48, 1),
    "cow_big": ("Cows/Cow_Big_Caramel_16x16.png", 48, 48, 1),
    "sheep": ("Sheeps/Sheep_White_16x16.png", 32, 32, 1),
    "sheep_yellow": ("Sheeps/Sheep_Yellow_16x16.png", 32, 32, 1),
    "pig": ("Pigs/Pig_Pink_16x16.png", 32, 32, 1),
    "piglet": ("Pigs/Piglet_Gray_16x16.png", 32, 32, 1),
    "goat": ("Goats/Goat_White_16x16.png", 32, 32, 1),
    "goat_kid": ("Goats/Goat_Baby_Brown_16x16.png", 32, 32, 1),
    "donkey": ("Donkeys/Donkey_16x16.png", 48, 48, 1),
    "hen": ("Chickens_and_Roosters/Chicken_Brown_16x16.png", 16, 16, 1),
    "hen_white": ("Chickens_and_Roosters/Chicken_White_16x16.png", 16, 16, 1),
    "rooster": ("Chickens_and_Roosters/Rooster_Brown_16x16.png", 16, 16, 1),
    "dog": ("Dogs/Dog_Labrador_Brown_16x16.png", 48, 32, 2),
    "dog_basenji": ("Dogs/Dog_Basenji_Brown_16x16.png", 32, 32, 2),
    "duck": ("Ducks/Duck_Brown_16x16.png", 32, 32, 1),
    "rabbit": ("Rabbits/Rabbit_Baby_Brown_16x16.png", 16, 16, 1),
    "cat": ("Cats/Cat_Kira.png", 32, 32, 1),
}
_open = {}


def idle(base, kind, face="right"):
    """the six idle frames of `kind` facing `face`, each a whole sheet cell"""
    path, fw, fh, row = KINDS[kind]
    full = f"{base}/mfarm/16x16/Animals_16x16/{path}"
    if full not in _open: _open[full] = Image.open(full).convert("RGBA")
    sheet, c0 = _open[full], FACE[face]
    return [sheet.crop(((c0 + i) * fw, row * fh, (c0 + i) * fw + fw, row * fh + fh)) for i in range(6)]


# the yard and paddock herd on the Homestead: kind, facing, map tile x, tile y of its feet
HOMESTEAD_HERD = [
    ("cow", "right", 55.5, 18.4), ("cow_caramel", "left", 58.8, 23.4), ("sheep_yellow", "right", 54.0, 22.6), ("sheep_yellow", "left", 57.3, 26.2),
    ("sheep", "right", 56.0, 21.4), ("hen", "right", 25.5, 31.8), ("hen_white", "left", 22.4, 31.0), ("rooster", "right", 26.6, 28.8),
    ("dog_basenji", "right", 23.4, 24.6), ("piglet", "right", 53.6, 27.2), ("goat_kid", "left", 60.4, 20.6), ("donkey", "left", 60.2, 25.4),
    ("duck", "right", 51.0, 44.6), ("duck", "left", 53.8, 45.4), ("rabbit", "right", 41.5, 41.2), ("cat", "right", 20.0, 22.6),
    ("goat", "right", 53.4, 18.2),
]
