import { earnedMedals, mergeMedals } from "./medals";
import { moveOldSaves, PROGRESS_KEY } from "./old-name";
import type { SimState } from "./types";

/** Kept in the browser only. Older saves also had XP and a rank; those are ignored. */

export interface Progress {
  runs: number;
  bestWave: number;
  bestScore: number;
  escapes: number;
  medals: string[];
}

export const NEW_PROGRESS: Progress = { runs: 0, bestWave: 0, bestScore: 0, escapes: 0, medals: [] };

export interface RunResult {
  progress: Progress;
  /** The first run never counts: there was nothing to beat. */
  newBest: boolean;
  newBestScore: boolean;
}

/** Counts the moment the bus arrives, so closing the tab there does not lose it. */
export function recordEscape(progress: Progress): Progress {
  return { ...progress, escapes: progress.escapes + 1 };
}

export function applyRun(progress: Progress, state: SimState): RunResult {
  const next: Progress = {
    runs: progress.runs + 1,
    bestWave: Math.max(progress.bestWave, state.wave.number),
    bestScore: Math.max(progress.bestScore, state.score),
    escapes: progress.escapes,
    medals: mergeMedals(progress.medals, earnedMedals(state)),
  };
  return {
    progress: next,
    newBest: progress.runs > 0 && state.wave.number > progress.bestWave,
    newBestScore: progress.runs > 0 && state.score > progress.bestScore,
  };
}


function count(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 ? Math.floor(value) : 0;
}

/** Never throws: storage can be blocked. */
export function loadProgress(storage: Pick<Storage, "getItem"> | null = safeStorage()): Progress {
  try {
    const raw = storage?.getItem(PROGRESS_KEY);
    if (!raw) return NEW_PROGRESS;
    const data: unknown = JSON.parse(raw);
    if (typeof data !== "object" || data === null) return NEW_PROGRESS;
    const record = data as Record<string, unknown>;
    const medals = Array.isArray(record.medals) ? record.medals.filter((id): id is string => typeof id === "string") : [];
    return { runs: count(record.runs), bestWave: count(record.bestWave), bestScore: count(record.bestScore), escapes: count(record.escapes), medals: mergeMedals([], medals) };
  } catch {
    return NEW_PROGRESS;
  }
}

export function saveProgress(progress: Progress, storage: Pick<Storage, "setItem"> | null = safeStorage()): void {
  try {
    storage?.setItem(PROGRESS_KEY, JSON.stringify(progress));
  } catch {
  }
}

function safeStorage(): Storage | null {
  try {
    if (typeof window === "undefined") return null;
    moveOldSaves(window.localStorage);
    return window.localStorage;
  } catch {
    return null;
  }
}
