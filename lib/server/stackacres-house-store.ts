import "server-only";
import { heldMemory } from "./stackacres-memory";

import { parseHouseLayout, STARTING_HOUSE_LAYOUT, type HousePlacement } from "@/lib/stackacres/house-layout";
import { adminClient } from "./supabase-admin";

/** `version` is 0 until the first change, and every write lands only if the row is still at the version it was read at. */
export interface StoredHouse {
  readonly layout: readonly HousePlacement[];
  readonly version: number;
}

const AS_IT_CAME: StoredHouse = { layout: STARTING_HOUSE_LAYOUT, version: 0 };

const memoryHouses = heldMemory("House", () => new Map<string, StoredHouse>());

export function __resetStackAcresHouseForTest(): void {
  memoryHouses.clear();
}

export async function readStackAcresHouse(profileId: string): Promise<StoredHouse> {
  const supabase = adminClient();
  if (!supabase) return memoryHouses.get(profileId) ?? AS_IT_CAME;
  const { data, error } = await supabase.from("homestead_house").select("layout, version").eq("profile_id", profileId).maybeSingle();
  if (error) throw new Error(`Could not read your house: ${error.message}`);
  if (!data) return AS_IT_CAME;
  const row = data as { layout: unknown; version: number | string };
  return { layout: parseHouseLayout(row.layout), version: Number(row.version) };
}

/** False when the house changed since `expectedVersion` was read. */
export async function writeStackAcresHouse(profileId: string, expectedVersion: number, layout: readonly HousePlacement[]): Promise<boolean> {
  const supabase = adminClient();
  if (!supabase) {
    if ((memoryHouses.get(profileId)?.version ?? 0) !== expectedVersion) return false;
    memoryHouses.set(profileId, { layout: layout.map((piece) => ({ ...piece })), version: expectedVersion + 1 });
    return true;
  }
  const row = { layout, version: expectedVersion + 1, updated_at: new Date().toISOString() };
  const { data, error } =
    expectedVersion === 0
      ? await supabase.from("homestead_house").upsert({ profile_id: profileId, ...row }, { onConflict: "profile_id", ignoreDuplicates: true }).select("profile_id")
      : await supabase.from("homestead_house").update(row).eq("profile_id", profileId).eq("version", expectedVersion).select("profile_id");
  if (error) throw new Error(`Could not save your house: ${error.message}`);
  return (data ?? []).length > 0;
}
