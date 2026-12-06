import { describe, expect, it } from "vitest";
import { applyRun, loadProgress, NEW_PROGRESS, recordEscape, saveProgress } from "./progress";
import { createState } from "./sim";
import { TOWN_ARENA } from "./town";
import type { SimState } from "./types";

function finished(over: { wave?: number; score?: number } = {}): SimState {
  const state = createState(1);
  state.wave.number = over.wave ?? 1;
  state.score = over.score ?? 0;
  state.status = "dead";
  return state;
}

function memory(initial: string | null = null) {
  let value = initial;
  return {
    getItem: () => value,
    setItem: (_key: string, next: string) => {
      value = next;
    },
    peek: () => value,
  };
}

describe("a finished run", () => {
  it("counts the run and keeps the best wave and score", () => {
    const first = applyRun(NEW_PROGRESS, finished({ wave: 4, score: 900 }));
    expect(first.progress).toEqual({ runs: 1, bestWave: 4, bestScore: 900, escapes: 0, medals: [] });
    const worse = applyRun(first.progress, finished({ wave: 2, score: 300 }));
    expect(worse.progress).toEqual({ runs: 2, bestWave: 4, bestScore: 900, escapes: 0, medals: [] });
  });

  it("flags a new best round, but not the first run and not a worse one", () => {
    const first = applyRun(NEW_PROGRESS, finished({ wave: 4 }));
    expect(first.newBest).toBe(false);
    const better = applyRun(first.progress, finished({ wave: 6 }));
    expect(better.newBest).toBe(true);
    expect(applyRun(better.progress, finished({ wave: 6 })).newBest).toBe(false);
    expect(applyRun(better.progress, finished({ wave: 3 })).newBest).toBe(false);
  });

  it("flags a new best score the same way", () => {
    const first = applyRun(NEW_PROGRESS, finished({ score: 500 }));
    expect(first.newBestScore).toBe(false);
    expect(applyRun(first.progress, finished({ score: 800 })).newBestScore).toBe(true);
    expect(applyRun(first.progress, finished({ score: 100 })).newBestScore).toBe(false);
  });
});

describe("a run that ended on the bus", () => {
  it("counts as an escape, and a death does not", () => {
    const won = finished({ wave: 9, score: 7000 });
    won.status = "won";
    const out = applyRun(NEW_PROGRESS, won);
    expect(out.progress.escapes).toBe(1);
    expect(applyRun(out.progress, finished()).progress.escapes).toBe(1);
  });
});

describe("reaching the town", () => {
  it("counts an escape when the bus arrives, and the run that ends there does not count it twice", () => {
    const arrived = recordEscape(NEW_PROGRESS);
    expect(arrived.escapes).toBe(1);
    const town = finished({ wave: 14, score: 9000 });
    town.arena = TOWN_ARENA;
    expect(applyRun(arrived, town).progress.escapes).toBe(1);
  });
});

describe("saved progress", () => {
  it("round-trips", () => {
    const storage = memory();
    saveProgress({ runs: 3, bestWave: 9, bestScore: 12345, escapes: 1, medals: ["round5", "knife"] }, storage);
    expect(loadProgress(storage)).toEqual({ runs: 3, bestWave: 9, bestScore: 12345, escapes: 1, medals: ["round5", "knife"] });
  });

  it("starts fresh when nothing is saved or the save is junk", () => {
    expect(loadProgress(memory(null))).toEqual(NEW_PROGRESS);
    expect(loadProgress(memory("not json"))).toEqual(NEW_PROGRESS);
    expect(loadProgress(memory('{"runs":-4,"bestWave":"x"}'))).toEqual(NEW_PROGRESS);
    expect(loadProgress(null)).toEqual(NEW_PROGRESS);
  });

  it("keeps only text ids from the saved medals, once each", () => {
    expect(loadProgress(memory('{"runs":1,"medals":["a",3,"a",null,"b"]}')).medals).toEqual(["a", "b"]);
    expect(loadProgress(memory('{"runs":1,"medals":"nope"}')).medals).toEqual([]);
  });

  it("reads an older save that had XP, and drops the XP", () => {
    expect(loadProgress(memory('{"xp":700,"runs":5,"bestWave":8,"bestScore":4000}'))).toEqual({ runs: 5, bestWave: 8, bestScore: 4000, escapes: 0, medals: [] });
  });
});

describe("medals", () => {
  it("are kept from a finished run and never lost or repeated", () => {
    const state = finished({ wave: 11 });
    const out = applyRun(NEW_PROGRESS, state);
    expect(out.progress.medals).toEqual(["round5", "round10"]);
    const again = applyRun({ ...out.progress, medals: ["knife", "round5"] }, finished({ wave: 6 }));
    expect(again.progress.medals).toEqual(["knife", "round5"]);
  });
});
