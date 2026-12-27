/** Sprinklers the player puts up on the Homestead. */

import { isHoeableSoilTile } from "./hoeable";

export const SPRINKLER_KINDS = ["wooden", "stone"] as const;
export type SprinklerKind = (typeof SPRINKLER_KINDS)[number];

export function isSprinklerKind(value: unknown): value is SprinklerKind {
  return typeof value === "string" && (SPRINKLER_KINDS as readonly string[]).includes(value);
}

export interface SprinklerDef {
  label: string;
  blurb: string;
  wood: number;
  stone: number;
  pattern: readonly (readonly [number, number])[];
}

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

export const SPRINKLER_CAP = 60;

export interface Sprinkler {
  readonly tx: number;
  readonly ty: number;
  readonly kind: SprinklerKind;
}

export function sprinklerKey(tx: number, ty: number): string {
  return `${tx},${ty}`;
}

export function isSprinklerSoilTile(tx: number, ty: number): boolean {
  return isHoeableSoilTile(tx, ty);
}

export function sprinklerCoverage(sprinkler: Sprinkler): { tx: number; ty: number }[] {
  return SPRINKLER_DEFS[sprinkler.kind].pattern.map(([dx, dy]) => ({ tx: sprinkler.tx + dx, ty: sprinkler.ty + dy }));
}

export function sprinklerWateredSquares(sprinklers: readonly Sprinkler[]): Set<string> {
  const squares = new Set<string>();
  for (const sprinkler of sprinklers) {
    for (const square of sprinklerCoverage(sprinkler)) squares.add(sprinklerKey(square.tx, square.ty));
  }
  return squares;
}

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
