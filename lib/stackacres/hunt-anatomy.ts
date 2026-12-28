/**
 * What a bullet finds inside an animal (./hunt-shot.ts).
 *
 * The silhouette is the sprite itself, pixel for pixel (./hunt-sprites.ts, made
 * from the art), so what looks like a gap between the legs is one. Inside it the
 * organs are placed by the torso, marked on each animal's standing drawing.
 *
 * Distances are sprite pixels: x forward from the animal's own middle, y up from
 * its feet.
 */

import type { QuarrySpecies } from "./hunting";
import { SPRITES, type SpriteKind } from "./hunt-sprites";

export type Part = "heart" | "lungs" | "spine" | "liver" | "gut" | "shoulder" | "haunch" | "leg" | "head" | "tail";

export interface Organ {
  readonly x: number;
  readonly y: number;
  readonly rx: number;
  readonly ry: number;
}

/** Read off each standing drawing, in its pixels: columns of the rump and chest, rows of the back and belly. */
const TORSO: Readonly<Record<SpriteKind, readonly [rump: number, chest: number, back: number, belly: number]>> = {
  rabbit: [12, 38, 17, 32],
  kit: [7, 24, 12, 23],
  squirrel: [13, 31, 13, 22],
  turkey: [22, 52, 16, 30],
  pheasant: [29, 48, 17, 29],
  raccoon: [15, 43, 8, 23],
  fox: [25, 60, 15, 27],
  coyote: [22, 64, 15, 31],
  buck: [51, 119, 41, 69],
  doe: [34, 92, 25, 50],
  fawn: [23, 65, 17, 35],
  boar: [15, 68, 8, 42],
  piglet: [9, 42, 8, 28],
  elk: [21, 100, 41, 73],
  elkcow: [43, 115, 30, 61],
  calf: [17, 66, 19, 39],
  bear: [15, 90, 8, 48],
  cub: [10, 36, 11, 28],
};

/** The torso as distances from the animal's middle and its feet: rear, front, belly, back. */
function torso(kind: SpriteKind): readonly [number, number, number, number] {
  const { w, h } = SPRITES[kind];
  const [rump, chest, back, belly] = TORSO[kind];
  return [rump - w / 2, chest - w / 2, h - 1 - belly, h - 1 - back];
}

/** Which drawing a hunted animal is. */
export function kindFor(species: QuarrySpecies, look: { young?: boolean; antlers?: boolean } = {}): SpriteKind {
  const { young, antlers } = look;
  if (species === "deer") return young ? "fawn" : antlers ? "buck" : "doe";
  if (species === "elk") return young ? "calf" : antlers ? "elk" : "elkcow";
  if (species === "boar") return young ? "piglet" : "boar";
  if (species === "bear") return young ? "cub" : "bear";
  if (species === "rabbit") return young ? "kit" : "rabbit";
  return species;
}

/** An ellipse given as shares of the torso: 0 to 1 from rear to chest, and from belly to back. */
function organ(kind: SpriteKind, cx: number, cy: number, rx: number, ry: number, grow = 1): Organ {
  const [rear, front, belly, back] = torso(kind);
  const [w, h] = [front - rear, back - belly];
  return { x: rear + w * cx, y: belly + h * cy, rx: w * rx * grow, ry: h * ry * grow };
}

/** Low in the chest, just behind the front leg. */
export const heartOf = (kind: SpriteKind, grow = 1): Organ => organ(kind, 0.74, 0.3, 0.11, 0.2, grow);
/** The bigger target round it. */
export const lungsOf = (kind: SpriteKind, grow = 1): Organ => organ(kind, 0.68, 0.52, 0.2, 0.34, grow);

export const within = (o: Organ, x: number, y: number) => Math.hypot((x - o.x) / o.rx, (y - o.y) / o.ry);

/** What is at a point that is on the animal. `grow` widens the heart and lungs for a surer hand. */
export function partAt(kind: SpriteKind, x: number, y: number, grow = 1): Part {
  const [rear, front, belly, back] = torso(kind);
  if (within(heartOf(kind, grow), x, y) <= 1) return "heart";
  if (within(lungsOf(kind, grow), x, y) <= 1) return "lungs";
  // Past the chest is neck and head, high or low. Behind the rump is tail.
  if (x > front) return "head";
  if (x < rear) return "tail";
  if (y < belly) return "leg";
  const along = (x - rear) / (front - rear);
  // Above the back: a raised neck in front, a tail carried high behind.
  if (y > back + 1) return along > 0.55 ? "head" : "tail";
  if (y > back - (back - belly) * 0.14) return "spine";
  if (along >= 0.56) return "shoulder";
  if (along >= 0.4) return "liver";
  if (along >= 0.18) return "gut";
  return "haunch";
}

const masks = new Map<string, readonly (readonly number[])[]>();

/** The rows of a frame's silhouette, top first, each as runs: start, end, start, end. */
function rowsOf(encoded: string): readonly (readonly number[])[] {
  const known = masks.get(encoded);
  if (known) return known;
  const bytes = atob(encoded);
  const rows: number[][] = [];
  for (let at = 0; at < bytes.length; ) {
    const runs = bytes.charCodeAt(at++);
    rows.push(Array.from({ length: runs * 2 }, () => bytes.charCodeAt(at++)));
  }
  masks.set(encoded, rows);
  return rows;
}

/**
 * Whether the drawing has a pixel there. `x` is forward of the middle whichever
 * way it faces, and the sprite's bottom row sits one pixel into the grass.
 */
export function solid(kind: SpriteKind, frame: string, x: number, y: number): boolean {
  const sprite = SPRITES[kind];
  const mask = sprite.frames[frame]?.mask;
  if (!mask) return false;
  const column = Math.floor(x + sprite.w / 2);
  const runs = rowsOf(mask)[Math.floor(sprite.h - 1 - y)];
  if (!runs) return false;
  for (let i = 0; i < runs.length; i += 2) if (column >= runs[i] && column < runs[i + 1]) return true;
  return false;
}
