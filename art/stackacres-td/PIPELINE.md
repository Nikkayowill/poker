# StackAcres top-down art pipeline

## Direction

Depth through movement and polish (Kayo, 2026-09-16): static texture is done. Life comes from
atmosphere run in the engine, from emotion through portraits and emotes on the compact rig, and
from motion that never competes with tap targets.

## Where the art comes from

The shipped locations use LimeZu buildings, scenery and interiors. Gentle Forest v01 by Seliel the
Shaper supplies the outdoor grass. The farmer, town cast and dialogue portraits use LPC.

Runtime asset ownership is visible in `components/arcade/stackacres-td/scene.ts`:
area sheets are loaded from `public/stackacres-td/areas/`, while the shared
sprites, critters, buildings, forest, bus, fence, sprinkler, waterfall,
water-film, and fish assets are loaded from `public/stackacres-td/common/`.
The fishing art, underwater scene and water masks come from `fishing/` (see `docs/stackacres-fishing.md`).

Most of the old `rich/` and `pixellab/` generators are retired. The retained
`rich/` modules are still dependencies of `areas/rig/homestead.py`, which produces live Homestead/common art.
The placeable buildings atlas and the eight LimeZu crops come from `limezu/buildings.py` and `limezu/crops.py`. The
character rig remains a source for `areas/rig/export.py`; it is separate from
the current LimeZu character generator. Do not remove a loaded asset without
tracing its Phaser preload and area JSON.

From the repository root, set `LPC_ROOT` to a local Universal LPC Spritesheet Character Generator
checkout and run these in order to rebuild the cast:

```sh
python3 art/stackacres-td/lpc/export.py
python3 -I art/stackacres-td/limezu/trim_characters.py .
node art/stackacres-td/lpc/farmer-sheet.mjs
```

The exporter reuses each character's frame IDs and tags and writes dialogue portraits.
The opening film reads Ray from the same atlas as the map. The trimming step keeps only the farmer in a grid for the wardrobe and phone rotation prompt.
The final command renders the default farmer with the same 48px LPC frames as the rest of the cast.
The wardrobe and the final command both use `lib/stackacres/wardrobe/lpc/overhead-swing.ts` to draw
the two-handed swings after palette reduction. The Python exporter sets the timing and reserves eight
cells per tool and direction. The final command also writes the matching rod tips. The wardrobe builds a portrait from the selected layers before shrinking them for the world.
When adding a character, include its sheet ID in `lib/stackacres/speech.ts` and run the portrait coverage test.
The older wardrobe catalogue supplies saved item IDs and unlocks.

Run `python3 -I art/stackacres-td/limezu/shrink_water_masks.py .` after any export that writes a `water.png`
(`homestead.py`, `farfield.py`, `waterfront.mjs`). The exports save the water mask doubled to match the ground,
and the water itself is drawn a square at a time, so the Homestead's mask was 37 MB of memory for what fits in a
picture 112 by 84. The script shrinks a mask only as far as it loses nothing and leaves the city's, which has real
detail. The map reads the mask's scale off the picture. `lib/stackacres-td/water-mask.test.ts` fails if a mask is
left at full size.

Run `python3 -I art/stackacres-td/limezu/repack_atlases.py .` after `buildings.py`, which lays the buildings in one
row 3,762 pixels wide and mostly empty. The script moves the frames into a compact sheet without cutting any of them
down. `lib/stackacres-td/buildings-sheet.test.ts` fails if the sheet is left wide.

Run `python3 -I art/stackacres-td/limezu/farmyard.py .` once after a fresh
`homestead.py` export with the town atlas in place, before `overview.py`.
It finishes the yard, repairs the pier sprite and writes matching client
footprints and server walkability. It leaves crop and acre masks intact.

For the Homestead, run `node art/stackacres-td/limezu/homestead-grass.mjs "/path/to/gentle sheets/gentle forest v01.png"`
once after `farmyard.py` and before `overview.py`. It uses the four grass tiles in Mana Seed Gentle Forest v01
by Seliel the Shaper and adjusts the LimeZu foliage greens. Keep the original sheet outside the repository.
An optional second argument points to a clean folder of pre-grass `ground-0.png` and `props.png` for repeat exports.

After regenerating the City, Homestead or workshop, run
`node art/stackacres-td/limezu/waterfront.mjs` from the repository root.
It finishes the City collision grid, places both waterfronts and builds the
workshop interior. Run it after the area, animation and farmyard exports, before overview.py.
The two outdoor decor atlases use one pixel per world unit. Their flat
layers sit above the water film and below the farmer.

After regenerating the City, Roadside, Far Field or Deep Woods ground, run
`node art/stackacres-td/limezu/outdoor-grass.mjs "/path/to/gentle forest v01.png" city roadside empire thicket`.
Pass only the areas that were regenerated. This processes the finished LimeZu ground sheets. Run
`python3 -I art/stackacres-td/limezu/overview.py . city roadside empire thicket` after the grass pass
to refresh the matching thumbnails.

Build the Deep Woods with `python3 -I art/stackacres-td/limezu/thicket.py <packs> .` before the outdoor grass and overview passes. Habitat names and anchors come from `lib/stackacres/deep-woods-habitats.json`. When changing the Homestead gate landing, update both `homestead.py` and the shipped Homestead area.
