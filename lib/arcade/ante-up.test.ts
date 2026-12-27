import { describe, expect, it } from "vitest";
import {
  ANTE_UP_MAX_MISTAKES,
  anteUpFillProblem,
  fillAnteUpCell,
  resignAnteUpAttempt,
  startAnteUpAttempt,
  tickAnteUpAttempt,
  toAnteUpSnapshot,
} from "./ante-up";

const START = new Date("2026-08-16T12:00:00Z");

describe("tickAnteUpAttempt", () => {
  it("times out exactly at the deadline and never before", () => {
    const attempt = startAnteUpAttempt("expert", 0, "seed", START);
    const deadline = new Date(attempt.expiresAt);
    expect(tickAnteUpAttempt(attempt, new Date(deadline.getTime() - 1))).toBeNull();
    const timedOut = tickAnteUpAttempt(attempt, deadline);
    expect(timedOut?.status).toBe("timed-out");
  });

  it("returns null once already settled -- the tick can't livelock the poll", () => {
    const attempt = startAnteUpAttempt("easy", 0, "seed", START);
    const after = new Date(attempt.expiresAt);
    const timedOut = tickAnteUpAttempt(attempt, after)!;
    expect(tickAnteUpAttempt(timedOut, after)).toBeNull();
  });
});

describe("fillAnteUpCell", () => {
  it("writes a correct digit and counts a wrong one without ending the attempt", () => {
    const attempt = startAnteUpAttempt("easy", 0, "seed", START);
    const emptyIndex = attempt.sudoku.puzzle.findIndex((value) => value === 0);
    const right = attempt.sudoku.solution[emptyIndex];
    const wrong = (right % 9) + 1;

    const { attempt: afterWrong, correct: wasCorrect } = fillAnteUpCell(attempt, emptyIndex, wrong, START);
    expect(wasCorrect).toBe(false);
    expect(afterWrong.sudoku.mistakes).toBe(right === wrong ? 0 : 1);
    expect(afterWrong.status).toBe("active");

    const { attempt: afterRight } = fillAnteUpCell(afterWrong, emptyIndex, right, START);
    expect(afterRight.sudoku.entries[emptyIndex]).toBe(right);
    expect(afterRight.status).toBe("active");
  });

  it("ends the attempt as a loss on the third wrong digit", () => {
    let attempt = startAnteUpAttempt("easy", 1000, "seed", START);
    const empties = attempt.sudoku.puzzle.flatMap((value, index) => (value === 0 ? [index] : []));
    for (let i = 0; i < ANTE_UP_MAX_MISTAKES; i++) {
      const index = empties[i];
      const wrong = (attempt.sudoku.solution[index] % 9) + 1;
      attempt = fillAnteUpCell(attempt, index, wrong, START).attempt;
      expect(attempt.status).toBe(i < ANTE_UP_MAX_MISTAKES - 1 ? "active" : "lost");
    }
    expect(toAnteUpSnapshot(attempt, { id: "x", version: 1 }, START).maxMistakes).toBe(ANTE_UP_MAX_MISTAKES);
  });

  it("refuses a fill once the attempt is over, without touching state", () => {
    const attempt = startAnteUpAttempt("easy", 0, "seed", START);
    const timedOut = tickAnteUpAttempt(attempt, new Date(attempt.expiresAt))!;
    const emptyIndex = timedOut.sudoku.puzzle.findIndex((value) => value === 0);
    expect(anteUpFillProblem(timedOut, emptyIndex, 1)).toBe("finished");
    const { correct } = fillAnteUpCell(timedOut, emptyIndex, timedOut.sudoku.solution[emptyIndex], START);
    expect(correct).toBe(false);
  });
});

describe("resignAnteUpAttempt", () => {
  it("is a no-op on an attempt that already ended", () => {
    const attempt = startAnteUpAttempt("easy", 500, "seed", START);
    const timedOut = tickAnteUpAttempt(attempt, new Date(attempt.expiresAt))!;
    expect(resignAnteUpAttempt(timedOut, START).status).toBe("timed-out");
  });
});

describe("toAnteUpSnapshot", () => {
  it("never carries the solution", () => {
    const attempt = startAnteUpAttempt("easy", 500, "seed", START);
    const snap = toAnteUpSnapshot(attempt, { id: "a1", version: 1 }, START) as unknown as Record<string, unknown>;
    expect(snap.solution).toBeUndefined();
    expect((snap as { sudoku?: unknown }).sudoku).toBeUndefined();
  });

  it("floors msRemaining at 0 rather than going negative", () => {
    const attempt = startAnteUpAttempt("easy", 0, "seed", START);
    const wellPast = new Date(Date.parse(attempt.expiresAt) + 60_000);
    const snap = toAnteUpSnapshot(attempt, { id: "a1", version: 1 }, wellPast);
    expect(snap.msRemaining).toBe(0);
  });
});
