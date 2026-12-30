/** Where the herd stands. */

import type { StackAcresStock } from "./catalogue";
import { isHomesteadHoeableMapTile, isWildMapTile } from "./hoeable";
import { FAR_FIELD_MAP_X, isFarFieldHoeable } from "./far-field-ground";

const HERD_STOCK = ["pig", "cattle", "hog", "steer"] as const;

type HerdStock = (typeof HERD_STOCK)[number];

export function isHerdStock(stock: StackAcresStock): stock is HerdStock {
  return (HERD_STOCK as readonly StackAcresStock[]).includes(stock);
}

export function herdKey(tx: number, ty: number): string {
  return `${tx},${ty}`;
}

export type HerdPlacementProblem = "off_yard" | "bed" | "fence" | "occupied";

export const HERD_PLACEMENT_MESSAGES: Record<HerdPlacementProblem, string> = {
  off_yard: "Animals go on clear ground in the yard.",
  bed: "There's a bed there.",
  fence: "There's a fence there.",
  occupied: "Another animal is already standing there.",
};

export function isHerdMapTile(tx: number, ty: number, area: "homestead" | "empire" = "homestead"): boolean {
  if (!Number.isInteger(tx) || !Number.isInteger(ty)) return false;
  if (area === "empire") return isFarFieldHoeable(tx - FAR_FIELD_MAP_X, ty);
  return isHomesteadHoeableMapTile(tx, ty) && !isWildMapTile(tx, ty);
}

export function herdPlacementProblem(
  tx: number,
  ty: number,
  taken: { beds: ReadonlySet<string>; fences: ReadonlySet<string>; animals: ReadonlySet<string> },
  area: "homestead" | "empire" = "homestead",
): HerdPlacementProblem | null {
  if (!isHerdMapTile(tx, ty, area)) return "off_yard";
  const key = herdKey(tx, ty);
  if (taken.beds.has(key)) return "bed";
  if (taken.fences.has(key)) return "fence";
  if (taken.animals.has(key)) return "occupied";
  return null;
}

export interface HerdUnit {
  readonly id: string;
  readonly stock: StackAcresStock;
  readonly mapTx?: number | null;
  readonly mapTy?: number | null;
  readonly startedAt?: string;
  /** UTC day it was last picked up or set down. */
  readonly movedOn?: string | null;
  /** It was missing when it was, so the move does not bring it home. */
  readonly movedLost?: boolean;
}

export function isPlaced(unit: HerdUnit): boolean {
  return isHerdStock(unit.stock) && unit.mapTx != null && unit.mapTy != null;
}

export function unplacedHerd<T extends HerdUnit>(units: readonly T[]): T[] {
  return units.filter((unit) => isHerdStock(unit.stock) && !isPlaced(unit)).sort((a, b) => a.id.localeCompare(b.id));
}

/** Said of the square an animal is kept on, which can look empty while it wanders. */
export const ANIMAL_IN_THE_WAY = "An animal lives on this square. Move it from the barn first.";

export function herdSquares(units: readonly HerdUnit[], exceptId: string | null = null): Set<string> {
  const squares = new Set<string>();
  for (const unit of units) {
    if (unit.id === exceptId || !isPlaced(unit)) continue;
    squares.add(herdKey(unit.mapTx as number, unit.mapTy as number));
  }
  return squares;
}
