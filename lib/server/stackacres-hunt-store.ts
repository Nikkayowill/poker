import "server-only";

import { QUARRY_SPECIES, type QuarrySpecies } from "@/lib/stackacres/hunting";
import { NO_TAGS_BOUGHT, type TagWeek } from "@/lib/stackacres/hunting-tags";
import { adminClient } from "./supabase-admin";

/**
 * Every write names the version it read, so two taps landing together settle once: the loser gets `false` and the
 * service refunds or refuses.
 */

/** The browser only ever holds the `id`. */
interface HuntAttempt {
  readonly id: string;
  readonly species: QuarrySpecies;
  readonly seed: number;
  readonly assist: boolean;
  readonly startedAtMs: number;
}

export interface StoredHunt {
  readonly tags: TagWeek;
  readonly attempt: HuntAttempt | null;
  readonly quietUntilMs: number;
  readonly version: number;
}

const NO_HUNT: StoredHunt = { tags: NO_TAGS_BOUGHT, attempt: null, quietUntilMs: 0, version: 0 };

declare global {
  var __riverRoomStackAcresHunt: Map<string, StoredHunt> | undefined;
}

const memoryHunt = globalThis.__riverRoomStackAcresHunt ?? new Map<string, StoredHunt>();
globalThis.__riverRoomStackAcresHunt = memoryHunt;

export function __resetStackAcresHuntForTest(): void {
  memoryHunt.clear();
}

function parseAttempt(value: unknown): HuntAttempt | null {
  if (typeof value !== "object" || value === null) return null;
  const row = value as Record<string, unknown>;
  const species = row.species;
  if (
    typeof row.id !== "string" ||
    !QUARRY_SPECIES.includes(species as QuarrySpecies) ||
    typeof row.seed !== "number" ||
    typeof row.assist !== "boolean" ||
    typeof row.startedAtMs !== "number"
  ) {
    return null;
  }
  return { id: row.id, species: species as QuarrySpecies, seed: row.seed, assist: row.assist, startedAtMs: row.startedAtMs };
}

export async function readStackAcresHunt(profileId: string): Promise<StoredHunt> {
  const supabase = adminClient();
  if (!supabase) return memoryHunt.get(profileId) ?? NO_HUNT;
  const { data, error } = await supabase
    .from("homestead_hunt")
    .select("tag_week, tags_bought, attempt, quiet_until, version")
    .eq("profile_id", profileId)
    .maybeSingle();
  if (error) throw new Error(`Could not read your hunting record: ${error.message}`);
  if (!data) return NO_HUNT;
  const row = data as {
    tag_week: number;
    tags_bought: number;
    attempt: unknown;
    quiet_until: string | null;
    version: number | string;
  };
  return {
    tags: { week: row.tag_week, bought: row.tags_bought },
    attempt: parseAttempt(row.attempt),
    quietUntilMs: row.quiet_until ? Date.parse(row.quiet_until) : 0,
    version: Number(row.version),
  };
}

export async function writeStackAcresHunt(
  profileId: string,
  expectedVersion: number,
  next: Omit<StoredHunt, "version">,
  now: Date,
): Promise<boolean> {
  const supabase = adminClient();
  if (!supabase) {
    const held = memoryHunt.get(profileId) ?? NO_HUNT;
    if (held.version !== expectedVersion) return false;
    memoryHunt.set(profileId, { ...next, version: expectedVersion + 1 });
    return true;
  }
  const row = {
    tag_week: next.tags.week,
    tags_bought: next.tags.bought,
    attempt: next.attempt,
    quiet_until: next.quietUntilMs > 0 ? new Date(next.quietUntilMs).toISOString() : null,
    version: expectedVersion + 1,
    updated_at: now.toISOString(),
  };
  if (expectedVersion === 0) {
    const { data, error } = await supabase
      .from("homestead_hunt")
      .upsert({ profile_id: profileId, ...row }, { onConflict: "profile_id", ignoreDuplicates: true })
      .select("profile_id");
    if (error) throw new Error(`Could not write your hunting record: ${error.message}`);
    return (data ?? []).length > 0;
  }
  const { data, error } = await supabase
    .from("homestead_hunt")
    .update(row)
    .eq("profile_id", profileId)
    .eq("version", expectedVersion)
    .select("profile_id");
  if (error) throw new Error(`Could not write your hunting record: ${error.message}`);
  return (data ?? []).length > 0;
}
