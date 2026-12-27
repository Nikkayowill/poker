/** The Mine's tagged boulders, tracked server-side. Each swing pays Stone at once. */

export const HITS_TO_BREAK = 4;

export const REGROW_MS = 18 * 60 * 1000;

export const STONE_PER_SWING = 2;

export const STONE_NODE_IDS = ["stone:mine-1", "stone:mine-2", "stone:mine-3"] as const;
export type StoneNodeId = (typeof STONE_NODE_IDS)[number];

export function isStoneNodeId(value: string): value is StoneNodeId {
  return (STONE_NODE_IDS as readonly string[]).includes(value);
}

export const STONE_NODES_ON_A_MAP: readonly StoneNodeId[] = [];

export function isStoneNodeOnAMap(nodeId: StoneNodeId): boolean {
  return STONE_NODES_ON_A_MAP.includes(nodeId);
}

export interface StoneNodeRow {
  readonly nodeId: StoneNodeId;
  readonly hitsRemaining: number;
  readonly brokenAt: string | null;
  readonly version: number;
}

export function freshStoneNode(nodeId: StoneNodeId): StoneNodeRow {
  return { nodeId, hitsRemaining: HITS_TO_BREAK, brokenAt: null, version: 0 };
}

export function hasRegrown(node: StoneNodeRow, now: Date): boolean {
  if (!node.brokenAt) return false;
  return now.getTime() - Date.parse(node.brokenAt) >= REGROW_MS;
}

/**
 * A broken node whose regrow time has passed reads as fresh. The write happens in the swing's guarded update, so
 * two players cannot both claim a regrow.
 */
export function effectiveNodeState(node: StoneNodeRow, now: Date): StoneNodeRow {
  if (hasRegrown(node, now)) return freshStoneNode(node.nodeId);
  return node;
}

export function isNodeMineable(node: StoneNodeRow, now: Date): boolean {
  const effective = effectiveNodeState(node, now);
  return effective.brokenAt === null && effective.hitsRemaining > 0;
}

export interface MiningSwingResult {
  readonly node: StoneNodeRow;
  readonly broke: boolean;
  readonly yield: number;
}

export function applyMiningSwing(
  node: StoneNodeRow,
  now: Date,
): MiningSwingResult {
  const effective = effectiveNodeState(node, now);
  if (effective.brokenAt !== null || effective.hitsRemaining <= 0) {
    return { node: effective, broke: false, yield: 0 };
  }
  const hitsRemaining = effective.hitsRemaining - 1;
  const broke = hitsRemaining <= 0;
  return {
    node: {
      nodeId: effective.nodeId,
      hitsRemaining: broke ? 0 : hitsRemaining,
      brokenAt: broke ? now.toISOString() : null,
      version: effective.version + 1,
    },
    broke,
    yield: STONE_PER_SWING,
  };
}

export interface StoneNodeSnapshot {
  readonly nodeId: StoneNodeId;
  readonly ready: boolean;
  readonly hitsRemaining: number;
  readonly respawnProgress: number | null;
}

export function stoneNodeRespawnProgress(node: StoneNodeRow, now: Date): number | null {
  if (node.brokenAt === null) return null;
  const broken = Date.parse(node.brokenAt);
  if (!Number.isFinite(broken)) return 1;
  const elapsed = now.getTime() - broken;
  return Math.min(1, Math.max(0, elapsed / REGROW_MS));
}

export function stoneNodeSnapshot(node: StoneNodeRow, now: Date): StoneNodeSnapshot {
  const effective = effectiveNodeState(node, now);
  return {
    nodeId: effective.nodeId,
    ready: isNodeMineable(effective, now),
    hitsRemaining: effective.hitsRemaining,
    respawnProgress: stoneNodeRespawnProgress(node, now),
  };
}
