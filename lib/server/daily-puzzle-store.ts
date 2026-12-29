import "server-only";
import { randomUUID } from "crypto";
import { adminClient } from "./supabase-admin";

type DailyPuzzleStatus = "active" | "complete";

export interface StoredPuzzleRound<TRound> {
  id: string;
  profileId: string;
  game: string;
  day: string;
  version: number;
  status: DailyPuzzleStatus;
  round: TRound;
}

export class DailyPuzzleAlreadyStarted extends Error {
  constructor(game: string, day: string) {
    super(`You have already started the ${game} puzzle for ${day}.`);
    this.name = "DailyPuzzleAlreadyStarted";
  }
}

declare global {
  var __riverRoomDailyPuzzles: Map<string, StoredPuzzleRound<unknown>> | undefined;
  var __riverRoomDailyPuzzleCanon: Map<string, unknown> | undefined;
}

const memoryRounds = globalThis.__riverRoomDailyPuzzles ?? new Map<string, StoredPuzzleRound<unknown>>();
globalThis.__riverRoomDailyPuzzles = memoryRounds;

const memoryCanon = globalThis.__riverRoomDailyPuzzleCanon ?? new Map<string, unknown>();
globalThis.__riverRoomDailyPuzzleCanon = memoryCanon;

export function __resetDailyPuzzlesForTest(): void {
  memoryRounds.clear();
  memoryCanon.clear();
}

function memoryKey(profileId: string, game: string, day: string): string {
  return `${profileId}:${game}:${day}`;
}

interface PuzzleRow {
  id: string;
  profile_id: string;
  game: string;
  puzzle_day: string;
  version: number | string;
  status: string;
  state: unknown;
}

const PUZZLE_COLUMNS = "id, profile_id, game, puzzle_day, version, status, state";

function fromRow<TRound>(row: PuzzleRow): StoredPuzzleRound<TRound> {
  return {
    id: String(row.id),
    profileId: String(row.profile_id),
    game: String(row.game),
    day: String(row.puzzle_day).slice(0, 10),
    version: Number(row.version),
    status: String(row.status) as DailyPuzzleStatus,
    round: row.state as TRound,
  };
}

function clone<TRound>(stored: StoredPuzzleRound<TRound>): StoredPuzzleRound<TRound> {
  return { ...stored, round: structuredClone(stored.round) };
}

export async function getPuzzleRound<TRound>(
  profileId: string,
  game: string,
  day: string,
): Promise<StoredPuzzleRound<TRound> | null> {
  const supabase = adminClient();
  if (!supabase) {
    const found = memoryRounds.get(memoryKey(profileId, game, day));
    return found ? (clone(found) as StoredPuzzleRound<TRound>) : null;
  }

  const { data, error } = await supabase
    .from("daily_puzzle_rounds")
    .select(PUZZLE_COLUMNS)
    .eq("profile_id", profileId)
    .eq("game", game)
    .eq("puzzle_day", day)
    .maybeSingle();
  if (error) throw new Error(`Could not load the ${game} puzzle: ${error.message}`);
  return data ? fromRow<TRound>(data as PuzzleRow) : null;
}

export async function createPuzzleRound<TRound>(input: {
  /** Chosen by the caller, so an insert whose reply was lost can be looked up. */
  id?: string;
  profileId: string;
  game: string;
  day: string;
  round: TRound;
  complete: boolean;
}): Promise<StoredPuzzleRound<TRound>> {
  const supabase = adminClient();
  const status: DailyPuzzleStatus = input.complete ? "complete" : "active";

  if (!supabase) {
    const key = memoryKey(input.profileId, input.game, input.day);
    if (memoryRounds.has(key)) throw new DailyPuzzleAlreadyStarted(input.game, input.day);
    const stored: StoredPuzzleRound<TRound> = {
      id: input.id ?? randomUUID(),
      profileId: input.profileId,
      game: input.game,
      day: input.day,
      version: 1,
      status,
      round: input.round,
    };
    memoryRounds.set(key, clone(stored) as StoredPuzzleRound<unknown>);
    return clone(stored);
  }

  const { data, error } = await supabase
    .from("daily_puzzle_rounds")
    .insert({
      id: input.id ?? randomUUID(),
      profile_id: input.profileId,
      game: input.game,
      puzzle_day: input.day,
      version: 1,
      status,
      state: input.round,
    })
    .select(PUZZLE_COLUMNS)
    .single();
  if (error) {
    if (error.code === "23505") throw new DailyPuzzleAlreadyStarted(input.game, input.day);
    throw new Error(`Could not open the ${input.game} puzzle: ${error.message}`);
  }
  return fromRow<TRound>(data as PuzzleRow);
}

/** Version-guarded write. Null means another request won the race: the caller must not pay for its own result. */
export async function advancePuzzleRound<TRound>(
  current: StoredPuzzleRound<TRound>,
  next: TRound,
  complete: boolean,
): Promise<StoredPuzzleRound<TRound> | null> {
  const supabase = adminClient();
  const status: DailyPuzzleStatus = complete ? "complete" : "active";
  const version = current.version + 1;

  if (!supabase) {
    const key = memoryKey(current.profileId, current.game, current.day);
    const stored = memoryRounds.get(key);
    if (!stored || stored.status !== "active" || stored.version !== current.version) return null;
    const updated: StoredPuzzleRound<TRound> = {
      ...(stored as StoredPuzzleRound<TRound>),
      version,
      status,
      round: next,
    };
    memoryRounds.set(key, clone(updated) as StoredPuzzleRound<unknown>);
    return clone(updated);
  }

  const { data, error } = await supabase
    .from("daily_puzzle_rounds")
    .update({ version, status, state: next, updated_at: new Date().toISOString() })
    .eq("id", current.id)
    .eq("version", current.version)
    .eq("status", "active")
    .select(PUZZLE_COLUMNS)
    .maybeSingle();
  if (error) throw new Error(`Could not save the ${current.game} puzzle: ${error.message}`);
  return data ? fromRow<TRound>(data as PuzzleRow) : null;
}

async function findAnyPuzzleRound<TRound>(
  game: string,
  day: string,
): Promise<StoredPuzzleRound<TRound> | null> {
  const supabase = adminClient();
  if (!supabase) {
    for (const stored of memoryRounds.values()) {
      if (stored.game === game && stored.day === day) return clone(stored) as StoredPuzzleRound<TRound>;
    }
    return null;
  }

  const { data, error } = await supabase
    .from("daily_puzzle_rounds")
    .select(PUZZLE_COLUMNS)
    .eq("game", game)
    .eq("puzzle_day", day)
    .limit(1)
    .maybeSingle();
  if (error) throw new Error(`Could not check for an existing ${game} attempt: ${error.message}`);
  return data ? fromRow<TRound>(data as PuzzleRow) : null;
}

/**
 * The answer for a day, fixed the first time it is asked for. Without this, growing the answer pool would
 * silently change past days. Racing callers all return the row that won the insert, not their own guess.
 */
export async function getOrCreateCanonicalAnswer<TAnswer>(
  game: string,
  day: string,
  compute: () => TAnswer,
  extractFromRound: (round: unknown) => TAnswer,
): Promise<TAnswer> {
  const supabase = adminClient();
  const key = `${game}:${day}`;

  if (!supabase) {
    const cached = memoryCanon.get(key);
    if (cached !== undefined) return structuredClone(cached) as TAnswer;
    const prior = await findAnyPuzzleRound(game, day);
    const answer = prior ? extractFromRound(prior.round) : compute();
    const winner = memoryCanon.get(key);
    if (winner !== undefined) return structuredClone(winner) as TAnswer;
    memoryCanon.set(key, structuredClone(answer));
    return answer;
  }

  const prior = await findAnyPuzzleRound(game, day);
  const answer = prior ? extractFromRound(prior.round) : compute();

  const { error: upsertError } = await supabase
    .from("daily_puzzle_canon")
    .upsert({ game, puzzle_day: day, state: { answer } }, { onConflict: "game,puzzle_day", ignoreDuplicates: true });
  if (upsertError) throw new Error(`Could not cache the canonical ${game} answer for ${day}: ${upsertError.message}`);

  const { data, error } = await supabase
    .from("daily_puzzle_canon")
    .select("state")
    .eq("game", game)
    .eq("puzzle_day", day)
    .single();
  if (error) throw new Error(`Could not resolve the canonical ${game} answer for ${day}: ${error.message}`);
  return (data.state as { answer: TAnswer }).answer;
}

export async function getPuzzleRoundsForProfile<TRound>(
  profileId: string,
  game: string,
  options: { before?: string } = {},
): Promise<StoredPuzzleRound<TRound>[]> {
  const supabase = adminClient();

  if (!supabase) {
    const rounds = [...memoryRounds.values()]
      .filter((stored) => stored.profileId === profileId && stored.game === game)
      .filter((stored) => !options.before || stored.day < options.before)
      .sort((a, b) => (a.day < b.day ? 1 : a.day > b.day ? -1 : 0));
    return rounds.map((stored) => clone(stored) as StoredPuzzleRound<TRound>);
  }

  let query = supabase
    .from("daily_puzzle_rounds")
    .select(PUZZLE_COLUMNS)
    .eq("profile_id", profileId)
    .eq("game", game)
    .order("puzzle_day", { ascending: false });
  if (options.before) query = query.lt("puzzle_day", options.before);

  const { data, error } = await query;
  if (error) throw new Error(`Could not load ${game} history: ${error.message}`);
  return (data as PuzzleRow[]).map((row) => fromRow<TRound>(row));
}
