/**
 * Berries: what the Homestead's bushes give.
 *
 * A bush is a snack, not a seed bin. Picking one eats a couple of berries on the
 * spot and gives back a little energy (./energy.ts), so a tired farmer can keep
 * swinging the axe without a trip to the kitchen. Berries are small on purpose:
 * they only lift energy as far as the regen cap (half full). Going past that is
 * what cooked food is for. Nothing is carried, so there is nothing to store, sell
 * or plant, and no Gold moves in either direction.
 *
 * Seed comes from Ray's starter pouch, Cora's stall in town (./seed-seller.ts)
 * and the crops themselves.
 *
 * A FIXED WORLD NODE, same shape ./tree-nodes.ts and ./stone-nodes.ts take:
 * four of the Homestead's own berry bushes, already drawn, tagged
 * `forage:<id>` in public/stackacres-td/areas/homestead/area.json. Every
 * other bush on every map stays scenery.
 *
 * Nothing is rolled, so the client can show the energy the instant a bush is
 * tapped (./optimistic-actions.ts) and a retried request can never pay twice:
 * the server's version-guarded write on the bush decides who picked first.
 *
 * Pure and renderer-free, same split every other StackAcres model file
 * keeps: `now` always arrives as a parameter, nothing here reads a clock or
 * touches the database.
 */

import { ENERGY_REGEN_CAP } from "./energy";

/** The four Homestead bushes that carry berries in the art (`p128_0`,
 *  `p129_0`, `p131_0`, `p135_0`): the bare four stay scenery, so "has
 *  something on it" is readable off the drawing without a badge. Hand-picked
 *  rather than derived from art metadata, the same posture
 *  ./tree-nodes.ts states at length. */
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

/** Berries one pick eats. */
export const FORAGE_BERRIES_PER_PICK = 2;
/** Energy each berry gives. */
export const BERRY_ENERGY = 4;

/**
 * The energy a pick gives at energy `level`: the berries' worth, but never past the regen cap, so berries top a
 * farmer up to half and the kitchen's food does the rest. Zero when already at or past the cap.
 */
export function forageEnergyGain(level: number): number {
  return Math.max(0, Math.min(FORAGE_BERRIES_PER_PICK * BERRY_ENERGY, ENERGY_REGEN_CAP - level));
}

/** How long a picked bush takes to bear berries again. */
export const FORAGE_REGROW_MS = 6 * 60 * 1000;

/** One bush's persisted state. `picks` only ever counts up. */
export interface ForageNodeState {
  /** How many times this bush has been picked, ever. */
  readonly picks: number;
  /** When it was last picked, or null for a bush nobody has touched. */
  readonly pickedAt: string | null;
}

/** An untouched bush, full of berries. */
export function freshForageNodeState(): ForageNodeState {
  return { picks: 0, pickedAt: null };
}

/** The instant a picked bush bears berries again, or null while it never has
 *  been picked. */
export function forageNodeReadyAt(state: ForageNodeState): number | null {
  if (state.pickedAt === null) return null;
  const picked = Date.parse(state.pickedAt);
  return Number.isFinite(picked) ? picked + FORAGE_REGROW_MS : null;
}

/** Whether this bush can be picked right now. */
export function isForageNodeReady(state: ForageNodeState, now: Date): boolean {
  const readyAt = forageNodeReadyAt(state);
  return readyAt === null || readyAt <= now.getTime();
}

/** 0..1 while a picked bush is coming back, 1 once it is ready, null for one
 *  that was never picked -- the same three-way answer
 *  ./wood.ts's `woodNodeRespawnProgress` gives. */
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

/**
 * What one pick takes off a bush, or null when it is bare right now.
 *
 * Null is a refusal, not an error, exactly like `swingAtWoodNode` returning
 * null on a felled tree: the server treats it as a tap that landed a moment
 * too late and answers with an unchanged farm.
 */
export function pickForageNode(state: ForageNodeState, now: Date): ForagePickResult | null {
  if (!isForageNodeReady(state, now)) return null;
  return {
    nextState: { picks: state.picks + 1, pickedAt: now.toISOString() },
    berries: FORAGE_BERRIES_PER_PICK,
  };
}

/** What the client needs to draw one bush: whether it can be picked, and how
 *  far along its regrow clock is. */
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
