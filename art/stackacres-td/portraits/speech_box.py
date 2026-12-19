"""The speech box's frame, cut from LimeZu's Modern User Interface pack (Style 1, the 16 x 16 sheet) at twice size,
the same scale the portraits are shown at.

- frame.png: the wooden window with corner caps the whole box is drawn in (a nine-slice: 16 16 12 16).
- inset.png: the rounded wooden frame the portrait sits in (a nine-slice: 14 12 12 12).
- tab.png: the small panel the speaker's name sits on (a nine-slice: 8 on every side).

The pack is licensed and is not kept in the repo:

    python3 -I art/stackacres-td/portraits/speech_box.py "<unzipped>/16x16/Modern_UI_Style_1.png" public/stackacres-td/ui/speech
"""
import os
import sys
from PIL import Image

SHEET, OUT = sys.argv[1], sys.argv[2]
PIECES = {"frame": (8, 8, 40, 39), "inset": (58, 129, 86, 158), "tab": (60, 251, 84, 276)}

os.makedirs(OUT, exist_ok=True)
sheet = Image.open(SHEET).convert("RGBA")
for name, box in PIECES.items():
    piece = sheet.crop(box)
    piece.resize((piece.width * 2, piece.height * 2), Image.NEAREST).save(f"{OUT}/{name}.png", optimize=True)
