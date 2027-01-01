import "server-only";
import type { LunchItem } from "@/lib/stackacres/lunch";
import { heldMemory } from "./stackacres-memory";

import {
  ownedStackAcresEquipment,
  type StackAcresBuyableEquipment,
  type StackAcresEquipment,
} from "@/lib/stackacres/hoes";
import { adminClient } from "./supabase-admin";

export const memoryLunch = heldMemory("Lunch", () => new Map<string, LunchItem[]>());
export const memoryEquipment = heldMemory("Equipment", () => new Map<string, Set<StackAcresEquipment>>());

export function __resetStackAcresEquipmentForTest(): void {
  memoryLunch.clear();
  memoryEquipment.clear();
}

export async function readStackAcresEquipment(profileId: string): Promise<StackAcresEquipment[]> {
  return (await readEquipmentAndLunch(profileId)).equipment;
}

export async function readEquipmentAndLunch(profileId: string) {
  const supabase = adminClient();
  if (!supabase) return {
    equipment: ownedStackAcresEquipment([...(memoryEquipment.get(profileId) ?? [])]),
    lunch: memoryLunch.get(profileId) ?? [],
  };
  const { data, error } = await supabase.from("homestead_equipment").select("kind,lunch").eq("profile_id", profileId);
  if (error) throw new Error(`Could not read your equipment: ${error.message}`);
  const rows = (data ?? []) as { kind: unknown; lunch: LunchItem[] }[];
  return {
    equipment: ownedStackAcresEquipment(rows.map(row => row.kind)),
    lunch: rows.find(row => row.kind === "lunch_bag")?.lunch ?? [],
  };
}

/** The caller has already paid, and refunds on false (already owned). */
export async function recordStackAcresEquipment(
  profileId: string,
  kind: StackAcresBuyableEquipment,
): Promise<boolean> {
  const supabase = adminClient();
  if (!supabase) {
    const owned = memoryEquipment.get(profileId) ?? new Set<StackAcresEquipment>();
    if (owned.has(kind)) return false;
    owned.add(kind);
    memoryEquipment.set(profileId, owned);
    return true;
  }
  const { data, error } = await supabase
    .from("homestead_equipment")
    .upsert({ profile_id: profileId, kind }, { onConflict: "profile_id,kind", ignoreDuplicates: true })
    .select("kind");
  if (error) throw new Error(`Could not record your ${kind}: ${error.message}`);
  return (data ?? []).length > 0;
}
