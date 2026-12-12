/**
 * Sprinklers the player puts up on the Homestead.
 *
 * A sprinkler stands on one square and keeps every bed in its pattern watered
 * all day, so a crop is still growing when the farmer comes back. Hand
 * watering stays free and instant; this is the part that works while he is
 * away. It replaces the old irrigation pipes.
 *
 * Two kinds, each a bigger square than the last, every square in it watered:
 *   wooden  the eight squares round it (3x3)
 *   stone   the twenty-four squares round it (5x5)
 *
 * MATERIALS ONLY. A sprinkler is built from Wood and Stone on the spot and
 * gives them all back when it is picked up, the same way a fence piece does
 * (./fences.ts). No Gold enters or leaves, and nothing is charged per watering.
 *
 * A sprinkler takes the square it stands on, so it can never share one with a
 * bed, a fence piece or another sprinkler. Squares are SOIL tiles (./soil.ts),
 * the same lattice the beds are on.
 *
 * Pure, so the server and the scene read the same coverage.
 */

import { isHoeableSoilTile } from "./hoeable";

export const SPRINKLER_KINDS = ["wooden", "stone"] as const;
export type SprinklerKind = (typeof SPRINKLER_KINDS)[number];

export function isSprinklerKind(value: unknown): value is SprinklerKind {
  return typeof value === "string" && (SPRINKLER_KINDS as readonly string[]).includes(value);
}

export interface SprinklerDef {
  label: string;
  /** One line saying what it covers. */
  blurb: string;
  wood: number;
  stone: number;
  /** Offsets from the sprinkler's own square to every bed it waters. */
  pattern: readonly (readonly [number, number])[];
}

/** Every offset within `reach` squares of the sprinkler, not counting its own. */
function squareAround(reach: number): readonly (readonly [number, number])[] {
  const offsets: [number, number][] = [];
  for (let dy = -reach; dy <= reach; dy++) {
    for (let dx = -reach; dx <= reach; dx++) if (dx !== 0 || dy !== 0) offsets.push([dx, dy]);
  }
  return offsets;
}

export const SPRINKLER_DEFS: Readonly<Record<SprinklerKind, SprinklerDef>> = {
  wooden: {
    label: "Wooden Sprinkler",
    blurb: "Waters the eight beds round it.",
    wood: 10,
    stone: 0,
    pattern: squareAround(1),
  },
  stone: {
    label: "Stone Sprinkler",
    blurb: "Waters the twenty-four beds round it.",
    wood: 5,
    stone: 15,
    pattern: squareAround(2),
  },
};

/** How many sprinklers one farm may stand. Mirrors `place_homestead_sprinkler`'s cap argument. */
export const SPRINKLER_CAP = 60;

export interface Sprinkler {
  readonly tx: number;
  readonly ty: number;
  readonly kind: SprinklerKind;
}

export function sprinklerKey(tx: number, ty: number): string {
  return `${tx},${ty}`;
}

/** Whether a sprinkler may stand on this soil square, before beds, fences and other sprinklers. */
export function isSprinklerSoilTile(tx: number, ty: number): boolean {
  return isHoeableSoilTile(tx, ty);
}

/** The squares one sprinkler waters. */
export function sprinklerCoverage(sprinkler: Sprinkler): { tx: number; ty: number }[] {
  return SPRINKLER_DEFS[sprinkler.kind].pattern.map(([dx, dy]) => ({ tx: sprinkler.tx + dx, ty: sprinkler.ty + dy }));
}

/** Every square any of these sprinklers waters, keyed `tx,ty`. */
export function sprinklerWateredSquares(sprinklers: readonly Sprinkler[]): Set<string> {
  const squares = new Set<string>();
  for (const sprinkler of sprinklers) {
    for (const square of sprinklerCoverage(sprinkler)) squares.add(sprinklerKey(square.tx, square.ty));
  }
  return squares;
}

/** Which of these crops stand on a watered square, by unit id. A crop is a point in world units. */
export function sprinkledUnitIds(
  sprinklers: readonly Sprinkler[],
  crops: readonly { unitId: string; tx: number; ty: number }[],
): Set<string> {
  const watered = sprinklerWateredSquares(sprinklers);
  const ids = new Set<string>();
  for (const crop of crops) if (watered.has(sprinklerKey(crop.tx, crop.ty))) ids.add(crop.unitId);
  return ids;
}

export const SPRINKLER_NOT_HERE = "Sprinklers go on open grass.";
export const SPRINKLER_FULL = `That's as many sprinklers as one farm can stand (${SPRINKLER_CAP}).`;

export function sprinklerNeeds(kind: SprinklerKind): string {
  const def = SPRINKLER_DEFS[kind];
  const parts = [def.wood > 0 ? `${def.wood} Wood` : "", def.stone > 0 ? `${def.stone} Stone` : ""].filter(Boolean);
  return `A ${def.label} takes ${parts.join(" and ")}.`;
}
