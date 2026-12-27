import "server-only";
import type { FarmBoardPeriodKind, StoredFarmBoard } from "@/lib/stackacres/farm-board";
import { adminClient } from "./supabase-admin";

export interface FarmBoardRow {
  readonly board: StoredFarmBoard;
  /** 0 means no row yet. */
  readonly version: number;
}

declare global {
  var __riverRoomStackAcresFarmBoard: Map<string, FarmBoardRow> | undefined;
}

const memoryBoards = globalThis.__riverRoomStackAcresFarmBoard ?? new Map<string, FarmBoardRow>();
globalThis.__riverRoomStackAcresFarmBoard = memoryBoards;

export function __resetStackAcresFarmBoardMemory(): void {
  memoryBoards.clear();
}

function key(profileId: string, periodKind: FarmBoardPeriodKind, periodStart: string): string {
  return `${profileId}:${periodKind}:${periodStart}`;
}

export function farmBoardFromBatchRow(
  row: { board: StoredFarmBoard; version: number | string } | null,
): FarmBoardRow | null {
  if (!row) return null;
  return { board: row.board, version: Number(row.version) };
}

export async function readStackAcresFarmBoard(
  profileId: string,
  periodKind: FarmBoardPeriodKind,
  periodStart: string,
): Promise<FarmBoardRow | null> {
  const supabase = adminClient();
  if (!supabase) return memoryBoards.get(key(profileId, periodKind, periodStart)) ?? null;

  const { data, error } = await supabase
    .from("homestead_farm_board")
    .select("board, version")
    .eq("profile_id", profileId)
    .eq("period_kind", periodKind)
    .eq("period_start", periodStart)
    .maybeSingle();
  if (error) throw new Error(`Could not read your farm board: ${error.message}`);
  return farmBoardFromBatchRow(data as { board: StoredFarmBoard; version: number | string } | null);
}

/** Never overwrites: returns the board already drawn, so the draw is stable for the whole period. */
export async function drawStackAcresFarmBoard(
  profileId: string,
  periodKind: FarmBoardPeriodKind,
  periodStart: string,
  board: StoredFarmBoard,
): Promise<FarmBoardRow> {
  const supabase = adminClient();
  if (!supabase) {
    const id = key(profileId, periodKind, periodStart);
    const existing = memoryBoards.get(id);
    if (existing) return existing;
    const fresh: FarmBoardRow = { board, version: 1 };
    memoryBoards.set(id, fresh);
    return fresh;
  }

  const { data, error } = await supabase.rpc("draw_homestead_farm_board", {
    p_profile_id: profileId,
    p_period_kind: periodKind,
    p_period_start: periodStart,
    p_board: board,
  });
  if (error) throw new Error(`Could not open your farm board: ${error.message}`);
  // The RPC's OUT parameters are named apart from the table's columns.
  const row = (Array.isArray(data) ? data[0] : data) as
    | { out_board: StoredFarmBoard; out_version: number | string }
    | null;
  const parsed = row ? farmBoardFromBatchRow({ board: row.out_board, version: row.out_version }) : null;
  if (!parsed) throw new Error("Could not open your farm board.");
  return parsed;
}

/** Null when the row is no longer at `expectedVersion`; the caller re-reads and retries. */
export async function writeStackAcresFarmBoard(
  profileId: string,
  periodKind: FarmBoardPeriodKind,
  periodStart: string,
  board: StoredFarmBoard,
  expectedVersion: number,
): Promise<number | null> {
  const supabase = adminClient();
  if (!supabase) {
    const id = key(profileId, periodKind, periodStart);
    const current = memoryBoards.get(id);
    if (!current || current.version !== expectedVersion) return null;
    const next: FarmBoardRow = { board, version: current.version + 1 };
    memoryBoards.set(id, next);
    return next.version;
  }

  const { data, error } = await supabase.rpc("write_homestead_farm_board", {
    p_profile_id: profileId,
    p_period_kind: periodKind,
    p_period_start: periodStart,
    p_board: board,
    p_expected_version: expectedVersion,
  });
  if (error) throw new Error(`Could not save your farm board: ${error.message}`);
  return data === null ? null : Number(data);
}
