"""Ray's six portrait moods, drawn by hand over ray-base.png. Only the face changes between moods.

ray-base.png is a PixelLab Pro Flash bust (Ray: an elderly, light-skinned Black man from East Preston, Nova Scotia),
held to the colours of his LimeZu sprite (Body 4 skin, grey hair, red work shirt, navy jacket).

    python3 -I art/stackacres-td/portraits/ray_moods.py art/stackacres-td/portraits/ray-base.png public/stackacres-td/portraits
"""
import sys
from PIL import Image

SRC, OUT = sys.argv[1], sys.argv[2]
C = {'#': '#2a2a3a', 'O': '#3a3a50', '.': '#bb845c', ',': '#b77455', 'm': '#9a5f44', 'k': '#7a4a35', 'd': '#5a3426',
     'b': '#724a40', 'R': '#9d433e', 'n': '#46465e', 's': '#565972', 'v': '#6c6e85', 'G': '#898887', 'W': '#ffffff',
     'w': '#dcd6cc'}
base = Image.open(SRC).convert('RGBA')
EYES = (22, 36)  # the left edge of each 7-wide eye box, rows 23-26


def rgb(k):
    v = C[k]
    return (int(v[1:3], 16), int(v[3:5], 16), int(v[5:7], 16), 255)


def paint(im, pts, k):
    for x, y in pts:
        im.putpixel((x, y), rgb(k))


def fill(im, x0, x1, y0, y1, k):
    paint(im, [(x, y) for x in range(x0, x1 + 1) for y in range(y0, y1 + 1)], k)


def clear_brows(im):
    fill(im, 20, 27, 18, 21, '.')
    fill(im, 33, 41, 18, 21, '.')


def clear_eyes(im):
    for x0 in EYES:
        fill(im, x0, x0 + 6, 23, 26, '.')


def brow(im, steps):
    """A brow as runs of (x0, x1, y), drawn dark with a grey edge above."""
    for x0, x1, y in steps:
        fill(im, x0, x1, y, y, 'n')
        fill(im, x0, x1, y - 1, y - 1, 'v')


moods = {'neutral': base.copy()}

# happy: eyes closed in smiling arcs with creases at the corners, an open smile under the moustache
im = base.copy()
clear_eyes(im)
for x0 in EYES:
    fill(im, x0 + 2, x0 + 4, 24, 24, '#')
    paint(im, [(x0 + 1, 25), (x0 + 5, 25)], '#')
    paint(im, [(x0, 26), (x0 + 6, 26)], 'm')
paint(im, [(25, 38), (33, 38)], 'k')
fill(im, 26, 32, 38, 38, 'd')
fill(im, 26, 32, 39, 39, 'k')
fill(im, 28, 30, 39, 39, 'R')
moods['happy'] = im

# sad: inner brows lifted, the mouth pulled down at the corners
im = base.copy()
clear_brows(im)
brow(im, [(20, 22, 21), (23, 25, 20), (26, 27, 19)])
brow(im, [(33, 34, 19), (35, 37, 20), (38, 41, 21)])
fill(im, 27, 31, 38, 38, 'k')
paint(im, [(26, 39), (32, 39)], 'k')
moods['sad'] = im

# surprised: brows high, eyes wide open, mouth a small O
im = base.copy()
clear_brows(im)
brow(im, [(20, 27, 19)])
brow(im, [(33, 41, 19)])
clear_eyes(im)
for x0 in EYES:
    fill(im, x0 + 1, x0 + 5, 23, 23, '#')
    for y in (24, 25):
        paint(im, [(x0, y), (x0 + 6, y)], '#')
        paint(im, [(x0 + 1, y), (x0 + 5, y)], 'W')
        fill(im, x0 + 2, x0 + 4, y, y, 'd')
    paint(im, [(x0 + 3, 24)], '#')
    fill(im, x0 + 1, x0 + 5, 26, 26, 'm')
fill(im, 28, 30, 38, 38, 'k')
paint(im, [(27, 39), (31, 39)], 'k')
fill(im, 28, 30, 39, 39, 'd')
fill(im, 28, 30, 40, 40, 'k')
moods['surprised'] = im

# angry: brows pulled down to the nose, lids lowered, mouth set hard
im = base.copy()
clear_brows(im)
brow(im, [(20, 22, 20), (23, 25, 21), (26, 28, 22)])
brow(im, [(32, 34, 22), (35, 37, 21), (38, 41, 20)])
for x0 in EYES:
    fill(im, x0 + 1, x0 + 5, 23, 23, '.')
    fill(im, x0 + 1, x0 + 5, 24, 24, '#')
fill(im, 25, 33, 38, 38, 'k')
moods['angry'] = im

# tired: heavy lids over the eyes, dark bags, mouth slack
im = base.copy()
for x0 in EYES:
    fill(im, x0 + 1, x0 + 5, 23, 24, '.')
    fill(im, x0, x0 + 6, 25, 25, '#')
    fill(im, x0 + 1, x0 + 5, 27, 27, 'm')
fill(im, 27, 31, 38, 38, 'b')
moods['tired'] = im

for name, im in moods.items():
    im.save(f'{OUT}/ray-{name}.png', optimize=True)
