/**
 * How the square is dressed for each gathering, and where people stand about it. Every piece is one the yard-decor
 * sheet already has. They go on the open paving south of the stalls, where nobody stands on an ordinary day.
 */

import { gatheringOnDay, type GatheringId } from "@/lib/stackacres/gatherings";
import { YARD_DECOR, type YardDecorKind } from "@/lib/stackacres/yard-decor";

const TILE = 16;

export interface DressingPiece {
  kind: YardDecorKind;
  tx: number;
  ty: number;
}

interface Stand {
  x: number;
  y: number;
  facing: "up" | "down" | "left" | "right";
}

interface Dressing {
  pieces: readonly DressingPiece[];
  /** Places to stand that belong to the pieces: either side of a table, on a blanket, round a fire. */
  stand: readonly Stand[];
}

const piece = (kind: YardDecorKind, tx: number, ty: number): DressingPiece => ({ kind, tx, ty });

/** A table two squares wide, with two places along each long side. */
function table(tx: number, ty: number): Dressing {
  const across = [tx * TILE + 8, (tx + 1) * TILE + 8];
  return {
    pieces: [piece("picnic-table", tx, ty)],
    stand: [...across.map((x) => ({ x, y: ty * TILE - 5, facing: "down" as const })), ...across.map((x) => ({ x, y: (ty + 2) * TILE + 11, facing: "up" as const }))],
  };
}

/** A blanket is lain on, so people stand on it. */
function blanket(tx: number, ty: number): Dressing {
  return {
    pieces: [piece("picnic-blanket", tx, ty)],
    stand: [
      { x: tx * TILE + 12, y: ty * TILE + 20, facing: "right" },
      { x: tx * TILE + 37, y: ty * TILE + 24, facing: "left" },
    ],
  };
}

/** A fire one square across, with people on all four sides of it. */
function fire(tx: number, ty: number): Dressing {
  const [x, y] = [tx * TILE + 8, ty * TILE + 12];
  return {
    pieces: [piece("campfire", tx, ty)],
    stand: [
      { x: x - 20, y, facing: "right" },
      { x: x + 20, y, facing: "left" },
      { x, y: y - 18, facing: "down" },
      { x, y: y + 20, facing: "up" },
    ],
  };
}

const only = (...pieces: DressingPiece[]): Dressing => ({ pieces, stand: [] });

const together = (...parts: Dressing[]): Dressing => ({ pieces: parts.flatMap((part) => part.pieces), stand: parts.flatMap((part) => part.stand) });

export const DRESSING: Readonly<Record<GatheringId, Dressing>> = {
  // Three tables, with the seed to be swapped in crates between them.
  planting: together(table(49, 48), table(53, 48), table(57, 48), only(piece("crate", 51, 49), piece("sunflower-pot", 52, 48), piece("crate", 55, 49), piece("flower-bucket", 56, 48), piece("sunflower-pot", 47, 49))),
  // Blankets on the paving, and the fish frying in the middle.
  river: together(
    blanket(48, 47),
    blanket(57, 47),
    blanket(49, 50),
    blanket(55, 50),
    {
      pieces: [piece("cooking-fire", 52, 48), piece("bucket", 51, 48), piece("bucket", 54, 48)],
      stand: [
        { x: 53 * TILE, y: 47 * TILE + 8, facing: "down" },
        { x: 53 * TILE, y: 50 * TILE + 6, facing: "up" },
      ],
    },
  ),
  // One long table, near enough, and the hay it was carted in on.
  harvest: together(table(48, 48), table(51, 48), table(54, 48), table(57, 48), only(piece("hay-bale", 52, 51), piece("hay-bale", 56, 51), piece("flower-bucket", 47, 48), piece("crate", 47, 49), piece("flower-bucket", 59, 49))),
  // Two fires to see the winter out by, ringed with lanterns.
  longnight: together(
    fire(50, 49),
    fire(56, 49),
    only(piece("camp-lantern", 48, 47), piece("camp-lantern", 53, 47), piece("camp-lantern", 59, 47), piece("camp-lantern", 48, 51), piece("camp-lantern", 53, 51), piece("camp-lantern", 59, 51), piece("camp-chair", 53, 49)),
  ),
};

/** The squares a gathering's pieces stand on, and so close to walking. A blanket closes none. */
export function dressingTiles(id: GatheringId): { tx: number; ty: number }[] {
  return DRESSING[id].pieces.flatMap(({ kind, tx, ty }) => {
    const { w, h, flat } = YARD_DECOR[kind];
    if (flat) return [];
    return Array.from({ length: w * h }, (_, i) => ({ tx: tx + (i % w), ty: ty + Math.floor(i / w) }));
  });
}

/** The square is set out from first light on the day and cleared away half an hour after the gathering ends. */
export function dressedFor(day: number, hour: number, rainy: boolean): GatheringId | null {
  const gathering = rainy ? null : gatheringOnDay(day);
  return gathering && hour >= 6 && hour < gathering.to + 0.5 ? gathering.id : null;
}

/** For `ownStations`: the squares closed on the day of the gathering a station belongs to. */
export function closedForGathering(on: string): { tx: number; ty: number }[] {
  return on in DRESSING ? dressingTiles(on as GatheringId) : [];
}

/** The middle of what is set out for a gathering, in map pixels: where the farmer walks up to join it. */
export function gatheringHeart(id: GatheringId): { x: number; y: number } {
  const tiles = DRESSING[id].pieces.map(({ kind, tx, ty }) => ({ x: (tx + YARD_DECOR[kind].w / 2) * TILE, y: (ty + YARD_DECOR[kind].h / 2) * TILE }));
  return { x: tiles.reduce((sum, at) => sum + at.x, 0) / tiles.length, y: tiles.reduce((sum, at) => sum + at.y, 0) / tiles.length };
}

