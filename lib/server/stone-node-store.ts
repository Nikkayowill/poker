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

/**
 * Persistence for the Mine's three Stone nodes -- GLOBAL rows, not one per
 * profile, the one respect in which this store differs from every other
 * StackAcres store in this file's own convention: a boulder is a fixture of
 * the world, so two players racing the same node's last swing must not both
 * be able to break it.
 *
 * Same two-branch shape as every other StackAcres store:
 * a real Supabase project reaches `mine_stackacres_stone_node`, the
 * version-guarded compare-and-swap in the `stackacres_stone_nodes` migration;
 * an absent one falls back to an in-process Map, guarded the same way memory
 * mode guards every other "no real concurrency inside one process" store
 * here -- there is nothing to race within a single Node event loop turn, so
 * checking the effective state and writing the result back is equivalent to
 * the database's row lock.
 */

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

/** Test-only reset: every node back to fresh. */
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

/** Every Stone node's current state, in one round trip rather than one per
 *  `STONE_NODE_IDS` entry -- this is global, not per-profile, so it can't
 *  join `read_homestead_batch` (see that function's own header), but there
 *  is still only one table here, so there is no reason `view()` pays three
 *  round trips for it instead of one. */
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

export interface MineStoneNodeOutcome {
  /** False when the node was already broken and had not yet regrown -- the
   *  swing simply did not land, and nothing was spent or paid. */
  readonly landed: boolean;
  readonly broke: boolean;
  readonly yield: number;
  readonly node: StoneNodeRow;
}

/**
 * The one write that matters: one accepted swing against `nodeId`, applied
 * under the row's own version guard. See ./stackacres/stone-nodes.ts's
 * `applyMiningSwing` for the rule this store just persists.
 */
export async function mineStoneNode(
  nodeId: StoneNodeId,
  now: Date,
): Promise<MineStoneNodeOutcome> {
  const supabase = adminClient();
  if (!supabase) {
    const current = memoryNodes.get(nodeId) ?? freshStoneNode(nodeId);
    const effective = effectiveNodeState(current, now);
    const result = applyMiningSwing(effective, now);
    if (result.yield === 0 && !result.broke) {
      // Persist the (possibly just-regrown-then-immediately-checked) state
      // even on a no-op swing, so a subsequent read sees the same effective
      // state rather than re-deriving it from a stale `brokenAt`.
      memoryNodes.set(nodeId, effective);
      return { landed: false, broke: false, yield: 0, node: effective };
    }
    memoryNodes.set(nodeId, result.node);
    return { landed: true, broke: result.broke, yield: result.yield, node: result.node };
  }

  // The RPC still takes the old swing grade. "sweet" is the one that pays
  // STONE_PER_SWING, and every swing pays that now.
  const { data, error } = await supabase
    .rpc("mine_stackacres_stone_node", { p_node_id: nodeId, p_quality: "sweet", p_now: now.toISOString() })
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
  };
  return {
    landed: result.landed,
    broke: result.broke,
    yield: result.yield_amount,
    node: stoneNodeFromRow(result),
  };
}

export interface MineStoneForProfileOutcome extends MineStoneNodeOutcome {
  /** The revision the commit produced; null when the swing did not land and nothing changed. */
  readonly revision: number | null;
}

/**
 * `mineStoneNode`, plus the Stone credit and this profile's revision bump in the same transaction
 * (`mine_stackacres_stone_node_for_profile`). A landed swing that fails to pay now rolls back whole
 * instead of spending the boulder's hit for nothing.
 */
export async function mineStoneNodeForProfile(
  profileId: string,
  nodeId: StoneNodeId,
  now: Date,
  /** Forestry XP for a landed swing, and the extra for the one that breaks the rock; paid in the same transaction. */
  xp: { swing: number; finishing: number },
): Promise<MineStoneForProfileOutcome> {
  const supabase = adminClient();
  if (!supabase) {
    const outcome = await mineStoneNode(nodeId, now);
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
