/** Path and floor tiles the player lays outside. */

import type { StepSurface } from "@/lib/stackacres-td/step-surface";
import { FAR_FIELD_MAP_X } from "./far-field-ground";
import { isHoeableMapTile } from "./hoeable";

export const PATH_STONE_COST = 1;

export const PATH_CAP = 400;

/** Order matches the rows of common/floors.png (art/stackacres-td/limezu/floors.py). */
export const PATH_KINDS = ["cobble", "dirt", "clay", "sand", "planks", "flagstone", "herringbone", "decking"] as const;
export type PathKind = (typeof PATH_KINDS)[number];

interface PathKindDef {
  readonly label: string;
  /** Taken when a piece goes down and given back when it comes up. */
  readonly stone: number;
  /** Grass-edged tiles pick a frame by their neighbours; pavers tile a 2x2 pattern by position. */
  readonly edged: boolean;
  /** What a footstep on it sounds like. */
  readonly step: StepSurface;
}

export const PATH_KIND_DEFS: Readonly<Record<PathKind, PathKindDef>> = {
  cobble: { label: "Cobblestone", stone: PATH_STONE_COST, edged: true, step: "stone" },
  dirt: { label: "Dirt path", stone: 0, edged: true, step: "dirt" },
  clay: { label: "Red clay", stone: 0, edged: true, step: "dirt" },
  sand: { label: "Sand", stone: 0, edged: true, step: "dirt" },
  planks: { label: "Plank path", stone: 0, edged: true, step: "wood" },
  flagstone: { label: "Flagstone", stone: 0, edged: false, step: "stone" },
  herringbone: { label: "Herringbone", stone: 0, edged: false, step: "stone" },
  decking: { label: "Decking", stone: 0, edged: false, step: "wood" },
};

export function isPathKind(value: unknown): value is PathKind {
  return (PATH_KINDS as readonly unknown[]).includes(value);
}

export function nextPathKind(kind: PathKind): PathKind {
  return PATH_KINDS[(PATH_KINDS.indexOf(kind) + 1) % PATH_KINDS.length];
}

export interface PathPiece {
  readonly tx: number;
  readonly ty: number;
  readonly kind: PathKind;
}

export function pathKey(tx: number, ty: number): string {
  return `${tx},${ty}`;
}

export function isPathableMapTile(tx: number, ty: number): boolean {
  return isHoeableMapTile(tx, ty);
}

/** Farm copies kept in the browser before there was more than one tile don't name a kind. They are all cobblestone. */
export function withPathKinds(pieces: readonly { tx: number; ty: number; kind?: unknown }[]): PathPiece[] {
  return pieces.map(({ tx, ty, kind }) => ({ tx, ty, kind: isPathKind(kind) ? kind : "cobble" }));
}

const PATH_JOIN_NORTH = 1;
const PATH_JOIN_EAST = 2;
const PATH_JOIN_SOUTH = 4;
const PATH_JOIN_WEST = 8;

export function pathFrame(pieces: ReadonlySet<string>, tx: number, ty: number): number {
  return (
    (pieces.has(pathKey(tx, ty - 1)) ? PATH_JOIN_NORTH : 0) |
    (pieces.has(pathKey(tx + 1, ty)) ? PATH_JOIN_EAST : 0) |
    (pieces.has(pathKey(tx, ty + 1)) ? PATH_JOIN_SOUTH : 0) |
    (pieces.has(pathKey(tx - 1, ty)) ? PATH_JOIN_WEST : 0)
  );
}

const FRAMES_PER_KIND = 16;

/** Frame on the floors sheet. `pieces` holds the squares laid with this same kind. */
export function floorFrame(kind: PathKind, pieces: ReadonlySet<string>, tx: number, ty: number): number {
  const local = PATH_KIND_DEFS[kind].edged ? pathFrame(pieces, tx, ty) : (tx & 1) + 2 * (ty & 1);
  return PATH_KINDS.indexOf(kind) * FRAMES_PER_KIND + local;
}

/** The frame that shows a kind best in a menu: its middle, with no grass edge. */
export function floorSwatchFrame(kind: PathKind): number {
  return PATH_KINDS.indexOf(kind) * FRAMES_PER_KIND + (PATH_KIND_DEFS[kind].edged ? FRAMES_PER_KIND - 1 : 0);
}

export function farFieldPathKeys(pieces: readonly PathPiece[]): Set<string> {
  const keys = new Set<string>();
  for (const { tx, ty } of pieces) if (tx >= FAR_FIELD_MAP_X) keys.add(`${tx - FAR_FIELD_MAP_X},${ty}`);
  return keys;
}

export const PATH_NEEDS_STONE = `Cobblestone takes ${PATH_STONE_COST} Stone a piece.`;
export const PATH_FULL = `That's as much path as one farm can lay (${PATH_CAP} pieces).`;
export const PATH_NOT_HERE = "Paths go on clear ground.";
export const PATH_IN_THE_WAY = "A path is in the way.";
