import type { TreeThickness } from "./tree-nodes";

/** Wood from chopping trees, as pure math over a node's stored state. */

export const WOOD_HITS_TO_FELL = 3;

export const WOOD_RESPAWN_MS = 8 * 60 * 1000;

export const WOOD_PER_HIT = 2;
export const WOOD_FELL_BONUS = 2;

export const WOOD_PER_HIT_BY_THICKNESS: Readonly<Record<TreeThickness, number>> = { thin: 1, medium: WOOD_PER_HIT, thick: 3 };
export const WOOD_FELL_BONUS_BY_THICKNESS: Readonly<Record<TreeThickness, number>> = { thin: 1, medium: WOOD_FELL_BONUS, thick: 4 };

export interface WoodNodeState {
  readonly hitsRemaining: number;
  readonly felledAt: string | null;
}

export function freshWoodNodeState(): WoodNodeState {
  return { hitsRemaining: WOOD_HITS_TO_FELL, felledAt: null };
}

export function isWoodNodeFelled(state: WoodNodeState): boolean {
  return state.felledAt !== null;
}

export function woodNodeReadyAt(state: WoodNodeState): number | null {
  if (state.felledAt === null) return null;
  const felled = Date.parse(state.felledAt);
  return Number.isFinite(felled) ? felled + WOOD_RESPAWN_MS : null;
}

/**
 * The server re-checks this at write time under the row's version, so a stale client read can never
 * double-collect.
 */
export function isWoodNodeChoppable(state: WoodNodeState, now: Date): boolean {
  const readyAt = woodNodeReadyAt(state);
  return readyAt === null || readyAt <= now.getTime();
}

export function woodNodeRespawnProgress(state: WoodNodeState, now: Date): number | null {
  if (state.felledAt === null) return null;
  const felled = Date.parse(state.felledAt);
  if (!Number.isFinite(felled)) return 1;
  const elapsed = now.getTime() - felled;
  return Math.min(1, Math.max(0, elapsed / WOOD_RESPAWN_MS));
}

export interface WoodSwingResult {
  readonly nextState: WoodNodeState;
  readonly woodGained: number;
  readonly felled: boolean;
}

export function swingAtWoodNode(
  state: WoodNodeState,
  now: Date,
  damage = 1,
  thickness: TreeThickness = "medium",
): WoodSwingResult | null {
  if (!isWoodNodeChoppable(state, now)) return null;

  const standing: WoodNodeState = isWoodNodeFelled(state) ? freshWoodNodeState() : state;

  const dealt = Math.min(Math.max(1, Math.trunc(damage)), Math.max(1, standing.hitsRemaining));
  const hitsRemaining = standing.hitsRemaining - dealt;
  const felled = hitsRemaining <= 0;
  const woodGained = WOOD_PER_HIT_BY_THICKNESS[thickness] * dealt + (felled ? WOOD_FELL_BONUS_BY_THICKNESS[thickness] : 0);

  const nextState: WoodNodeState = felled
    ? { hitsRemaining: 0, felledAt: now.toISOString() }
    : { hitsRemaining, felledAt: null };

  return { nextState, woodGained, felled };
}

export interface WoodNodeSnapshot {
  readonly nodeId: string;
  readonly ready: boolean;
  readonly hitsRemaining: number;
  readonly respawnProgress: number | null;
}

export function woodNodeSnapshot(nodeId: string, state: WoodNodeState, now: Date): WoodNodeSnapshot {
  return {
    nodeId,
    ready: isWoodNodeChoppable(state, now),
    hitsRemaining: state.hitsRemaining,
    respawnProgress: woodNodeRespawnProgress(state, now),
  };
}
