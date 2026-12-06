import { earnedMedals, mergeMedals } from "./medals";
import type { SimState } from "./types";

/**
 * What the player keeps between runs: how many they have played and their best
 * wave and score. It lives in the browser for now: there is no account or Gold
 * behind it. (Older saves also had XP and a rank; those are ignored.)
 */

export interface Progress {
  runs: number;
  bestWave: number;
  bestScore: number;
  /** Runs that ended on the bus rather than in the dirt. */
  escapes: number;
  /** Ids of the medals ever earned, in the order they came. */
  medals: string[];
}

export const NEW_PROGRESS: Progress = { runs: 0, bestWave: 0, bestScore: 0, escapes: 0, medals: [] };

export interface RunResult {
  progress: Progress;
  /** Reached a higher round than any earlier run. The very first run does not count: there was nothing to beat. */
  newBest: boolean;
  /** Scored more than any earlier run, first run excluded. */
  newBestScore: boolean;
}

/** The bus has reached the town. It counts the moment it arrives, so closing the tab there does not lose it. */
export function recordEscape(progress: Progress): Progress {
  return { ...progress, escapes: progress.escapes + 1 };
}

export function applyRun(progress: Progress, state: SimState): RunResult {
  const next: Progress = {
    runs: progress.runs + 1,
    bestWave: Math.max(progress.bestWave, state.wave.number),
    bestScore: Math.max(progress.bestScore, state.score),
    escapes: progress.escapes + (state.status === "won" ? 1 : 0),
    medals: mergeMedals(progress.medals, earnedMedals(state)),
  };
  return {
    progress: next,
    newBest: progress.runs > 0 && state.wave.number > progress.bestWave,
    newBestScore: progress.runs > 0 && state.score > progress.bestScore,
  };
}

const STORAGE_KEY = "stackstrike:progress";

function count(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 ? Math.floor(value) : 0;
}

/** Reads saved progress, or a fresh start if there is none or it is unreadable. Never throws: storage can be blocked. */
export function loadProgress(storage: Pick<Storage, "getItem"> | null = safeStorage()): Progress {
  try {
    const raw = storage?.getItem(STORAGE_KEY);
    if (!raw) return { ...NEW_PROGRESS, medals: [] };
    const data: unknown = JSON.parse(raw);
    if (typeof data !== "object" || data === null) return { ...NEW_PROGRESS, medals: [] };
    const record = data as Record<string, unknown>;
    const medals = Array.isArray(record.medals) ? record.medals.filter((id): id is string => typeof id === "string") : [];
    return { runs: count(record.runs), bestWave: count(record.bestWave), bestScore: count(record.bestScore), escapes: count(record.escapes), medals: mergeMedals([], medals) };
  } catch {
    return { ...NEW_PROGRESS, medals: [] };
  }
}

export function saveProgress(progress: Progress, storage: Pick<Storage, "setItem"> | null = safeStorage()): void {
  try {
    storage?.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    // Not saved this time; the run still counted on screen.
  }
}

function safeStorage(): Storage | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
}
