/**
 * Clearing land, which is how land is taken: cut down what is standing on it. The sector opens when its last
 * obstacle goes down.
 */

import { AXE_DAMAGE, type AxeLevel } from "./axe";
import { STONE_NODES_ON_A_MAP } from "./stone-nodes";
import type { TreeThickness } from "./tree-nodes";
import { WOOD_FELL_BONUS_BY_THICKNESS, WOOD_PER_HIT_BY_THICKNESS } from "./wood";
import type { MachineRawItem } from "./machine-items";
import type { SectorId } from "./sectors";
import { seededRandom } from "./world";

export const LAND_SWING_ENERGY = 2;

export const TOO_TIRED_TO_CLEAR = "You're worn out. Eat something, or sleep once it's evening.";

export type LandObstacleKind = "tree" | "boulder" | "scrub";

interface LandObstacleDef {
  readonly hits: number;
  readonly item: MachineRawItem | null;
  readonly perHit: number;
  readonly clearBonus: number;
  readonly label: string;
}

export const LAND_OBSTACLE_DEFS: Readonly<Record<LandObstacleKind, LandObstacleDef>> = {
  tree: { hits: 4, item: "wood", perHit: 2, clearBonus: 2, label: "Tree" },
  boulder: { hits: 5, item: "stone", perHit: 2, clearBonus: 2, label: "Boulder" },
  scrub: { hits: 2, item: "wood", perHit: 2, clearBonus: 0, label: "Scrub" },
};

export interface LandObstacle {
  readonly id: string;
  readonly kind: LandObstacleKind;
  readonly ground: ClearingGround;
}

export const CLEARABLE_SECTORS = ["wallow", "oxfields"] as const satisfies readonly SectorId[];
export type ClearableSectorId = (typeof CLEARABLE_SECTORS)[number];

export function isClearableSector(value: string): value is ClearableSectorId {
  return (CLEARABLE_SECTORS as readonly string[]).includes(value);
}

export const CLEARING_GROUNDS = [...CLEARABLE_SECTORS, "cropfields", "empire"] as const;
export type ClearingGround = (typeof CLEARING_GROUNDS)[number];
export const LEGACY_CLEARING_GROUNDS = [...CLEARABLE_SECTORS, "cropfields"] as const;

const GROUND_MIX: Readonly<Record<ClearingGround, Readonly<Record<LandObstacleKind, number>>>> = {
  wallow: { tree: 12, boulder: 6, scrub: 6 },
  oxfields: { tree: 16, boulder: 9, scrub: 5 },
  cropfields: { tree: 24, boulder: 20, scrub: 44 },
  empire: { tree: 34, boulder: 18, scrub: 52 },
};

function dealObstacles(ground: ClearingGround): LandObstacle[] {
  const mix = GROUND_MIX[ground];
  const kinds: LandObstacleKind[] = [];
  for (const kind of ["tree", "boulder", "scrub"] as const) {
    for (let i = 0; i < mix[kind]; i += 1) kinds.push(kind);
  }
  const random = seededRandom(ground.length * 0x9e3779b1 + kinds.length);
  for (let i = kinds.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [kinds[i], kinds[j]] = [kinds[j], kinds[i]];
  }
  return kinds.map((kind, i) => ({
    id: `${ground}-${String(i + 1).padStart(2, "0")}`,
    kind,
    ground,
  }));
}

export const KITCHEN_GARDEN_WEEDS = [
  { id: "garden-weed-1", tx: 5, ty: 15 },
  { id: "garden-weed-2", tx: 8, ty: 17 },
  { id: "garden-weed-3", tx: 10, ty: 15 },
] as const;

export const WILD_LAND_OBSTACLES: readonly LandObstacle[] = dealObstacles("cropfields");

export const LAND_OBSTACLES: Readonly<Record<ClearingGround, readonly LandObstacle[]>> = {
  wallow: dealObstacles("wallow"),
  oxfields: dealObstacles("oxfields"),
  cropfields: [
    ...WILD_LAND_OBSTACLES,
    ...KITCHEN_GARDEN_WEEDS.map(({ id }): LandObstacle => ({ id, kind: "scrub", ground: "cropfields" })),
  ],
  empire: dealObstacles("empire"),
};

const BY_ID = new Map<string, LandObstacle>(
  CLEARING_GROUNDS.flatMap((ground) => LAND_OBSTACLES[ground].map((obstacle) => [obstacle.id, obstacle] as const)),
);

export function landObstacle(id: string): LandObstacle | null {
  return BY_ID.get(id) ?? null;
}

export function isLandObstacleOnAMap(obstacle: LandObstacle): boolean {
  return obstacle.ground === "cropfields";
}

export interface LandObstacleState {
  readonly hitsRemaining: number;
  readonly clearedAt: string | null;
}

export function freshLandObstacleState(kind: LandObstacleKind): LandObstacleState {
  return { hitsRemaining: LAND_OBSTACLE_DEFS[kind].hits, clearedAt: null };
}

export function isLandObstacleCleared(state: LandObstacleState): boolean {
  return state.clearedAt !== null;
}

export interface LandSwingResult {
  readonly nextState: LandObstacleState;
  readonly item: MachineRawItem | null;
  readonly quantity: number;
  readonly cleared: boolean;
}

export function swingAtLandObstacle(
  kind: LandObstacleKind,
  state: LandObstacleState,
  now: Date,
  damage = 1,
  thickness?: TreeThickness,
): LandSwingResult | null {
  if (isLandObstacleCleared(state)) return null;
  const def = LAND_OBSTACLE_DEFS[kind];
  const dealt = Math.min(Math.max(1, Math.trunc(damage)), Math.max(1, state.hitsRemaining));
  const hitsRemaining = state.hitsRemaining - dealt;
  const cleared = hitsRemaining <= 0;
  const perHit = kind === "tree" && thickness ? WOOD_PER_HIT_BY_THICKNESS[thickness] : def.perHit;
  const clearBonus = kind === "tree" && thickness ? WOOD_FELL_BONUS_BY_THICKNESS[thickness] : def.clearBonus;
  const quantity = def.item === null ? 0 : perHit * dealt + (cleared ? clearBonus : 0);
  return {
    nextState: cleared ? { hitsRemaining: 0, clearedAt: now.toISOString() } : { hitsRemaining, clearedAt: null },
    item: def.item,
    quantity,
    cleared,
  };
}

function landObstacleYieldLeft(kind: LandObstacleKind, state: LandObstacleState): number {
  if (isLandObstacleCleared(state)) return 0;
  const def = LAND_OBSTACLE_DEFS[kind];
  return def.item === null ? 0 : def.perHit * state.hitsRemaining + def.clearBonus;
}

export function stoneLeftToBreak(states: Readonly<Record<string, LandObstacleState>>): number {
  if (STONE_NODES_ON_A_MAP.length > 0) return Number.POSITIVE_INFINITY;
  let left = 0;
  for (const ground of LEGACY_CLEARING_GROUNDS) {
    for (const obstacle of LAND_OBSTACLES[ground]) {
      if (!isLandObstacleOnAMap(obstacle) || LAND_OBSTACLE_DEFS[obstacle.kind].item !== "stone") continue;
      left += landObstacleYieldLeft(obstacle.kind, states[obstacle.id] ?? freshLandObstacleState(obstacle.kind));
    }
  }
  return left;
}

export function landSwingDamage(kind: LandObstacleKind, axeLevel: AxeLevel): number {
  return kind === "boulder" ? 1 : AXE_DAMAGE[axeLevel];
}

export interface LandObstacleSnapshot {
  readonly id: string;
  readonly ground: ClearingGround;
  readonly kind: LandObstacleKind;
  readonly hitsRemaining: number;
  readonly cleared: boolean;
}

export function landObstacleSnapshot(obstacle: LandObstacle, state: LandObstacleState): LandObstacleSnapshot {
  return {
    id: obstacle.id,
    ground: obstacle.ground,
    kind: obstacle.kind,
    hitsRemaining: state.hitsRemaining,
    cleared: isLandObstacleCleared(state),
  };
}

export function landClearingProgress(
  sector: ClearableSectorId,
  snapshots: readonly Pick<LandObstacleSnapshot, "id" | "cleared">[],
): { readonly cleared: number; readonly total: number; readonly done: boolean } {
  const down = new Set(snapshots.filter((snapshot) => snapshot.cleared).map((snapshot) => snapshot.id));
  const total = LAND_OBSTACLES[sector].length;
  const cleared = LAND_OBSTACLES[sector].filter((obstacle) => down.has(obstacle.id)).length;
  return { cleared, total, done: cleared >= total };
}

export function landClearingLine(progress: { cleared: number; total: number }): string {
  return `${progress.cleared} of ${progress.total} cleared`;
}

export function landObstacleStateOf(
  snapshots: readonly LandObstacleSnapshot[],
  obstacle: LandObstacle,
): LandObstacleState {
  const snapshot = snapshots.find((candidate) => candidate.id === obstacle.id);
  if (!snapshot) return freshLandObstacleState(obstacle.kind);
  return { hitsRemaining: snapshot.hitsRemaining, clearedAt: snapshot.cleared ? "optimistic" : null };
}

export function withLandObstacleState(
  snapshots: readonly LandObstacleSnapshot[],
  obstacle: LandObstacle,
  next: LandObstacleState,
): LandObstacleSnapshot[] {
  const updated = landObstacleSnapshot(obstacle, next);
  const known = snapshots.some((candidate) => candidate.id === obstacle.id);
  if (!known) return [...snapshots, updated];
  return snapshots.map((candidate) => (candidate.id === obstacle.id ? updated : candidate));
}
