# StackAcres top-down art pipeline

## Direction

Depth through movement and polish (Kayo, 2026-09-16): static texture is done. Life comes from
atmosphere run in the engine, from emotion through portraits and emotes on the compact rig, and
from motion that never competes with tap targets.

## Where the art comes from

The shipped world is generated from the LimeZu sources in `limezu/`. The scripts
write the area sheets, common atlases, character sheets, wardrobe layers, and
portraits consumed from `public/stackacres-td/`.

The Deep Woods is built by `limezu/thicket.py` like the other areas. The one
LPC picture left in the game is `common/forest.png`, the forest drawn past the
edge of the outdoor maps.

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

Run `python3 -I art/stackacres-td/limezu/deep_skins.py .` after `characters.py`, which empties the
wardrobe folder. It adds the two darkest skin tones, which the pack does not draw.

Run `python3 -I art/stackacres-td/limezu/trim_characters.py .` last of the character steps. `characters.py`
draws every frame in an 80 by 80 cell that is mostly empty, and a sheet of them takes 4 to 7 MB of memory once
unpacked. This packs each townsperson's sheet down to the pixels it draws (about 0.3 MB) and checks every frame
against the original. `farmer` and `iris` stay as grids, because a stylesheet shows a cell of each by position.
The opening film draws Ray from its own grid copy, `public/stackacres/films/ray.png`: refresh that copy from his
new sheet before packing if his drawing changed. `lib/stackacres-td/character-sheets.test.ts` fails if a
regenerated sheet is left unpacked.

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
