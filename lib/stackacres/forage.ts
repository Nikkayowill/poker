/**
 * What the Homestead's bushes give. Nothing is rolled, and the server's version-guarded write on the bush decides
 * who picked first, so a retry can't pay twice.
 */

import { ENERGY_REGEN_CAP } from "./energy";

export const FORAGE_NODE_IDS = [
  "homestead-1",
  "homestead-2",
  "homestead-3",
  "homestead-4",
] as const;

export type ForageNodeId = (typeof FORAGE_NODE_IDS)[number];

export function isForageNodeId(value: string): value is ForageNodeId {
  return (FORAGE_NODE_IDS as readonly string[]).includes(value);
}

export const FORAGE_BERRIES_PER_PICK = 2;
export const BERRY_ENERGY = 4;

export function forageEnergyGain(level: number): number {
  return Math.max(0, Math.min(FORAGE_BERRIES_PER_PICK * BERRY_ENERGY, ENERGY_REGEN_CAP - level));
}

export const FORAGE_REGROW_MS = 6 * 60 * 1000;

export interface ForageNodeState {
  readonly picks: number;
  readonly pickedAt: string | null;
}

export function freshForageNodeState(): ForageNodeState {
  return { picks: 0, pickedAt: null };
}

export function forageNodeReadyAt(state: ForageNodeState): number | null {
  if (state.pickedAt === null) return null;
  const picked = Date.parse(state.pickedAt);
  return Number.isFinite(picked) ? picked + FORAGE_REGROW_MS : null;
}

export function isForageNodeReady(state: ForageNodeState, now: Date): boolean {
  const readyAt = forageNodeReadyAt(state);
  return readyAt === null || readyAt <= now.getTime();
}

export function forageNodeRespawnProgress(state: ForageNodeState, now: Date): number | null {
  if (state.pickedAt === null) return null;
  const picked = Date.parse(state.pickedAt);
  if (!Number.isFinite(picked)) return 1;
  return Math.min(1, Math.max(0, (now.getTime() - picked) / FORAGE_REGROW_MS));
}

export interface ForagePickResult {
  readonly nextState: ForageNodeState;
  readonly berries: number;
}

export function pickForageNode(state: ForageNodeState, now: Date): ForagePickResult | null {
  if (!isForageNodeReady(state, now)) return null;
  return {
    nextState: { picks: state.picks + 1, pickedAt: now.toISOString() },
    berries: FORAGE_BERRIES_PER_PICK,
  };
}

export interface ForageNodeSnapshot {
  readonly nodeId: ForageNodeId;
  readonly ready: boolean;
  readonly respawnProgress: number | null;
}

export function forageNodeSnapshot(
  nodeId: ForageNodeId,
  state: ForageNodeState,
  now: Date,
): ForageNodeSnapshot {
  return {
    nodeId,
    ready: isForageNodeReady(state, now),
    respawnProgress: forageNodeRespawnProgress(state, now),
  };
}
