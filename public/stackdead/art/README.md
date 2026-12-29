# StackDead art

The pictures the game loads. The scripts that made the first set are gone, so change a picture by replacing its
file. Keep the file's name and shape and no code has to change; otherwise the code named here goes with it.

- `people/`: the survivor and the zombies, seen from above and to the side. Each is a sheet of 64 px frames, nine
  across and four down. Rows: facing up, left, down, right. Column 0 stands; 1 to 8 are the walk. The survivor has
  no arms, because the game draws those. Which zombie uses which sheet, and how big it is: `LOOKS` in
  `lib/stackdead/people.ts`.
- `gun-*.png`: a gun from the side, pointing right. Where the hands go, where the shot leaves and where the case
  comes out are pixels in `GUN_ART` in `lib/stackdead/people.ts`, so a gun of another shape needs new numbers there.
- `arm-upper.png`, `arm-fore.png`, `arm-fist.png`: the survivor's arm in three pieces, drawn from each shoulder to a
  hand on the gun.
- `flash-*.png`, `flame-*.png`: muzzle flashes (three sizes, two frames) and the Flamethrower's fire (four frames
  pointing right, drawn in a run along the stream).
- `world/`: the farm's buildings, trees and props. Each stands on the middle of its bottom edge. The names are
  `WORLD_ART` in `lib/stackdead/world-art.ts`; where each one stands is in `lib/stackdead/arena-map.ts`.
- `world/ground.webp` (drawn at twice its size) and `world/town-ground.webp`: the painted ground of each map. The
  walls you cannot see through or walk through are numbers in `arena-map.ts` and `town-map.ts`, so new ground needs
  new walls.
- `world/town-props.png` and `.json`: the town's props on one sheet.

**Credits:** the people and part of the world come from LPC art under licences that ask for credit. Keep
`people/CREDITS.md` and `lpc/` for as long as any picture made from that art is in use.
