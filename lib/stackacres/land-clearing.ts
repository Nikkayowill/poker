/**
 * Clearing land, which is how land is taken: you walk onto it and cut down
 * what is standing there. Nobody sells you a field.
 *
 * Each claimable sector carries a fixed set of obstacles, and so do the
 * Crop Fields, which start overgrown. Every swing pays
 * out what it breaks (Wood from trees and scrub, Stone from boulders) and
 * costs a little energy, so an area is several sittings of real work. The
 * whole sector opens the moment its last obstacle goes down, for no Gold at
 * all.
 *
 * Pure, same split as ./wood.ts: this knows one obstacle's stored state and
 * `now`. The guarded write in lib/server/stackacres-store.ts decides what
 * actually landed, and the scene decides where each obstacle stands.
 */

import { AXE_DAMAGE, type AxeLevel } from "./axe";
import { STONE_NODES_ON_A_MAP } from "./stone-nodes";
import type { TreeThickness } from "./tree-nodes";
import { WOOD_FELL_BONUS_BY_THICKNESS, WOOD_PER_HIT_BY_THICKNESS } from "./wood";
import type { MachineRawItem } from "./machine-items";
import type { SectorId } from "./sectors";
import { seededRandom } from "./world";

/** Energy one swing costs. A full waiting-regen bar (50) is 25 swings, so a
 *  sector is a few sittings unless the player eats. */
export const LAND_SWING_ENERGY = 2;

export const TOO_TIRED_TO_CLEAR = "You're worn out. Eat something, or sleep once it's evening.";

export type LandObstacleKind = "tree" | "boulder" | "scrub";

interface LandObstacleDef {
  /** Swings to break it. */
  readonly hits: number;
  /** What breaking it pays into the barn, or null for nothing. */
  readonly item: MachineRawItem | null;
  /** Per landed swing. */
  readonly perHit: number;
  /** Extra on the swing that finishes it. */
  readonly clearBonus: number;
  /** What the popup calls it. */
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

/**
 * The two sectors this mechanic knows how to take, plus the real Far Field
 * map. Far Field coordinates are dealt by ./far-field-obstacles.ts and the
 * cleared state is reusable for beds, buildings and livestock.
 */
export const CLEARABLE_SECTORS = ["wallow", "oxfields"] as const satisfies readonly SectorId[];
export type ClearableSectorId = (typeof CLEARABLE_SECTORS)[number];

export function isClearableSector(value: string): value is ClearableSectorId {
  return (CLEARABLE_SECTORS as readonly string[]).includes(value);
}

/**
 * Everywhere obstacles stand: the two sectors, and the Crop Fields.
 *
 * The Crop Fields are not a sector (./sectors.ts says why) and are yours from
 * the start, so clearing them opens nothing. What they give is room: the field
 * starts overgrown, every square something stands on is a square the hoe
 * cannot break, and the work of clearing it pays Wood and Stone.
 */
export const CLEARING_GROUNDS = [...CLEARABLE_SECTORS, "cropfields", "empire"] as const;
export type ClearingGround = (typeof CLEARING_GROUNDS)[number];
/** Legacy sector/ground iteration used by the old sector progress and board math. */
export const LEGACY_CLEARING_GROUNDS = [...CLEARABLE_SECTORS, "cropfields"] as const;

/** How much stands on each one, and in what mix. The Pasture is the bigger
 *  field and the later rung, so it is the longer job. The Crop Fields cover
 *  the wild ground south and east of the Homestead yard, so theirs is the
 *  largest mix and is heavy on two-swing scrub. */
const GROUND_MIX: Readonly<Record<ClearingGround, Readonly<Record<LandObstacleKind, number>>>> = {
  wallow: { tree: 12, boulder: 6, scrub: 6 },
  oxfields: { tree: 16, boulder: 9, scrub: 5 },
  cropfields: { tree: 24, boulder: 20, scrub: 44 },
  empire: { tree: 34, boulder: 18, scrub: 52 },
};

/**
 * The obstacle list for one ground: ids and kinds only, shuffled by a seed of
 * its own name so the mix is scattered rather than sorted into
 * blocks. Where each one STANDS is the map's business (it is the only
 * thing that knows which tiles are free): the scene deals the sectors', and
 * ./crop-field-obstacles.ts deals the Crop Fields', which the server reads
 * too because it decides where the hoe may go.
 */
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

/** Stable ids and locations for the few weeds in Ray's Kitchen Garden. */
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

/**
 * Whether the farmer can walk up to this obstacle and swing at it. Only the Crop Fields' overgrowth
 * stands on a map: ./crop-field-obstacles.ts deals every piece of it round the Homestead's yard and the
 * scene draws that deal. The two sectors' lists stand nowhere since their maps went (see
 * CLEARABLE_SECTORS), so a swing at one is refused. land-clearing.test.ts holds this to the deal.
 */
export function isLandObstacleOnAMap(obstacle: LandObstacle): boolean {
  return obstacle.ground === "cropfields";
}

/** One obstacle's stored state, as much as the pure math needs. */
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

/** What one swing does. Null when the obstacle is already down: unlike a
 *  tree, nothing here grows back, so there is no second cycle to start. */
export function swingAtLandObstacle(
  kind: LandObstacleKind,
  state: LandObstacleState,
  now: Date,
  damage = 1,
  thickness?: TreeThickness,
): LandSwingResult | null {
  if (isLandObstacleCleared(state)) return null;
  const def = LAND_OBSTACLE_DEFS[kind];
  // Paid per point taken off, so a better axe saves swings, never Wood.
  const dealt = Math.min(Math.max(1, Math.trunc(damage)), Math.max(1, state.hitsRemaining));
  const hitsRemaining = state.hitsRemaining - dealt;
  const cleared = hitsRemaining <= 0;
  // A tree pays by its trunk, the same as a Homestead tree (./wood.ts); anything else pays its own flat rate.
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

/** What the rest of an obstacle's swings will pay. Nothing once it is down. */
function landObstacleYieldLeft(kind: LandObstacleKind, state: LandObstacleState): number {
  if (isLandObstacleCleared(state)) return 0;
  const def = LAND_OBSTACLE_DEFS[kind];
  return def.item === null ? 0 : def.perHit * state.hitsRemaining + def.clearBonus;
}

/**
 * Stone this farm can still break out of the boulders on the map, off its stored obstacle states (an
 * obstacle with no row has never been touched, so it is whole). Boulders never grow back, so this only
 * goes down, and the Daily Farm Board reads it so it never asks for Stone the land no longer holds. A
 * Mine boulder back on a map grows back, so then there is no end to it.
 */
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

/** What one swing takes off an obstacle of this kind. Trees and scrub take the
 *  axe (./axe.ts); a boulder takes the pick, which has no levels yet. */
export function landSwingDamage(kind: LandObstacleKind, axeLevel: AxeLevel): number {
  return kind === "boulder" ? 1 : AXE_DAMAGE[axeLevel];
}

/** What one obstacle looks like to the client. */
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

/** How far a sector's clearing has got, off whatever snapshots exist. An
 *  obstacle with no row yet has never been touched, so it counts as standing. */
export function landClearingProgress(
  sector: ClearableSectorId,
  snapshots: readonly Pick<LandObstacleSnapshot, "id" | "cleared">[],
): { readonly cleared: number; readonly total: number; readonly done: boolean } {
  const down = new Set(snapshots.filter((snapshot) => snapshot.cleared).map((snapshot) => snapshot.id));
  const total = LAND_OBSTACLES[sector].length;
  const cleared = LAND_OBSTACLES[sector].filter((obstacle) => down.has(obstacle.id)).length;
  return { cleared, total, done: cleared >= total };
}

/** The whole job in one phrase: "9 of 24 cleared". */
export function landClearingLine(progress: { cleared: number; total: number }): string {
  return `${progress.cleared} of ${progress.total} cleared`;
}

/** One obstacle's state as the client holds it: off the snapshot list it was
 *  last handed, or fresh when it has never been touched. Same "an obstacle
 *  with no row yet is standing" rule `landClearingProgress` takes. */
export function landObstacleStateOf(
  snapshots: readonly LandObstacleSnapshot[],
  obstacle: LandObstacle,
): LandObstacleState {
  const snapshot = snapshots.find((candidate) => candidate.id === obstacle.id);
  if (!snapshot) return freshLandObstacleState(obstacle.kind);
  return { hitsRemaining: snapshot.hitsRemaining, clearedAt: snapshot.cleared ? "optimistic" : null };
}

/** The same list with one obstacle moved on, for an optimistic guess. */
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
