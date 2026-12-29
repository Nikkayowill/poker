import "server-only";

/**
 * Supply Board orders and Town Influence.
 */

import { farmMemory } from "../stackacres-memory";
import { isMachineItem, type MachineItemId } from "@/lib/stackacres/machine-items";
import { isStackAcresContractStatus, type StackAcresContractStatus } from "@/lib/stackacres/contracts";
import { adminClient } from "../supabase-admin";
import { randomUUID } from "crypto";
import { stackacresExchangeDay } from "@/lib/stackacres/exchange";

const memoryContracts = farmMemory("Contracts", () => new Map<string, StoredContract>());

export interface StoredContract {
  id: string;
  profileId: string;
  item: MachineItemId;
  quantity: number;
  goldReward: number;
  influenceReward: number;
  status: StackAcresContractStatus;
  createdAt: string;
  resolvedAt: string | null;
}

const CONTRACT_COLUMNS =
  "id, profile_id, item, quantity, gold_reward, influence_reward, status, created_at, resolved_at";

interface ContractDbRow {
  id: string;
  profile_id: string;
  item: string;
  quantity: number | string;
  gold_reward: number | string;
  influence_reward: number | string;
  status: string;
  created_at: string;
  resolved_at?: string | null;
}

function contractFromRow(row: ContractDbRow): StoredContract {
  return {
    id: String(row.id),
    profileId: String(row.profile_id),
    item: isMachineItem(row.item) ? row.item : "flour",
    quantity: Number(row.quantity),
    goldReward: Number(row.gold_reward),
    influenceReward: Number(row.influence_reward),
    status: isStackAcresContractStatus(row.status) ? row.status : "open",
    createdAt: String(row.created_at),
    resolvedAt: row.resolved_at ? String(row.resolved_at) : null,
  };
}

export function stackAcresOpenContractFromBatchRow(row: ContractDbRow | null): StoredContract | null {
  return row ? contractFromRow(row) : null;
}

export async function readStackAcresOpenContract(profileId: string): Promise<StoredContract | null> {
  const supabase = adminClient();
  if (!supabase) {
    for (const contract of memoryContracts.values()) {
      if (contract.profileId === profileId && contract.status === "open") return { ...contract };
    }
    return null;
  }

  const { data, error } = await supabase
    .from("homestead_contracts")
    .select(CONTRACT_COLUMNS)
    .eq("profile_id", profileId)
    .eq("status", "open")
    .maybeSingle();
  if (error) throw new Error(`Could not read the town board: ${error.message}`);
  return stackAcresOpenContractFromBatchRow(data as ContractDbRow | null);
}

/** Oldest first, so the board can recall the latest delivery without a second query.
 * Memory preserves posting order and a farm can only have one open order at a time. */
export async function listStackAcresFilledSupply(profileId: string): Promise<{ item: MachineItemId; quantity: number }[]> {
  const supabase = adminClient();
  if (!supabase) {
    return [...memoryContracts.values()]
      .filter((contract) => contract.profileId === profileId && contract.status === "fulfilled")
      .map((contract) => ({ item: contract.item, quantity: contract.quantity }));
  }
  // Paged, since the API caps a single read at 1,000 rows and a long-time player can fill more orders than that.
  const PAGE = 1000;
  const rows: { item: string; quantity: number | string }[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await supabase
      .from("homestead_contracts")
      .select("item, quantity")
      .eq("profile_id", profileId)
      .eq("status", "fulfilled")
      .order("resolved_at", { ascending: true, nullsFirst: true })
      .order("created_at")
      .order("id")
      .range(from, from + PAGE - 1);
    if (error) throw new Error(`Could not read filled supply orders: ${error.message}`);
    const page = (data ?? []) as { item: string; quantity: number | string }[];
    rows.push(...page);
    if (page.length < PAGE) break;
  }
  return rows.flatMap((row) => (isMachineItem(row.item) ? [{ item: row.item, quantity: Number(row.quantity) }] : []));
}

/** Null when one is already open: the partial unique index is the guard. */
export async function createStackAcresContract(
  profileId: string,
  def: { item: MachineItemId; quantity: number; goldReward: number; influenceReward: number },
): Promise<StoredContract | null> {
  const supabase = adminClient();
  const now = new Date().toISOString();

  if (!supabase) {
    const existing = [...memoryContracts.values()].some(
      (contract) => contract.profileId === profileId && contract.status === "open",
    );
    if (existing) return null;
    const contract: StoredContract = {
      id: randomUUID(),
      profileId,
      item: def.item,
      quantity: def.quantity,
      goldReward: def.goldReward,
      influenceReward: def.influenceReward,
      status: "open",
      createdAt: now,
      resolvedAt: null,
    };
    memoryContracts.set(contract.id, { ...contract });
    return { ...contract };
  }

  const { data, error } = await supabase
    .from("homestead_contracts")
    .insert({
      profile_id: profileId,
      item: def.item,
      quantity: def.quantity,
      gold_reward: def.goldReward,
      influence_reward: def.influenceReward,
      status: "open",
    })
    .select(CONTRACT_COLUMNS);
  if (error) {
    if (error.code === "23505") return null;
    throw new Error(`Could not post that contract: ${error.message}`);
  }
  return data && data.length > 0 ? contractFromRow(data[0] as ContractDbRow) : null;
}

/** Guarded on `status = 'open'`, so it settles once. */
export async function fulfillStackAcresContract(current: StoredContract): Promise<StoredContract | null> {
  return resolveStackAcresContract(current, "fulfilled", new Date(), "settle");
}

export async function passStackAcresContract(
  current: StoredContract,
  now: Date,
): Promise<StoredContract | null> {
  return resolveStackAcresContract(current, "passed", now, "pass");
}

/** Guarded on `status = 'open'`, so it returns the row at most once however many callers race. */
async function resolveStackAcresContract(
  current: StoredContract,
  status: "fulfilled" | "passed",
  now: Date,
  verb: "settle" | "pass",
): Promise<StoredContract | null> {
  const supabase = adminClient();
  const resolvedAt = now.toISOString();

  if (!supabase) {
    const stored = memoryContracts.get(current.id);
    if (!stored || stored.status !== "open") return null;
    const updated: StoredContract = { ...stored, status, resolvedAt };
    memoryContracts.set(current.id, { ...updated });
    return { ...updated };
  }

  const { data, error } = await supabase
    .from("homestead_contracts")
    .update({ status, resolved_at: resolvedAt })
    .eq("id", current.id)
    .eq("status", "open")
    .select(CONTRACT_COLUMNS)
    .maybeSingle();
  if (error) throw new Error(`Could not ${verb} that contract: ${error.message}`);
  return data ? contractFromRow(data as ContractDbRow) : null;
}

export async function readStackAcresLastContractPassDay(profileId: string): Promise<string | null> {
  const supabase = adminClient();
  if (!supabase) {
    const passed = [...memoryContracts.values()]
      .filter((contract) => contract.profileId === profileId && contract.status === "passed" && contract.resolvedAt)
      .sort((a, b) => Date.parse(b.resolvedAt!) - Date.parse(a.resolvedAt!));
    return passed.length > 0 ? stackacresExchangeDay(new Date(passed[0].resolvedAt!)) : null;
  }

  const { data, error } = await supabase
    .from("homestead_contracts")
    .select("resolved_at")
    .eq("profile_id", profileId)
    .eq("status", "passed")
    .order("resolved_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw new Error(`Could not read your town board history: ${error.message}`);
  const resolvedAt = (data as { resolved_at: string | null } | null)?.resolved_at ?? null;
  return resolvedAt ? stackacresExchangeDay(new Date(resolvedAt)) : null;
}

const memoryInfluence = farmMemory("Influence", () => new Map<string, number>());

export function stackAcresInfluenceFromBatchRow(row: { influence: number | string } | null): number {
  return row ? Number(row.influence) : 0;
}

export async function readStackAcresInfluence(profileId: string): Promise<number> {
  const supabase = adminClient();
  if (!supabase) return memoryInfluence.get(profileId) ?? 0;

  const { data, error } = await supabase
    .from("homestead_town_influence")
    .select("influence")
    .eq("profile_id", profileId)
    .maybeSingle();
  if (error) throw new Error(`Could not read your standing in town: ${error.message}`);
  return stackAcresInfluenceFromBatchRow(data as { influence: number | string } | null);
}

export async function adjustStackAcresInfluence(profileId: string, delta: number): Promise<number> {
  if (delta <= 0) return readStackAcresInfluence(profileId);
  const supabase = adminClient();
  if (!supabase) {
    const next = (memoryInfluence.get(profileId) ?? 0) + delta;
    memoryInfluence.set(profileId, next);
    return next;
  }

  const { data, error } = await supabase.rpc("adjust_homestead_influence", {
    p_profile_id: profileId,
    p_delta: delta,
  });
  if (error) throw new Error(`Could not update your standing in town: ${error.message}`);
  return Number(data);
}
