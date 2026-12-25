import "server-only";

import { isLoungeMeal, type LoungeState, type LoungeStock } from "@/lib/stackacres/lounge";
import { adminClient } from "./supabase-admin";

/**
 * Persistence for the Lantern Lounge a player owns (lib/stackacres/lounge.ts), in `homestead_lounge`
 * (20261215020000_stackacres_lounge.sql).
 *
 * Every write names the version it read and lands only if the row is still at it, bumping it by one. A write
 * that finds the row moved on changes nothing and the service reads again. Paying for anything is the
 * service's job.
 */

declare global {
  var __riverRoomStackAcresLounge: Map<string, LoungeState> | undefined;
}

const memoryLounge = globalThis.__riverRoomStackAcresLounge ?? new Map<string, LoungeState>();
globalThis.__riverRoomStackAcresLounge = memoryLounge;

export function __resetStackAcresLoungeForTest(): void {
  memoryLounge.clear();
}

const clone = (state: LoungeState): LoungeState => ({ ...state, stock: { ...state.stock }, till: { ...state.till } });

function stockOf(value: unknown): LoungeStock {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  return Object.fromEntries(
    Object.entries(value).flatMap(([item, quantity]) => {
      const amount = Number(quantity);
      return isLoungeMeal(item) && Number.isInteger(amount) && amount > 0 ? [[item, amount]] : [];
    }),
  ) as LoungeStock;
}

interface LoungeRow {
  stock: unknown;
  till_takings: number | string;
  till_since: string;
  till_opened_at: string;
  collected: number | string;
  version: number | string;
}

function stateOf(row: LoungeRow): LoungeState {
  return {
    stock: stockOf(row.stock),
    till: {
      takings: Number(row.till_takings),
      since: new Date(row.till_since).toISOString(),
      openedAt: new Date(row.till_opened_at).toISOString(),
    },
    collected: Number(row.collected),
    version: Number(row.version),
  };
}

export async function readLounge(profileId: string): Promise<LoungeState | null> {
  const supabase = adminClient();
  if (!supabase) {
    const state = memoryLounge.get(profileId);
    return state ? clone(state) : null;
  }
  const { data, error } = await supabase
    .from("homestead_lounge")
    .select("stock, till_takings, till_since, till_opened_at, collected, version")
    .eq("profile_id", profileId)
    .maybeSingle();
  if (error) throw new Error(`Could not read your Lounge: ${error.message}`);
  return data ? stateOf(data as LoungeRow) : null;
}

/** Makes the Lounge theirs. False when this player already owns it. */
export async function createLounge(profileId: string, state: Omit<LoungeState, "version">): Promise<boolean> {
  const supabase = adminClient();
  if (!supabase) {
    if (memoryLounge.has(profileId)) return false;
    memoryLounge.set(profileId, clone({ ...state, version: 0 }));
    return true;
  }
  const { data, error } = await supabase
    .from("homestead_lounge")
    .upsert(
      {
        profile_id: profileId,
        stock: state.stock,
        till_takings: state.till.takings,
        till_since: state.till.since,
        till_opened_at: state.till.openedAt,
        collected: state.collected,
        version: 0,
      },
      { onConflict: "profile_id", ignoreDuplicates: true },
    )
    .select("profile_id");
  if (error) throw new Error(`Could not buy the Lounge: ${error.message}`);
  return (data ?? []).length > 0;
}

/** The Lounge as its table holds it. */
export function loungeRow(state: Omit<LoungeState, "version">, version: number) {
  return {
    stock: state.stock,
    till_takings: state.till.takings,
    till_since: state.till.since,
    till_opened_at: state.till.openedAt,
    collected: state.collected,
    version,
  };
}

/** Writes the Lounge as `next` if it is still at `expected`, moving it on by one. True when this call wrote it. */
export async function writeLounge(profileId: string, expected: number, next: Omit<LoungeState, "version">): Promise<boolean> {
  const supabase = adminClient();
  if (!supabase) {
    const current = memoryLounge.get(profileId);
    if (!current || current.version !== expected) return false;
    memoryLounge.set(profileId, clone({ ...next, version: expected + 1 }));
    return true;
  }
  const { data, error } = await supabase
    .from("homestead_lounge")
    .update({ ...loungeRow(next, expected + 1), updated_at: new Date().toISOString() })
    .eq("profile_id", profileId)
    .eq("version", expected)
    .select("profile_id");
  if (error) throw new Error(`Could not save your Lounge: ${error.message}`);
  return (data ?? []).length > 0;
}
