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
}

export const NEW_PROGRESS: Progress = { runs: 0, bestWave: 0, bestScore: 0, escapes: 0 };

export interface RunResult {
  progress: Progress;
  /** Reached a higher round than any earlier run. The very first run does not count: there was nothing to beat. */
  newBest: boolean;
  /** Scored more than any earlier run, first run excluded. */
  newBestScore: boolean;
}

export function applyRun(progress: Progress, state: SimState): RunResult {
  const next: Progress = {
    runs: progress.runs + 1,
    bestWave: Math.max(progress.bestWave, state.wave.number),
    bestScore: Math.max(progress.bestScore, state.score),
    escapes: progress.escapes + (state.status === "won" ? 1 : 0),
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
    if (!raw) return { ...NEW_PROGRESS };
    const data: unknown = JSON.parse(raw);
    if (typeof data !== "object" || data === null) return { ...NEW_PROGRESS };
    const record = data as Record<string, unknown>;
    return { runs: count(record.runs), bestWave: count(record.bestWave), bestScore: count(record.bestScore), escapes: count(record.escapes) };
  } catch {
    return { ...NEW_PROGRESS };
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
