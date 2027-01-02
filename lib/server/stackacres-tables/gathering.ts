import "server-only";

/**
 * Trees, land obstacles and berry bushes: what has been chopped, cleared and picked.
 */

import { farmMemory } from "../stackacres-memory";
import { freshWoodNodeState, type WoodNodeState } from "@/lib/stackacres/wood";
import { type WoodNodeId } from "@/lib/stackacres/tree-nodes";
import { adminClient } from "../supabase-admin";
import type { StackAcresEnergyAnchor } from "@/lib/stackacres/energy";
import { addStackAcresSkillXp } from "../stackacres-skill-store";
import { bumpStackAcresRevision } from "../stackacres-revision-store";
import { isMachineItem, type MachineItemId } from "@/lib/stackacres/machine-items";
import { freshLandObstacleState, landObstacle, type LandObstacleState } from "@/lib/stackacres/land-clearing";
import { freshStoneNodeState, isStoneNodeId } from "@/lib/stackacres/stone-nodes";
import { type ForageNodeId, type ForageNodeState, freshForageNodeState, isForageNodeId } from "@/lib/stackacres/forage";
import { memoryEnergy } from "./energy";
import { adjustStackAcresInventory } from "./inventory";

const memoryWoodNodes = farmMemory("WoodNodes", () => new Map<string, StoredWoodNode>());

export interface StoredWoodNode extends WoodNodeState {
  profileId: string;
  nodeId: WoodNodeId;
  version: number;
}

const WOOD_NODE_COLUMNS = "profile_id, node_id, hits_remaining, felled_at, version";

export interface WoodNodeDbRow {
  profile_id: string;
  node_id: string;
  hits_remaining: number | string;
  felled_at: string | null;
  version: number | string;
}

function woodNodeFromRow(row: WoodNodeDbRow): StoredWoodNode {
  return {
    profileId: String(row.profile_id),
    // Cast rather than refuse, as for a forage node below: an unknown id is a newer deploy's row.
    nodeId: row.node_id as WoodNodeId,
    hitsRemaining: Number(row.hits_remaining),
    felledAt: row.felled_at ? String(row.felled_at) : null,
    version: Number(row.version),
  };
}

export async function getOrCreateStackAcresWoodNode(
  profileId: string,
  nodeId: WoodNodeId,
): Promise<StoredWoodNode> {
  const supabase = adminClient();
  const key = `${profileId}:${nodeId}`;

  if (!supabase) {
    const existing = memoryWoodNodes.get(key);
    if (existing) return { ...existing };
    const fresh: StoredWoodNode = { profileId, nodeId, version: 1, ...freshWoodNodeState() };
    memoryWoodNodes.set(key, { ...fresh });
    return { ...fresh };
  }

  const { data, error } = await supabase
    .from("homestead_wood_nodes")
    .select(WOOD_NODE_COLUMNS)
    .eq("profile_id", profileId)
    .eq("node_id", nodeId)
    .maybeSingle();
  if (error) throw new Error(`Could not load that tree: ${error.message}`);
  if (data) return woodNodeFromRow(data as WoodNodeDbRow);

  const seed = freshWoodNodeState();
  const { data: inserted, error: insertError } = await supabase
    .from("homestead_wood_nodes")
    .insert({
      profile_id: profileId,
      node_id: nodeId,
      hits_remaining: seed.hitsRemaining,
      felled_at: seed.felledAt,
      version: 1,
    })
    .select(WOOD_NODE_COLUMNS)
    .maybeSingle();
  if (insertError) {
    // Another request created the row first: read it back.
    const { data: raced, error: racedError } = await supabase
      .from("homestead_wood_nodes")
      .select(WOOD_NODE_COLUMNS)
      .eq("profile_id", profileId)
      .eq("node_id", nodeId)
      .maybeSingle();
    if (racedError || !raced) throw new Error(`Could not plant that tree: ${insertError.message}`);
    return woodNodeFromRow(raced as WoodNodeDbRow);
  }
  return woodNodeFromRow(inserted as WoodNodeDbRow);
}

function writeMemoryWoodNodeSwing(current: StoredWoodNode, next: WoodNodeState): StoredWoodNode | null {
  const key = `${current.profileId}:${current.nodeId}`;
  const stored = memoryWoodNodes.get(key);
  if (!stored || stored.version !== current.version) return null;
  const updated: StoredWoodNode = { ...stored, ...next, version: current.version + 1 };
  memoryWoodNodes.set(key, updated);
  return { ...updated };
}

let memorySwingQueue: Promise<void> = Promise.resolve();

type WoodSwingSpendOutcome =
  | { kind: "landed"; node: StoredWoodNode; revision: number }
  /** The tree changed under this swing. Nothing was written, energy included. */
  | { kind: "node-stale" }
  /** Nothing was written; read the energy again and retry. */
  | { kind: "energy-stale" };

/**
 * One swing in a single transaction (`chop_stackacres_wood_node_spend`): the tree, the Wood, the energy, the XP
 * and the revision. A swing that does not land spends nothing, so there is nothing to refund.
 */
export async function commitStackAcresWoodSwingSpendingEnergy(
  current: StoredWoodNode,
  next: WoodNodeState,
  wood: number,
  energy: { expectedVersion: number; next: StackAcresEnergyAnchor },
  xp: number,
): Promise<WoodSwingSpendOutcome> {
  const supabase = adminClient();
  if (!supabase) {
    // Postgres serializes these on the revision row's lock. Memory mode has awaits between the energy
    // check and its write, so it queues the commits to get the same guarantee.
    const run = memorySwingQueue.then(async (): Promise<WoodSwingSpendOutcome> => {
      if ((memoryEnergy.get(current.profileId)?.version ?? 0) !== energy.expectedVersion) return { kind: "energy-stale" };
      const node = writeMemoryWoodNodeSwing(current, next);
      if (!node) return { kind: "node-stale" };
      if (wood > 0) await adjustStackAcresInventory(current.profileId, "wood", wood);
      memoryEnergy.set(current.profileId, { ...energy.next, version: energy.expectedVersion + 1 });
      if (xp >= 1) await addStackAcresSkillXp(current.profileId, "forestry", xp);
      return { kind: "landed", node, revision: await bumpStackAcresRevision(current.profileId) };
    });
    memorySwingQueue = run.then(() => undefined, () => undefined);
    return run;
  }

  const { data, error } = await supabase
    .rpc("chop_stackacres_wood_node_spend", {
      p_profile_id: current.profileId,
      p_node_id: current.nodeId,
      p_expected_version: current.version,
      p_next_hits: next.hitsRemaining,
      p_next_felled_at: next.felledAt,
      p_wood: wood,
      p_expected_energy_version: energy.expectedVersion,
      p_energy_level: energy.next.level,
      p_energy_updated_at: energy.next.updatedAt,
      p_xp: xp,
    })
    .single();
  if (error) throw new Error(`Could not chop that tree: ${error.message}`);
  const row = data as { status: string; hits_remaining: number | null; felled_at: string | null; version: number | string | null; revision: number | string | null };
  if (row.status === "energy_stale") return { kind: "energy-stale" };
  if (row.status !== "landed" || row.revision === null || row.hits_remaining === null || row.version === null) return { kind: "node-stale" };
  return {
    kind: "landed",
    node: { ...current, hitsRemaining: row.hits_remaining, felledAt: row.felled_at, version: Number(row.version) },
    revision: Number(row.revision),
  };
}

const memoryCreditKeys = farmMemory("CreditKeys", () => new Map<string, number>());

/**
 * Pays a harvest's whole tally and bumps the revision in one transaction (`credit_homestead_harvest`).
 * Either every item lands or none does. A call that got no answer may still have landed: tried again with the same
 * `key`, it shelves nothing more and answers the first revision. Returns the revision the commit produced.
 */
export async function creditStackAcresHarvest(
  profileId: string,
  credits: readonly { item: MachineItemId; quantity: number }[],
  key?: string,
): Promise<number> {
  const supabase = adminClient();
  if (!supabase) {
    const landed = key === undefined ? undefined : memoryCreditKeys.get(`${profileId}:${key}`);
    if (landed !== undefined) return landed;
    for (const { item, quantity } of credits) {
      if (!isMachineItem(item) || !Number.isInteger(quantity) || quantity <= 0 || quantity > 10_000) {
        throw new Error("Could not pay that harvest: invalid harvest credit");
      }
    }
    for (const { item, quantity } of credits) await adjustStackAcresInventory(profileId, item, quantity);
    const revision = await bumpStackAcresRevision(profileId);
    if (key !== undefined) memoryCreditKeys.set(`${profileId}:${key}`, revision);
    return revision;
  }
  const lines = credits.map(({ item, quantity }) => ({ item, quantity }));
  if (key !== undefined) {
    const once = await supabase.rpc("credit_homestead_harvest_once", { p_profile_id: profileId, p_credits: lines, p_key: key });
    if (!once.error) return Number(once.data);
    // PGRST202: this database does not have the keyed function yet. The unkeyed one shelves the same goods.
    if (once.error.code !== "PGRST202") throw new Error(`Could not pay that harvest: ${once.error.message}`);
  }
  const { data, error } = await supabase.rpc("credit_homestead_harvest", { p_profile_id: profileId, p_credits: lines });
  if (error) throw new Error(`Could not pay that harvest: ${error.message}`);
  return Number(data);
}

/** Never creates a row: reads stay write-free. */
export function stackAcresWoodNodeStatesFromBatchRows(rows: WoodNodeDbRow[]): Record<WoodNodeId, WoodNodeState> {
  const result = {} as Record<WoodNodeId, WoodNodeState>;
  for (const row of rows) {
    const node = woodNodeFromRow(row);
    result[node.nodeId] = { hitsRemaining: node.hitsRemaining, felledAt: node.felledAt };
  }
  return result;
}

export async function listStackAcresWoodNodeStates(
  profileId: string,
): Promise<Record<WoodNodeId, WoodNodeState>> {
  const supabase = adminClient();
  if (!supabase) {
    const result = {} as Record<WoodNodeId, WoodNodeState>;
    for (const [key, node] of memoryWoodNodes) {
      if (!key.startsWith(`${profileId}:`)) continue;
      result[node.nodeId] = { hitsRemaining: node.hitsRemaining, felledAt: node.felledAt };
    }
    return result;
  }

  const { data, error } = await supabase
    .from("homestead_wood_nodes")
    .select(WOOD_NODE_COLUMNS)
    .eq("profile_id", profileId);
  if (error) throw new Error(`Could not load your trees: ${error.message}`);
  return stackAcresWoodNodeStatesFromBatchRows(data as WoodNodeDbRow[]);
}

const memoryLandObstacles = farmMemory("LandObstacles", () => new Map<string, StoredLandObstacle>());

export interface StoredLandObstacle extends LandObstacleState {
  profileId: string;
  obstacleId: string;
  version: number;
}

const LAND_OBSTACLE_COLUMNS = "profile_id, obstacle_id, hits_remaining, cleared_at, version";

export interface LandObstacleDbRow {
  profile_id: string;
  obstacle_id: string;
  hits_remaining: number | string;
  cleared_at: string | null;
  version: number | string;
}

function landObstacleFromRow(row: LandObstacleDbRow): StoredLandObstacle {
  return {
    profileId: String(row.profile_id),
    obstacleId: String(row.obstacle_id),
    hitsRemaining: Number(row.hits_remaining),
    clearedAt: row.cleared_at ? String(row.cleared_at) : null,
    version: Number(row.version),
  };
}

export async function getOrCreateStackAcresLandObstacle(
  profileId: string,
  obstacleId: string,
): Promise<StoredLandObstacle> {
  const known = landObstacle(obstacleId);
  if (!known && !isStoneNodeId(obstacleId)) throw new Error(`No such obstacle: ${obstacleId}`);
  const seed = known ? freshLandObstacleState(known.kind) : freshStoneNodeState();
  const supabase = adminClient();
  const key = `${profileId}:${obstacleId}`;

  if (!supabase) {
    const existing = memoryLandObstacles.get(key);
    if (existing) return { ...existing };
    const fresh: StoredLandObstacle = {
      profileId,
      obstacleId,
      version: 1,
      ...seed,
    };
    memoryLandObstacles.set(key, { ...fresh });
    return { ...fresh };
  }

  const { data, error } = await supabase
    .from("homestead_land_obstacles")
    .select(LAND_OBSTACLE_COLUMNS)
    .eq("profile_id", profileId)
    .eq("obstacle_id", obstacleId)
    .maybeSingle();
  if (error) throw new Error(`Could not look at that: ${error.message}`);
  if (data) return landObstacleFromRow(data as LandObstacleDbRow);

  const { data: inserted, error: insertError } = await supabase
    .from("homestead_land_obstacles")
    .insert({
      profile_id: profileId,
      obstacle_id: obstacleId,
      hits_remaining: seed.hitsRemaining,
      cleared_at: seed.clearedAt,
      version: 1,
    })
    .select(LAND_OBSTACLE_COLUMNS)
    .maybeSingle();
  if (insertError) {
    // Another tab created the row first: read it back.
    const { data: raced, error: racedError } = await supabase
      .from("homestead_land_obstacles")
      .select(LAND_OBSTACLE_COLUMNS)
      .eq("profile_id", profileId)
      .eq("obstacle_id", obstacleId)
      .maybeSingle();
    if (racedError || !raced) throw new Error(`Could not reach that: ${insertError.message}`);
    return landObstacleFromRow(raced as LandObstacleDbRow);
  }
  return landObstacleFromRow(inserted as LandObstacleDbRow);
}

/** Compare-and-swap on the version, so only one tap lands the clearing blow. */
export async function writeStackAcresLandObstacle(
  current: StoredLandObstacle,
  next: LandObstacleState,
): Promise<StoredLandObstacle | null> {
  const supabase = adminClient();
  const version = current.version + 1;

  if (!supabase) {
    const key = `${current.profileId}:${current.obstacleId}`;
    const stored = memoryLandObstacles.get(key);
    if (!stored || stored.version !== current.version) return null;
    const updated: StoredLandObstacle = { ...stored, ...next, version };
    memoryLandObstacles.set(key, { ...updated });
    return { ...updated };
  }

  const { data, error } = await supabase
    .from("homestead_land_obstacles")
    .update({ hits_remaining: next.hitsRemaining, cleared_at: next.clearedAt, version })
    .eq("profile_id", current.profileId)
    .eq("obstacle_id", current.obstacleId)
    .eq("version", current.version)
    .select(LAND_OBSTACLE_COLUMNS)
    .maybeSingle();
  if (error) throw new Error(`Could not clear that: ${error.message}`);
  return data ? landObstacleFromRow(data as LandObstacleDbRow) : null;
}

/** Write-free: an obstacle with no row is standing, which the caller fills in. */
export function stackAcresLandObstacleStatesFromBatchRows(rows: LandObstacleDbRow[]): Record<string, LandObstacleState> {
  const result: Record<string, LandObstacleState> = {};
  for (const row of rows) {
    const stored = landObstacleFromRow(row);
    result[stored.obstacleId] = { hitsRemaining: stored.hitsRemaining, clearedAt: stored.clearedAt };
  }
  return result;
}

export async function listStackAcresLandObstacleStates(
  profileId: string,
): Promise<Record<string, LandObstacleState>> {
  const supabase = adminClient();
  if (!supabase) {
    const result: Record<string, LandObstacleState> = {};
    for (const [key, row] of memoryLandObstacles) {
      if (!key.startsWith(`${profileId}:`)) continue;
      result[row.obstacleId] = { hitsRemaining: row.hitsRemaining, clearedAt: row.clearedAt };
    }
    return result;
  }

  const { data, error } = await supabase
    .from("homestead_land_obstacles")
    .select(LAND_OBSTACLE_COLUMNS)
    .eq("profile_id", profileId);
  if (error) throw new Error(`Could not load your land: ${error.message}`);
  return stackAcresLandObstacleStatesFromBatchRows(data as LandObstacleDbRow[]);
}

const memoryForageNodes = farmMemory("ForageNodes", () => new Map<string, StoredForageNode>());

export interface StoredForageNode extends ForageNodeState {
  profileId: string;
  nodeId: ForageNodeId;
  version: number;
}

const FORAGE_NODE_COLUMNS = "profile_id, node_id, picks, picked_at, version";

export interface ForageNodeDbRow {
  profile_id: string;
  node_id: string;
  picks: number | string;
  picked_at: string | null;
  version: number | string;
}

function forageNodeFromRow(row: ForageNodeDbRow): StoredForageNode {
  return {
    profileId: String(row.profile_id),
    // Cast rather than refuse: an unknown id is a newer deploy's row, and dropping it would reset that bush.
    nodeId: row.node_id as ForageNodeId,
    picks: Number(row.picks),
    pickedAt: row.picked_at ? String(row.picked_at) : null,
    version: Number(row.version),
  };
}

export async function getOrCreateStackAcresForageNode(
  profileId: string,
  nodeId: ForageNodeId,
): Promise<StoredForageNode> {
  const supabase = adminClient();
  const key = `${profileId}:${nodeId}`;

  if (!supabase) {
    const existing = memoryForageNodes.get(key);
    if (existing) return { ...existing };
    const fresh: StoredForageNode = { profileId, nodeId, version: 1, ...freshForageNodeState() };
    memoryForageNodes.set(key, { ...fresh });
    return { ...fresh };
  }

  const { data, error } = await supabase
    .from("homestead_forage_nodes")
    .select(FORAGE_NODE_COLUMNS)
    .eq("profile_id", profileId)
    .eq("node_id", nodeId)
    .maybeSingle();
  if (error) throw new Error(`Could not load that bush: ${error.message}`);
  if (data) return forageNodeFromRow(data as ForageNodeDbRow);

  const seed = freshForageNodeState();
  const { data: inserted, error: insertError } = await supabase
    .from("homestead_forage_nodes")
    .insert({
      profile_id: profileId,
      node_id: nodeId,
      picks: seed.picks,
      picked_at: seed.pickedAt,
      version: 1,
    })
    .select(FORAGE_NODE_COLUMNS)
    .maybeSingle();
  if (insertError) {
    // Another request created the row first: read it back.
    const { data: raced, error: racedError } = await supabase
      .from("homestead_forage_nodes")
      .select(FORAGE_NODE_COLUMNS)
      .eq("profile_id", profileId)
      .eq("node_id", nodeId)
      .maybeSingle();
    if (racedError || !raced) throw new Error(`Could not find that bush: ${insertError.message}`);
    return forageNodeFromRow(raced as ForageNodeDbRow);
  }
  return forageNodeFromRow(inserted as ForageNodeDbRow);
}

/** Compare-and-swap on the version, so a double tap is not paid twice off one bush. */
export async function writeStackAcresForagePick(
  current: StoredForageNode,
  next: ForageNodeState,
): Promise<StoredForageNode | null> {
  const supabase = adminClient();
  const version = current.version + 1;

  if (!supabase) {
    const key = `${current.profileId}:${current.nodeId}`;
    const stored = memoryForageNodes.get(key);
    if (!stored || stored.version !== current.version) return null;
    const updated: StoredForageNode = { ...stored, ...next, version };
    memoryForageNodes.set(key, { ...updated });
    return { ...updated };
  }

  const { data, error } = await supabase
    .from("homestead_forage_nodes")
    .update({ picks: next.picks, picked_at: next.pickedAt, version })
    .eq("profile_id", current.profileId)
    .eq("node_id", current.nodeId)
    .eq("version", current.version)
    .select(FORAGE_NODE_COLUMNS)
    .maybeSingle();
  if (error) throw new Error(`Could not pick that bush: ${error.message}`);
  return data ? forageNodeFromRow(data as ForageNodeDbRow) : null;
}

/** Write-free: a bush with no row has never been picked. */
export function stackAcresForageNodeStatesFromBatchRows(
  rows: ForageNodeDbRow[],
): Partial<Record<ForageNodeId, ForageNodeState>> {
  const result: Partial<Record<ForageNodeId, ForageNodeState>> = {};
  for (const row of rows) {
    // Dropped here, unlike the single read above: this feeds a snapshot keyed by ids this build knows.
    if (!isForageNodeId(String(row.node_id))) continue;
    const node = forageNodeFromRow(row);
    result[node.nodeId] = { picks: node.picks, pickedAt: node.pickedAt };
  }
  return result;
}

export async function listStackAcresForageNodeStates(
  profileId: string,
): Promise<Partial<Record<ForageNodeId, ForageNodeState>>> {
  const supabase = adminClient();

  if (!supabase) {
    const result: Partial<Record<ForageNodeId, ForageNodeState>> = {};
    for (const [key, node] of memoryForageNodes) {
      if (!key.startsWith(`${profileId}:`)) continue;
      result[node.nodeId] = { picks: node.picks, pickedAt: node.pickedAt };
    }
    return result;
  }

  const { data, error } = await supabase
    .from("homestead_forage_nodes")
    .select(FORAGE_NODE_COLUMNS)
    .eq("profile_id", profileId);
  if (error) throw new Error(`Could not load your bushes: ${error.message}`);
  return stackAcresForageNodeStatesFromBatchRows(data as ForageNodeDbRow[]);
}
