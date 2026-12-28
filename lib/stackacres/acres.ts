/** Land by the acre. */

import { isWildMapTile } from "./hoeable";

export interface Acre {
  readonly id: string;
  readonly tx: number;
  readonly ty: number;
  readonly width: number;
  readonly height: number;
}

const acre = (id: string, tx: number, ty: number, width: number, height: number): Acre => ({ id, tx, ty, width, height });

export const ACRES: readonly Acre[] = [
  acre("S01", 25, 35, 6, 6),
  acre("S02", 31, 35, 6, 6),
  acre("S03", 43, 35, 6, 6),
  acre("S04", 13, 41, 6, 6),
  acre("S05", 25, 41, 6, 6),
  acre("S06", 31, 41, 6, 6),
  acre("S07", 37, 41, 6, 6),
  acre("S08", 43, 41, 6, 6),
];

export const LOOSE_WILD_TILES: readonly { readonly tx: number; readonly ty: number }[] = [];

export type AcreId = string;

const BY_ID = new Map<string, Acre>(ACRES.map((entry) => [entry.id, entry]));

const BY_TILE = new Map<string, Acre>();
for (const entry of ACRES) {
  for (let ty = entry.ty; ty < entry.ty + entry.height; ty += 1) {
    for (let tx = entry.tx; tx < entry.tx + entry.width; tx += 1) BY_TILE.set(`${tx},${ty}`, entry);
  }
}

export function acreById(id: string): Acre | null {
  return BY_ID.get(id) ?? null;
}

export function isAcreId(value: unknown): value is AcreId {
  return typeof value === "string" && BY_ID.has(value);
}

export function acreAtMapTile(tx: number, ty: number): Acre | null {
  return BY_TILE.get(`${tx},${ty}`) ?? null;
}

export const ACRE_NOT_YOURS = "This ground isn't yours yet.";
export const ACRE_TREELINE = "That's the treeline. Nothing can be built there.";

export type AcreGate =
  | { readonly ok: true }
  | { readonly ok: false; readonly reason: "not_owned"; readonly acre: Acre }
  | { readonly ok: false; readonly reason: "treeline" };

export function acreGate(tx: number, ty: number, owned: ReadonlySet<string>): AcreGate {
  if (!isWildMapTile(tx, ty)) return { ok: true };
  const found = acreAtMapTile(tx, ty);
  if (!found) return { ok: false, reason: "treeline" };
  if (!owned.has(found.id)) return { ok: false, reason: "not_owned", acre: found };
  return { ok: true };
}

/** Every wild square this farm hasn't bought. */
export function unownedAcreKeys(owned: ReadonlySet<string>): Set<string> {
  return new Set([...BY_TILE].filter(([square, entry]) => !owned.has(entry.id) && isWildMapTile(...(square.split(",").map(Number) as [number, number]))).map(([square]) => square));
}

export function acreGateMessage(gate: Exclude<AcreGate, { ok: true }>): string {
  return gate.reason === "treeline" ? ACRE_TREELINE : ACRE_NOT_YOURS;
}

export type AcreSource = "bought" | "grandfathered";

export interface OwnedAcre {
  readonly id: AcreId;
  readonly source: AcreSource;
}

export interface AcrePrice {
  readonly gold: number;
  readonly wood: number;
  readonly stone: number;
}

const ACRE_BASE_GOLD = 300;
const ACRE_GOLD_GROWTH = 1.2;
const ACRE_BASE_WOOD = 15;
const ACRE_WOOD_STEP = 3;
const ACRE_BASE_STONE = 5;
const ACRE_STONE_EVERY = 4;

export const ACRE_UPKEEP_GOLD = 40;

export function acrePrice(owned: number): AcrePrice {
  const count = Math.max(0, Math.floor(Number.isFinite(owned) ? owned : 0));
  return {
    gold: Math.round((ACRE_BASE_GOLD * ACRE_GOLD_GROWTH ** count) / 50) * 50,
    wood: ACRE_BASE_WOOD + ACRE_WOOD_STEP * count,
    stone: ACRE_BASE_STONE + Math.floor(count / ACRE_STONE_EVERY),
  };
}

export interface StackAcresAcresView {
  owned: AcreId[];
  price: AcrePrice | null;
  upkeepEach: number;
}

export function acresView(owned: readonly OwnedAcre[]): StackAcresAcresView {
  const ids = [...new Set(owned.map((entry) => entry.id))].sort();
  return {
    owned: ids,
    price: ids.length >= ACRES.length ? null : acrePrice(ids.length),
    upkeepEach: ACRE_UPKEEP_GOLD,
  };
}

export function boughtAcreCount(acres: readonly OwnedAcre[]): number {
  return acres.filter((entry) => entry.source === "bought").length;
}
