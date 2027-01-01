"""Small fittings drawn at native scale and attached to their parent sprite before packing."""
from PIL import Image, ImageDraw

# One character per source pixel. All pieces share the furniture's dark violet outline.
INK = "#44394f"
PALETTE = {
    "#": INK, "w": "#fff5dc", "p": "#dfbd93", "b": "#a06754", "d": "#693f48",
    "r": "#c94850", "s": "#ff8c75", "y": "#f6be60", "o": "#c58142",
    "g": "#418060", "l": "#a2c856", "a": "#97dece", "t": "#437785",
    "m": "#626488", "v": "#aba8c7", "i": "#e1e7fa", "~": "#33263965",
}
ICONS = {
    "ledger": (
        ".#####.#####.", "#wwwpp#wwwwp#", "#wbbwwpwbbwp#", "#wwwwwpwwwwp#",
        "#wbbbwprwwwp#", "#ppppp#rpppp#", ".#####.r####~"),
    "slips": (
        "..######.", ".#wwwwwp#", ".#wbbwwp#", "#pwwwwwp#", "#pwbbrwp#", "#ppppppp#", ".#######~"),
    "stamp": (
        "..###..", ".#srr#.", ".#rrd#.", "..#d#..", ".#yyy#.", "#ddddd#", ".#####~"),
    "mail": (
        ".#########.", "#pwwwwwwwp#", "#wppwwwppw#", "#wwwprpwww#", "#wwprrrpww#", "#ppppppppp#", ".#########~"),
    "flower": (
        "...rs...", "..swyrr.", ".l.rrs..", "..g.g.ll", "...ggg..", "..#ww#..", ".#watm#.", ".#aatt#.", "..####~."),
    "cup": (
        ".#####..", "#wbbbw#.", "#wwwww##", "#iwiwp.#", ".#ppp##.", "#viiiiv#", ".#####~."),
    "bell": (
        "...##...", "...yy...", "..#oo#..", ".#wyyb#.", ".#yyyo#.", "#dddddd#", ".######~"),
    "bottle": (
        ".###.", ".#t#.", ".#i#.", "#wat#", "#wat#", "#iii#", "#ata#", "#att#", ".###~"),
    "towels": (
        ".#########.", "#wwwiiiaat#", "#iivvvvttm#", ".#########.", "#aaaattiii#", "#ttttmmvvv#", ".#########~"),
    "chips": (
        "....###..", "...#wyb#.", ".###bob#.", "#wsr#yy#.", "#rwr#bo#.", "#wsr####.", ".###~~~~."),
    "cards": (
        "...#####", "####www#", "#ww#wrw#", "#wm#www#", "#ww#wrw#", "#wm#####", "####~~~."),
    "paddle": (
        ".#####.", "#wwwww#", "#wrrrw#", "#wwwww#", ".#####.", "...o...", "...b...", "...d..."),
    "gavel": (
        ".d....d...", "#ybbbbob..", "#ybbbbob..", ".d..od....", ".....od...", "......od..", ".bbbbb.od.", ".#####..d."),
    "register": (
        "......####..", ".....#aag#..", "......##....", ".######m#...", "#vaaaatm#...", "#mggggtm#...", "##########..",
        "#wiwiwivvm#.", "#ivivivvym#.", "#mmmmmmmmmm#", "#vvv###vvvm#", ".##########~"),
    "scoop": (
        "....####...", "...#wiiv#..", "...#yyyo#..", "..#vboo#...", ".#b####....", "ob........."),
    "jar": (
        "..####..", ".#yyyy#.", "..#bb#..", ".#iaaa#.", "#wrssrd#", "#wppppb#", "#wprypb#", "#srrrrd#", ".######~"),
    "bag": (
        "..###....", ".#...#...", ".#...###.", "#yyyyyob#", "#ywwyyob#", "#yggwyob#", "#oygyyob#", "#ooooobb#", ".#######~"),
    "plant": (
        ".ll....g.", ".ggg..ll.", "...g.ll..", "lg..gg...", ".glgg.gl.", "...ggg...", ".#yyyyy#.", "..#rsr#..", "..#rrd#..", "...###~.."),
    "tag": (".######.", "#wwwwwp#", "#wbbywp#", "#pppppp#", ".######~"),
    "cushion": (
        ".##########.", "#ttaaaaaaat#", "#attggggtta#", "#atgtwwtgta#", "#attggggtta#", "#tttttttttm#", ".##########~"),
}


def icon(name):
    rows = ICONS[name]
    im = Image.new("RGBA", (max(map(len, rows)), len(rows)))
    pen = ImageDraw.Draw(im)
    for y, row in enumerate(rows):
        for x, pixel in enumerate(row):
            if pixel != ".": pen.point((x, y), PALETTE[pixel])
    return im


def fitted(sprite, *items):
    """Coordinates relative to the visible furniture. Keep its footprint and draw order."""
    im = sprite.crop(sprite.getbbox())
    for name, x, y in items:
        piece = icon(name)
        assert 0 <= x <= im.width - piece.width and 0 <= y <= im.height - piece.height, (name, im.size, x, y)
        im.alpha_composite(piece, (x, y))
    return im


def woven(w, h, style):
    """Draw the whole rug to size so the corner stitches and border repeats always meet."""
    field, border, thread, highlight = {
        "bakery": ("#df906d", "#873b52", "#ffdc96", "#fff1c5"),
        "rug-red": ("#9e3c48", "#572f46", "#d98754", "#ffdb83"),
        "rug-gold": ("#335481", "#293358", "#cf9356", "#ffdc8a"),
        "rug-green": ("#387161", "#26424a", "#81b68b", "#f6d796"),
        "rug-beige": ("#cfac82", "#574760", "#947255", "#fff1c5"),
    }[style]
    rug = Image.new("RGBA", (w, h))
    pen = ImageDraw.Draw(rug)
    for i, color in enumerate((INK, border, thread, border, border, border, border, thread, border, field)):
        pen.rounded_rectangle((i, i, w-1-i, h-1-i), radius=max(0, 3-i), fill=color)
    def lozenge(x, y, r, fill):
        pen.polygon([(x-r,y), (x,y-r), (x+r,y), (x,y+r)], fill=fill)
    # Mirror the stitch positions from both ends, even on non-tile widths.
    for step in range(11, w//2-2, 7):
        for x in (step, w-1-step):
            for y in (4, h-5):
                if style == "rug-green":
                    pen.line((x-1,y+1,x+1,y-1), thread, 2)
                else:
                    lozenge(x, y, 1, highlight)
    for step in range(11, h//2-1, 6):
        for y in (step, h-1-step):
            for x in (4, w-5): lozenge(x, y, 1, thread)
    for x in (5, w-6):
        for y in (5, h-6):
            lozenge(x, y, 3, thread)
            lozenge(x, y, 1, highlight)
    radius = min(9, (h-19)//2)
    cy = h//2
    for cx in ([w//2] if w < 80 else [w//4, w//2, 3*w//4]):
        if style in ("rug-green", "bakery"):
            # Wheat ears for the produce island and bakery.
            pen.line((cx, cy-radius, cx, cy+radius), highlight)
            for y in range(cy-radius+2, cy+radius-1, 4):
                for side in (-1, 1):
                    pen.line((cx+side, y+2, cx+4*side, y-1), thread, 2)
                    pen.point((cx+side*3, y), highlight)
        elif style == "rug-gold":
            for dx, dy in ((1,0),(-1,0),(0,1),(0,-1)):
                pen.polygon([(cx+dx*radius,cy+dy*radius), (cx+dy*3,cy+dx*3),
                             (cx-dy*3,cy-dx*3)], fill=highlight)
            lozenge(cx, cy, 2, border)
        else:
            for r, color in ((radius, border), (radius-1, thread), (radius-3, field), (2, highlight)):
                lozenge(cx, cy, r, color)
    return rug


def place_settings(sprite, kind):
    """Leave two clear 12px plate centres at x=7 and 23, one per diner."""
    im = fitted(sprite)
    pen = ImageDraw.Draw(im)
    for x in (7, 23):
        y = 11 if kind == "table-wood" else 8
        pen.rounded_rectangle((x-5, y-4, x+5, y+4), radius=2, fill="#eee0c5", outline="#9e705f")
        pen.line((x-3, y+2, x+3, y+2), "#d1ac8e")
        pen.line((x-2, y-2, x+2, y-2), "#fffae8")
    # A low bud vase behind the settings, linen tucked against each front edge.
    im.alpha_composite(icon("flower" if kind in ("table-wood", "table-linen", "table-rose") else "cup"), (11, 0))
    for x in (3, 24):
        pen.polygon([(x,y+2), (x+3,y+2), (x+3,y+5)], "#993847")
        pen.point((x+2,y+3), "#f7b967")
    return im


def till(sprite, number):
    """Lane marker on the checkout housing, carried with the fixture when moved."""
    im = fitted(sprite)
    pen = ImageDraw.Draw(im)
    pen.rectangle((2, 1, 12, 10), fill="#274c52", outline=INK)
    pen.line((3, 9, 11, 9), "#83d9af")
    glyph = ("26227", "71747", "71717", "55711", "74717", "74757")[number-1]
    for y, bits in enumerate(glyph):
        for x in range(3):
            if int(bits) & (4 >> x): pen.point((6+x, 3+y), "#fff2ba")
    return im


def till_layers(sprite, produce):
    """Separate the chair from the register, including the legs behind the bags."""
    assert sprite.size == (31, 48)
    mask = Image.new("1", sprite.size)
    draw = ImageDraw.Draw(mask)
    draw.rectangle((16, 0, 30, 28), fill=1)
    draw.rectangle((28, 29, 30, 31), fill=1)
    if produce:
        # The bag sticks up four rows above the counter, in front of the seat.
        for y, (left, right) in enumerate(((20, 20), (18, 21), (18, 24), (17, 25)), 25):
            draw.line((left, y, right, y), fill=0)
    clear = Image.new("RGBA", sprite.size)
    return Image.composite(sprite, clear, mask), Image.composite(clear, sprite, mask)


def seed_tray(sprite, colors):
    im = fitted(sprite)
    pen = ImageDraw.Draw(im)
    for i, color in enumerate(colors):
        x = 1 + i*5
        y = 4 - (i % 2)*2
        pen.rectangle((x,y,x+3,y+7), fill="#ffe3ac", outline="#7a554d")
        pen.line((x+1,y+2,x+2,y+2), color, 2)
        pen.point((x+1,y+5), "#417954")
    im.alpha_composite(icon("tag"), (4, 14))
    return im


def planter(sprite, style):
    """Glazed ceramic with a turned lip, gold band and foot ring."""
    im = fitted(sprite)
    rim, shade, body, gleam = {
        "blue": ("#619ebd", "#284661", "#39688d", "#bce5de"),
        "rose": ("#eeae97", "#743645", "#b95665", "#ffead5"),
        "jade": ("#79b596", "#23404a", "#3b736c", "#c5e4ac"),
    }[style]
    pen = ImageDraw.Draw(im)
    x, y = im.width//2, im.height-10
    pen.polygon([(x-5,y+1),(x+5,y+1),(x+3,y+9),(x-3,y+9)], fill=shade, outline=INK)
    pen.rectangle((x-3,y+3,x+2,y+7), fill=body)
    pen.rectangle((x-5,y,x+5,y+2), fill=rim, outline=INK)
    pen.line((x-3,y+1,x-1,y+1), gleam)
    pen.line((x-2,y+3,x-2,y+5), rim)
    pen.line((x-3,y+6,x+3,y+6), "#f3c375")
    pen.point((x-2,y+4), gleam)
    return im


def apple_barrel(sprite):
    im = fitted(sprite)
    pen = ImageDraw.Draw(im)
    for x, y in ((5, 4), (9, 4), (3, 7), (11, 7), (7, 8)):
        pen.ellipse((x-2,y-2,x+2,y+2), fill="#cd484d", outline="#833847")
        pen.point((x-1,y-1), "#ffcd8b")
        pen.line((x,y-2,x+1,y-3), "#709948")
    return im


def seat_pad(sprite, faces, walnut):
    im = fitted(sprite)
    pen = ImageDraw.Draw(im)
    x = 3 if faces == "r" else 1
    trim, cloth = ("#cf9986", "#8d4554") if walnut else ("#95bea3", "#487870")
    pen.rectangle((x, 8, x+8, 14), fill=cloth, outline=INK)
    pen.line((x+1,9,x+7,9), trim)
    for dx in (2, 6): pen.point((x+dx, 11), trim)
    return im


def stove(sprite):
    """Brass controls below the burners. The pan stays clear on the active frame."""
    im = fitted(sprite)
    pen = ImageDraw.Draw(im)
    for x in (3, 7, 11):
        pen.rectangle((x, 13, x+1, 14), fill="#945b40")
        pen.line((x, 13, x+1, 13), "#ffdb89")
    pen.line((3, 17, 12, 17), "#c79a61")
    return im


def shelf(sprite, bay, row):
    """Put price clips and a product card on the shelving itself, never on the floor."""
    im = fitted(sprite)
    pen = ImageDraw.Draw(im)
    for y in (12, 23, 34):
        x = 3 if (bay+y) % 2 else 9
        pen.line((x,y,x+3,y), "#fff1c8")
    if bay in (0, 4, 8):
        pen.rectangle((1,0,14,8), fill="#38454e", outline=INK)
        pen.line((2,7,13,7), "#eebe7d" if row == 7 else "#79c198")
        for i, width in enumerate((4, 2, 3)):
            x = 3+i*3
            pen.rectangle((x,6-width,x+1,5), fill=("#fdb46e", "#f7d585", "#e7775e")[i] if row == 7 else ("#79bd97", "#a2d7c9", "#b7c272")[i])
    return im
