import "server-only";
import { heldMemory } from "./stackacres-memory";

import { HUNTING_WEAPONS, NO_WEAPONS, QUARRY_SPECIES, type HuntingWeapon, type OwnedWeapons, type QuarrySpecies } from "@/lib/stackacres/hunting";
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
  readonly weapon: HuntingWeapon;
  readonly seed: number;
  readonly assist: boolean;
  readonly startedAtMs: number;
  /** Natural encounters open the attempt at aim, after the map approach. */
  readonly stalkedOnMap?: boolean;
}

export interface StoredHunt {
  readonly tags: TagWeek;
  readonly attempt: HuntAttempt | null;
  readonly quietUntilMs: number;
  readonly owned: OwnedWeapons;
  readonly version: number;
}

const NO_HUNT: StoredHunt = { tags: NO_TAGS_BOUGHT, attempt: null, quietUntilMs: 0, owned: NO_WEAPONS, version: 0 };

const memoryHunt = heldMemory("Hunt", () => new Map<string, StoredHunt>());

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
    !HUNTING_WEAPONS.includes(row.weapon as HuntingWeapon) ||
    typeof row.seed !== "number" ||
    typeof row.assist !== "boolean" ||
    typeof row.startedAtMs !== "number"
  ) {
    return null;
  }
  return {
    id: row.id, species: species as QuarrySpecies, weapon: row.weapon as HuntingWeapon, seed: row.seed,
    assist: row.assist, startedAtMs: row.startedAtMs, stalkedOnMap: row.stalkedOnMap === true,
  };
}

export async function readStackAcresHunt(profileId: string): Promise<StoredHunt> {
  const supabase = adminClient();
  if (!supabase) return memoryHunt.get(profileId) ?? NO_HUNT;
  const { data, error } = await supabase
    .from("homestead_hunt")
    .select("tag_week, tags_bought, attempt, quiet_until, has_bow, has_rifle, version")
    .eq("profile_id", profileId)
    .maybeSingle();
  if (error) throw new Error(`Could not read your hunting record: ${error.message}`);
  if (!data) return NO_HUNT;
  const row = data as {
    tag_week: number;
    tags_bought: number;
    attempt: unknown;
    quiet_until: string | null;
    has_bow: boolean;
    has_rifle: boolean;
    version: number | string;
  };
  return {
    tags: { week: row.tag_week, bought: row.tags_bought },
    attempt: parseAttempt(row.attempt),
    quietUntilMs: row.quiet_until ? Date.parse(row.quiet_until) : 0,
    owned: { bow: row.has_bow, rifle: row.has_rifle },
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
    has_bow: next.owned.bow,
    has_rifle: next.owned.rifle,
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
