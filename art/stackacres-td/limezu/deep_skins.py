"""Two skin tones darker than the pack sells: `skin-brown` and `skin-dark`.

The pack's darkest farm body is a medium brown. Every body it draws is one ramp of four colours, so these are the
`skin-deep` layer with that ramp swapped. characters.py empties the layers folder, so run this straight after it:

    python3 -I art/stackacres-td/limezu/deep_skins.py .
"""
import json
import sys

from PIL import Image

WARDROBE = f"{sys.argv[1]}/public/stackacres-td/wardrobe"
DEEP = ("#bb845c", "#b77455", "#c29465", "#b65c44")          # base, shade, light, ear and lip
TONES = {
    "skin-brown": ("Brown", ("#8f5b3e", "#7c4a33", "#a26c4a", "#63342a")),
    "skin-dark": ("Dark", ("#664033", "#55332b", "#7a5040", "#3f2323")),
}


def rgb(code):
    return tuple(int(code[i:i + 2], 16) for i in (1, 3, 5))


catalogue = json.load(open(f"{WARDROBE}/catalogue.json"))
bake = json.load(open(f"{WARDROBE}/bake.json"))
skin = next(item for item in catalogue["items"] if item["id"] == "skin")
deep = Image.open(f"{WARDROBE}/layers/skin-skin-deep.png").convert("RGBA")
for tone, (label, ramp) in TONES.items():
    swap = {rgb(a): rgb(b) for a, b in zip(DEEP, ramp)}
    layer = Image.new("RGBA", deep.size)
    source, target = deep.load(), layer.load()
    for y in range(deep.height):
        for x in range(deep.width):
            r, g, b, a = source[x, y]
            if a: target[x, y] = (*swap.get((r, g, b), (r, g, b)), a)
    name = f"layers/skin-{tone}.png"
    layer.save(f"{WARDROBE}/{name}", optimize=True)
    bake["layers"][f"skin/{tone}"] = name
    catalogue["colours"][tone] = {"id": tone, "label": label, "swatch": ramp[0]}
    if tone not in skin["colours"]: skin["colours"].append(tone)
json.dump(catalogue, open(f"{WARDROBE}/catalogue.json", "w"), indent=1)
json.dump(bake, open(f"{WARDROBE}/bake.json", "w"), separators=(",", ":"))
