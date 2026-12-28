/** Which square the belt works: the one in front of the farmer, never the one under his feet. */

export type Facing = "up" | "down" | "left" | "right";

export interface MapTile {
  mx: number;
  my: number;
}

const STEP: Readonly<Record<Facing, readonly [number, number]>> = {
  up: [0, -1],
  down: [0, 1],
  left: [-1, 0],
  right: [1, 0],
};
const FACINGS = Object.keys(STEP) as Facing[];

export function facedTile(pos: { x: number; y: number }, facing: Facing, tile: number): MapTile {
  const [dx, dy] = STEP[facing];
  return { mx: Math.floor(pos.x / tile) + dx, my: Math.floor(pos.y / tile) + dy };
}

export function tileCentre(at: MapTile, tile: number): { x: number; y: number } {
  return { x: at.mx * tile + tile / 2, y: at.my * tile + tile / 2 };
}

export function besideSquare(a: MapTile, b: MapTile): boolean {
  return Math.abs(a.mx - b.mx) + Math.abs(a.my - b.my) === 1;
}

/** Further than this and a tap on grass reads as "go there", not "work there". Two squares lets a patch be dug tap by tap. */
const WORKING_REACH = 2;

export function isFarTap(from: MapTile, square: MapTile): boolean {
  return Math.max(Math.abs(from.mx - square.mx), Math.abs(from.my - square.my)) > WORKING_REACH;
}

export function workSpot(
  square: MapTile,
  from: { x: number; y: number },
  tile: number,
  open: (mx: number, my: number) => boolean,
): (MapTile & { facing: Facing }) | null {
  let best: (MapTile & { facing: Facing; distance: number }) | null = null;
  for (const facing of FACINGS) {
    const [dx, dy] = STEP[facing];
    const spot = { mx: square.mx - dx, my: square.my - dy };
    if (!open(spot.mx, spot.my)) continue;
    const centre = tileCentre(spot, tile);
    const distance = Math.hypot(centre.x - from.x, centre.y - from.y);
    if (!best || distance < best.distance) best = { ...spot, facing, distance };
  }
  return best ? { mx: best.mx, my: best.my, facing: best.facing } : null;
}

export function strokeWorks(stroke: boolean, key: string | null, worked: ReadonlySet<string>): boolean {
  return !stroke || (key !== null && !worked.has(key));
}
