import "server-only";

import { parseBook, type FishingBook } from "@/lib/stackacres/fishing-trips";
import { adminClient } from "./supabase-admin";

/**
 * A farm's fishing keepsakes (lib/stackacres/fishing-trips.ts), kept with the farm so they follow the account to
 * another device. A keepsake only: nothing here is ever read for Gold, goods or skill.
 *
 * `version` is 0 until the first write and guards every one after it, so two devices cannot overwrite each other.
 */
export interface StoredFishingBook {
  readonly book: FishingBook | null;
  readonly version: number;
}

const NO_BOOK: StoredFishingBook = { book: null, version: 0 };

declare global {
  var __riverRoomStackAcresFishingBook: Map<string, { book: FishingBook; version: number }> | undefined;
}

const memoryBooks = globalThis.__riverRoomStackAcresFishingBook ?? new Map<string, { book: FishingBook; version: number }>();
globalThis.__riverRoomStackAcresFishingBook = memoryBooks;

export function __resetStackAcresFishingBookForTest(): void {
  memoryBooks.clear();
}

export async function readStackAcresFishingBook(profileId: string): Promise<StoredFishingBook> {
  const supabase = adminClient();
  if (!supabase) return memoryBooks.get(profileId) ?? NO_BOOK;
  const { data, error } = await supabase
    .from("homestead_fishing_book")
    .select("book, version")
    .eq("profile_id", profileId)
    .maybeSingle();
  if (error) throw new Error(`Could not read your fishing book: ${error.message}`);
  if (!data) return NO_BOOK;
  const row = data as { book: unknown; version: number | string };
  // A stored book that no longer fits the rules reads as none, and the next write replaces it.
  return { book: parseBook(row.book), version: Number(row.version) };
}

/** False when the book moved on since `expectedVersion` was read: read it again, join the two, and write once more. */
export async function writeStackAcresFishingBook(
  profileId: string,
  expectedVersion: number,
  book: FishingBook,
  now: Date,
): Promise<boolean> {
  const supabase = adminClient();
  if (!supabase) {
    const held = memoryBooks.get(profileId);
    if ((held?.version ?? 0) !== expectedVersion) return false;
    memoryBooks.set(profileId, { book, version: expectedVersion + 1 });
    return true;
  }
  const row = { book, version: expectedVersion + 1, updated_at: now.toISOString() };
  if (expectedVersion === 0) {
    const { data, error } = await supabase
      .from("homestead_fishing_book")
      .upsert({ profile_id: profileId, ...row }, { onConflict: "profile_id", ignoreDuplicates: true })
      .select("profile_id");
    if (error) throw new Error(`Could not save your fishing book: ${error.message}`);
    return (data ?? []).length > 0;
  }
  const { data, error } = await supabase
    .from("homestead_fishing_book")
    .update(row)
    .eq("profile_id", profileId)
    .eq("version", expectedVersion)
    .select("profile_id");
  if (error) throw new Error(`Could not save your fishing book: ${error.message}`);
  return (data ?? []).length > 0;
}
