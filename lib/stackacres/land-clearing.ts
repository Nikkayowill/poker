/**
 * Clearing land, which is how land is taken: cut down what is standing on it. The sector opens when its last
 * obstacle goes down.
 */

import { AXE_DAMAGE, type AxeLevel } from "./axe";
import type { TreeThickness } from "./tree-nodes";
import { WOOD_FELL_BONUS_BY_THICKNESS, WOOD_PER_HIT_BY_THICKNESS } from "./wood";
import type { MachineRawItem } from "./machine-items";
import type { SectorId } from "./sectors";
import { mulberry32 } from "@/lib/seeded-random";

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

const CLEARABLE_SECTORS = ["wallow", "oxfields"] as const satisfies readonly SectorId[];
type ClearableSectorId = (typeof CLEARABLE_SECTORS)[number];

export function isClearableSector(value: string): value is ClearableSectorId {
  return (CLEARABLE_SECTORS as readonly string[]).includes(value);
}

export const CLEARING_GROUNDS = [...CLEARABLE_SECTORS, "cropfields", "empire"] as const;
export type ClearingGround = (typeof CLEARING_GROUNDS)[number];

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
  const random = mulberry32(ground.length * 0x9e3779b1 + kinds.length);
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

// Stable IDs tied to former solid scenery. No existing bed or building can occupy these tiles.
function debris(kind: LandObstacleKind, tiles: [number, number][]) {
  return tiles.map(([tx, ty]) => ({ id: `yard-${kind}-${tx}-${ty}`, kind, tx, ty }));
}

export const YARD_DEBRIS = [
  ...debris("tree", [[5, 12], [31, 16], [37, 18], [44, 17], [48, 20], [23, 27], [8, 30], [15, 33], [39, 26], [54, 4], [57, 5], [38, 7]]),
  ...debris("boulder", [[8, 13], [30, 18], [40, 19], [47, 18], [26, 28], [11, 29], [5, 33], [49, 10], [38, 5], [17, 32]]),
  ...debris("scrub", [[6, 13], [7, 12], [28, 16], [29, 17], [32, 18], [33, 16], [34, 19], [36, 20], [39, 17], [42, 18], [45, 19], [46, 17], [48, 19], [35, 26], [37, 25], [22, 26], [24, 27], [27, 29], [28, 28], [29, 30], [7, 29], [9, 30], [10, 32], [6, 32], [14, 34], [16, 33], [51, 5], [39, 6], [29, 11], [35, 8], [57, 20], [59, 26]]),
];

/** The eastern and southern extension is a large owned design canvas. It starts wooded so the
 * first few days have a satisfying clear-and-build rhythm, while every tree has a stable save id. */
const EXPANSION_DEBRIS: { id: string; kind: LandObstacleKind; tx: number; ty: number }[] = [];
for (let ty = 7; ty < 70; ty += 4) {
  for (let tx = 7; tx < 94; tx += 5) {
    if (tx < 64 && ty < 53) continue;
    const hash = (tx * 37 + ty * 61 + tx * ty * 11) % 100;
    if (hash >= 58) continue;
    const index = EXPANSION_DEBRIS.length;
    const kind: LandObstacleKind = index % 11 === 0 ? "boulder" : index % 5 === 0 ? "scrub" : "tree";
    EXPANSION_DEBRIS.push({ id: `yard-expansion-${kind}-${tx}-${ty}`, kind, tx, ty });
  }
}

YARD_DEBRIS.push(...EXPANSION_DEBRIS);

export const WILD_LAND_OBSTACLES: readonly LandObstacle[] = dealObstacles("cropfields");

export const LAND_OBSTACLES: Readonly<Record<ClearingGround, readonly LandObstacle[]>> = {
  wallow: dealObstacles("wallow"),
  oxfields: dealObstacles("oxfields"),
  cropfields: [
    ...WILD_LAND_OBSTACLES,
    ...YARD_DEBRIS.map(({ id, kind }): LandObstacle => ({ id, kind, ground: "cropfields" })),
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

export interface LandObstacleState {
  readonly hitsRemaining: number;
  readonly clearedAt: string | null;
}

export function freshLandObstacleState(kind: LandObstacleKind): LandObstacleState {
  return { hitsRemaining: LAND_OBSTACLE_DEFS[kind].hits, clearedAt: null };
}

function isLandObstacleCleared(state: LandObstacleState): boolean {
  return state.clearedAt !== null;
}

interface LandSwingResult {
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
