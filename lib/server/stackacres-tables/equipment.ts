import "server-only";

/**
 * The spade, the axe and the cutters a farm owns.
 */

import { farmMemory } from "../stackacres-memory";
import { STACKACRES_STARTING_TIER, type StackAcresToolTier, toStackAcresToolTier } from "@/lib/stackacres/equipment";
import { AXE_LEVELS, type AxeLevel, isAxeLevel, STARTING_AXE_LEVEL } from "@/lib/stackacres/axe";
import { ownedStackAcresCutters, type StackAcresBuyableCutter, type StackAcresCutter } from "@/lib/stackacres/cutters";
import { adminClient } from "../supabase-admin";

const memoryTool = farmMemory("Tool", () => new Map<string, StackAcresToolTier>());

const memoryAxe = farmMemory("Axe", () => new Map<string, AxeLevel>());

const memoryCutters = farmMemory("Cutters", () => new Map<string, Set<StackAcresBuyableCutter>>());

export function stackAcresToolTierFromBatchRow(row: { tier?: unknown } | null): StackAcresToolTier {
  return toStackAcresToolTier(row?.tier);
}

export async function readStackAcresToolTier(profileId: string): Promise<StackAcresToolTier> {
  const supabase = adminClient();
  if (!supabase) return memoryTool.get(profileId) ?? STACKACRES_STARTING_TIER;

  const { data, error } = await supabase
    .from("homestead_tool")
    .select("tier")
    .eq("profile_id", profileId)
    .maybeSingle();
  if (error) throw new Error(`Could not read your equipment: ${error.message}`);
  // A tier this build does not know must degrade to a playable one, not throw while the farm loads.
  return stackAcresToolTierFromBatchRow(data as { tier?: unknown } | null);
}

/** Guarded on the tier last seen, so of two racing upgrades one gets null and is refunded. */
export async function upgradeStackAcresToolTier(
  profileId: string,
  from: StackAcresToolTier,
  to: StackAcresToolTier,
): Promise<StackAcresToolTier | null> {
  const supabase = adminClient();
  if (!supabase) {
    const current = memoryTool.get(profileId) ?? STACKACRES_STARTING_TIER;
    if (current !== from) return null;
    memoryTool.set(profileId, to);
    return to;
  }

  const { data, error } = await supabase.rpc("upgrade_homestead_tool", {
    p_profile_id: profileId,
    p_from: from,
    p_to: to,
  });
  if (error) throw new Error(`Could not update your equipment: ${error.message}`);
  return data === null ? null : toStackAcresToolTier(data);
}

/** A level this build does not know reads as the nearest real one, so a farm always loads. */
export function stackAcresAxeLevelFromBatchRow(row: { level?: unknown } | null): AxeLevel {
  const level = Number(row?.level ?? STARTING_AXE_LEVEL);
  const top = AXE_LEVELS[AXE_LEVELS.length - 1];
  const clamped = Math.min(top, Math.max(STARTING_AXE_LEVEL, Math.trunc(Number.isFinite(level) ? level : STARTING_AXE_LEVEL)));
  return isAxeLevel(clamped) ? clamped : STARTING_AXE_LEVEL;
}

export async function readStackAcresAxeLevel(profileId: string): Promise<AxeLevel> {
  const supabase = adminClient();
  if (!supabase) return memoryAxe.get(profileId) ?? STARTING_AXE_LEVEL;

  const { data, error } = await supabase.from("homestead_axe").select("level").eq("profile_id", profileId).maybeSingle();
  if (error) throw new Error(`Could not read your axe: ${error.message}`);
  return stackAcresAxeLevelFromBatchRow(data as { level?: unknown } | null);
}

/** Guarded on the level last seen; null is a lost race and must be refunded. */
export async function upgradeStackAcresAxeLevel(profileId: string, from: AxeLevel, to: AxeLevel): Promise<AxeLevel | null> {
  const supabase = adminClient();
  if (!supabase) {
    if ((memoryAxe.get(profileId) ?? STARTING_AXE_LEVEL) !== from) return null;
    memoryAxe.set(profileId, to);
    return to;
  }

  if (from === STARTING_AXE_LEVEL) {
    // No row yet is the starting axe. The primary key lets exactly one insert win.
    const { error } = await supabase.from("homestead_axe").insert({ profile_id: profileId, level: to });
    if (!error) return to;
    if (error.code !== "23505") throw new Error(`Could not update your axe: ${error.message}`);
  }
  const { data, error } = await supabase
    .from("homestead_axe")
    .update({ level: to, updated_at: new Date().toISOString() })
    .eq("profile_id", profileId)
    .eq("level", from)
    .select("level")
    .maybeSingle();
  if (error) throw new Error(`Could not update your axe: ${error.message}`);
  return data ? to : null;
}

export function stackAcresCuttersFromBatchRows(rows: { cutter: unknown }[]): StackAcresCutter[] {
  return ownedStackAcresCutters(rows.map((row) => row.cutter));
}

export async function readStackAcresCutters(profileId: string): Promise<StackAcresCutter[]> {
  const supabase = adminClient();
  if (!supabase) return ownedStackAcresCutters([...(memoryCutters.get(profileId) ?? [])]);

  const { data, error } = await supabase
    .from("homestead_cutter")
    .select("cutter")
    .eq("profile_id", profileId);
  if (error) throw new Error(`Could not read your cutters: ${error.message}`);
  return stackAcresCuttersFromBatchRows((data ?? []) as { cutter: unknown }[]);
}

/** False when already owned; the caller refunds. */
export async function recordStackAcresCutter(
  profileId: string,
  cutter: StackAcresBuyableCutter,
): Promise<boolean> {
  const supabase = adminClient();
  if (!supabase) {
    const owned = memoryCutters.get(profileId) ?? new Set<StackAcresBuyableCutter>();
    if (owned.has(cutter)) return false;
    owned.add(cutter);
    memoryCutters.set(profileId, owned);
    return true;
  }

  // ON CONFLICT DO NOTHING returns no row when it was already there.
  const { data, error } = await supabase
    .from("homestead_cutter")
    .upsert({ profile_id: profileId, cutter }, { onConflict: "profile_id,cutter", ignoreDuplicates: true })
    .select("cutter");
  if (error) throw new Error(`Could not record your ${cutter}: ${error.message}`);
  return (data ?? []).length > 0;
}
