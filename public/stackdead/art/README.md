StackDead art. The generator scripts under art/stackdead/ were never committed to this repository.

- people/: the survivor and the zombies, 64 px frames in a nine by four sheet (rows up, left, down, right; column 0 standing, 1 to 8 the walk). Built by art/stackdead/build.py from the LPC generator through the same compositor the StackAcres cast uses. CREDITS.md in that folder names the artists. LPC's own zombie head and wounds are share-alike only, so the skin is LPC's grey-green palette on a licensed head and the blood is added by the script.
- gun-*.png and guns.json: small side-on pixel guns facing right, drawn by art/stackdead/guns.py. guns.json holds each grip, fore-grip and muzzle point.
- flame-0..3.png: the Flamethrower's fire, four flickering tongues pointing right, drawn by art/stackdead/flames.py. The game draws a run of them along the stream.
- arm-upper/fore/fist.png: the survivor's arms, drawn by art/stackdead/arms.py. The survivor sheet has no arms; the game draws these from each shoulder to a hand on the gun.
- world/: the farm, cut from the StackAcres art by art/stackdead/world.py (buildings, trees, bus, tractor, fence), plus a seamless grass tile and mud decals.
