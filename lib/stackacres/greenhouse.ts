/**
 * The Greenhouse: built once, walked into, with six growing slots inside. Its shorter cycle is applied to
 * `ready_at` at sowing and never re-derived at collection.
 */

import type { MachineItemId } from "./machine-items";
import { inventoryQuantity, type StackAcresInventory } from "./inventory";
import { STACKACRES_CROPS, type StackAcresCrop, type StackAcresStock } from "./catalogue";
import type { WorldPoint, WorldRect } from "./world";
import { yardRect } from "./yard";

export const GREENHOUSE_PLOT: WorldRect = yardRect(348, 330, 84, 64);

export interface ZoneBoundary {
  origin: WorldPoint;
  rows: number;
  cols: number;
  tileSize: number;
}

const GREENHOUSE_WALL_INSET = 8;

export const GREENHOUSE_ROWS = 2;
export const GREENHOUSE_COLS = 3;
export const GREENHOUSE_TILE = 16;

export function greenhouseBoundary(): ZoneBoundary {
  return {
    origin: { x: GREENHOUSE_PLOT.x + GREENHOUSE_WALL_INSET, y: GREENHOUSE_PLOT.y + GREENHOUSE_WALL_INSET },
    rows: GREENHOUSE_ROWS,
    cols: GREENHOUSE_COLS,
    tileSize: GREENHOUSE_TILE,
  };
}

export const GREENHOUSE_SLOT_CAP = GREENHOUSE_ROWS * GREENHOUSE_COLS;

export function greenhouseSlotLocal(row: number, col: number, boundary: ZoneBoundary = greenhouseBoundary()): WorldPoint {
  return {
    x: (col + 0.5) * boundary.tileSize,
    y: (row + 0.5) * boundary.tileSize,
  };
}

export function greenhouseSlotWorldPoint(
  row: number,
  col: number,
  boundary: ZoneBoundary = greenhouseBoundary(),
): WorldPoint {
  const local = greenhouseSlotLocal(row, col, boundary);
  return { x: boundary.origin.x + local.x, y: boundary.origin.y + local.y };
}

export interface GreenhouseSlotLayout {
  row: number;
  col: number;
  at: WorldPoint;
}

export function greenhouseSlotLayouts(boundary: ZoneBoundary = greenhouseBoundary()): GreenhouseSlotLayout[] {
  const out: GreenhouseSlotLayout[] = [];
  for (let row = 0; row < boundary.rows; row += 1) {
    for (let col = 0; col < boundary.cols; col += 1) {
      out.push({ row, col, at: greenhouseSlotWorldPoint(row, col, boundary) });
    }
  }
  return out;
}

export const GREENHOUSE_ALLOWED_STOCK: readonly StackAcresCrop[] = STACKACRES_CROPS;

export function isGreenhouseStock(stock: StackAcresStock): stock is StackAcresCrop {
  return (GREENHOUSE_ALLOWED_STOCK as readonly StackAcresStock[]).includes(stock);
}

export const GREENHOUSE_GROWTH_MULTIPLIER = 0.7;

export function environmentModifierFor(housed: boolean): EnvironmentModifier {
  return housed
    ? { growthMultiplier: GREENHOUSE_GROWTH_MULTIPLIER, ignoresAmbientWeather: true }
    : { growthMultiplier: 1, ignoresAmbientWeather: false };
}

export interface EnvironmentModifier {
  growthMultiplier: number;
  ignoresAmbientWeather: boolean;
}

export function greenhouseDurationMs(stock: StackAcresStock, baseDurationMs: number, housed: boolean): number {
  if (!housed || !isGreenhouseStock(stock)) return baseDurationMs;
  return Math.round(baseDurationMs * GREENHOUSE_GROWTH_MULTIPLIER);
}

export const GREENHOUSE_BUILD_GOLD = 8_000;

export const GREENHOUSE_BUILD_COST = {
  flour: 20,
  cloth: 12,
} as const satisfies Partial<Record<MachineItemId, number>>;

export interface GreenhouseCostLine {
  item: MachineItemId;
  needed: number;
  held: number;
  met: boolean;
}

export interface GreenhouseBuildCheck {
  /** The database's row-locked RPC is the authority; this only words the refusal. */
  ok: boolean;
  gold: { needed: number; held: number; met: boolean };
  lines: GreenhouseCostLine[];
  alreadyBuilt: boolean;
}

/** The shop card renders this and the server calls it before building, so the two never disagree. */
export function greenhouseBuildCheck(
  inventory: StackAcresInventory,
  gold: number,
  alreadyBuilt: boolean,
): GreenhouseBuildCheck {
  const lines: GreenhouseCostLine[] = (Object.entries(GREENHOUSE_BUILD_COST) as [MachineItemId, number][]).map(
    ([item, needed]) => {
      const held = inventoryQuantity(inventory, item);
      return { item, needed, held, met: held >= needed };
    },
  );
  const goldLine = { needed: GREENHOUSE_BUILD_GOLD, held: gold, met: gold >= GREENHOUSE_BUILD_GOLD };
  return { ok: !alreadyBuilt && goldLine.met && lines.every((line) => line.met), gold: goldLine, lines, alreadyBuilt };
}
