"""Every dialogue portrait, stacked from LimeZu's Modern User Interface Portrait Generator pieces.

Each character is a skin, a pair of eyes, a hairstyle and any accessories, matched to their sprite. The pieces are
96 x 96 frames, ten to a row: row 0 talks, row 1 nods, row 2 shakes the head. Every frame is cropped to the 64 x 64
square that holds every character's head in every frame.

Writes, per character:
- <name>-sheet.png: all thirty frames, 640 x 192, for the speech box (components/arcade/stackacres/stackacres-speech.tsx).
- <name>-<mood>.png: the first frame, still, for the small faces (the Journal, the letter, the store mark).

The pieces are licensed and are not kept in the repo. Point the script at the folder the Linux build unzips to:

    python3 -I art/stackacres-td/portraits/portraits.py \
        "<unzipped>/Portrait Generator 1.5.0 Linux Build/Portrait Pieces/Portrait_Generator - 48x48" \
        public/stackacres-td/portraits
"""
import sys
from PIL import Image

PIECES, OUT = sys.argv[1], sys.argv[2]
FRAME, SIZE = 96, 64
CROP_X, CROP_Y = 13, 12  # where the 64 x 64 square sits inside each 96 x 96 frame
FRAMES, ROWS = 10, 3

RAY_MOODS = ["neutral", "happy", "sad", "surprised", "angry", "tired"]  # lib/stackacres/ray-portrait.ts
STORY_MOODS = ["neutral", "happy", "sad", "surprised", "thinking", "love"]  # lib/stackacres/story/travelers.ts

# name: (skin, eyes, hairstyle "style colour", accessories, still moods). Hair colours run 1 ginger, 2 light brown,
# 3 brown, 4 dark brown, 5 grey, 6 dark grey, 7 slate.
CAST = {
    "ray": (4, 5, "14 5", ["12 Mustache 4"], RAY_MOODS),  # grey, thinning on top, grey moustache
    "cora": (7, 3, "10 5", [], []),  # the same parts as her sprite
    "marlowe": (2, 6, "02 7", [], []),  # slicked up, slate
    "ivy": (3, 2, "15 2", [], STORY_MOODS),  # long light brown
    "pierre": (3, 5, "20 5", [], STORY_MOODS),
}

for name, (skin, eyes, hair, accessories, moods) in CAST.items():
    parts = [f"Skins/Skin {skin}.png", f"Eyes/Eyes {eyes:02d}.png", f"Hairstyles/Hairstyle {hair}.png"]
    parts += [f"Accessories/Accessory {a}.png" for a in accessories]
    full = Image.new("RGBA", (FRAME * FRAMES, FRAME * ROWS))
    for part in parts:
        full.alpha_composite(Image.open(f"{PIECES}/{part}").convert("RGBA").crop((0, 0, FRAME * FRAMES, FRAME * ROWS)))
    sheet = Image.new("RGBA", (SIZE * FRAMES, SIZE * ROWS))
    for row in range(ROWS):
        for col in range(FRAMES):
            x, y = col * FRAME + CROP_X, row * FRAME + CROP_Y
            sheet.alpha_composite(full.crop((x, y, x + SIZE, y + SIZE)), (col * SIZE, row * SIZE))
    sheet.save(f"{OUT}/{name}-sheet.png", optimize=True)
    still = sheet.crop((0, 0, SIZE, SIZE))
    for mood in moods:
        still.save(f"{OUT}/{name}-{mood}.png", optimize=True)
