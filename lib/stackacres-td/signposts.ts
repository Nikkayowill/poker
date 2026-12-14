import type { SignBoard } from "./signpost-art";

export type SignArea = "homestead" | "city";

export interface Signpost {
  id: string;
  area: SignArea;
  /** Where the post meets the ground, in map units. */
  x: number;
  y: number;
  boards: readonly SignBoard[];
}

/**
 * The wooden signposts at the junctions a new player would otherwise have to guess at. Each stands beside
 * the way, not on it: the post blocks its own square and nothing else. The west gate to the City already
 * has its own "CITY" board and the east gate its "FAR FIELD" one, baked into the Homestead's art.
 */
export const SIGNPOSTS: readonly Signpost[] = [
  { id: "woods", area: "homestead", x: 918, y: 192, boards: [{ text: "DEEP WOODS", points: "right" }] },
  { id: "truck", area: "homestead", x: 730, y: 440, boards: [{ text: "SUPPLY TRUCK", points: "right" }] },
  { id: "inn", area: "city", x: 312, y: 447, boards: [{ text: "INN & LOUNGE", points: "left" }] },
];

export function signpostsIn(area: string): readonly Signpost[] {
  return SIGNPOSTS.filter((sign) => sign.area === area);
}

/** The square a post stands on. */
export function signpostTile(sign: Signpost, tile: number): [number, number] {
  return [Math.floor(sign.x / tile), Math.floor((sign.y - 1) / tile)];
}
