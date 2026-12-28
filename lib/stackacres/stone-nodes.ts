/**
 * The yard's boulders, which come back. Wild boulders never do, so without these a farm could spend its last Stone
 * and be unable to finish the town. Saved per farm beside the land obstacles.
 */

import type { LandObstacleState } from "./land-clearing";

export const HITS_TO_BREAK = 4;

export const REGROW_MS = 18 * 60 * 1000;

export const STONE_PER_SWING = 2;

/** Saved per farm and tagged in the Homestead's area.json, so an id must not be renamed. */
export const STONE_NODE_IDS = ["stone:mine-1", "stone:mine-2", "stone:mine-3", "stone:mine-4", "stone:mine-5"] as const;
export type StoneNodeId = (typeof STONE_NODE_IDS)[number];

export function isStoneNodeId(value: string): value is StoneNodeId {
  return (STONE_NODE_IDS as readonly string[]).includes(value);
}

export function freshStoneNodeState(): LandObstacleState {
  return { hitsRemaining: HITS_TO_BREAK, clearedAt: null };
}

function brokenFor(state: LandObstacleState, now: Date): number | null {
  if (state.clearedAt === null) return null;
  const broken = Date.parse(state.clearedAt);
  return Number.isFinite(broken) ? now.getTime() - broken : REGROW_MS;
}

function standingState(state: LandObstacleState, now: Date): LandObstacleState | null {
  const elapsed = brokenFor(state, now);
  if (elapsed === null) return state;
  return elapsed >= REGROW_MS ? freshStoneNodeState() : null;
}

interface MiningSwing {
  readonly nextState: LandObstacleState;
  readonly item: "stone";
  readonly quantity: number;
  readonly cleared: boolean;
}

/** Null while the boulder is still coming back. */
export function swingAtStoneNode(state: LandObstacleState, now: Date): MiningSwing | null {
  const standing = standingState(state, now);
  if (!standing) return null;
  const hitsRemaining = Math.max(0, standing.hitsRemaining - 1);
  const cleared = hitsRemaining === 0;
  return {
    nextState: { hitsRemaining, clearedAt: cleared ? now.toISOString() : null },
    item: "stone",
    quantity: STONE_PER_SWING,
    cleared,
  };
}

export interface StoneNodeSnapshot {
  readonly nodeId: StoneNodeId;
  readonly ready: boolean;
  readonly hitsRemaining: number;
  readonly respawnProgress: number | null;
}

export function stoneNodeSnapshot(nodeId: StoneNodeId, state: LandObstacleState, now: Date): StoneNodeSnapshot {
  const standing = standingState(state, now);
  const elapsed = brokenFor(state, now);
  return {
    nodeId,
    ready: standing !== null,
    hitsRemaining: (standing ?? state).hitsRemaining,
    respawnProgress: elapsed === null ? null : Math.min(1, Math.max(0, elapsed / REGROW_MS)),
  };
}
