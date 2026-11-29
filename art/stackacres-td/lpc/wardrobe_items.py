#!/usr/bin/env python3
"""What the farmer can wear at the mirror: the wardrobe catalogue as data.

Every item here passed the audit the cast needs: drawn for walk, idle, thrust, slash, shoot and hurt
on both bodies (so nothing blinks off mid-swing), and licensed CC0, OGA-BY or CC-BY (or offered
under one of those next to a share-alike option). `wardrobe.py` checks both again on every run.

A colour id names its palette, e.g. "cloth:forest" or "hair:light_brown", because the same word
means a different ramp in each ("brown" skin is not "brown" cloth).

This file is data only, so `build.py` can read it for the credits without pulling in the baker.
"""

# The two bodies. "male" is the farmer as he ships, teen build and all (Kayo's call), so the default
# look bakes to exactly today's sheet. Each body brings its own head and the rosy cheeks.
BODIES = {
    "male": dict(body="teen", head="heads_human_male", label="Male"),
    "female": dict(body="female", head="heads_human_female", label="Female"),
}
BOTH = ("male", "female")

# Palette material, the ramps offered in it and the label each is shown with, in editor order.
SKIN = [("light", "Light"), ("amber", "Amber"), ("olive", "Olive"), ("taupe", "Taupe"),
        ("bronze", "Bronze"), ("brown", "Brown"), ("black", "Deep brown")]
EYES = [("blue", "Blue"), ("brown", "Brown"), ("green", "Green"), ("gray", "Grey"), ("purple", "Purple")]
HAIR = [("light_brown", "Light brown"), ("dark_brown", "Dark brown"), ("chestnut", "Chestnut"),
        ("black", "Black"), ("blonde", "Blonde"), ("sandy", "Sandy"), ("ginger", "Ginger"),
        ("carrot", "Carrot"), ("gray", "Grey"), ("white", "White"), ("pink", "Pink"), ("blue", "Blue")]
CLOTH = [("red", "Red"), ("maroon", "Maroon"), ("orange", "Orange"), ("yellow", "Yellow"),
         ("tan", "Tan"), ("brown", "Brown"), ("walnut", "Walnut"), ("forest", "Forest green"),
         ("green", "Green"), ("teal", "Teal"), ("sky", "Sky blue"), ("blue", "Blue"),
         ("navy", "Navy"), ("purple", "Purple"), ("pink", "Pink"), ("white", "White"),
         ("gray", "Grey"), ("black", "Black")]

# The colour prefix each palette material is given in catalogue ids.
PREFIX = {"body": "skin", "eye": "eye", "hair": "hair", "cloth": "cloth"}

# slot, LPC item (or a made-up id for skin and eyes), label, how it takes colour, price.
#   "skin" / "eyes": the pick's colour is the look's skin or eye colour
#   "hair": the pick's colour is the look's hair colour (beards follow it, with no colour of their own)
#   "cloth": recoloured from LPC's cloth palette; items LPC ships as colour files are rebuilt from
#            one of them, which wardrobe.py proves is pixel-identical to LPC's own file
#   "follow-hair": no colour of its own
# The first colour listed is the default; `first` moves one to the front.
ITEMS = [
    ("skin", "skin", "Skin", "skin", None),
    ("eyes", "eyes", "Eyes", "eyes", None),
    # The twelve the first release shipped lead, so today's farmer stays the first hair; the rest follow by family.
    ("hair", "hair_plain", "Short", "hair", None),
    ("hair", "hair_cowlick", "Cowlick", "hair", None),
    ("hair", "hair_parted_side_bangs", "Side part", "hair", None),
    ("hair", "hair_bob", "Bob", "hair", None),
    ("hair", "hair_curly_short", "Curly", "hair", None),
    ("hair", "hair_afro", "Afro", "hair", None),
    ("hair", "hair_cornrows", "Cornrows", "hair", None),
    ("hair", "hair_buzzcut", "Buzz cut", "hair", None),
    ("hair", "hair_spiked", "Spiky", "hair", None),
    ("hair", "hair_long_straight", "Long", "hair", None),
    ("hair", "hair_high_ponytail", "Ponytail", "hair", None),
    ("hair", "hair_braid", "Braid", "hair", None),
    ("hair", "hair_messy", "Messy", "hair", None),
    ("hair", "hair_curtains", "Curtains", "hair", None),
    ("hair", "hair_parted3", "Parted", "hair", None),
    ("hair", "hair_parted_side_bangs2", "Side part 2", "hair", None),
    ("hair", "hair_swoop_side", "Side swoop", "hair", None),
    ("hair", "hair_page", "Page", "hair", None),
    ("hair", "hair_page2", "Page 2", "hair", None),
    ("hair", "hair_halfmessy", "Half messy", "hair", None),
    ("hair", "hair_balding", "Balding", "hair", None),
    ("hair", "hair_curly_short2", "Curly 2", "hair", None),
    ("hair", "hair_curly_long", "Long curly", "hair", None),
    ("hair", "hair_curls_large", "Big curls", "hair", None),
    ("hair", "hair_curls_large_xlong", "Long big curls", "hair", None),
    ("hair", "hair_natural", "Natural", "hair", None),
    ("hair", "hair_flat_top_fade", "Flat top", "hair", None),
    ("hair", "hair_flat_top_straight", "Flat top, straight", "hair", None),
    ("hair", "hair_twists_fade", "Twists", "hair", None),
    ("hair", "hair_twists_straight", "Long twists", "hair", None),
    ("hair", "hair_dreadlocks_short", "Short dreads", "hair", None),
    ("hair", "hair_dreadlocks_long", "Long dreads", "hair", None),
    ("hair", "hair_bob_side_part", "Side-part bob", "hair", None),
    ("hair", "hair_lob", "Lob", "hair", None),
    ("hair", "hair_ponytail2", "Low ponytail", "hair", None),
    ("hair", "hair_half_up", "Half up", "hair", None),
    ("hair", "hair_bangs_bun", "Bun and bangs", "hair", None),
    ("hair", "hair_topknot_short", "Top knot", "hair", None),
    ("hair", "hair_topknot_short2", "Top knot 2", "hair", None),
    ("hair", "hair_shoulderl", "Over the left shoulder", "hair", None),
    ("hair", "hair_shoulderr", "Over the right shoulder", "hair", None),
    ("hair", "hair_curtains_long", "Long curtains", "hair", None),
    ("hair", "hair_long_center_part", "Long centre part", "hair", None),
    ("hair", "hair_long_messy", "Long messy", "hair", None),
    ("hair", "hair_wavy", "Wavy", "hair", None),
    ("hair", "hair_xlong", "Extra long", "hair", None),
    ("hair", "hair_xlong_wavy", "Extra long wavy", "hair", None),
    ("beard", "beards_trimmed", "Short beard", "follow-hair", None),
    ("beard", "beards_medium", "Beard", "follow-hair", None),
    ("beard", "beards_winter", "Winter beard", "follow-hair", None),
    ("beard", "beards_chevron", "Chevron mustache", "follow-hair", None),
    ("beard", "beards_handlebar", "Handlebar mustache", "follow-hair", None),
    ("beard", "beards_horseshoe", "Horseshoe mustache", "follow-hair", None),
    ("beard", "beards_walrus", "Walrus mustache", "follow-hair", None),
    ("hat", "hat_cap_bonnie", "Straw hat", "cloth", None),
    ("hat", "hat_cap_bonnie_tilt", "Tilted straw hat", "cloth", None),
    ("hat", "hat_bandana", "Bandana", "cloth", None),
    ("hat", "hat_bandana2", "Bordered bandana", "cloth", None),
    ("hat", "hat_headband_kerchief", "Kerchief", "cloth", None),
    ("hat", "hat_headband_thick", "Headband", "cloth", None),
    ("hat", "hat_headband_tied", "Tied headband", "cloth", None),
    ("hat", "hat_hood_cloth", "Hood", "cloth", None),
    ("hat", "hat_hood_hijab", "Headscarf", "cloth", None),
    ("hat", "hat_cap_leather", "Leather cap", "cloth", 800),
    ("hat", "hat_cap_cavalier", "Cavalier hat", "cloth", 1500),
    ("hat", "hat_holiday_christmas", "Holiday hat", "cloth", 500),
    ("glasses", "facial_glasses", "Glasses", "cloth", None),
    ("glasses", "facial_glasses_halfmoon", "Reading glasses", "cloth", None),
    ("neck", "neck_bowtie2", "Bow tie", "cloth", 300),
    ("neck", "neck_cravat", "Cravat", "cloth", 400),
    ("neck", "neck_jabot", "Jabot", "cloth", 600),
    ("top", "torso_clothes_longsleeve", "Long sleeves", "cloth", None),
    ("top", "torso_clothes_longsleeve2", "Long sleeves 2", "cloth", None),
    ("top", "torso_clothes_longsleeve2_buttoned", "Button-up", "cloth", None),
    ("top", "torso_clothes_longsleeve2_polo", "Polo", "cloth", None),
    ("top", "torso_clothes_longsleeve2_cardigan", "Cardigan", "cloth", None),
    ("top", "torso_clothes_longsleeve2_scoop", "Scoop neck", "cloth", None),
    ("top", "torso_clothes_longsleeve2_vneck", "V-neck", "cloth", None),
    ("top", "torso_clothes_shortsleeve", "Short sleeves", "cloth", None),
    ("top", "torso_clothes_shortsleeve_polo", "Short polo", "cloth", None),
    ("top", "torso_clothes_shortsleeve_cardigan", "Short cardigan", "cloth", None),
    ("top", "torso_clothes_tshirt", "T-shirt", "cloth", None),
    ("top", "torso_clothes_tshirt_buttoned", "Buttoned tee", "cloth", None),
    ("top", "torso_clothes_tshirt_scoop", "Scoop tee", "cloth", None),
    ("top", "torso_clothes_tshirt_vneck", "V-neck tee", "cloth", None),
    ("top", "torso_clothes_sleeveless1", "Sleeveless", "cloth", None),
    ("top", "torso_clothes_sleeveless2", "Tank top", "cloth", None),
    ("top", "torso_clothes_sleeveless2_buttoned", "Buttoned tank", "cloth", None),
    ("top", "torso_clothes_sleeveless2_polo", "Polo tank", "cloth", None),
    ("top", "torso_clothes_sleeveless2_scoop", "Scoop tank", "cloth", None),
    ("top", "torso_clothes_sleeveless2_vneck", "V-neck tank", "cloth", None),
    ("over", "torso_aprons_overalls", "Overalls", "cloth", None),
    ("over", "torso_aprons_suspenders", "Suspenders", "cloth", None),
    ("over", "dress_bodice", "Bodice apron", "cloth", None),
    ("bottom", "legs_pants2", "Trousers", "cloth", None),
    ("bottom", "legs_cuffed", "Cuffed trousers", "cloth", None),
    ("bottom", "legs_pants", "Pants", "cloth", None),
    ("bottom", "legs_formal", "Formal pants", "cloth", None),
    ("bottom", "legs_formal_striped", "Striped formal pants", "cloth", None),
    ("bottom", "legs_pantaloons", "Pantaloons", "cloth", None),
    ("bottom", "legs_leggings", "Leggings", "cloth", None),
    ("bottom", "legs_shorts", "Shorts", "cloth", None),
    ("bottom", "legs_shorts_short", "Short shorts", "cloth", None),
    ("bottom", "legs_skirts_plain", "Skirt", "cloth", None),
    ("bottom", "legs_skirt_straight", "Straight skirt", "cloth", None),
    ("bottom", "legs_skirt_belle", "Belle skirt", "cloth", None),
    ("bottom", "legs_skirt_overskirt", "Overskirt", "cloth", None),
    ("bottom", "legs_skirts_slit", "Slit skirt", "cloth", None),
    ("shoes", "feet_boots_revised", "Boots", "cloth", None),
    ("shoes", "feet_boots_basic", "Basic boots", "cloth", None),
    ("shoes", "feet_boots_fold", "Folded boots", "cloth", None),
    ("shoes", "feet_boots_rim", "Rimmed boots", "cloth", None),
    ("shoes", "feet_shoes_basic", "Shoes", "cloth", None),
    ("shoes", "feet_shoes_revised", "Plain shoes", "cloth", None),
    ("shoes", "feet_sandals", "Sandals", "cloth", None),
]
# Bodies an item is offered on, when not both.
ONLY_ON = {i: ("male",) for s, i, *_ in ITEMS if s == "beard"}
# Default colour per item where the palette's first would not do.
FIRST = {"hat_cap_bonnie": "tan", "hat_cap_bonnie_trim": "tan", "hat_cap_bonnie_tilt": "tan", "hat_cap_bonnie_feather": "tan",
         "hat_hood_hijab": "white", "hat_cap_leather": "brown", "hat_cap_leather_feather": "brown",
         "hat_holiday_christmas": "red", "hat_holiday_santa": "red", "hat_holiday_elf": "green",
         "torso_clothes_longsleeve": "forest", "torso_aprons_overalls": "blue",
         "neck_cravat": "white", "neck_jabot": "white",
         "legs_pants2": "navy", "legs_pants": "navy", "legs_formal": "black", "legs_formal_striped": "gray",
         "legs_leggings": "black", "feet_boots_revised": "brown", "feet_boots_basic": "brown",
         "feet_boots_fold": "brown", "feet_boots_rim": "brown", "feet_shoes_revised": "brown",
         "facial_glasses": "black", "facial_glasses_halfmoon": "black"}

# Today's farmer (cast.py), as picks.
DEFAULT_LOOK = {
    "body": "male",
    "picks": {
        "skin": ("skin", "skin:light"), "eyes": ("eyes", "eye:blue"),
        "hair": ("hair_plain", "hair:light_brown"), "hat": ("hat_cap_bonnie", "cloth:tan"),
        "top": ("torso_clothes_longsleeve", "cloth:forest"), "over": ("torso_aprons_overalls", "cloth:blue"),
        "bottom": ("legs_pants2", "cloth:navy"), "shoes": ("feet_boots_revised", "cloth:brown"),
        "beard": (None, None), "glasses": (None, None), "neck": (None, None),
    },
}

# The order a look's items are stacked in before zPos sorts them. Ties in zPos (the bandana and the
# hair are both 120) go to the earlier one, as they do in lpc.Character. The farmer's own cast.py
# order: body, head, cheeks, hair, shirt, overalls, trousers, boots, hat.
STACK = ["hair", "top", "over", "bottom", "neck", "shoes", "hat", "beard", "glasses"]

# The tools, which only exist for the action that uses them (build.ACTIONS and build.SWINGS).
TOOLS = ["tool_watering_can", "tool_hoe", "tool_rod", "weapon_ranged_bow_normal", "tool_axe", "tool_pickaxe"]


def all_lpc_items():
    """Every LPC item a look can put on the farmer, tools included, for the credits."""
    out = ["body/body", "face_blush"] + [b["head"] for b in BODIES.values()]
    out += [lpc_id for _slot, lpc_id, _l, how, _p in ITEMS if how not in ("skin", "eyes")]
    return out + TOOLS


def body_types():
    return [b["body"] for b in BODIES.values()]


def head_for(body_type):
    for b in BODIES.values():
        if b["body"] == body_type:
            return b["head"]
    return None
