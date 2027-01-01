"""Build the StackAcres farm and Town Square interiors from the paid LimeZu packs.

Reads the extracted packs from the first argument (mint/ and mfarm/). Writes each room's ground, props and
area files under <out root>/<room>/, where <out root> is the second argument (the repo's
public/stackacres-td/areas, or a scratch folder for previews). Run:

    python3 -I art/stackacres-td/limezu/interiors.py <packs dir> <out root> [room ...]

Rooms are built the way the pack builds them: a floor laid in each room, back walls two tiles tall with a cap
along the top, side walls as a thin cap with a 3D slant beside the back wall, and a thin cap along the front.
Rooms join through doorways. Furniture comes from the pack's numbered singles."""
import glob, hashlib, json, os, re, sys
import numpy as np
from PIL import Image, ImageDraw

sys.path.insert(0, os.path.dirname(__file__))
from interior_details import apple_barrel, fitted, icon, place_settings, planter, seat_pad, seed_tray, shelf, stove, till, till_layers, woven

BASE, OUTROOT = sys.argv[1], sys.argv[2]
REPO = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", ".."))
ONLY = set(sys.argv[3:])
MINT = f"{BASE}/mint/1_Interiors/16x16"
RB = f"{MINT}/Room_Builder_subfiles"
TS = f"{MINT}/Theme_Sorter_Singles"
SF = f"{BASE}/mfarm/16x16/Single_Files_16x16"
ME = f"{BASE}/mext/Modern_Exteriors_16x16/ME_Theme_Sorter_16x16"
T = 16

_c = {}
def img(p):
    if p not in _c: _c[p] = Image.open(p).convert("RGBA")
    return _c[p]
THEMES = {"reception": "19_Hospital_SIngles", "ice": "24_Ice_Cream_Shop_Singles",
          "kitchen": "12_Kitchen_Singles", "living": "2_Living_Room_Singles", "bedroom": "4_Bedroom_Singles",
          "basement": "14_Basement_Singles", "music": "6_Music_and_Sport", "bath": "3_Bathroom_Singles",
          "grocery": "16_Grocery_Store_Singles", "fishing": "9_Fishing_Singles", "generic": "1_Generic_Singles",
          "classroom": "5_Classroom_and_Library_Singles", "art": "7_Art_Singles", "clothing": "21_Clothing_Store_Singles", "conference": "13_Conference_Hall_Singles"}
def single(theme, n):
    """a numbered single from a theme folder of the Modern Interiors pack"""
    hits = glob.glob(f"{TS}/{THEMES[theme]}/*_{n}.png")
    if not hits: raise FileNotFoundError(f"{theme} {n}")
    return img(hits[0])
def farm(n):
    for d in ("Props_and_Buildings_16x16", "Fences_16x16", "Fruit_Trees_16x16"):
        for suf in ("_16x16.png", ".png"):
            f = f"{SF}/{d}/{n}{suf}"
            if os.path.exists(f): return img(f)
    raise FileNotFoundError(n)
def ext(theme, name): return img(f"{ME}/{theme}/ME_Singles_{name}.png")

# ---- named objects cut from the Modern Interiors theme sheets: (sheet, (x0, y0, x1, y1)) in sheet pixels.
# Chosen from numbered contact sheets of every theme; rectangles are the objects' own pixel bounds.
OBJ = {
    "arm_red": ("14_Basement_16x16", (75, 564, 94, 591)),
    "arm_red2": ("14_Basement_16x16", (102, 563, 122, 587)),
    "arm_red3": ("14_Basement_16x16", (34, 628, 53, 655)),
    "arm_yellow": ("14_Basement_16x16", (43, 564, 62, 591)),
    "arm_yellow2": ("14_Basement_16x16", (66, 628, 85, 655)),
    "bench_a": ("1_Generic_16x16", (1, 254, 31, 272)),
    "bench_b": ("1_Generic_16x16", (33, 254, 63, 272)),
    "board": ("12_Kitchen_16x16", (176, 565, 192, 574)),
    "bookcase_a": ("2_LivingRoom_16x16", (160, 390, 192, 424)),
    "bookcase_b": ("2_LivingRoom_16x16", (192, 390, 224, 424)),
    "bookcase_c": ("2_LivingRoom_16x16", (224, 390, 256, 424)),
    "bookpile_a": ("5_Classroom_and_library_16x16", (194, 246, 222, 269)),
    "bookpile_b": ("5_Classroom_and_library_16x16", (192, 304, 208, 318)),
    "bookpile_c": ("5_Classroom_and_library_16x16", (211, 304, 221, 319)),
    "books_a": ("5_Classroom_and_library_16x16", (0, 210, 48, 250)),
    "books_b": ("5_Classroom_and_library_16x16", (67, 210, 94, 250)),
    "books_c": ("5_Classroom_and_library_16x16", (130, 219, 157, 250)),
    "books_d": ("5_Classroom_and_library_16x16", (0, 306, 48, 346)),
    "books_e": ("5_Classroom_and_library_16x16", (67, 306, 94, 346)),
    "booth_l": ("14_Basement_16x16", (57, 70, 79, 112)),
    "booth_l2": ("14_Basement_16x16", (57, 134, 79, 176)),
    "booth_r": ("14_Basement_16x16", (81, 70, 103, 112)),
    "booth_r2": ("14_Basement_16x16", (81, 134, 103, 176)),
    "bottle_shelf": ("7_Art_16x16", (144, 11, 256, 61)),
    "bottles": ("12_Kitchen_16x16", (243, 210, 252, 223)),
    "bottles_a": ("2_LivingRoom_16x16", (160, 438, 192, 472)),
    "bottles_b": ("2_LivingRoom_16x16", (192, 438, 224, 472)),
    "bottles_c": ("2_LivingRoom_16x16", (224, 438, 256, 472)),
    "bread_a": ("12_Kitchen_16x16", (3, 738, 13, 750)),
    "bread_b": ("12_Kitchen_16x16", (18, 736, 32, 750)),
    "bread_c": ("12_Kitchen_16x16", (34, 738, 46, 751)),
    "bread_d": ("12_Kitchen_16x16", (224, 737, 239, 751)),
    "bread_e": ("12_Kitchen_16x16", (240, 737, 255, 752)),
    "bread_f": ("12_Kitchen_16x16", (1, 752, 15, 767)),
    "cabinet_small": ("2_LivingRoom_16x16", (0, 245, 16, 265)),
    "cake": ("12_Kitchen_16x16", (162, 771, 174, 784)),
    "card_table": ("14_Basement_16x16", (72, 409, 120, 447)),
    "chair_a": ("1_Generic_16x16", (65, 801, 79, 815)),
    "chair_b": ("1_Generic_16x16", (146, 801, 159, 822)),
    "chair_c": ("1_Generic_16x16", (145, 833, 158, 854)),
    "chalkboard": ("5_Classroom_and_library_16x16", (210, 87, 238, 110)),
    "clock": ("2_LivingRoom_16x16", (224, 243, 240, 280)),
    "corkboard": ("5_Classroom_and_library_16x16", (3, 96, 29, 109)),
    "counter_long_a": ("12_Kitchen_16x16", (145, 274, 175, 288)),
    "counter_long_b": ("12_Kitchen_16x16", (193, 274, 239, 288)),
    "cupboard_a": ("2_LivingRoom_16x16", (114, 68, 141, 107)),
    "cupboard_b": ("2_LivingRoom_16x16", (179, 73, 206, 105)),
    "cupboard_c": ("2_LivingRoom_16x16", (211, 73, 238, 105)),
    "curtain_brown": ("1_Generic_16x16", (182, 727, 217, 755)),
    "curtain_grey": ("1_Generic_16x16", (134, 727, 169, 755)),
    "curtain_red": ("1_Generic_16x16", (87, 727, 122, 755)),
    "cushion_a": ("2_LivingRoom_16x16", (201, 482, 214, 495)),
    "cushion_b": ("2_LivingRoom_16x16", (233, 482, 246, 495)),
    "desk_lamp": ("2_LivingRoom_16x16", (192, 122, 224, 144)),
    "donuts": ("12_Kitchen_16x16", (64, 621, 96, 638)),
    "door_a": ("1_Generic_16x16", (1, 651, 15, 672)),
    "door_b": ("1_Generic_16x16", (17, 651, 31, 672)),
    "door_c": ("1_Generic_16x16", (33, 651, 47, 672)),
    "drawers_a": ("1_Generic_16x16", (212, 948, 221, 957)),
    "drawers_b": ("1_Generic_16x16", (113, 1016, 128, 1034)),
    "drawers_c": ("1_Generic_16x16", (129, 1016, 144, 1034)),
    "drawers_d": ("1_Generic_16x16", (145, 1016, 160, 1034)),
    "dresser_a": ("2_LivingRoom_16x16", (19, 245, 46, 268)),
    "dresser_b": ("2_LivingRoom_16x16", (52, 245, 77, 266)),
    "dresser_bed_a": ("4_Bedroom_16x16", (1, 504, 30, 528)),
    "dresser_bed_b": ("4_Bedroom_16x16", (1, 536, 30, 560)),
    "dresser_bed_c": ("4_Bedroom_16x16", (1, 568, 30, 592)),
    "dresser_c": ("2_LivingRoom_16x16", (80, 245, 112, 266)),
    "easel": ("7_Art_16x16", (33, 78, 63, 104)),
    "fireplace": ("2_LivingRoom_16x16", (64, 384, 96, 424)),
    "fish_painting_a": ("9_Fishing_16x16", (65, 119, 95, 135)),
    "fish_painting_b": ("9_Fishing_16x16", (38, 407, 58, 423)),
    "fish_painting_c": ("9_Fishing_16x16", (70, 407, 90, 423)),
    "floorlamp_a": ("2_LivingRoom_16x16", (176, 183, 191, 208)),
    "floorlamp_b": ("2_LivingRoom_16x16", (193, 200, 206, 233)),
    "fridge_white": ("12_Kitchen_16x16", (208, 602, 221, 640)),
    "fruit_a": ("2_LivingRoom_16x16", (1, 152, 16, 169)),
    "fruit_b": ("2_LivingRoom_16x16", (17, 151, 31, 169)),
    "fruit_c": ("2_LivingRoom_16x16", (33, 151, 47, 169)),
    "glasses_a": ("12_Kitchen_16x16", (195, 217, 206, 235)),
    "glasses_b": ("12_Kitchen_16x16", (209, 217, 224, 235)),
    "glasses_c": ("12_Kitchen_16x16", (225, 218, 240, 231)),
    "glasses_d": ("12_Kitchen_16x16", (242, 227, 255, 240)),
    "globe": ("2_LivingRoom_16x16", (193, 353, 206, 374)),
    "globe_b": ("5_Classroom_and_library_16x16", (209, 17, 222, 38)),
    "hook_a": ("1_Generic_16x16", (0, 779, 15, 793)),
    "hook_b": ("1_Generic_16x16", (16, 779, 31, 784)),
    "hook_c": ("1_Generic_16x16", (32, 779, 47, 793)),
    "hook_d": ("1_Generic_16x16", (48, 779, 63, 792)),
    "hook_row": ("1_Generic_16x16", (0, 811, 64, 827)),
    "island_a": ("12_Kitchen_16x16", (105, 320, 135, 346)),
    "island_b": ("12_Kitchen_16x16", (105, 352, 135, 378)),
    "jar_a": ("7_Art_16x16", (1, 44, 16, 60)),
    "jar_b": ("7_Art_16x16", (17, 44, 32, 60)),
    "jars": ("12_Kitchen_16x16", (0, 70, 256, 127)),
    "kettle": ("12_Kitchen_16x16", (6, 315, 17, 322)),
    "lamp_hang_a": ("14_Basement_16x16", (243, 37, 252, 54)),
    "lamp_hang_b": ("14_Basement_16x16", (243, 69, 252, 86)),
    "lamp_hang_c": ("14_Basement_16x16", (243, 101, 252, 118)),
    "lockers_a": ("14_Basement_16x16", (117, 321, 139, 352)),
    "lockers_b": ("14_Basement_16x16", (213, 337, 235, 368)),
    "lockers_c": ("14_Basement_16x16", (165, 369, 187, 400)),
    "map": ("2_LivingRoom_16x16", (160, 361, 192, 380)),
    "mat_blue": ("1_Generic_16x16", (180, 201, 204, 219)),
    "mat_green": ("1_Generic_16x16", (180, 169, 204, 187)),
    "mat_red": ("1_Generic_16x16", (148, 169, 172, 187)),
    "mirror_small": ("1_Generic_16x16", (178, 476, 190, 492)),
    "mirror_stand": ("2_LivingRoom_16x16", (134, 360, 154, 392)),
    "mirror_wall": ("1_Generic_16x16", (146, 472, 174, 493)),
    "mixer": ("12_Kitchen_16x16", (240, 382, 255, 397)),
    "net": ("9_Fishing_16x16", (144, 78, 160, 101)),
    "night_a": ("4_Bedroom_16x16", (0, 1150, 15, 1168)),
    "night_b": ("4_Bedroom_16x16", (16, 1150, 31, 1168)),
    "night_c": ("4_Bedroom_16x16", (32, 1150, 47, 1168)),
    "paint_a": ("2_LivingRoom_16x16", (2, 426, 15, 441)),
    "paint_b": ("2_LivingRoom_16x16", (18, 426, 31, 441)),
    "paint_c": ("2_LivingRoom_16x16", (34, 426, 47, 441)),
    "paint_d": ("2_LivingRoom_16x16", (2, 458, 15, 473)),
    "paint_e": ("2_LivingRoom_16x16", (2, 490, 15, 505)),
    "paint_f": ("2_LivingRoom_16x16", (2, 522, 15, 537)),
    "paint_green": ("1_Generic_16x16", (5, 218, 26, 231)),
    "paint_sea": ("1_Generic_16x16", (66, 219, 94, 232)),
    "paint_sunset": ("1_Generic_16x16", (34, 219, 62, 232)),
    "painting_a": ("7_Art_16x16", (162, 74, 175, 89)),
    "painting_b": ("7_Art_16x16", (178, 74, 191, 89)),
    "painting_c": ("7_Art_16x16", (194, 74, 207, 89)),
    "painting_d": ("7_Art_16x16", (210, 74, 223, 89)),
    "painting_e": ("7_Art_16x16", (226, 74, 239, 89)),
    "painting_f": ("7_Art_16x16", (242, 74, 255, 89)),
    "pendant_a": ("1_Generic_16x16", (212, 1127, 221, 1144)),
    "pendant_b": ("1_Generic_16x16", (212, 1159, 221, 1176)),
    "phone": ("1_Generic_16x16", (167, 633, 183, 646)),
    "pie_a": ("12_Kitchen_16x16", (162, 739, 174, 751)),
    "pie_b": ("12_Kitchen_16x16", (178, 738, 190, 752)),
    "plant_a": ("1_Generic_16x16", (215, 457, 233, 488)),
    "plant_b": ("1_Generic_16x16", (240, 457, 256, 488)),
    "plant_c": ("1_Generic_16x16", (113, 908, 127, 937)),
    "plant_d": ("1_Generic_16x16", (133, 905, 155, 935)),
    "plant_e": ("1_Generic_16x16", (97, 914, 111, 937)),
    "plant_f": ("1_Generic_16x16", (224, 1011, 239, 1030)),
    "plant_g": ("1_Generic_16x16", (240, 1021, 256, 1046)),
    "plant_h": ("2_LivingRoom_16x16", (193, 322, 207, 345)),
    "plant_i": ("2_LivingRoom_16x16", (213, 345, 235, 375)),
    "plant_j": ("2_LivingRoom_16x16", (241, 348, 255, 377)),
    "plant_palm": ("1_Generic_16x16", (212, 408, 235, 439)),
    "plates_a": ("12_Kitchen_16x16", (34, 626, 46, 636)),
    "plates_b": ("12_Kitchen_16x16", (50, 626, 62, 636)),
    "pool_small": ("14_Basement_16x16", (55, 336, 89, 368)),
    "pot_a": ("12_Kitchen_16x16", (19, 326, 30, 333)),
    "pot_b": ("12_Kitchen_16x16", (35, 326, 46, 333)),
    "rack_pans": ("12_Kitchen_16x16", (0, 279, 32, 293)),
    "rack_utensils": ("12_Kitchen_16x16", (32, 266, 48, 276)),
    "rod_a": ("9_Fishing_16x16", (116, 25, 135, 57)),
    "rod_rack": ("9_Fishing_16x16", (208, 24, 240, 45)),
    "round_a": ("14_Basement_16x16", (20, 8, 44, 32)),
    "round_b": ("14_Basement_16x16", (20, 56, 44, 80)),
    "round_c": ("14_Basement_16x16", (20, 104, 44, 128)),
    "rug_beige": ("1_Generic_16x16", (0, 738, 48, 766)),
    "rug_blue": ("1_Generic_16x16", (212, 82, 252, 142)),
    "rug_bluegold": ("1_Generic_16x16", (146, 116, 206, 156)),
    "rug_green": ("1_Generic_16x16", (147, 499, 173, 527)),
    "rug_greenborder": ("1_Generic_16x16", (3, 706, 46, 734)),
    "rug_ornate": ("1_Generic_16x16", (196, 339, 252, 397)),
    "rug_oval": ("4_Bedroom_16x16", (55, 107, 107, 152)),
    "rug_red": ("1_Generic_16x16", (146, 68, 206, 108)),
    "rug_redtall": ("1_Generic_16x16", (212, 146, 252, 206)),
    "rug_round_grey": ("4_Bedroom_16x16", (209, 1106, 239, 1134)),
    "rug_round_orange": ("4_Bedroom_16x16", (161, 1106, 191, 1134)),
    "sidetable_lamp": ("2_LivingRoom_16x16", (52, 181, 77, 202)),
    "sidetable_lamp2": ("2_LivingRoom_16x16", (80, 180, 128, 202)),
    "sofa_grey": ("2_LivingRoom_16x16", (16, 452, 64, 480)),
    "sofa_side_l": ("2_LivingRoom_16x16", (57, 518, 79, 576)),
    "sofa_side_l2": ("2_LivingRoom_16x16", (121, 518, 143, 576)),
    "sofa_side_r": ("2_LivingRoom_16x16", (81, 518, 103, 576)),
    "sofa_side_r2": ("2_LivingRoom_16x16", (145, 518, 167, 576)),
    "sofa_tan": ("2_LivingRoom_16x16", (112, 452, 160, 480)),
    "sofa_white": ("2_LivingRoom_16x16", (64, 452, 112, 480)),
    "spices": ("12_Kitchen_16x16", (0, 22, 256, 64)),
    "stool_a": ("1_Generic_16x16", (1, 284, 14, 297)),
    "stool_b": ("1_Generic_16x16", (17, 284, 30, 297)),
    "stool_wood_a": ("14_Basement_16x16", (184, 442, 192, 459)),
    "stool_wood_b": ("14_Basement_16x16", (200, 442, 216, 459)),
    "stool_wood_c": ("14_Basement_16x16", (224, 442, 232, 459)),
    "stool_wood_d": ("14_Basement_16x16", (240, 442, 248, 459)),
    "stove_double": ("12_Kitchen_16x16", (128, 178, 160, 206)),
    "swag_blue": ("1_Generic_16x16", (182, 775, 217, 800)),
    "swag_brown": ("1_Generic_16x16", (86, 775, 121, 800)),
    "swag_red": ("1_Generic_16x16", (134, 775, 169, 800)),
    "table_b": ("1_Generic_16x16", (13, 129, 51, 166)),
    "table_big": ("1_Generic_16x16", (13, 81, 51, 118)),
    "table_long_a": ("12_Kitchen_16x16", (145, 338, 175, 352)),
    "table_long_b": ("12_Kitchen_16x16", (193, 338, 239, 352)),
    "table_low": ("1_Generic_16x16", (85, 104, 123, 125)),
    "tablecloth_pink": ("12_Kitchen_16x16", (57, 384, 87, 422)),
    "tablecloth_red": ("12_Kitchen_16x16", (57, 336, 87, 374)),
    "tablelamp_a": ("2_LivingRoom_16x16", (226, 154, 238, 170)),
    "tablelamp_b": ("2_LivingRoom_16x16", (242, 154, 254, 172)),
    "tablelamp_c": ("2_LivingRoom_16x16", (226, 216, 238, 234)),
    "tablelamp_d": ("2_LivingRoom_16x16", (242, 216, 254, 236)),
    "tool_a": ("1_Generic_16x16", (2, 877, 8, 888)),
    "tool_b": ("1_Generic_16x16", (10, 877, 16, 887)),
    "tool_c": ("1_Generic_16x16", (17, 877, 29, 894)),
    "tool_d": ("1_Generic_16x16", (34, 877, 40, 888)),
    "tool_e": ("1_Generic_16x16", (42, 877, 48, 887)),
    "tool_f": ("1_Generic_16x16", (47, 877, 61, 896)),
    "vase_a": ("2_LivingRoom_16x16", (1, 364, 16, 380)),
    "vase_b": ("2_LivingRoom_16x16", (17, 364, 32, 380)),
    "vase_c": ("2_LivingRoom_16x16", (33, 364, 48, 380)),
    "wardrobe_a": ("4_Bedroom_16x16", (0, 1576, 47, 1616)),
    "wardrobe_b": ("4_Bedroom_16x16", (112, 1575, 159, 1616)),
    "win_a": ("1_Generic_16x16", (99, 695, 124, 715)),
    "win_b": ("1_Generic_16x16", (131, 695, 156, 715)),
    "win_c": ("1_Generic_16x16", (163, 695, 188, 715)),
    "win_d": ("1_Generic_16x16", (195, 695, 220, 715)),
    "win_dark": ("1_Generic_16x16", (227, 759, 252, 779)),
    "win_e": ("1_Generic_16x16", (227, 695, 252, 715)),
    "win_panes": ("1_Generic_16x16", (83, 151, 108, 171)),
    "win_red": ("1_Generic_16x16", (227, 727, 252, 747)),
    "win_small": ("1_Generic_16x16", (116, 137, 141, 152)),
}
def obj(name):
    sheet, box = OBJ[name]
    return img(f"{MINT}/Theme_Sorter/{sheet}.png").crop(box)

# ---- the room kit
FLOORS = img(f"{RB}/Room_Builder_Floors_16x16.png")
W3D = img(f"{RB}/Room_Builder_3d_walls_16x16.png")
def floor_tile(gx, gy):
    """a 32 x 32 floor patch from the floors sheet, tiled across a room"""
    return FLOORS.crop((gx, gy, gx + 32, gy + 32))
def wall_kit(gx, gy):
    """the pieces of one 3D wall style: a group of 8 x 7 tiles on the 3D walls sheet"""
    def p(cx, cy): return W3D.crop((gx + cx * T, gy + cy * T, gx + cx * T + T, gy + cy * T + T))
    return {"back_top": p(3, 2), "back_bottom": p(3, 3), "front": p(3, 5),
            "left": [p(1, 1), p(1, 2), p(1, 3), p(1, 4), p(1, 5)], "right": [p(6, 1), p(6, 2), p(6, 3), p(6, 4), p(6, 5)]}
VOID = (36, 32, 44, 255)

class Building:
    """rooms on a tile grid: each room is a box (x0, y0, x1, y1) whose top two rows are its back wall"""
    def __init__(self, name, w, h):
        self.name, self.W, self.H = name, w, h
        self.canvas = Image.new("RGBA", (w * T, h * T), VOID)
        self.walk = np.zeros((h, w), bool)
        self.objs, self.tags, self.lights = [], [], []
        self.rooms = []
    def room(self, box, floor, kit):
        self.rooms.append((box, floor, kit))
    def door(self, tiles):
        self.doors = getattr(self, "doors", set()) | set(tiles)
    def build(self):
        doors = getattr(self, "doors", set())
        for (x0, y0, x1, y1), floor, kit in self.rooms:
            for ty in range(y0 + 2, y1):
                for tx in range(x0, x1 + 1):
                    self.canvas.alpha_composite(floor.crop(((tx % 2) * T, (ty % 2) * T, (tx % 2) * T + T, (ty % 2) * T + T)), (tx * T, ty * T))
                    self.walk[ty, tx] = True
        for (x0, y0, x1, y1), floor, kit in self.rooms:
            for tx in range(x0 + 1, x1):                                  # back wall, two tiles tall
                if (tx, y0 + 1) in doors:
                    for ty in (y0, y0 + 1):
                        self.canvas.alpha_composite(floor.crop(((tx % 2) * T, (ty % 2) * T, (tx % 2) * T + T, (ty % 2) * T + T)), (tx * T, ty * T)); self.walk[ty, tx] = True
                    continue
                self.canvas.alpha_composite(kit["back_top"], (tx * T, y0 * T)); self.canvas.alpha_composite(kit["back_bottom"], (tx * T, (y0 + 1) * T))
            for tx in range(x0 + 1, x1):                                  # front cap
                if (tx, y1) in doors:
                    self.canvas.alpha_composite(floor.crop(((tx % 2) * T, (y1 % 2) * T, (tx % 2) * T + T, (y1 % 2) * T + T)), (tx * T, y1 * T)); self.walk[y1, tx] = True
                    continue
                self.canvas.alpha_composite(kit["front"], (tx * T, y1 * T))
            for side, tx in (("left", x0), ("right", x1)):                # side walls with the slant beside the back wall
                for i, ty in enumerate(range(y0, y1 + 1)):
                    if (tx, ty) in doors:
                        self.canvas.alpha_composite(floor.crop(((tx % 2) * T, (ty % 2) * T, (tx % 2) * T + T, (ty % 2) * T + T)), (tx * T, ty * T)); self.walk[ty, tx] = True
                        continue
                    self.walk[ty, tx] = False
                    self.canvas.alpha_composite(kit[side][min(i, 4)], (tx * T, ty * T))
                    if ty == y1: self.canvas.alpha_composite(kit["front"], (tx * T, ty * T))
    def decal(self, sprite, tx, ty_foot):
        """a rug or mat, painted onto the floor so everything stands on it"""
        bb = sprite.getbbox(); im = sprite.crop(bb) if bb else sprite
        self.canvas.alpha_composite(im, (int(tx * T), int((ty_foot + 1) * T) - im.height))
    # furniture: a sprite stood on its foot line, footprint the bottom rows
    def put(self, sprite, tx, ty_foot, tag=None, rows=1, block=True, cols=None, flip=False, wall=False, z=0, lift=0):
        """sprite with its left edge on tile column tx and its bottom on the bottom of row ty_foot"""
        im = sprite.transpose(Image.FLIP_LEFT_RIGHT) if flip else sprite
        bb = im.getbbox()
        if bb: im = im.crop((bb[0], 0, bb[2], bb[3]))
        lx, by = int(round(tx * T)), int(round((ty_foot + 1) * T)) - lift
        rec = {"im": im, "lx": lx, "ty": by - im.height, "base": by - (0 if not wall else 0), "tag": tag, "block": block}
        if block:
            c0, c1 = lx // T, (lx + im.width - 1) // T
            rec["blocks"] = [(c, r) for r in range(int(ty_foot) - rows + 1, int(ty_foot) + 1) for c in range(c0, c1 + 1)]
        else: rec["blocks"] = []
        if wall: rec["base"] = (int(ty_foot) + 1) * T - 1
        rec["base"] += z
        self.objs.append(rec); return rec

def export(b, exits, spawn, lights, zones=(), npcs=(), variant=None, extra=None):
    """writes a room's ground, props and area files. `variant` writes a second look of the same room beside the first, as
    ground-<variant>.png, <variant>-props.* and <variant>.json, its props drawn from the atlas "<variant>-props:<room>"."""
    out = f"{OUTROOT}/{b.name}"; os.makedirs(out, exist_ok=True)
    sheet_name, area_name, ground_name = (f"{variant}-props", variant, f"ground-{variant}") if variant else ("props", "area", "ground-0")
    if any(door["to"] == "city" for door in exits):
        shade_room(b)
    b.canvas.resize((b.W * T * 2, b.H * T * 2), Image.NEAREST).save(f"{out}/{ground_name}.png", optimize=True)
    frames, uniq = {}, []
    def frame_of(im):
        key = hashlib.md5(im.size[0].to_bytes(2, "big") + im.tobytes()).hexdigest()
        if key not in frames: frames[key] = f"i{len(frames)}_0"; uniq.append((frames[key], im))
        return frames[key]
    for rec in b.objs: rec["frame"] = frame_of(rec["im"])
    if b.name == "grocery":
        # Include the two expansion lanes in the same atlas as the four starter tills.
        extra = {**(extra or {}), "checkoutFrames": [frame_of(im) for im in b.tills]}
        # The whole fixture remains available for the furniture picker and placement ghost.
        for lane, (frame, sprite) in enumerate(zip(extra["checkoutFrames"], b.tills), 1):
            chair, counter = till_layers(sprite, produce=lane != 4)
            uniq.extend([(frame + "-chair", chair), (frame + "-counter", counter)])
    SHEET_W, PAD = 1024, 2
    cx, cy, rh, atlas = 0, 0, 0, {}
    for name, im in sorted(uniq, key=lambda u: -u[1].height):
        w, h = im.size
        if cx + w + PAD > SHEET_W: cx, cy, rh = 0, cy + rh + PAD, 0
        atlas[name] = (cx, cy, w, h); cx += w + PAD; rh = max(rh, h)
    sheet = Image.new("RGBA", (SHEET_W, max(1, cy + rh)), (0, 0, 0, 0))
    for name, im in uniq: sheet.paste(im, atlas[name][:2])
    sheet.save(f"{out}/{sheet_name}.png", optimize=True)
    json.dump({"frames": {n: {"frame": {"x": x, "y": y, "w": w, "h": h}, "rotated": False, "trimmed": False,
                               "spriteSourceSize": {"x": 0, "y": 0, "w": w, "h": h}, "sourceSize": {"w": w, "h": h}}
                        for n, (x, y, w, h) in atlas.items()},
               "meta": {"image": f"{sheet_name}.png", "size": {"w": SHEET_W, "h": sheet.height}}}, open(f"{out}/{sheet_name}.json", "w"), separators=(",", ":"))
    props, stand = [], set()
    for rec in sorted(b.objs, key=lambda r: r["base"]):
        w, h = rec["im"].size
        blocks = sorted({(c, r) for c, r in rec["blocks"] if 0 <= c < b.W and 0 <= r < b.H})
        stand |= set(blocks)
        p = {"frame": rec["frame"], "frames": [rec["frame"]], "x": rec["lx"] + w // 2, "y": rec["base"], "ax": w // 2,
             "ay": max(0, min(h, rec["base"] - rec["ty"])), "w": w, "h": h, "scale": 1, "blocks": [list(c) for c in blocks]}
        if rec["tag"]: p["tag"] = rec["tag"]
        if rec.get("flat"): p.update(flat=True, passable=True)
        if variant: p["atlas"] = f"{variant}-props:{b.name}"
        props.append(p)
    blocked = [[x, y] for y in range(b.H) for x in range(b.W) if not b.walk[y, x]]
    area = {"name": b.name, "width": b.W, "height": b.H, "tile": T, "frames": 1, "spawn": spawn, "npcs": list(npcs), "indoor": True,
            "zones": list(zones), "exits": exits, "lights": lights, "emitters": [], "ambient": {"meadow": [], "pond": [], "canopies": []},
            "water": None, "props": props, "blocked": blocked, **(extra or {})}
    if hasattr(b, "main_floor"): area["mainFloor"] = b.main_floor
    json.dump(area, open(f"{out}/{area_name}.json", "w"), separators=(",", ":"))
    sx, sy = spawn["x"] // T, spawn["y"] // T
    print(b.name, f"{b.W}x{b.H}", len(props), "props", len(uniq), "frames | spawn open", bool(b.walk[sy, sx]) and (sx, sy) not in stand)
    return area

def topped(base, *items):
    """the base sprite with things standing on its top painted in, so they draw with it (a prop's sort line is also
    its anchor, so a separate prop drawn over a table top would sit at the table's front edge): each item is
    (sprite, x offset of its middle from the base's middle, its bottom in pixels below the base's top)"""
    base = base.crop(base.getbbox()); w, h = base.size
    rise = max([0] + [it.getbbox()[3] - it.getbbox()[1] - y for it, _, y in items])
    out = Image.new("RGBA", (w, h + rise), (0, 0, 0, 0)); out.alpha_composite(base, (0, rise))
    for it, dx, y in items:
        it = it.crop(it.getbbox()); out.alpha_composite(it, (int(round(w / 2 + dx - it.width / 2)), rise + y - it.height))
    return out

def centred(b, sprite, cx, foot, flip=False, **kw):
    """the sprite's visible middle on map pixel cx, its bottom on the bottom of row `foot`"""
    bb = sprite.getbbox()
    return b.put(sprite, (cx - (bb[2] - bb[0]) / 2) / T, foot, flip=flip, **kw)

def flanked(b, table, seat, foot, gap=1):
    """a seat either side of a placed table, both facing it, `gap` pixels off its edges"""
    sw = seat.getbbox()[2] - seat.getbbox()[0]
    b.put(seat, (table["lx"] - gap - sw) / T, foot); b.put(seat, (table["lx"] + table["im"].width + gap) / T, foot, flip=True)

# ======================================================================================= the farmhouse
def farmhouse():
    """The player's house: one bare room, 18 x 8 tiles of floor with checked tiles in the kitchen corner. Everything in it is
    a piece the player can move, from house_pieces; lib/stackacres/house-layout.ts says where each one starts."""
    b = Building("farmhouse", 20, 11)
    b.room((0, 0, 19, 10), floor_tile(0, 192), wall_kit(0, 0))
    b.door([(9, 10), (10, 10)])                             # the front door, tiles 9-10
    b.build()
    TILES = floor_tile(64, 320)
    for ty in range(2, 10):                                 # checked tiles under the kitchen bay
        for tx in range(1, 7):
            b.canvas.alpha_composite(TILES.crop(((tx % 2) * T, (ty % 2) * T, (tx % 2) * T + T, (ty % 2) * T + T)), (tx * T, ty * T))
    exits = [{"to": "homestead", "x": 9 * T, "y": 10 * T + 8, "w": 2 * T, "h": 8, "spawn": {"x": 305, "y": 360}}]
    return b, exits, {"x": 10 * T, "y": 9 * T + 6}, [{"kind": "lamp", "x": 4 * T, "y": 5 * T}]

def house_pieces(out):
    """Every piece the player's house can hold: pieces.png and pieces.json are the pictures, piece-plans.json says how each
    sits on its squares. A floor piece stands in the middle of its squares on the bottom edge of the last row, a rug is
    centred over its squares, a wall piece hangs on the back wall. Seats have a picture for each way they face."""
    k = lambda n: single("kitchen", n); lv = lambda n: single("living", n); bd = lambda n: single("bedroom", n)
    cut = lambda sheet, *box: img(f"{MINT}/Theme_Sorter/{sheet}_16x16.png").crop(box)
    flip = lambda s: s.transpose(Image.FLIP_LEFT_RIGHT)
    chair, arm, wood = k(280), obj("arm_yellow2"), cut("1_Generic", 32, 181, 48, 207)
    slim = Image.new("RGBA", (18, 48))                      # the pack draws this one to stand between two others, with no side edges
    slim.alpha_composite(bd(523), (1, 0))
    for ex in (0, 17): slim.paste((58, 58, 80, 255), (ex, 8, ex + 1, 45))
    floor = {"fridge": (k(158), 1, 1), "counter": (topped(k(121), (obj("bread_a"), -7, 5)), 2, 1), "sink": (k(122), 2, 1), "stove": (k(148), 1, 1),
             "table": (topped(k(310), (obj("plates_a"), -6, 13), (obj("fruit_a"), 6, 12)), 2, 2), "table-check": (cut("12_Kitchen", 57, 336, 87, 374), 2, 2),
             "table-big": (cut("1_Generic", 13, 81, 51, 118), 3, 2), "coffee-table": (topped(lv(33), (obj("bookpile_b"), -6, 9), (obj("vase_b"), 7, 9)), 2, 1),
             "chair-r": (chair, 1, 1), "chair-l": (flip(chair), 1, 1), "armchair-r": (arm, 1, 1), "armchair-l": (flip(arm), 1, 1),
             "wood-chair": (wood, 1, 1), "stool": (cut("1_Generic", 1, 284, 14, 297), 1, 1), "bench": (obj("bench_a"), 2, 1),
             "sofa": (cut("2_LivingRoom", 16, 453, 64, 480), 3, 1), "bookcase": (obj("bookcase_a"), 2, 1), "fireplace": (obj("fireplace"), 2, 1),
             "wood-stove": (cut("2_LivingRoom", 144, 672, 176, 712), 2, 1), "clock": (obj("clock"), 1, 1), "floor-lamp": (obj("floorlamp_b"), 1, 1), "globe": (obj("globe"), 1, 1),
             "bed": (bd(246), 2, 2), "bed-blue": (cut("4_Bedroom", 118, 81, 138, 121), 2, 2), "bed-green": (cut("4_Bedroom", 131, 333, 157, 373), 2, 2),
             "bunk-bed": (cut("4_Bedroom", 4, 1383, 44, 1424), 3, 2), "crib": (cut("4_Bedroom", 1, 398, 32, 432), 2, 1),
             "nightstand": (topped(obj("night_a"), (obj("tablelamp_c"), 0, 6)), 1, 1), "wardrobe": (slim, 1, 1), "wardrobe-wide": (obj("cupboard_a"), 2, 1),
             "cupboard": (obj("cupboard_b"), 2, 1), "vanity": (cut("2_LivingRoom", 34, 76, 62, 106), 2, 1), "sideboard": (cut("2_LivingRoom", 52, 181, 77, 202), 2, 1),
             "mirror": (obj("mirror_stand"), 1, 1), "dollhouse": (cut("4_Bedroom", 142, 288, 175, 320), 2, 1),
             "plant-small": (obj("plant_c"), 1, 1), "plant-tall": (obj("plant_a"), 1, 1), "plant-bushy": (obj("plant_i"), 1, 1), "palm": (cut("2_LivingRoom", 213, 0, 236, 31), 1, 1), "vase": (obj("vase_a"), 1, 1),
             "bathtub": (cut("3_Bathroom", 230, 230, 254, 283), 2, 2), "toilet": (cut("3_Bathroom", 113, 7, 127, 41), 1, 1), "bath-sink": (cut("3_Bathroom", 113, 96, 144, 124), 2, 1),
             "washer": (cut("3_Bathroom", 198, 12, 218, 41), 1, 1), "laundry": (cut("3_Bathroom", 228, 17, 246, 35), 1, 1), "screen": (cut("3_Bathroom", 64, 11, 112, 41), 3, 1),
             "rod-rack": (cut("9_Fishing", 116, 199, 140, 235), 2, 1), "aquarium": (cut("9_Fishing", 4, 407, 28, 430), 2, 1),
             "christmas-tree": (cut("15_Christmas", 17, 12, 47, 47), 2, 1), "nutcracker": (cut("15_Christmas", 161, 66, 176, 96), 1, 1)}
    wall = {"utensils": (obj("rack_utensils"), 2), "window": (obj("win_panes"), 2), "window-red": (cut("1_Generic", 99, 695, 124, 715), 2),
            "curtain-brown": (obj("swag_brown"), 2), "curtain-red": (obj("curtain_red"), 2), "painting-sunset": (obj("paint_sunset"), 2), "painting-field": (obj("paint_d"), 1),
            "painting-fish": (obj("fish_painting_b"), 2), "map": (obj("map"), 2), "tools": (cut("1_Generic", 0, 876, 30, 896), 2),
            "wreath": (cut("15_Christmas", 176, 7, 192, 24), 1), "stocking": (cut("15_Christmas", 147, 10, 157, 25), 1)}
    rugs = {"rug-blue": (obj("rug_bluegold"), 4, 3), "rug-red": (obj("rug_red"), 4, 3), "rug-purple": (obj("rug_ornate"), 4, 4), "rug-orange": (obj("rug_round_orange"), 2, 2),
            "rug-round": (obj("rug_oval"), 4, 3), "rug-pink": (cut("4_Bedroom", 8, 353, 41, 383), 2, 2), "rug-green": (cut("1_Generic", 96, 387, 128, 413), 2, 2),
            "mat-red": (obj("mat_red"), 2, 1), "bath-mat": (cut("3_Bathroom", 3, 490, 29, 508), 2, 1)}
    named, plans = [], {}
    def add(kind, spr, place):
        spr = spr.crop(spr.getbbox()); w, h = spr.size
        named.append((kind, spr)); plans[kind] = [{"frame": kind, "w": w, "h": h, "scale": 1, **place(w, h)}]
    for kind, (spr, w, h) in floor.items(): add(kind, spr, lambda sw, sh: {"x": w * T // 2, "y": h * T, "ax": sw // 2, "ay": sh})
    for kind, (spr, w) in wall.items(): add(kind, spr, lambda sw, sh: {"x": w * T // 2, "y": T - 1, "ax": sw // 2, "ay": sh - 1 + {"utensils": 0, "window": 0, "curtain-brown": 0, "curtain-red": -3}.get(kind, 4)})
    for kind, (spr, w, h) in rugs.items(): add(kind, spr, lambda sw, sh: {"x": (w * T - sw) // 2, "y": (h * T - sh) // 2, "ax": 0, "ay": 0, "flat": True})
    WIDE, x, y, row, frames, sheet = 512, 0, 0, 0, {}, None
    for kind, im in sorted(named, key=lambda n: -n[1].height):
        if x + im.width + 2 > WIDE: x, y, row = 0, y + row + 2, 0
        frames[kind] = {"frame": {"x": x, "y": y, "w": im.width, "h": im.height}, "rotated": False, "trimmed": False,
                        "spriteSourceSize": {"x": 0, "y": 0, "w": im.width, "h": im.height}, "sourceSize": {"w": im.width, "h": im.height}}
        x += im.width + 2; row = max(row, im.height)
    sheet = Image.new("RGBA", (WIDE, y + row))
    for kind, im in named: sheet.alpha_composite(im, (frames[kind]["frame"]["x"], frames[kind]["frame"]["y"]))
    sheet.save(os.path.join(out, "pieces.png"), optimize=True)
    json.dump({"frames": frames, "meta": {"image": "pieces.png", "size": {"w": sheet.width, "h": sheet.height}}}, open(os.path.join(out, "pieces.json"), "w"), separators=(",", ":"))
    json.dump(plans, open(os.path.join(out, "piece-plans.json"), "w"), separators=(",", ":"), sort_keys=True)

def fence(b, x0, x1, y, gaps=()):
    """a run of wooden stall rail along row y from x0 to x1, open at the gap columns"""
    for x in range(x0, x1 + 1):
        if x not in gaps: b.put(farm("Wooden_Fence_Type_1_Brown_Modular_1"), x, y)
def fence_v(b, x, y0, y1):
    for y in range(y0, y1 + 1): b.put(farm("Wooden_Fence_Type_1_Brown_4"), x, y)
def ws(n): return ext("8_Worksite_Singles_16x16", f"Worksite_16x16_{n}")

def barn():
    """Livestock barn. Three stalls along the back wall on straw, each with a hay manger and a water trough; the hay
    store by the door with bales, a pitchfork, sacks of feed and the wheelbarrow; tools hung on the wall; and
    a feed counter on the right with a scale, the till, a seed display, a price board and stock."""
    b = Building("barn", 26, 13)
    b.room((0, 0, 25, 12), floor_tile(64, 192), wall_kit(0, 448))
    b.door([(12, 12), (13, 12)])
    b.build()
    for (tx, ty) in [(x, y) for x in range(1, 13) for y in range(2, 8)]:                 # straw in the stalls
        b.canvas.alpha_composite(floor_tile(0, 224).crop(((tx % 2) * T, (ty % 2) * T, (tx % 2) * T + T, (ty % 2) * T + T)), (tx * T, ty * T))
    g = lambda n: single("grocery", n)
    on = dict(block=False, lift=11, z=3); wall = dict(block=False, wall=True)
    # three stalls: rails between them and along the front, a gate gap in each
    for x in (4, 8): fence_v(b, x, 2, 6)
    fence(b, 1, 12, 7, gaps={2, 3, 6, 7, 10, 11}); fence_v(b, 12, 2, 6)
    for x0 in (1, 5, 9):
        b.put(farm("Hay_Manger_Small_Full_1"), x0, 2); b.put(farm("Drinking_Trough_Small_Full"), x0 + 2, 2)
        b.put(farm("Hay_Fresh_Bits_1"), x0 + 1, 5, block=False); b.put(farm("Hay_Fresh_Bits_2"), x0 + 1.5, 6, block=False)
    for x in (2, 6, 10): b.put(farm("Manger_Hanging_Full_Small"), x, 1, **wall)
    # the hay store and feed by the door
    b.put(farm("Raw_Bale_Big"), 1, 10); b.put(farm("Raw_Bale_Big"), 1, 11); b.put(farm("Raw_Bale_Small"), 3, 11)
    b.put(farm("Hay_Dry_Pile_Rake_Red"), 4, 10); b.put(farm("Sack_Jute_Load_1"), 7, 11); b.put(farm("Sack_Jute_Load_2"), 8, 11)
    b.put(ext("17_Garden_Singles_16x16", "Garden_16x16_Big_Wood_Cart_Empty"), 9.5, 11)
    b.put(farm("Milk_Can_1"), 6, 9); b.put(farm("Milk_Can_2"), 6.8, 9); b.put(farm("Bucket_1_Single"), 10, 9, block=False)
    # tools on the wall over the aisle
    for i, n in enumerate(("tool_a", "tool_b", "tool_c", "tool_d")): b.put(obj(n), 13 + i * 0.7, 1, **wall)
    b.put(farm("Wooden_Shovel_1_Stone_Oven"), 15.4, 2, block=False); b.put(farm("Bucket_2_Single"), 14.2, 2.6, block=False)
    # Feed counter: a long wooden counter with the scale and till on it, seed and stock behind and beside
    run(b, [obj("counter_long_a"), obj("counter_long_b")], 17, 6, tag=lambda i: "barn")
    b.put(g(305), 17.4, 6, **on); b.put(g(174), 20.2, 6, **on); b.put(obj("board"), 21.6, 6, **on)
    b.put(obj("chalkboard"), 19, 1, **wall)                                              # the price board
    b.put(g(398), 23.4, 6)                                                               # seed packet display
    for x in (16.4, 18.6, 21, 23): b.put(g(403 + int(x) % 4), x, 2)                       # stacked crates of stock
    b.put(farm("Sign_1_Market_Stand"), 15.4, 8, block=False)
    for (x, y) in [(17, 9), (19, 9), (21, 9)]: b.put(g(357 + (x % 5)), x, y)                # produce out front
    b.put(obj("plant_e"), 24, 10)
    exits = [{"to": "homestead", "x": 12 * T, "y": 12 * T + 8, "w": 2 * T, "h": 8, "spawn": {"x": 344, "y": 376}}]
    spawn = {"x": 13 * T, "y": 11 * T + 6}
    lights = [{"kind": "lamp", "x": 20 * T, "y": 4 * T}, {"kind": "lamp", "x": 6 * T, "y": 4 * T}, {"kind": "lamp", "x": 13 * T, "y": 8 * T},
              {"kind": "lantern", "x": 6 * T, "y": T}, {"kind": "lantern", "x": 20 * T, "y": T}]
    return b, exits, spawn, lights

def workshop():
    """The workshop. The main bench against the back wall under a wall of tools; a paint-and-repair bench beside it;
    a lumber store along the left wall; an unfinished chair on sawdust in the middle; drawers, a toolbox and barrels."""
    b = Building("workshop", 18, 12)
    b.room((0, 0, 17, 11), floor_tile(192, 416), wall_kit(0, 448))
    b.door([(2, 11), (3, 11)])
    b.build()
    on = dict(block=False, lift=11, z=3); wall = dict(block=False, wall=True)
    b.put(farm("Woodwork_Crafting_Table_Full"), 6, 3, tag="workshop", rows=2)            # the bench: tap to work
    for i, n in enumerate(("tool_a", "tool_b", "tool_c", "tool_d", "tool_e", "tool_f")): b.put(obj(n), 6 + i * 0.6, 1, **wall)
    b.put(farm("Tools_Woodwork_Crafting_Table"), 10.4, 1, **wall)
    b.put(farm("DIY_Crafting_Table_Full"), 11, 3, rows=2)
    b.put(farm("Color_Can_Full_DIY_Crafting_Table"), 14, 3, block=False); b.put(farm("Color_Can_Empty_DIY_Crafting_Table"), 14.6, 3.2, block=False)
    b.put(obj("drawers_b"), 15.6, 2); b.put(obj("drawers_c"), 16.4, 2)
    # lumber store along the left wall
    b.put(farm("Wood_Board_Load"), 1, 3); b.put(farm("Wood_Board_Load"), 1, 5); b.put(farm("Trunk_Load_Vertical"), 3.2, 4, rows=2)
    b.put(farm("Crate_Dark_Brown_Empty"), 1, 8); b.put(farm("Crate_Brown_Empty"), 2, 8); b.put(farm("Trunk_Big_1"), 3.2, 8)
    # an unfinished chair on sawdust in the middle of the floor
    b.put(farm("Hay_Dry_Bits_1"), 8, 7, block=False); b.put(farm("Hay_Dry_Bits_2"), 9, 7.4, block=False)
    b.put(single("kitchen", 284), 8.4, 7); b.put(farm("Wood_Board"), 9.6, 7, block=False)
    b.put(farm("Woodwork_Crafting_Table"), 12, 8, rows=2)                                # the cutting bench
    b.put(farm("Handsaw_Woodwork_Crafting_Table"), 12.6, 8, **on) if False else None
    b.put(ws("Tool_Box_1"), 15.4, 7); b.put(ext("3_City_Props_Singles_16x16", "City_Props_16x16_Brown_Barrel_1"), 16, 10)
    b.put(ext("3_City_Props_Singles_16x16", "City_Props_16x16_Brown_Barrel_2"), 15, 10)
    b.put(obj("plant_g"), 6, 10); b.decal(obj("mat_red"), 2, 10)
    # The scene resolves the exit against the player's placed Workshop.
    exits = [{"to": "homestead", "x": 2 * T, "y": 11 * T + 8, "w": 2 * T, "h": 8, "spawn": {"x": 344, "y": 376}}]
    spawn = {"x": 3 * T, "y": 10 * T + 6}
    lights = [{"kind": "lamp", "x": 7 * T, "y": 3 * T}, {"kind": "lamp", "x": 12 * T, "y": 3 * T}, {"kind": "lamp", "x": 10 * T, "y": 8 * T}]
    return b, exits, spawn, lights

def run(b, sprites, tx, ty, **kw):
    """sprites stood side by side with no gaps, from tile column tx; returns the records"""
    out, x = [], tx
    for i, sp in enumerate(sprites):
        bb = sp.getbbox(); w = (bb[2] - bb[0]) if bb else sp.width
        out.append(b.put(sp, x, ty, **{k: (v(i) if callable(v) else v) for k, v in kw.items()})); x += w / T
    return out

# Native-resolution trim and lettering. Floor details stay flat so a saved layout
# can always place a fixture over them. Only furniture owns a collision footprint.
def wing(b, box, floor, kit, opening, *, east=False):
    """Join a new room along one shared wall without translating saved coordinates.
    The back of a south wing is two tiles deep. Cut both rows for each passage."""
    x, y, right, bottom = box
    if east:
        assert x == b.W - 1
    else:
        assert y < b.H and not b.walk[y+1:, x:right+1].any()
    w, h = right - x + 1, bottom - y + 1
    if b.name in ("restaurant", "grocery") and not hasattr(b, "main_floor"):
        b.main_floor = {"width": b.W, "height": b.H}
    annex = Building(b.name, w, h)
    annex.room((0, 0, w - 1, h - 1), floor_tile(*floor), wall_kit(*kit))
    annex.door([(0, i-y) if east else (i-x, 1) for i in opening])
    annex.build()
    b.W, b.H = max(b.W, right + 1), max(b.H, bottom + 1)
    canvas = Image.new("RGBA", (b.W*T, b.H*T), VOID)
    canvas.paste(b.canvas, (0, 0))
    canvas.paste(annex.canvas, (x*T, y*T))
    b.canvas = canvas
    b.walk = np.pad(b.walk, ((0, b.H-b.walk.shape[0]), (0, b.W-b.walk.shape[1])))
    b.walk[y:bottom+1, x:right+1] = annex.walk

def setback(b, left, right, row):
    """Return the outer walls at the shoulders of a narrower front section."""
    kit = b.rooms[0][2]
    for start, end, side in ((0, left, "left"), (right, b.W-1, "right")):
        if start == end: continue
        b.walk[row:, start:end+1] = False
        b.canvas.paste(VOID, (start*T, row*T, (end+1)*T, b.H*T))
        for x in range(start, end+1):
            b.canvas.alpha_composite(kit["front"], (x*T, row*T))
        col = left if side == "left" else right
        for y in range(row, b.H):
            b.canvas.alpha_composite(kit[side][4], (col*T, y*T))
        b.canvas.alpha_composite(kit["front"], (col*T, (b.H-1)*T))

def shade_room(b):
    """Soft edge falloff in pixel steps. Only fixed furniture casts a baked shadow."""
    shade = Image.new("RGBA", b.canvas.size)
    pen = ImageDraw.Draw(shade)
    floor = getattr(b, "floor_mask", b.walk)
    for y, x in zip(*np.nonzero(floor)):
        # Shade only inside the actual outline, including returns and passage jambs.
        if y and not floor[y-1, x]:
            for d, alpha in ((8, 18), (5, 29), (2, 43)):
                pen.rectangle((x*T, y*T, (x+1)*T-1, y*T+d-1), fill=(48, 29, 54, alpha))
        for offset in (-1, 1):
            if not 0 <= x+offset < b.W or floor[y, x+offset]: continue
            for d, alpha in ((6, 14), (3, 26), (1, 38)):
                edge = x*T if offset < 0 else (x+1)*T-d
                pen.rectangle((edge, y*T, edge+d-1, (y+1)*T-1), fill=(48, 29, 54, alpha))
    for rec in b.objs:
        if not rec["blocks"]: continue
        x, y, w = rec["lx"], rec["base"], rec["im"].width
        pen.rounded_rectangle((x-1, y-5, x+w+1, y+2), radius=3, fill=(42, 24, 44, 52))
    b.canvas.alpha_composite(shade)

def inlay(b, box, dark, light):
    x, y, r, bottom = (int(i * T) for i in box)
    pen = ImageDraw.Draw(b.canvas)
    for inset, color in ((0, dark), (1, light), (3, dark)):
        pen.rectangle((x + inset, y + inset, r - 1 - inset, bottom - 1 - inset), outline=color)
    for cx in (x + 5, r - 6):
        for cy in (y + 5, bottom - 6):
            pen.polygon([(cx, cy - 3), (cx + 3, cy), (cx, cy + 3), (cx - 3, cy)], fill=light, outline=dark)

def plaque(b, label, cx, y, face, edge="#efc47d"):
    """Enamel signs, centred on a tile boundary at pixel height y."""
    glyphs = {"A":"25755", "B":"65656", "C":"34443", "D":"65556", "E":"74647",
              "F":"74644", "G":"34553", "H":"55755", "I":"72227", "J":"11152",
              "K":"55655", "L":"44447", "M":"57755", "N":"57555", "O":"25552",
              "P":"65644", "R":"65655", "S":"34216", "T":"72222", "U":"55557",
              "V":"55552", "W":"55775", "Y":"55222", " ":"00000"}
    x = int(cx * T) - len(label) * 2
    end = x + len(label) * 4
    pen = ImageDraw.Draw(b.canvas)
    pen.rectangle((x - 6, y, end + 4, y + 13), fill="#413040")
    pen.rectangle((x - 5, y + 1, end + 3, y + 11), fill=face, outline=edge)
    for i, letter in enumerate(label):
        for row, bits in enumerate(glyphs[letter]):
            for col in range(3):
                if int(bits) & (4 >> col): pen.point((x + 4 * i + col, y + 4 + row), "#fff1ce")

def carpet(b, box, face, edge, braid):
    """A woven border with a diamond chain that fits the room without clipping a repeat."""
    x, y, r, bottom = (int(i * T) for i in box)
    pen = ImageDraw.Draw(b.canvas)
    pen.rectangle((x, y, r-1, bottom-1), fill=face)
    inlay(b, box, edge, braid)
    for i in range(x + 12, r - 9, 8):
        for j in (y + 6, bottom - 7):
            pen.line((i-2, j, i, j-2, i+2, j, i, j+2, i-2, j), braid)

def lounge():
    """The Lantern Lounge, in three bays of 8 tiles with an axis each. Left, the bar: bottle shelving and a snack
    counter on the back wall, the bar counter with stools in front, two tables below. Middle, on the front door's
    axis: the fire between two paintings with armchairs facing across a low table, and the card table on its rug.
    Right: the piano between two lamps under the windows, two tables below. Pairs are mirror images and the walkways
    from the door to the bar, the card table and the piano are two tiles wide or more."""
    b = Building("lounge", 26, 16)
    b.room((0, 0, 25, 15), floor_tile(128, 160), wall_kit(256, 448))
    b.door([(12, 15), (13, 15)])                            # the front door, tiles 12-13
    b.build()
    laid(b, floor_tile(192, 416), 1, 2, 8, 6)
    laid(b, floor_tile(64, 192), 9, 2, 16, 14)
    laid(b, floor_tile(0, 160), 17, 2, 24, 5)
    inlay(b, (17, 2, 25, 6), "#63344a", "#ffcd74")
    inlay(b, (9, 2, 17, 15), "#4f3349", "#ca885f")
    plaque(b, "LIVE", 21, 6, "#723147")
    for x in (1, 3, 5, 7): b.decal(obj("lamp_hang_a"), x + 0.7, 0.5)
    for x in (17, 24): stood(b, obj("plant_c"), x, 5)
    for x in (2.25, 18.25):
        b.decal(nine_slice(obj("rug_greenborder"), 88, 58), x, 10.5)
    k = lambda n: single("kitchen", n)
    at = lambda *a, **kw: centred(b, *a, **kw)
    wall = dict(block=False, wall=True)
    BAR, MID, PIANO = 5 * T, 13 * T, 21 * T                # bay axes; the bays are tiles 1-8, 9-16 and 17-24
    # ---- the bar: three bottle shelves and a snack counter on the back wall, the counter and five stools in front
    for i, n in enumerate(("bottles_a", "bottles_b", "bottles_c")): at(obj(n), (2 + 2 * i) * T, 2)
    at(topped(k(121), (obj("cake"), -7, 6), (obj("bread_b"), 7, 7)), 8 * T, 2)
    counter = [topped(obj("counter_long_a"), (obj("glasses_a"), -6, 5), (obj("bottles"), 8, 5)),
               topped(obj("counter_long_b"), (icon("bell"), -17, 6), (obj("donuts"), 0, 6), (icon("cup"), 17, 6)),
               topped(obj("counter_long_a"), (obj("glasses_c"), -6, 5), (obj("glasses_d"), 7, 5))]
    width = sum(c.width for c in counter); x = BAR - width / 2
    for i, c in enumerate(counter):
        b.put(c, x / T, 5, tag="lounge-barkeep" if i == 1 else None); x += c.width
    for i in range(-2, 3): at(obj("stool_wood_a"), BAR + i * 20, 6, block=False)   # step past them to the bar
    # ---- the fire between two paintings and two wall candles, armchairs facing each other across a low table
    at(obj("fireplace"), MID, 2, rows=1)
    at(obj("painting_d"), MID - 36, 1, **wall); at(obj("painting_d"), MID + 36, 1, flip=True, **wall)
    b.decal(nine_slice(obj("rug_greenborder"), 92, 44), (MID - 46) / T, 6.5)
    low = at(topped(single("living", 33), (obj("vase_c"), 0, 9)), MID, 6, rows=1)
    flanked(b, low, obj("arm_red3"), 6, gap=2)
    # ---- the card table on its rug, two chairs either side
    b.decal(nine_slice(obj("rug_ornate"), 104, 66, 13), 9.75, 12)
    felt = fitted(obj("card_table"), ("chips", 8, 9), ("cards", 19, 15), ("chips", 31, 20))
    card = at(felt, MID, 11, tag="lounge-card-table", rows=2)
    for foot in (10, 11): flanked(b, card, k(282), foot)
    # ---- the piano on its rug between two lamps, under a pair of curtained windows
    for side in (-1, 1):
        at(obj("swag_red"), PIANO + side * 44, 1, **wall)
        at(obj("floorlamp_b"), PIANO + side * 40, 3)
    b.decal(nine_slice(obj("rug_red"), 54, 42), (PIANO - 27) / T, 4)
    at(fitted(single("music", 3), ("ledger", 9, 7)), PIANO, 3)
    # Two private parlours project past the entrance, leaving the doorway recessed.
    for x in (0, 17):
        wing(b, (x, 15, x+8, 21), (192, 416), (256, 448), range(x+3, x+6))
        carpet(b, (x+2.25, 17, x+6.75, 20.75), "#553454" if x else "#24504a", "#342636", "#e7b766")
        for col in (x+1, x+6): b.decal(obj("swag_red"), col, 16)
    for x in (1, 7): stood(b, obj("plant_c"), x, 18)
    for x, n in ((18, 45), (24, 51)): stood(b, single("music", n), x, 19)
    for x in (2, 7, 18, 23):
        # Leave a gap between the end tables and corner planters.
        dx = 5 if x in (2, 18) else -5
        at(obj("sidetable_lamp"), x*T + 8 + dx, 14, lift=3, block=False)["blocks"] = [(x, 14)]
    # A booth on the main floor and one inside each parlour.
    bench_l, bench_r = obj("booth_r"), obj("booth_l")
    for axis in (BAR, PIANO):
        if axis == PIANO: bench_l, bench_r = obj("booth_r2"), obj("booth_l2")
        for foot, centre in ((10, axis), (19, axis + (-8 if axis == BAR else 8))):
            table = at(topped(k(307), (icon("cup"), 0, 12), (icon("flower"), 0, 22),
                              (obj("pie_a" if axis == BAR else "cake"), 0, 33)), centre, foot)
            b.put(bench_l, (table["lx"] - 1 - bench_l.width) / T, foot, rows=2)
            b.put(bench_r, (table["lx"] + table["im"].width + 1) / T, foot, rows=2)
    # ---- the front: the mat on the doorway, a plant either side of the door and in each corner
    mat = obj("mat_red"); b.decal(mat, (MID - mat.width / 2) / T, 14)
    for x in (MID - 2.5 * T, MID + 2.5 * T): at(obj("plant_d"), x, 14)
    for x in (1, 24): stood(b, obj("plant_e"), x, 14, lift=4)

    city = json.load(open(os.path.join(REPO, "public/stackacres-td/areas/city/area.json")))
    inn = next(p for p in city["props"] if p.get("tag") == "inn")
    exits = [{"to": "city", "x": 12 * T, "y": 15 * T, "w": 2 * T, "h": 16, "spawn": {"x": inn["x"], "y": inn["y"] + 22}}]
    spawn = {"x": MID, "y": 14 * T + 6}
    lights = [{"kind": "lamp", "x": BAR - 32, "y": 4 * T}, {"kind": "lamp", "x": BAR + 32, "y": 4 * T}, {"kind": "lamp", "x": MID, "y": 3 * T},
              {"kind": "lamp", "x": MID, "y": 10 * T}, {"kind": "lamp", "x": PIANO - 40, "y": 2 * T + 8}, {"kind": "lamp", "x": PIANO + 40, "y": 2 * T + 8}]
    lights.extend({"kind": "lamp", "x": x*T, "y": 18*T} for x in (4, 21))
    return b, exits, spawn, lights

def grocery():
    """The City grocery. The main floor keeps the original doors, zones and fixed squares: the movable
    fixtures (lib/stackacres/grocery-layout.ts) take their pictures from whatever stands on their default squares,
    so each fixture below is drawn on those squares. Shop floor in pale tiles, the produce corner in green,
    a staff area by the stockroom door at the back, the manager's corner with its desk at the bottom right."""
    import subprocess
    old = json.loads(subprocess.run(["git", "-C", REPO, "show", "f90e9be8:public/stackacres-td/areas/grocery/area.json"], capture_output=True, text=True, check=True).stdout)
    b = Building("grocery", old["width"], old["height"])                 # 28 x 18
    b.room((0, 1, 27, 17), floor_tile(128, 512), wall_kit(128, 224))     # back wall rows 1-2: fixtures stand against it on row 3
    b.door([(12, 17), (13, 17), (14, 17), (15, 17)])
    b.build()
    # The movable produce rug is the only border around the island.
    laid(b, floor_tile(0, 160), 21, 15, 26, 16)
    laid(b, floor_tile(192, 448), 12, 3, 18, 4)
    inlay(b, (12, 3, 19, 5), "#61718a", "#d9e6e2")
    laid(b, floor_tile(128, 384), 12, 15, 15, 16)
    for x, name in ((3, "DAIRY"), (8.5, "PANTRY"), (23, "FRESH")):
        plaque(b, name, x, 16, "#315d59")
    g = lambda n: single("grocery", n)
    def over(sp, cell, **kw):
        """a sprite whose bottom-left stands on a fixture square (cell), so the fixture claims it"""
        return b.put(sp, cell[0], cell[1], **kw)
    # fixed: the stockroom door at the back, the seed shelf, the Help Wanted board, the manager's desk
    b.put(obj("door_b"), 14.5, 2, block=False, wall=True)                                 # back door to the stockroom
    over(seed_tray(g(398), ("#e15b54", "#9585cd", "#f6ba42")), (19, 3), tag="seeds")
    over(seed_tray(g(398), ("#7da943", "#f9a148", "#d24f66")), (19, 4), tag="seeds", block=False)
    over(farm("Sign_1_Market_Stand"), (13, 4), tag="jobboard", block=False)               # Help Wanted board
    over(fitted(single("bedroom", 393), ("slips", 20, 14)), (24, 16), tag="desk")
    # fixtures on their default squares
    for x in (1, 3): over(g(57 if x == 1 else 63), (x, 3))                        # dairy fridges
    for x in range(5, 12): over(g(98 + (x % 6)).crop((0, 15, 16, 48)), (x, 3))                       # wall shelving
    for x in (20, 22, 24): over(g(427 + (x // 2) % 3), (x, 3))                    # pantry bins
    for row_y in (7, 10):                                                         # two aisles of shelving
        for x in range(2, 11):
            over(shelf(g(98 + (x + row_y) % 6), x - 2, row_y), (x, row_y))
    for row_y in (7, 10):                                                         # the produce island
        for x in (15, 17, 19):
            stand = fitted(g(427 + (x + row_y) % 3), ("tag", 12, 14))
            over(stand, (x, row_y))
    for y in range(6, 11): over(g(129 + (y % 8)), (26, y))                        # bulk bins
    for x in (22, 24): over(g(250 if x == 22 else 259), (22 + (x - 22), 14))          # bakery counter
    b.tills = [till(g(n), i) for i, n in enumerate((160, 159, 162, 161, 160, 159), 1)]
    assert len({im.size for im in b.tills}) == 1
    for i, tx in enumerate((1, 4, 7, 10)):
        over(b.tills[i], (tx + 1, 14), lift=1)
    # Nest the carts within their two-tile bay, including the handle.
    over(g(5), (17, 16))
    over(g(6), (19 - fitted(g(6)).width / T, 16), block=False)                       # carts
    over(obj("plant_c"), (26, 12))                                                # the fig
    # dressing that never blocks (the store's walking rules only know the room's walls and the fixtures)
    soft = dict(block=False)
    for i, x in enumerate((5.3, 6.3, 7.3)): b.put(g(27 + i), x, 16, **soft)                    # basket station by the doors
    for i, x in enumerate((19.5, 20.5)): b.put(g(3 + i * 2), x, 16, **soft)                     # more carts
    flowers = topped(obj("counter_long_b"), (g(476), -16, 8), (g(478), 0, 8), (g(480), 15, 8))
    sign = fitted(g(2))
    flowers.alpha_composite(sign, ((flowers.width - sign.width)//2, flowers.height-sign.height-2))
    stood(b, flowers, 17, 14, w=3, block=False, lift=1)
    stood(b, farm("Box_Single"), 12, 3, block=False)
    b.put(farm("Box_Load"), 16, 3, **soft)
    b.put(obj("drawers_b"), 26, 15, lift=8, **soft); b.put(obj("plant_f"), 22, 16, **soft); b.put(single("kitchen", 283), 26, 16, **soft)
    # walking is the old room's exactly: its walls plus the default fixtures' squares (grocery-layout.ts reads it)
    for rec in b.objs: rec["blocks"] = []
    # A public service hall alongside the exit. Checkout queues and the stockroom
    # keep their original coordinates. The manager's office stays on the east side.
    wing(b, (0, 17, 12, 25), (64, 32), (0, 112), (9, 10, 11))
    # The shared corner is also the west tile of the existing four-wide street door.
    b.walk[17, 12] = True
    # Moving shelves must not leave a permanent shadow on the sales floor.
    b.floor_mask = b.walk.copy()
    for x, y in old["blocked"]:
        if y < old["height"] - 1: b.walk[y, x] = False
    laid(b, floor_tile(128, 512), 12, 17, 12, 17)
    plaque(b, "CUSTOMER SERVICE", 4.75, 17*T+2, "#225457")
    b.decal(obj("map"), 6.75, 18)
    reception = lambda n: single("reception", n)
    for x, n in ((1, 60), (7, 59)): stood(b, reception(n), x, 19, w=2)
    for x in (3, 5): stood(b, reception(72), x, 19)
    # The clerk and ticket dispenser use animated sheets in anims.py.
    b.walk[20, 4:6] = False
    b.walk[21, 10] = False
    counter = abreast(reception(30))
    for x, panel in ((2, topped(counter, (obj("phone"), -6, 6), (icon("mail"), 8, 7))),
                     (4, reception(33)),
                     (6, topped(counter, (icon("slips"), -6, 6), (icon("bell"), 7, 6)))):
        stood(b, panel, x, 21, w=2, tag="customer-service")
    stood(b, reception(34), 1, 21, tag="customer-service")
    stood(b, reception(35), 8, 21, tag="customer-service")
    carpet(b, (2, 22.25, 8, 23.625), "#396965", "#23434c", "#f4d387")
    for x in (2, 4, 6): stood(b, reception(318), x, 24, w=2)
    stood(b, g(452), 9, 24, w=2)
    stood(b, obj("plant_c"), 1, 24)
    zones = old["zones"] + [{"tag": "cart", "x": tx * T, "y": 15 * T, "w": T, "h": T} for tx in (19, 20)]     # the cart rack: customers take one on the way in and return it on the way out
    exits = old["exits"]
    city = json.load(open(os.path.join(REPO, "public/stackacres-td/areas/city/area.json")))
    door = next(e for e in city["exits"] if e["to"] == "grocery")                   # out onto the City's front step
    for e in exits: e["spawn"] = {"x": door["x"] + door["w"] // 2, "y": door["y"] + 20}
    spawn = old["spawn"]
    lights = [{"kind": "lamp", "x": x * T, "y": y * T} for x, y in [(6, 6), (17, 6), (6, 12), (17, 12), (24, 9)]]
    lights.extend({"kind": "lamp", "x": x*T, "y": 21*T} for x in (4, 10))
    return b, exits, spawn, lights, zones

def nine_slice(src, w, h, m=6):
    """a bordered rug stretched to w x h pixels by repeating its edges and middle, corners kept whole"""
    out = Image.new("RGBA", (w, h)); sw, sh = src.size
    cw, ch = sw - 2 * m, sh - 2 * m
    def tile(box, dx, dy, dw, dh):
        piece = src.crop(box)
        for y in range(dy, dy + dh, piece.height):
            for x in range(dx, dx + dw, piece.width):
                out.alpha_composite(piece.crop((0, 0, min(piece.width, dx + dw - x), min(piece.height, dy + dh - y))), (x, y))
    tile((m, m, m + cw, m + ch), m, m, w - 2 * m, h - 2 * m)
    tile((m, 0, m + cw, m), m, 0, w - 2 * m, m); tile((m, sh - m, m + cw, sh), m, h - m, w - 2 * m, m)
    tile((0, m, m, m + ch), 0, m, m, h - 2 * m); tile((sw - m, m, sw, m + ch), w - m, m, m, h - 2 * m)
    for (bx, by, ox, oy) in [(0, 0, 0, 0), (sw - m, 0, w - m, 0), (0, sh - m, 0, h - m), (sw - m, sh - m, w - m, h - m)]:
        out.alpha_composite(src.crop((bx, by, bx + m, by + m)), (ox, oy))
    return out

def grocery_decor(out):
    """The decor an owner can buy for the grocery (plans in tiles live in lib/stackacres/grocery-layout.ts): a standing
    piece on the middle of its plan's bottom edge, a rug flat from its top-left corner. Drawn at 2x like the old sheet."""
    g = lambda n: single("grocery", n)
    barrel = ext("3_City_Props_Singles_16x16", "City_Props_16x16_Brown_Barrel_1")
    stand = {
        "topiary": (planter(g(449), "blue"), 1),
        "flowerbox": (planter(g(480), "rose"), 1),
        "fern": (obj("plant_e"), 1),
        "clock": (obj("clock"), 1),
        "bench": (fitted(obj("bench_a"), ("cushion", 2, 2)), 2),
        "barrel": (apple_barrel(barrel), 1),
        "floorlamp": (obj("floorlamp_b"), 1),
    }
    rugs = {"rug-large": ("rug-green", 8, 4), "rug-small": ("rug-green", 4, 3), "rug-gold": ("rug-gold", 4, 2)}
    named, pieces = [], {}
    for kind, (spr, w) in stand.items():
        spr = spr.crop(spr.getbbox()); mw, mh = spr.width, spr.height
        named.append((kind, spr.resize((mw * 2, mh * 2), Image.NEAREST)))
        pieces[kind] = [{"frame": kind, "x": w * T // 2, "y": T - 1, "ax": mw // 2, "ay": mh, "w": mw, "h": mh, "scale": 0.5}]
    for kind, (style, w, h) in rugs.items():
        rug = woven(w * T, h * T, style)
        named.append((kind, rug.resize((w * T * 2, h * T * 2), Image.NEAREST)))
        pieces[kind] = [{"frame": kind, "x": 0, "y": 0, "ax": 0, "ay": 0, "w": w * T, "h": h * T, "scale": 0.5, "flat": True}]
    sw = sum(i.width for _, i in named); sh = max(i.height for _, i in named)
    sheet = Image.new("RGBA", (sw, sh)); frames = {}; x = 0
    for kind, im in named:
        sheet.alpha_composite(im, (x, 0))
        frames[kind] = {"frame": {"x": x, "y": 0, "w": im.width, "h": im.height}, "rotated": False, "trimmed": False,
                        "spriteSourceSize": {"x": 0, "y": 0, "w": im.width, "h": im.height}, "sourceSize": {"w": im.width, "h": im.height}}
        x += im.width
    sheet.save(os.path.join(out, "decor.png"))
    json.dump({"frames": frames, "meta": {"image": "decor.png", "size": {"w": sw, "h": sh}}}, open(os.path.join(out, "decor.json"), "w"), separators=(",", ":"))
    json.dump(pieces, open(os.path.join(out, "decor-pieces.json"), "w"), separators=(",", ":"), sort_keys=True)


# ---- Restaurant. Each kitchen exports its own geometry for restaurant-layout.ts.
KITCHEN_W, KITCHEN_H = 34, 22
KITCHEN_RECT = {"x": 23, "y": 2, "w": 10, "h": 7}                  # where stoves, prep boards and pass counters go
KITCHEN_DOOR = (17, 20)                                            # the square guests come in on
FRIDGE_USE, DESK_USE = (31, 3), (21, 20)                           # where whoever uses them stands
KITCHEN_WINDOWS = (3, 9, 15)                                       # each two squares of back wall
KITCHEN_RACKS = (25, 27)                                           # pan racks over the cooking line, two squares each
KITCHEN_HANGINGS = (6, 12)                                         # lights or bunting either side of the middle window
KITCHEN_SINK, KITCHEN_FRIDGE = 23, 31                              # two squares each, tall enough to cover the wall behind
PASS_GAP = range(26, 30)                                           # the divider's open squares, for two pass counters
EDGE_SPOTS = (23, 25, 29, 31)                                      # the two-wide pieces edging the patio and the tearoom

def stood(b, sprite, tx, ty_foot, w=1, tag=None, block=True, lift=0, z=0):
    """a fixed piece in the middle of its w squares, its bottom on the bottom of row ty_foot"""
    im = sprite.crop(sprite.getbbox())
    rec = b.put(im, (tx * T + (w * T - im.width) // 2) / T, ty_foot, tag=tag, block=False, lift=lift, z=z)
    if block: rec["blocks"] = [(c, ty_foot) for c in range(tx, tx + w)]
    return rec

def hung(b, sprite, tx, w=2):
    """a fixed picture on the back wall, in the middle of its w squares"""
    im = sprite.crop(sprite.getbbox())
    b.canvas.alpha_composite(im, (tx * T + (w * T - im.width) // 2, max(1, 2 * T - im.height - 1)))

def laid(b, patch, x0, y0, x1, y1):
    """a floor zone, in the patch's own lit square so no wall shadow repeats across it"""
    lit = patch.crop((T, T, 2 * T, 2 * T))
    for ty in range(y0, y1 + 1):
        for tx in range(x0, x1 + 1): b.canvas.alpha_composite(lit, (tx * T, ty * T))

def kitchen_shell(name, walls, floors):
    """the walls and floors. The patch's shaded squares go only where a wall casts onto the floor."""
    W, H = KITCHEN_W, KITCHEN_H
    b = Building(name, W, H)
    b.room((0, 0, W - 1, H - 1), floor_tile(*floors["dining"]), wall_kit(*walls))
    b.door([(16, H - 1), (17, H - 1)])
    b.build()
    laid(b, floor_tile(*floors["dining"]), 1, 2, W - 2, H - 2)
    for x0, y0, x1, y1, key in ((KITCHEN_RECT["x"] - 1, 2, W - 2, 8, "kitchen"), (1, 13, 10, H - 2, "lounge"), (23, 13, W - 2, H - 2, "corner")):
        laid(b, floor_tile(*floors[key]), x0, y0, x1, y1)
    shade = floor_tile(*floors["dining"])
    for tx in range(1, KITCHEN_RECT["x"] - 1): b.canvas.alpha_composite(shade.crop((T, 0, 2 * T, T)), (tx * T, 2 * T))
    shade = floor_tile(*floors["kitchen"])
    for tx in range(KITCHEN_RECT["x"] - 1, W - 1): b.canvas.alpha_composite(shade.crop((T, 0, 2 * T, T)), (tx * T, 2 * T))
    return b

def abreast(sprite, n=2):
    """`n` of a counter side by side, a square each"""
    im = sprite.crop(sprite.getbbox())
    out = Image.new("RGBA", (n * T, im.height))
    for i in range(n): out.alpha_composite(im, (i * T + (T - im.width) // 2, 0))
    return out

def drawn_out(sprite, height, end=10):
    """the pack's short run of worktop drawn out to `height` pixels: its two ends as they are and its middle repeated"""
    im = sprite.crop(sprite.getbbox())
    out = Image.new("RGBA", (im.width, height))
    middle = im.crop((0, end, im.width, im.height - end))
    for y in range(end, height - end, middle.height):
        out.paste(middle.crop((0, 0, im.width, min(middle.height, height - end - y))), (0, y))
    out.paste(im.crop((0, 0, im.width, end)), (0, 0))
    out.paste(im.crop((0, im.height - end, im.width, im.height)), (0, height - end))
    return out

def kitchen_fixed(b, k):
    """the restaurant's fixed furniture"""
    for tx in KITCHEN_WINDOWS: hung(b, k["window"], tx)
    for i, tx in enumerate(KITCHEN_RACKS): hung(b, k["rack"][i], tx)
    # the divider: a run of counter down the kitchen's left side and along its front, with a way through at the side and
    # two squares left in the front for the owner's pass counters
    side = drawn_out(k["upright"], 4 * T)
    for i, goods in enumerate(k["side_goods"]):
        im = goods.crop(goods.getbbox())
        side.alpha_composite(im, ((T - im.width) // 2, 18 + i * 19 - im.height))
    stood(b, side, 22, 5, block=False)
    for ty in range(2, 6): b.walk[ty, 22] = False
    for i, run in enumerate((range(22, 26), range(30, 33))):
        for n, tx in enumerate(run):
            end = "left" if n == 0 else "right" if n == len(run) - 1 else "mid"
            stood(b, k["counter"](end, i * 4 + n), tx, 8)
    stood(b, k["fridge"], KITCHEN_FRIDGE, 2, w=2, tag="restaurant-fridge")
    stood(b, topped(abreast(k["worktop"]), (k["sink"], 0, 11)), KITCHEN_SINK, 2, w=2)
    for i, tx in enumerate(EDGE_SPOTS): stood(b, k["edge"][i % 2], tx, 12, w=2)
    stood(b, fitted(single("living", 54), ("slips", 13, 12)), 19, 19, w=3, tag="restaurant-desk")
    for tx in (15, 18): stood(b, k["door_plant"], tx, 20)
    for tx in (1, 32): stood(b, k["corner_plant"], tx, 20)
    entry_runner(b, 17, 11, 21)

def entry_runner(b, axis, top, bottom, style="rug-red"):
    """One removable textile between the jambs, with clear floor at both ends."""
    runner = woven(30, (bottom - top) * T - 10, style)
    rec = centred(b, runner, axis * T, bottom - 1, block=False, lift=5)
    rec["flat"] = True

def kitchen_exits():
    city = json.load(open(os.path.join(REPO, "public/stackacres-td/areas/city/area.json")))
    door = next(e for e in city["exits"] if e["to"] == "restaurant")
    exits = [{"to": "city", "x": 16 * T, "y": (KITCHEN_H - 1) * T, "w": 2 * T, "h": 16, "spawn": {"x": door["x"] + door["w"] // 2, "y": door["y"] + 26}}]
    spawn = {"x": KITCHEN_DOOR[0] * T, "y": KITCHEN_DOOR[1] * T + 6}
    lights = [{"kind": "lamp", "x": x * T, "y": y * T} for x, y in [(5, 5), (13, 5), (5, 16), (17, 13), (28, 4), (28, 16)]]
    return exits, spawn, lights

def kitchen_rules():
    """what the placing rules need that the walking grid can't say"""
    wall = sorted({x for w in KITCHEN_WINDOWS + KITCHEN_RACKS + KITCHEN_HANGINGS + (KITCHEN_SINK, KITCHEN_FRIDGE) for x in (w, w + 1)})
    return {"kitchen": KITCHEN_RECT, "door": {"tx": KITCHEN_DOOR[0], "ty": KITCHEN_DOOR[1]}, "wallTaken": wall,
            "use": [{"tx": x, "ty": y} for x, y in (FRIDGE_USE, DESK_USE)]}

def restaurant():
    """The restaurant on the City plaza has parquet dining, a herringbone lounge, a tiled garden
    corner and a checked kitchen. The rest of the furniture is the
    owner's (restaurant_pieces below)."""
    k = lambda n: single("kitchen", n)
    g = lambda n: single("grocery", n)
    b = kitchen_shell("restaurant", (0, 112), {"dining": (64, 160), "lounge": (128, 160), "corner": (128, 384), "kitchen": (192, 64)})
    # Marquetry dance floor, brass edging and a tiled garden room. The centre
    # motifs are parquet, not objects: all the dining squares remain placeable.
    laid(b, floor_tile(0, 160), 2, 4, 19, 10)
    for box in ((2, 4, 20, 11), (1, 13, 11, 21), (23, 13, 33, 21), (22, 2, 33, 9)):
        inlay(b, box, "#653c42", "#eac278")
    for cx, cy, dark, mid, light in ((6, 17, "#652c3d", "#a45348", "#efbd75"),
                                     (28, 17, "#21545d", "#4d9281", "#ffedb7")):
        pen = ImageDraw.Draw(b.canvas)
        x, y = cx * T, cy * T
        for radius, color in ((47, dark), (45, light), (42, mid), (38, dark), (36, mid)):
            pen.ellipse((x-radius, y-radius, x+radius, y+radius), fill=color)
        if cx == 28:
            # A water lily mosaic in the conservatory.
            for dx, dy in ((0,-19), (14,-14), (19,0), (14,14), (0,19), (-14,14), (-19,0), (-14,-14)):
                pen.ellipse((x+dx-11, y+dy-11, x+dx+11, y+dy+11), fill=light, outline=dark)
            pen.ellipse((x-12, y-12, x+12, y+12), fill="#e99362", outline=dark)
            pen.ellipse((x-8, y-8, x+8, y+8), fill="#ffce70")
            continue
        for dx, dy in ((1, 0), (0, 1), (-1, 0), (0, -1)):
            for a, c, color in ((26, 26, dark), (36, 0, light)):
                points = [(x + dx*u - dy*v, y + dy*u + dx*v) for u,v in ((0,0), (10,-10), (a,c), (10,10))]
                pen.polygon(points, fill=color, outline=dark)
        pen.ellipse((x-6, y-6, x+6, y+6), fill=light, outline=dark)
    for dy in range(0, 32, 4):
        shaft = Image.new("RGBA", (2 * T, 4), (255, 231, 163, 60 - dy * 2))
        for tx in KITCHEN_WINDOWS:
            b.canvas.alpha_composite(shaft, (tx * T + dy // 2, 2 * T + dy))
    tops = [(icon("plant"), 7), (obj("jar_a"), 7), (icon("jar"), 7), (icon("bell"), 7),
            (icon("cup"), 7), (obj("glasses_a"), 7), (icon("flower"), 7)]
    kitchen_fixed(b, {
        "window": obj("swag_red"), "rack": (k(376), k(377)), "upright": k(304),
        "counter": lambda end, i: topped(k(313), (tops[i][0], 0, tops[i][1])),
        "worktop": k(313), "side_goods": (k(382), obj("jar_a"), g(478)),
        "fridge": g(256), "sink": k(142), "edge": (g(423), g(424)), "door_plant": planter(g(449), "jade"), "corner_plant": obj("plant_e")})
    for tx in KITCHEN_HANGINGS: hung(b, g(394), tx)
    for tx in KITCHEN_WINDOWS:
        b.decal(g(478), tx + 0.5, 1.25)
    plaque(b, "SERVICE", 26, 4, "#632e40")
    # Conservatory off the east side, with a glazed wall and an aquarium.
    wing(b, (33, 10, 44, 20), (192, 448), (0, 112), range(14, 18), east=True)
    for tx in (34, 36, 38, 40, 42): b.decal(g(155), tx, 11)
    for tx, n in ((34, 462), (36, 463), (40, 452), (42, 462)): stood(b, g(n), tx, 12, w=2)
    carpet(b, (36, 14.75, 41, 18), "#396658", "#273d48", "#ecd28c")
    b.walk[16, 37:40] = False  # animated three-tile aquarium
    for tx in (34, 43): stood(b, obj("plant_c"), tx, 19)
    for tx in (36, 40):
        stood(b, fitted(obj("bench_b"), ("cushion", 2 if tx == 36 else 16, 2)), tx, 19, w=2)
    for tx in (35, 42): stood(b, g(484), tx, 14, w=2, lift=7)
    exits, spawn, lights = kitchen_exits()
    lights.append({"kind": "lamp", "x": 39*T, "y": 15*T})
    return b, exits, spawn, lights, (), ()

def bakery():
    """A street bakery. Staff work behind the display, guests collect across it, and the left end stays open."""
    k = lambda n: single("kitchen", n)
    g = lambda n: single("grocery", n)
    b = Building("restaurant", 20, 14)
    wood = floor_tile(64, 160)
    b.room((0, 0, 19, 13), wood, wall_kit(256, 448))
    b.door([(9, 13), (10, 13)])
    b.build()
    laid(b, wood, 1, 7, 18, 12)
    laid(b, floor_tile(64, 32), 1, 2, 18, 6)
    laid(b, floor_tile(128, 128), 1, 8, 6, 12)
    laid(b, floor_tile(128, 32), 14, 8, 18, 12)
    inlay(b, (1, 8, 7, 13), "#a24a4c", "#ffe59d")
    inlay(b, (14, 8, 19, 13), "#a24a4c", "#ffe59d")
    for tx in (3, 15): hung(b, obj("swag_brown"), tx)
    entry_runner(b, 10, 7, 13, "bakery")
    # Striped scalloped valance over the bread shelves.
    pen = ImageDraw.Draw(b.canvas)
    for i in range(12):
        x = T + i * 8
        face, hem = ("#ffebb9", "#dfa379") if i % 2 else ("#cb5350", "#9c3d49")
        pen.rectangle((x, 3, x + 7, 11), fill=face)
        pen.rectangle((x, 10, x + 7, 12), fill=hem)
        pen.rectangle((x + 1, 12, x + 6, 13), fill=hem)
        pen.rectangle((x + 1, 11, x + 6, 12), fill=face)
    plaque(b, "BREAD", 4, 5, "#853747")
    hung(b, k(376), 11)
    stood(b, topped(abreast(k(316)), (k(141), 0, 11)), 7, 2, w=2)
    stood(b, g(256), 17, 2, w=2, tag="restaurant-fridge")
    stood(b, g(250), 1, 2, w=2)
    stood(b, g(250), 5, 2, w=2)
    stood(b, topped(g(421), (g(210), -6, 13), (g(211), 7, 13)), 3, 2, w=2)

    # Leave room for the movable register and pass. Cases flank the hand-off ledge.
    for tx, bake in zip((4, 5, 6, 15, 16, 17, 18), ("bread_b", "bread_c", "bread_a", "pie_a", "cake", "pie_b", "cake")):
        # A glass canopy and brass rails, with a separate pastry per tray.
        case = Image.new("RGBA", (16, 23), "#614157")
        pen = ImageDraw.Draw(case)
        pen.rectangle((0, 1, 15, 19), fill="#b4d3d7")
        pen.rectangle((0, 11, 15, 18), fill="#966352")
        pen.line((0, 20, 15, 20), "#ffd382")
        case.alpha_composite(icon("tag"), (4, 16))
        pastry = obj(bake)
        case.alpha_composite(pastry, ((16 - pastry.width) // 2, 15 - pastry.height))
        pen.line((1, 9, 7, 3), "#e7f5ea")
        pen.line((5, 8, 10, 3), "#e7f5ea")
        if tx in (4, 15): pen.line((0, 0, 0, 20), "#643949")
        if tx in (6, 18): pen.line((15, 0, 15, 20), "#643949")
        stood(b, topped(k(316), (case, 0, 9)), tx, 6)
    ledge = topped(abreast(k(316), 5), (icon("bag"), -21, 8), (icon("bell"), 0, 8), (icon("flower"), 21, 8))
    # Cream lettering on a dark cherry enamel sign, in the native 16px tile grid.
    pen = ImageDraw.Draw(ledge)
    y = ledge.height - 12
    pen.rectangle((21, y, 58, y + 10), fill="#59343c", outline="#ecac70")
    for i, glyph in enumerate(((6,5,6,4,4), (7,2,2,2,7), (3,4,4,4,3), (5,5,6,5,5), (), (5,5,5,5,7), (6,5,6,4,4))):
        for row, bits in enumerate(glyph):
            for col in range(3):
                if bits & (4 >> col): pen.point((26 + 4 * i + col, y + 3 + row), "#ffefc6")
    stood(b, ledge, 8, 6, w=5)
    stood(b, fitted(single("living", 54), ("mail", 11, 12)), 15, 11, w=3, tag="restaurant-desk")
    for tx in (1, 18): stood(b, obj("plant_c"), tx, 12)
    for tx in (8, 11): stood(b, planter(g(478), "rose"), tx, 12)
    # The flour room and the gelato salon occupy opposite corners.
    wing(b, (19, 0, 26, 7), (64, 32), (256, 448), (3, 4), east=True)
    for x, n in ((20, 258), (22, 259), (24, 250)): stood(b, g(n), x, 2, w=2)
    for x, n in ((20, 130), (21, 131), (22, 132)): stood(b, g(n), x, 6)
    stood(b, topped(obj("counter_long_a"), (obj("mixer"), -4, 7), (icon("jar"), 9, 7)), 24, 6, w=2)
    # A small gelato salon behind the checked breakfast nook.
    wing(b, (0, 13, 7, 21), (64, 160), (256, 448), (3, 4))
    for tx in (1, 5): b.decal(obj("swag_brown"), tx, 14)
    for tx, n in enumerate((31, 29, 27), 1): stood(b, single("ice", n), tx, 16)
    stood(b, single("ice", 2), 5, 16, w=2)
    carpet(b, (2, 17.75, 6, 20.75), "#d68e81", "#873b52", "#fff1b4")
    stood(b, topped(obj("round_b"), (obj("cake"), -4, 10), (icon("cup"), 6, 11)), 3, 19, w=2)
    for tx, chair in ((2, 283), (5, 287)): stood(b, k(chair), tx, 19)
    for tx in (1, 6): stood(b, obj("plant_h"), tx, 20, lift=3)
    lights = [{"kind": "lamp", "x": x * T, "y": y * T} for x, y in [(4, 4), (13, 4), (4, 10), (10, 8), (16, 10)]]
    lights.extend({"kind": "lamp", "x": x*T, "y": y*T} for x, y in ((4, 18), (23, 4)))
    exits = [{"to": "city", "x": 9 * T, "y": 13 * T, "w": 2 * T, "h": T, "spawn": {"x": 682, "y": 440}}]
    rules = {"ground": "bakery", "kitchen": {"x": 8, "y": 2, "w": 11, "h": 5},
             "door": {"tx": 10, "ty": 12}, "wallTaken": [1, 2, 3, 4, 5, 6, 7, 8, 11, 12, *range(14, 19)],
             "use": [{"tx": 17, "ty": 3}, {"tx": 17, "ty": 12}],
             "pickup": [{"tx": x, "ty": 6} for x in (8, 12)]}
    export(b, exits, {"x": 10 * T, "y": 12 * T + 6}, lights, variant="bakery", extra=rules)

def restaurant_pieces(out):
    """Every piece of furniture the restaurant's or the bakery's owner can place, and the plates that land on the tables. A piece
    stands in the middle of its squares on the bottom edge of the last row, a rug is centred over its squares, a picture hangs on
    the back wall."""
    k = lambda n: single("kitchen", n)
    g = lambda n: single("grocery", n)
    board = topped(g(330), (k(207), -5, 11), (k(209), 8, 11))
    pen = ImageDraw.Draw(board)
    for x, y in ((7, 5), (10, 7), (13, 4)):
        pen.line((x, y, x+2, y-1), "#568248", 2)
        pen.point((x+1, y-1), "#a3c05e")
    tank = Image.new("RGBA", (g(382).width + g(381).width, g(382).height))          # the pack's tank and its right end
    tank.alpha_composite(g(382), (0, 0)); tank.alpha_composite(g(381), (g(382).width, 0))
    sheet_obj = lambda box: img(f"{MINT}/Theme_Sorter/14_Basement_16x16.png").crop(box)
    pastry = topped(k(322), (k(407), 0, 9))
    stand = {"stove": (stove(k(153)), 1), "stove-on": (stove(k(154)), 1), "prep-board": (board, 2), "pass-counter": (abreast(k(313)), 2), "pass-counter-bakery": (abreast(k(316)), 2),
             "table-wood": (k(311), 2), "table-check": (k(336), 2), "table-linen": (k(338), 2), "table-rose": (k(337), 2), "table-wine": (k(339), 2),
             "chair-oak-r": (k(283), 1), "chair-oak-l": (k(287), 1), "chair-dark-r": (k(281), 1), "chair-dark-l": (k(285), 1),
             "booth-tan-r": (sheet_obj((209, 70, 231, 112)), 1),
             "booth-lilac-r": (sheet_obj((81, 134, 103, 176)), 1),
             "palm": (obj("plant_h"), 1), "ivy": (obj("plant_c"), 1), "flowers": (g(484), 2),
             "lamp": (single("living", 87), 1), "hearth": (single("living", 107), 2),
             "topiary": (planter(g(449), "jade"), 1), "topiary-trio": (g(452), 2), "cactus": (g(460), 1),
             "box-red": (g(423), 2), "box-violet": (g(424), 2), "box-herbs": (g(425), 2),
             "fish-tank": (tank, 3), "pastry-case": (pastry, 2), "bread-rack": (g(250), 2),
             "bread-stand": (topped(g(421), (g(210), -6, 13), (g(213), 7, 13)), 2)}
    stand["host-stand"] = (topped(single("conference", 45), (icon("ledger"), 0, 6)), 1)
    stand["host-stand-bakery"] = (topped(k(316), (icon("register"), 0, 7)), 1)
    for name in ("table-wood", "table-check", "table-linen", "table-rose", "table-wine"):
        stand[name] = (place_settings(stand[name][0], name), 2)
    for wood in ("oak", "dark"):
        for face in ("l", "r"):
            name = f"chair-{wood}-{face}"
            stand[name] = (seat_pad(stand[name][0], face, wood == "dark"), 1)
    # A movable booth sits on a single chair square. Shorten the repeated
    # upholstery, retaining the original back, piping and feet at native scale.
    for fabric in ("tan", "lilac"):
        full = stand[f"booth-{fabric}-r"][0]
        seat = Image.new("RGBA", (16, 29))
        for src, dst, width in ((0, 0, 10), (16, 10, 6)):
            seat.paste(full.crop((src, 0, src+width, 16)), (dst, 0))
            seat.paste(full.crop((src, 29, src+width, 42)), (dst, 16))
        seat = fitted(seat, ("cushion", 2, 13))
        stand[f"booth-{fabric}-r"] = (seat, 1)
        stand[f"booth-{fabric}-l"] = (seat.transpose(Image.FLIP_LEFT_RIGHT), 1)
    stand["piano"] = (fitted(single("music", 3), ("ledger", 9, 7)), 2)
    stand["bread-stand"] = (fitted(stand["bread-stand"][0], ("tag", 11, 11)), 2)
    stand["bottle-shelf"] = (fitted(obj("bottles_a"), ("jar", 3, 1), ("jar", 12, 1), ("plant", 21, 0)), 2)
    wall = {"painting": (obj("painting_d"), 1), "botanical": (k(271), 1), "wall-lights": (single("living", 12), 2),
            "bunting": (g(469), 2), "lanterns": (g(394), 2), "seascape": (obj("fish_painting_a"), 2)}
    chalk = fitted(obj("chalkboard"))
    pen = ImageDraw.Draw(chalk)
    for y, length in ((6, 10), (10, 14), (14, 12)):
        pen.line((4, y, 4 + length, y), "#c6bbc0")
        pen.line((21, y, 23, y), "#f6cc80")
    wall["chalk-menu"] = (chalk, 2)
    rugs = {"rug-red": (4, 3), "rug-gold": (4, 3), "rug-green": (3, 2), "rug-beige": (3, 2)}
    plates = {"salad": 386, "coleslaw": 383, "stew": 398, "bread": 382, "pot_pie": 387, "meat_pie": 390, "venison_stew": 400, "fish_fry": 384, "fish_chowder": 399, "catfish_stew": 389, "empty": 381}
    named, pieces = [], {}
    def add(kind, spr, piece):
        spr = spr.crop(spr.getbbox()) if spr.getbbox() else spr
        named.append((kind, spr.resize((spr.width * 2, spr.height * 2), Image.NEAREST)))
        pieces[kind] = [{"frame": kind, "w": spr.width, "h": spr.height, "scale": 0.5, **piece(spr)}]
    for kind, (spr, w) in stand.items(): add(kind, spr, lambda s: {"x": w * T // 2, "y": T - 1, "ax": s.width // 2, "ay": s.height})
    for kind, (spr, w) in wall.items(): add(kind, spr, lambda s: {"x": w * T // 2, "y": T - 1, "ax": s.width // 2, "ay": s.height + max(0, min(4, 2 * T - 1 - s.height))})
    for kind, (w, h) in rugs.items(): add(kind, woven(w*T-4, h*T-2, kind), lambda s: {"x": (w * T - s.width) // 2, "y": (h * T - s.height) // 2, "ax": 0, "ay": 0, "flat": True})
    for dish, n in plates.items(): add(f"plate-{dish}", topped(k(381), (obj("bread_b"), 0, 7)) if dish == "bread" else k(n), lambda s: {"x": T // 2, "y": T - 1, "ax": s.width // 2, "ay": s.height})
    WIDE, x, y, row, spots = 512, 0, 0, 0, {}
    for kind, im in sorted(named, key=lambda n: -n[1].height):
        if x + im.width + 2 > WIDE: x, y, row = 0, y + row + 2, 0
        spots[kind] = (x, y); x += im.width + 2; row = max(row, im.height)
    sheet = Image.new("RGBA", (WIDE, y + row)); frames = {}
    for kind, im in named:
        x, y = spots[kind]; sheet.alpha_composite(im, (x, y))
        frames[kind] = {"frame": {"x": x, "y": y, "w": im.width, "h": im.height}, "rotated": False, "trimmed": False,
                        "spriteSourceSize": {"x": 0, "y": 0, "w": im.width, "h": im.height}, "sourceSize": {"w": im.width, "h": im.height}}
    sheet.save(os.path.join(out, "pieces.png"), optimize=True)
    json.dump({"frames": frames, "meta": {"image": "pieces.png", "size": {"w": sheet.width, "h": sheet.height}}}, open(os.path.join(out, "pieces.json"), "w"), separators=(",", ":"))
    json.dump(pieces, open(os.path.join(out, "piece-plans.json"), "w"), separators=(",", ":"), sort_keys=True)


# The Gym's hanging punching bags: which of the pack's swinging sheets, and where its 32x32 frame sits on the floor plan.
# Same list as anims.py's gym().
GYM_BAGS = [("left", (208, 16)), ("left_2", (240, 16)), ("left_3", (272, 16)), ("right_3", (16, 144))]
# The two treadmills in the lower room, as the columns they cover on the plan. The pack's animated treadmill stands in for
# each (anims.py's gym() draws it), so the baked ones come out.
GYM_TREADMILLS = [(53, 75), (85, 107)]


def gym():
    """The City gym: the pack's own Gym design (6_Home_Designs/Gym_Designs), its floor and walls and equipment drawn as the pack
    draws them, with the walking rules read off the design: its walls, the notch, and the pieces that stand on the floor.
    The door is the passage at the bottom. The back alcove on the right is the rest corner (zone "gym-rest")."""
    D = f"{BASE}/mint/6_Home_Designs/Gym_Designs/16x16"
    b = Building("gym", 19, 15)
    furniture = img(f"{D}/Gym_layer_2.png")
    # The hanging bags are drawn by anims.py instead (they swing while someone trains), so they come out of the baked
    # picture: each bag's resting pose, a pixel wider, is cleared. Same list as anims.py's gym().
    mask = np.zeros((furniture.height, furniture.width), bool)
    for sheet, (x, y) in GYM_BAGS:
        rest = np.asarray(img(f"{BASE}/mint/3_Animated_objects/16x16/spritesheets/animated_punching_bag_{sheet}.png").crop((0, 0, 32, 32)))[..., 3] > 0
        ys0, xs0 = np.nonzero(rest)
        for dy in (-1, 0, 1):
            for dx in (-1, 0, 1):
                ys, xs = ys0 + y + dy, xs0 + x + dx
                keep = (ys >= 0) & (ys < mask.shape[0]) & (xs >= 0) & (xs < mask.shape[1])
                mask[ys[keep], xs[keep]] = True
    # The right-hand plate stack stood across the only way into the left room, so it comes out and the room can be walked into.
    mask[96:128, 144:176] = True
    for x0, x1 in GYM_TREADMILLS:
        mask[140:192, x0 - 1:x1 + 1] = True
    pixels = np.array(furniture)
    pixels[mask] = 0
    b.canvas.alpha_composite(img(f"{D}/Gym_layer_1.png")); b.canvas.alpha_composite(Image.fromarray(pixels))
    plaque(b, "CARDIO", 5, 135, "#284a65", "#88ddd4")
    plaque(b, "POWER", 15.5, 2, "#863945")
    pen = ImageDraw.Draw(b.canvas)
    for inset, color in ((0, "#f8deab"), (2, "#af4850")):
        pen.rectangle((50+inset, 51+inset, 125-inset, 92-inset), outline=color)
    for x in (61, 113):
        pen.line((x, 60, x, 82), "#f4cb91", 2)
    for y in (67, 75): pen.line((81, y, 94, y), "#f4cb91", 2)
    # Warm-up lane from the door and a blue towel mat in the rest alcove.
    for x in (182, 212):
        pen.line((x, 161, x, 236), "#397679", 3)
        for y in range(165, 235, 8): pen.line((x-1, y, x+1, y), "#ffdea0")
    b.decal(obj("mat_blue"), 15.25, 11.9375)
    b.walk[1:13, 1:18] = True
    b.walk[13:15, 11:14] = True
    shut = [(0, 0, 18, 1), (0, 0, 0, 13), (18, 0, 18, 13), (10, 0, 10, 4), (11, 0, 12, 3),              # the back wall, sides, the notch
            (0, 8, 10, 9), (14, 9, 14, 11), (14, 9, 18, 10),                                              # the divider wall and the right alcove's
            (0, 13, 10, 14), (14, 13, 18, 14),                                                            # the front wall, either side of the door
            (1, 2, 2, 2), (1, 3, 2, 4), (6, 2, 7, 2), (8, 2, 9, 4), (11, 4, 11, 5), (10, 5, 10, 5),         # racks and the big ball
            (1, 5, 1, 5), (6, 6, 7, 7),                                                                   # the red ball, the left plate stack and the bag
            (13, 2, 13, 2), (15, 2, 15, 2), (17, 2, 17, 2), (14, 3, 14, 5), (16, 3, 16, 5),               # hanging and standing bags
            (12, 4, 12, 5), (15, 8, 16, 8),                                                               # the weight tree, the half ball
            (2, 10, 2, 10), (3, 10, 4, 11), (5, 10, 6, 11), (7, 10, 8, 10), (9, 10, 10, 10),              # the lower room's bag, treadmills and bikes
            (15, 10, 16, 11), (17, 10, 17, 11)]                                                           # the benches in the alcove
    for x0, y0, x1, y1 in shut: b.walk[y0:y1 + 1, x0:x1 + 1] = False
    # Locker room below the bikes. Its passage leaves every exercise zone intact.
    wing(b, (0, 13, 10, 20), (192, 448), (128, 224), (7, 8))
    plaque(b, "LOCKERS", 4, 13*T+5, "#284a65", "#88ddd4")
    for x, style in ((1, "a"), (3, "c"), (5, "a")):
        locker = fitted(obj("lockers_" + style))
        pen = ImageDraw.Draw(locker)
        for i in (4, 15):
            for y in (5, 7, 9): pen.line((i, y, i+3, y), "#56495c")
            pen.point((i, 18), "#ffcf78")
        stood(b, locker, x, 15, w=2)
    for x in (2, 5):
        kit = (icon("towels"), -7, 9) if x == 2 else (icon("bottle"), 9, 8)
        stood(b, topped(obj("bench_a"), kit), x, 18, w=2)
    stood(b, obj("plant_c"), 9, 19)
    stood(b, obj("mirror_stand"), 9, 16, lift=2)
    b.decal(obj("mat_blue"), 7.25, 15.125)
    city = json.load(open(os.path.join(REPO, "public/stackacres-td/areas/city/area.json")))
    door = next(e for e in city["exits"] if e["to"] == "gym")
    exits = [{"to": "city", "x": 11 * T, "y": 14 * T, "w": 3 * T, "h": T, "spawn": {"x": door["x"] + door["w"] // 2, "y": door["y"] + 30}}]
    spawn = {"x": 12 * T + 8, "y": 12 * T + 8}
    lights = [{"kind": "lamp", "x": x * T, "y": y * T} for x, y in [(4, 4), (14, 6), (4, 12), (16, 12), (12, 11), (5, 17)]]
    # The stations (lib/stackacres/fitness.ts): each rectangle is the equipment and the floor in front of it. The weights are
    # the bench press in the alcove, just its bench row so the rest corner keeps the floor in front.
    zones = [{"tag": tag, "x": x * T, "y": y * T, "w": w * T, "h": h * T}
             for tag, x, y, w, h in [("gym-bag", 13, 2, 5, 5), ("gym-treadmill", 3, 11, 4, 2), ("gym-weights", 15, 11, 3, 1)]]
    zones.append({"tag": "gym-rest", "x": 15 * T, "y": 12 * T, "w": 3 * T, "h": T})
    return b, exits, spawn, lights, zones

def postoffice():
    """The postman takes Town Board orders at a central hatch between mailboxes and a writing desk."""
    PO = f"{ME}/22_Post_Office_Singles_16x16"
    def po(n): return img(f"{PO}/22_Post_Office_16x16_{n}.png")
    b = Building("postoffice", 20, 12)
    b.room((0, 0, 19, 11), floor_tile(128, 512), wall_kit(128, 224))
    b.door([(9, 11), (10, 11)])
    b.build()
    # Parcel lockers on the west, a sorting room behind the hatch, writing nook to the east.
    laid(b, floor_tile(0, 160), 6, 2, 13, 6)
    laid(b, floor_tile(192, 448), 1, 2, 4, 10)
    laid(b, floor_tile(64, 32), 15, 2, 18, 10)
    for x in (5, 14):
        partition = drawn_out(single("kitchen", 304), 5 * T)
        lamp = obj("tablelamp_b")
        partition.alpha_composite(lamp, ((partition.width-lamp.width)//2, 32))
        stood(b, partition, x, 6, block=False)
        b.walk[2:7, x] = False
    for x in (1, 3):
        cabinet = fitted(obj("lockers_c"), ("tag", 2, 7), ("tag", 12, 7))
        stood(b, cabinet, x, 3, w=2)
    for x, color in enumerate(("Red", "Blue", "Black"), 1):
        stood(b, po(color + "_Mailbox_1_Front"), x, 6)
    plaque(b, "MAIL", 3, 6, "#374e75")
    for x, name in ((6, "corkboard"), (9, "win_panes"), (12, "map"), (16, "swag_blue")):
        hung(b, obj(name), x)
    plaque(b, "POST", 10, 5, "#98374a")
    # A three-tile parcel bay on either side of the postman's central aisle.
    for x, w, name in ((6, 2, "Multiple_Packages_1"), (8, 1, "Single_Package_2"),
                       (11, 1, "Single_Package_4"), (12, 2, "Multiple_Packages_2")):
        stood(b, po(name), x, 3, w=w)
    for x, item in ((6, po("Single_Package_4")), (8, icon("mail")), (10, icon("stamp")), (12, obj("phone"))):
        stood(b, topped(obj("counter_long_a"), (item, 0, 7)), x, 6, w=2, tag="postoffice-counter")
    stood(b, topped(obj("counter_long_b"), (icon("ledger"), -11, 8), (icon("stamp"), 2, 7), (obj("tablelamp_a"), 14, 6)), 15, 4, w=3)
    stood(b, obj("chair_a"), 16, 5)
    stood(b, obj("plant_e"), 18, 4)
    carpet(b, (8.25, 7.25, 11.75, 10.75), "#485c8e", "#363957", "#e5bb6c")
    setback(b, 5, 14, 8)
    stood(b, obj("bench_b"), 6, 10, w=2)
    stood(b, fitted(obj("bench_b"), ("mail", 16, 3)), 12, 10, w=2)
    stood(b, obj("plant_c"), 18, 7)
    # the postman stands behind the middle of the counter: a sprite and a label, nothing written for him
    npcs = [{"name": "postman", "x": 10 * T, "y": 4 * T + 10}]
    city = json.load(open(os.path.join(REPO, "public/stackacres-td/areas/city/area.json")))
    door = next(e for e in city["exits"] if e["to"] == "postoffice")
    exits = [{"to": "city", "x": 9 * T, "y": 11 * T + 8, "w": 2 * T, "h": 8, "spawn": {"x": door["x"] + door["w"] // 2, "y": door["y"] + 24}}]
    spawn = {"x": 10 * T, "y": 10 * T + 4}
    lights = [{"kind": "lamp", "x": x * T, "y": 3 * T} for x in (5, 10, 15)] + [{"kind": "lamp", "x": 10 * T, "y": 9 * T}]
    return b, exits, spawn, lights, (), npcs

def elevator():
    """The City's grain elevator, beside the windmill: grain bins and sacks along the back wall, a long counter with the scale and
    the ledger where the load is weighed and bought, sacks and crates waiting on the farmers' side. The counter is the buyer's."""
    b = Building("elevator", 20, 13)
    b.room((0, 0, 19, 12), floor_tile(64, 192), wall_kit(0, 448))
    b.door([(9, 12), (10, 12)])
    b.build()
    # Loading rails and weighbridge lead up to the sample bench. Keep the mill
    # cat, the lantern and the animated cup clear at their existing anchors.
    laid(b, floor_tile(192, 352), 1, 2, 18, 6)
    laid(b, floor_tile(192, 384), 7, 7, 12, 11)
    pen = ImageDraw.Draw(b.canvas)
    for x in (7 * T, 13 * T - 6):
        pen.rectangle((x, 112, x + 5, 191), fill="#838392", outline="#443b49")
        for y in range(114, 190, 8): pen.line((x + 1, y, x + 4, y + 3), "#f8bd56", 2)
    for x in (1, 17): hung(b, obj("win_small"), x)
    hung(b, obj("tool_a"), 7, 1)
    for i, label in enumerate(("WHEAT", "CORN", "FEED")):
        x = 4 + i * 4
        plaque(b, label, x + 1.5, 6, "#66453c")
        for j in range(3):
            stood(b, single("grocery", 130 + 3 * i + j), x + j, 3)
            stood(b, farm("Grain_" + str(2 + i)), x + j, 2)
    for x in (1, 16):
        for y in (3, 6): b.put(farm("Sack_Jute_Load_1"), x, y)
    for x in (3, 14): b.put(farm("Raw_Bale_Small"), x, 6)
    for x, goods in ((5, [(icon("ledger"), 10, 7)]), (8, [(farm("Scale_Market_Stand"), -6, 7), (icon("scoop"), 11, 7)]),
                     (11, [(farm("Register_Market_Stand"), -11, 7)])):
        stood(b, topped(obj("counter_long_b"), *goods), x, 6, w=3, tag="elevator-counter")
    setback(b, 0, 13, 8)
    for x, y in ((1, 9), (3, 9), (1, 11)): b.put(farm("Box_Load"), x, y)
    # Lower receiving dock to the west of the rails.
    wing(b, (0, 12, 7, 18), (192, 352), (0, 448), (3, 4, 5))
    for x in (1, 5): b.decal(obj("win_small"), x, 13)
    for x in (1, 5): b.put(farm("Bucket_Load"), x, 15)
    b.decal(farm("Hay_Dry_Bits_1"), 3, 15)
    for x in (1, 3, 5):
        cargo = farm("Box_Load")
        if x != 3: cargo = fitted(cargo, ("tag", 6, 8))
        b.put(cargo, x, 17)
    b.decal(obj("tool_a"), 2.5, 13)
    b.decal(obj("tool_b"), 4.5, 13)
    city = json.load(open(os.path.join(REPO, "public/stackacres-td/areas/city/area.json")))
    door = next(e for e in city["exits"] if e["to"] == "elevator")
    exits = [{"to": "city", "x": 9 * T, "y": 12 * T + 8, "w": 2 * T, "h": 8, "spawn": {"x": door["x"] + door["w"] // 2, "y": door["y"] + 24}}]
    spawn = {"x": 10 * T, "y": 11 * T}
    lights = [{"kind": "lamp", "x": x * T, "y": 4 * T} for x in (5, 10, 15)] + [{"kind": "lamp", "x": 10 * T, "y": 9 * T}]
    return b, exits, spawn, lights, (), ()

def generalstore():
    """The City general store: the kitchen's shop. Shelves of jars, spices, pans and bread along the back wall, a cold case, baskets of
    eggs, milk cans and cheese on the floor, and a counter with the scale and till. The farm sells its eggs, milk and garden goods here;
    a cook buys what a kitchen needs. The counter is the shop's."""
    b = Building("generalstore", 20, 13)
    b.room((0, 0, 19, 12), floor_tile(0, 160), wall_kit(0, 112))
    b.door([(9, 12), (10, 12)])
    b.build()
    laid(b, floor_tile(64, 32), 11, 2, 18, 6)
    laid(b, floor_tile(128, 32), 1, 2, 6, 11)
    inlay(b, (1, 2, 7, 12), "#834450", "#fbde9a")
    g = lambda n: single("grocery", n)
    for x in (1, 3): stood(b, g(57 if x == 1 else 63), x, 3, w=2)
    for x in range(5, 11): stood(b, g(98 + (x % 6)).crop((0, 15, 16, 48)), x, 3)
    hung(b, obj("rack_pans"), 11)
    hung(b, obj("rack_utensils"), 14)
    hung(b, obj("swag_brown"), 16)
    for x in (11, 13, 15, 17): stood(b, g(357 + (x // 2) % 2), x, 3, w=2)
    plaque(b, "PROVISIONS", 4, 4, "#30594b")
    # L-shaped till and two independent tasting stands.
    # One continuous return from the cold case to the register. Keep both tap targets.
    side = drawn_out(single("kitchen", 304), 2*T)
    for i in range(2):
        stood(b, side.crop((0, i*T, T, (i+1)*T)), 11, 4+i, tag="generalstore-counter")
    for x, item in ((11, farm("Scale_Market_Stand")), (14, farm("Register_Market_Stand"))):
        # The animated coffee cup occupies the right end of the scale counter.
        extra = (icon("jar"), -17, 7) if x == 11 else (icon("bag"), 12, 7)
        stood(b, topped(obj("counter_long_b"), (item, -4, 7), extra), x, 6, w=3, tag="generalstore-counter")
    stood(b, g(452), 17, 6, w=2)
    for y, color, goods in ((7, "Yellow", ("fruit_a", "fruit_b", "fruit_c")), (11, "Green", ("bread_a", "bread_b", "bread_c"))):
        stall = farm("Market_Stand_" + color + "_Small")
        if color == "Green":
            # Only the yellow file includes the counter beneath the canopy.
            stall = topped(farm("Market_Stand_Yellow_Small"), (stall, 0, 32))
        stocked = topped(stall, *((obj(n), dx, 47) for n, dx in zip(goods, (-14, 0, 14))))
        stood(b, fitted(stocked, ("tag", 20, 52)), 2, y, w=3)
        stood(b, g(433 if y == 7 else 431), 5, y)
    for x, name in ((14, "Egg_Stack_Box"), (15, "Milk_Can_1"), (16, "Milk_Can_2")):
        stood(b, farm(name), x, 10)
    stood(b, g(462), 17, 10, w=2)
    laid(b, floor_tile(64, 32), 14, 9, 18, 10)
    b.decal(obj("mat_green"), 9.25, 11)
    # Potting shed reached from the lower sales aisle.
    wing(b, (19, 5, 27, 12), (64, 192), (0, 112), (8, 9, 10), east=True)
    for tx in (20, 22, 24): b.decal(g(155), tx, 6)
    for tx, n in ((20, 450), (22, 463), (24, 452)): stood(b, g(n), tx, 7, w=2)
    stood(b, g(435), 26, 8)
    for x, n in enumerate((431, 433, 432), 22): stood(b, g(n), x, 10)
    for x, n in ((25, 484), (20, 483)): stood(b, g(n), x, 11, w=2)
    b.decal(obj("tool_b"), 26.25, 6)

    city = json.load(open(os.path.join(REPO, "public/stackacres-td/areas/city/area.json")))
    door = next(e for e in city["exits"] if e["to"] == "generalstore")
    exits = [{"to": "city", "x": 9 * T, "y": 12 * T + 8, "w": 2 * T, "h": 8, "spawn": {"x": door["x"] + door["w"] // 2, "y": door["y"] + 28}}]
    spawn = {"x": 10 * T, "y": 11 * T}
    lights = [{"kind": "lamp", "x": x * T, "y": 4 * T} for x in (5, 10, 15)] + [{"kind": "lamp", "x": 10 * T, "y": 9 * T}]
    lights.append({"kind": "lamp", "x": 23*T, "y": 9*T})
    return b, exits, spawn, lights, (), ()

def salebarn():
    """The City sale barn, in the feed barn: stalls along the back wall where the feeder pigs and calves wait on straw, hay and sacks by
    the door, and the dealer's counter on the right with the scale and the ledger. The counter is the sale barn's."""
    b = Building("salebarn", 26, 13)
    b.room((0, 0, 25, 12), floor_tile(64, 192), wall_kit(0, 448))
    b.door([(12, 12), (13, 12)])
    b.build()
    for (tx, ty) in [(x, y) for x in range(1, 13) for y in range(2, 8)]:
        b.canvas.alpha_composite(floor_tile(0, 224).crop(((tx % 2) * T, (ty % 2) * T, (tx % 2) * T + T, (ty % 2) * T + T)), (tx * T, ty * T))
    wall = dict(block=False, wall=True)
    laid(b, floor_tile(0, 160), 16, 2, 24, 6)
    laid(b, floor_tile(192, 416), 16, 8, 24, 11)
    inlay(b, (16, 8, 25, 12), "#573541", "#eec27a")
    for x in (4, 8): fence_v(b, x, 2, 6)
    fence(b, 1, 12, 7, gaps={2, 3, 6, 7, 10, 11}); fence_v(b, 12, 2, 6)
    for x0, sign in ((1, "Pig_Sign"), (5, "Cow_Sign"), (9, "Pig_Sign")):
        b.put(farm("Hay_Manger_Small_Full_1"), x0, 2); b.put(farm("Drinking_Trough_Small_Full"), x0 + 2, 2)
        b.decal(farm("Hay_Fresh_Pile_Small"), x0 + 0.3, 5)
        b.decal(farm("Hay_Dry_Bits_1"), x0 + 1.5, 6)
        b.put(farm(sign), x0 + 1, 1, **wall)
        # The animated animals from anims.py stand in these pens.
        b.walk[4:6, x0:x0+3] = False
    # Short pen aisle returns at the open gate to the longer auction hall.
    setback(b, 7, 25, 9)
    b.put(farm("Sack_Jute_Load_1"), 8, 11)
    b.put(farm("Hay_Dry_Pile_Rake_Red"), 10, 11)
    b.put(farm("Bucket_1_Single"), 14, 9)
    for i, n in enumerate(("tool_a", "tool_b", "tool_c", "tool_d")): b.put(obj(n), 13 + i * 0.7, 1, **wall)
    for x in (16, 22): hung(b, obj("win_small"), x)
    for x in (16, 23): stood(b, farm("Raw_Bale_Big"), x, 3, w=2)
    stood(b, topped(obj("table_long_b"), (icon("ledger"), -10, 8), (icon("gavel"), 3, 7), (obj("tablelamp_b"), 16, 7)), 19, 3, w=3)
    plaque(b, "AUCTION", 20, 7, "#763d35")
    stood(b, topped(obj("counter_long_b"), (farm("Scale_Market_Stand"), -8, 7)), 17, 6, w=3, tag="salebarn-counter")
    stood(b, topped(obj("counter_long_b"), (farm("Register_Market_Stand"), -8, 6), (icon("slips"), 10, 7)), 20, 6, w=3, tag="salebarn-counter")
    for x in (17, 22):
        for y in (9, 11):
            seat = obj("bench_b")
            if (x, y) in ((17, 9), (22, 11)): seat = fitted(seat, ("paddle", 5 if x == 17 else 18, 2))
            stood(b, seat, x, y, w=2, lift=6)
    b.put(farm("Sign_2_Market_Stand"), 15, 8)
    b.decal(obj("mat_green"), 12.25, 11)
    city = json.load(open(os.path.join(REPO, "public/stackacres-td/areas/city/area.json")))
    door = next(e for e in city["exits"] if e["to"] == "salebarn")
    exits = [{"to": "city", "x": 12 * T, "y": 12 * T + 8, "w": 2 * T, "h": 8, "spawn": {"x": door["x"] + door["w"] // 2, "y": door["y"] + 30}}]
    spawn = {"x": 13 * T, "y": 11 * T + 6}
    lights = [{"kind": "lamp", "x": 20 * T, "y": 4 * T}, {"kind": "lamp", "x": 6 * T, "y": 4 * T}, {"kind": "lamp", "x": 13 * T, "y": 8 * T},
              {"kind": "lantern", "x": 6 * T, "y": T}, {"kind": "lantern", "x": 20 * T, "y": T}]
    return b, exits, spawn, lights, (), ()

ROOMS = {"farmhouse": farmhouse, "barn": barn, "workshop": workshop, "lounge": lounge, "grocery": grocery, "gym": gym, "postoffice": postoffice, "elevator": elevator, "generalstore": generalstore, "salebarn": salebarn, "restaurant": restaurant}
for name, make in ROOMS.items():
    if ONLY and name not in ONLY: continue
    made = make()
    if name == "restaurant":
        export(*made, extra=kitchen_rules())
        bakery()
        restaurant_pieces(os.path.join(OUTROOT, "restaurant"))
        continue
    export(*made)
    if name == "grocery": grocery_decor(os.path.join(OUTROOT, "grocery"))
    if name == "farmhouse": house_pieces(os.path.join(OUTROOT, "farmhouse"))
