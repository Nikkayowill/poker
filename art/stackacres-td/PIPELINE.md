# StackAcres top-down art pipeline

The shipped world is generated from the LimeZu sources in `limezu/`. The scripts
write the area sheets, common atlases, character sheets, wardrobe layers, and
portraits consumed from `public/stackacres-td/`.

The Deep Woods is the one deliberate LPC exception. Its builder remains in
`areas/rig/thicket_compose.py` and `areas/rig/thicket_dressing.py`; it copies
the Homestead prop atlas and dresses a separate `areas/thicket/` scene. Keep
those scripts and the `areas/rig/` modules they import.

Runtime asset ownership is visible in `components/arcade/stackacres-td/scene.ts`:
area sheets are loaded from `public/stackacres-td/areas/`, while the shared
sprites, critters, buildings, forest, bus, fence, sprinkler, waterfall,
water-film, and fish assets are loaded from `public/stackacres-td/common/`.

Most of the old `rich/` and `pixellab/` generators are retired. The retained
`rich/` modules are still dependencies of `areas/rig/homestead.py` and
`rich/export_buildings.py`, which produce live Homestead/common art. The
character rig remains a source for `areas/rig/export.py`; it is separate from
the current LimeZu character generator. Do not remove a loaded asset without
tracing its Phaser preload and area JSON.
