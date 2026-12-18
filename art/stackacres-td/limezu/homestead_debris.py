"""Native-size pixel art for the Homestead’s old plots and clearable debris."""
from PIL import Image, ImageDraw


def debris_sprites():
    grass = Image.new("RGBA", (16, 16))
    draw = ImageDraw.Draw(grass)
    draw.ellipse((2, 12, 13, 15), fill="#396539")
    for points, color in [
        ([(6, 13), (4, 7), (2, 5)], "#548544"),
        ([(7, 13), (6, 7), (7, 2)], "#7da94c"),
        ([(8, 14), (9, 7), (11, 4)], "#4f803e"),
        ([(10, 13), (12, 10), (14, 8)], "#78a14a"),
        ([(5, 13), (4, 10), (3, 9)], "#9cba58"),
        ([(8, 13), (8, 8)], "#a5c05d"),
    ]:
        draw.line(points, fill=color, width=2)

    flowers = grass.copy()
    draw = ImageDraw.Draw(flowers)
    for x, y, petals in [(4, 5, "#d2a4e5"), (10, 4, "#f3d587"), (12, 9, "#d0a4dc")]:
        draw.line((x, y, x - 1, 13), fill="#507638")
        draw.line((x - 1, y, x + 1, y), fill=petals)
        draw.line((x, y - 1, x, y + 1), fill=petals)
        draw.point((x, y), fill="#fbecae")

    branch = Image.new("RGBA", (16, 16))
    draw = ImageDraw.Draw(branch)
    draw.line([(2, 12), (8, 10), (14, 6)], fill="#674531", width=3)
    draw.line([(7, 10), (6, 7), (4, 6)], fill="#674531", width=2)
    draw.line([(10, 9), (12, 11), (14, 11)], fill="#674531", width=2)
    draw.line([(2, 11), (8, 9), (14, 5)], fill="#af8254")
    draw.line([(7, 9), (6, 7), (4, 6)], fill="#96734c")
    draw.point((14, 11), fill="#c6a16a")
    return {"land-grass": grass, "land-branch": branch, "land-wildflowers": flowers}


def cat_frames(sprite):
    """Use Kira's profile for a small two-frame trot, mirroring it when she heads left."""
    from PIL import ImageOps

    sprite = sprite.crop(sprite.getbbox())
    w, h = sprite.size
    frames = []
    for direction in ("right", "up", "left", "down"):
        facing = ImageOps.mirror(sprite) if direction == "left" else sprite
        rest = Image.new("RGBA", (w, h + 1))
        rest.paste(facing, (0, 1))
        stride = Image.new("RGBA", rest.size)
        stride.paste(facing, (0, 0))
        for anim, images in [("idle", [rest]), ("walk", [rest, stride])]:
            frames.extend((f"cat_{anim}_{direction}_{i}", im) for i, im in enumerate(images))
    return frames, {"w": w, "h": h + 1, "foot": h + 1, "idle": 1, "walk": 2, "eat": 0}


def paint_dry_furrows(canvas, scale=1):
    """Shallow, broken rows worn into the two fenced plots."""
    overlay = Image.new("RGBA", canvas.size)
    draw = ImageDraw.Draw(overlay)
    for x0, y0, x1, y1 in ((4, 12, 11, 19), (22, 30, 28, 35)):
        left, right = x0 * 16 + 6, x1 * 16 - 8
        for row in range(y0, y1):
            y = row * 16 + 10
            gap = left + 25 + (row % 3) * 18
            for a, b in ((left + row % 3, gap), (gap + 7, right - row % 4)):
                draw.line((a * scale, y * scale, b * scale, y * scale), fill=(116, 77, 42, 100), width=scale)
                draw.line(((a + 2) * scale, (y + 1) * scale, (b - 1) * scale, (y + 1) * scale),
                          fill=(191, 143, 83, 90), width=scale)
    canvas.alpha_composite(overlay)
