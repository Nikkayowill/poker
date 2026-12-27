import "server-only";
import {
  STONE_NODE_IDS,
  applyMiningSwing,
  effectiveNodeState,
  freshStoneNode,
  type StoneNodeId,
  type StoneNodeRow,
} from "@/lib/stackacres/stone-nodes";
import { addStackAcresSkillXp } from "./stackacres-skill-store";
import { adminClient } from "./supabase-admin";
import { adjustStackAcresInventory } from "./stackacres-store";
import { bumpStackAcresRevision } from "./stackacres-revision-store";

/** The Mine's Stone nodes are global rows, not one per profile: two players can race for a node's last swing. */

declare global {
  var __riverRoomStackAcresStoneNodes: Map<StoneNodeId, StoneNodeRow> | undefined;
}

function seedMemoryNodes(): Map<StoneNodeId, StoneNodeRow> {
  const map = new Map<StoneNodeId, StoneNodeRow>();
  for (const id of STONE_NODE_IDS) map.set(id, freshStoneNode(id));
  return map;
}

const memoryNodes = globalThis.__riverRoomStackAcresStoneNodes ?? seedMemoryNodes();
globalThis.__riverRoomStackAcresStoneNodes = memoryNodes;

export function resetStoneNodeStoreForTests(): void {
  memoryNodes.clear();
  for (const id of STONE_NODE_IDS) memoryNodes.set(id, freshStoneNode(id));
}

function stoneNodeFromRow(row: {
  node_id: string;
  hits_remaining: number;
  broken_at: string | null;
  version: number;
}): StoneNodeRow {
  return {
    nodeId: row.node_id as StoneNodeId,
    hitsRemaining: row.hits_remaining,
    brokenAt: row.broken_at,
    version: row.version,
  };
}

/** Global, so it cannot join the per-profile `stackacres_read_batch`. */
export async function readAllStoneNodes(now: Date): Promise<StoneNodeRow[]> {
  const supabase = adminClient();
  if (!supabase) {
    return STONE_NODE_IDS.map((nodeId) => effectiveNodeState(memoryNodes.get(nodeId) ?? freshStoneNode(nodeId), now));
  }

  const { data, error } = await supabase
    .from("homestead_stone_nodes")
    .select("node_id, hits_remaining, broken_at, version")
    .in("node_id", STONE_NODE_IDS);
  if (error) throw new Error(`Could not read the Mine's boulders: ${error.message}`);

  const byId = new Map((data ?? []).map((row) => [row.node_id, row]));
  return STONE_NODE_IDS.map((nodeId) => {
    const row = byId.get(nodeId);
    if (!row) throw new Error(`Could not read that boulder: ${nodeId} is missing`);
    return effectiveNodeState(stoneNodeFromRow(row), now);
  });
}

interface MineStoneNodeOutcome {
  /** False when the node was already broken: nothing was spent or paid. */
  readonly landed: boolean;
  readonly broke: boolean;
  readonly yield: number;
  readonly node: StoneNodeRow;
  /** The revision the commit produced; null when the swing did not land. */
  readonly revision: number | null;
}

function swingInMemory(nodeId: StoneNodeId, now: Date): Omit<MineStoneNodeOutcome, "revision"> {
  const effective = effectiveNodeState(memoryNodes.get(nodeId) ?? freshStoneNode(nodeId), now);
  const { node, broke, yield: gained } = applyMiningSwing(effective, now);
  if (gained === 0 && !broke) {
    // Kept even when the swing missed, so a regrow is recorded once.
    memoryNodes.set(nodeId, effective);
    return { landed: false, broke: false, yield: 0, node: effective };
  }
  memoryNodes.set(nodeId, node);
  return { landed: true, broke, yield: gained, node };
}

/** The swing, the Stone credit, the XP and the revision bump in one transaction: a swing that fails to pay rolls back. */
export async function mineStoneNodeForProfile(
  profileId: string,
  nodeId: StoneNodeId,
  now: Date,
  xp: { swing: number; finishing: number },
): Promise<MineStoneNodeOutcome> {
  const supabase = adminClient();
  if (!supabase) {
    const outcome = swingInMemory(nodeId, now);
    if (!outcome.landed) return { ...outcome, revision: null };
    await adjustStackAcresInventory(profileId, "stone", outcome.yield);
    const gained = xp.swing + (outcome.broke ? xp.finishing : 0);
    if (gained >= 1) await addStackAcresSkillXp(profileId, "forestry", gained);
    return { ...outcome, revision: await bumpStackAcresRevision(profileId) };
  }

  const { data, error } = await supabase
    .rpc("mine_stackacres_stone_node_with_xp", {
      p_profile_id: profileId,
      p_node_id: nodeId,
      // The RPC still takes the old swing grade; "sweet" is the one that pays STONE_PER_SWING.
      p_quality: "sweet",
      p_now: now.toISOString(),
      p_xp_swing: xp.swing,
      p_xp_break: xp.finishing,
    })
    .single();
  if (error) throw new Error(`Could not swing at that boulder: ${error.message}`);
  const result = data as {
    landed: boolean;
    broke: boolean;
    yield_amount: number;
    node_id: string;
    hits_remaining: number;
    broken_at: string | null;
    version: number;
    revision: number | string | null;
  };
  return {
    landed: result.landed,
    broke: result.broke,
    yield: result.yield_amount,
    node: stoneNodeFromRow(result),
    revision: result.revision === null ? null : Number(result.revision),
  };
}
