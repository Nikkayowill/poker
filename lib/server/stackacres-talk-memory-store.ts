import "server-only";
import { heldMemory } from "./stackacres-memory";

import { parseTalkRecord, type TalkRecord } from "@/lib/stackacres/talk/memory";
import { adminClient } from "./supabase-admin";

/**
 * What a farm's townspeople remember of talking with its farmer (lib/stackacres/talk/memory.ts), kept with the farm so
 * it follows the account to another device. Nothing here is ever read for friendship, Gold, goods or skill.
 *
 * `version` is 0 until the first write and guards every one after it, so two devices cannot overwrite each other.
 */
interface StoredTalkMemory {
  readonly talk: TalkRecord | null;
  readonly version: number;
}

const NOTHING: StoredTalkMemory = { talk: null, version: 0 };
const TABLE = "homestead_talk_memory";

const held = heldMemory("TalkMemory", () => new Map<string, { talk: TalkRecord; version: number }>());

export function __resetStackAcresTalkMemoryForTest(): void {
  held.clear();
}

/** Null when the table isn't there yet: devices then keep their own memory, as they always did. */
export async function readStackAcresTalkMemory(profileId: string): Promise<StoredTalkMemory | null> {
  const supabase = adminClient();
  if (!supabase) return held.get(profileId) ?? NOTHING;
  const { data, error } = await supabase.from(TABLE).select("talk, version").eq("profile_id", profileId).maybeSingle();
  if (error?.code === "PGRST205" || error?.code === "42P01") {
    console.error("stackacres.talk_memory_missing", { code: error.code, message: error.message });
    return null;
  }
  if (error) throw new Error(`Could not read what the town remembers: ${error.message}`);
  if (!data) return NOTHING;
  const row = data as { talk: unknown; version: number | string };
  return { talk: parseTalkRecord(row.talk), version: Number(row.version) };
}

/** False when it moved on since `expectedVersion` was read: read it again, join the two, and write once more. */
export async function writeStackAcresTalkMemory(profileId: string, expectedVersion: number, talk: TalkRecord, now: Date): Promise<boolean> {
  const supabase = adminClient();
  if (!supabase) {
    if ((held.get(profileId)?.version ?? 0) !== expectedVersion) return false;
    held.set(profileId, { talk, version: expectedVersion + 1 });
    return true;
  }
  const row = { talk, version: expectedVersion + 1, updated_at: now.toISOString() };
  const table = supabase.from(TABLE);
  const { data, error } = await (expectedVersion === 0
    ? table.upsert({ profile_id: profileId, ...row }, { onConflict: "profile_id", ignoreDuplicates: true })
    : table.update(row).eq("profile_id", profileId).eq("version", expectedVersion)
  ).select("profile_id");
  if (error) throw new Error(`Could not save what the town remembers: ${error.message}`);
  return (data ?? []).length > 0;
}
