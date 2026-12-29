"""Shared timber crossing for the Homestead and Far Field."""
from PIL import Image, ImageDraw


def paint_footbridge(canvas, plank, cap, x, y, width, depth):
    # Extend the grain along the boards without repeating the end seams of
    # the pier tile. The full deck still matches the existing walkable mask.
    grain = plank.rotate(90, expand=True).crop((0, 4, 16, 12))
    span = Image.new("RGBA", (width + 4, depth + 23))
    draw = ImageDraw.Draw(span)
    draw.polygon([(4, 18), (width, 18), (width + 3, depth + 14), (6, depth + 17)],
                 fill=(25, 42, 55, 92))
    posts = sorted(set([4, width - 1] + list(range(26, width - 17, 22))))
    for post in posts:
        draw.rectangle((post - 2, depth, post + 3, depth + 21), fill="#3e3030")
        draw.rectangle((post - 1, depth, post + 1, depth + 19), fill="#745039")
    draw.rectangle((2, 10, width + 1, depth + 14), fill="#4b3734")
    for board_y in range(0, depth, grain.height):
        for board_x in range(0, width, grain.width):
            span.alpha_composite(grain, (2 + board_x, 10 + board_y))
    draw.rectangle((2, depth + 10, width + 1, depth + 12), fill="#93603b")
    draw.line((2, depth + 13, width + 1, depth + 13), fill="#694432")

    # The lower rail sits above the exposed fascia. Leave both ends open
    # across the centre of the deck.
    for rail_y in (5, depth + 3):
        draw.rectangle((4, rail_y, width - 1, rail_y + 3), fill="#5c3a2d")
        draw.line((4, rail_y, width - 1, rail_y), fill="#c9985d")
        for post in posts:
            draw.rectangle((post - 2, rail_y - 2, post + 2, rail_y + 6), fill="#63412f")
            draw.line((post - 1, rail_y, post - 1, rail_y + 5), fill="#b77e49")
            span.alpha_composite(cap, (post - cap.width // 2, rail_y - cap.height // 2 - 1))
    canvas.alpha_composite(span, (x - 2, y - 10))
