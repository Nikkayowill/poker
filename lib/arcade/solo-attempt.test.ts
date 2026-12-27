import { describe, expect, it } from "vitest";
import {
  placeAnteUpBlockudokuPiece,
  startAnteUpBlockudoku,
  tickAnteUpBlockudoku,
} from "./ante-up-blockudoku";
import {
  anteUpMinesweeperRevealProblem,
  chordAnteUpMinesweeperCell,
  flagAnteUpMinesweeperCell,
  resignAnteUpMinesweeper,
  revealAnteUpMinesweeperCell,
  startAnteUpMinesweeper,
  tickAnteUpMinesweeper,
  toAnteUpMinesweeperSnapshot,
} from "./ante-up-minesweeper";
import {
  anteUpNonogramHintProblem,
  anteUpNonogramUndoProblem,
  startAnteUpNonogram,
  strokeAnteUpNonogram,
} from "./ante-up-nonogram";
import {
  anteUpWordFillInTerms,
  placeAnteUpWordFillInWord,
  startAnteUpWordFillIn,
  toAnteUpWordFillInSnapshot,
} from "./ante-up-word-fill-in";
import { BLOCKUDOKU_SHAPES } from "./puzzles/blockudoku";
import { dealNonogram } from "./puzzles/nonogram-deal";
import { startWordFillInRound } from "./puzzles/word-fill-in";
import { clockView, isExpired, isPlayable, multiplierPayout } from "./solo-attempt";

const NOW = new Date("2026-08-24T12:00:00.000Z");
const at = (ms: number) => new Date(NOW.getTime() + ms);
const META = { id: "a1", version: 2 };

describe("the first-move clock", () => {
  const attempt = { status: "active" as const, timeLimitMs: 60_000 };
  const running = { startedAt: NOW.toISOString(), endedAt: null };

  it("never expires before the first move", () => {
    const untouched = { startedAt: null, endedAt: null };
    expect(isExpired(attempt, untouched, at(1e9))).toBe(false);
    expect(isPlayable(attempt, untouched, at(1e9))).toBe(true);
    expect(clockView(attempt, untouched, at(1e9))).toMatchObject({ expiresAt: null, msRemaining: null, elapsedMs: 0 });
  });

  it("expires exactly at the deadline, and only once", () => {
    expect(isPlayable(attempt, running, at(59_999))).toBe(true);
    expect(isExpired(attempt, running, at(60_000))).toBe(true);
    expect(isPlayable(attempt, running, at(60_000))).toBe(false);
    expect(isExpired({ ...attempt, status: "timed-out" }, running, at(60_000))).toBe(false);
  });

  it("counts down to zero, and freezes elapsed time at the end of the round", () => {
    expect(clockView(attempt, running, at(20_000))).toMatchObject({ msRemaining: 40_000, elapsedMs: 20_000 });
    expect(clockView(attempt, running, at(90_000)).msRemaining).toBe(0);
    const ended = { ...running, endedAt: at(30_000).toISOString() };
    expect(clockView({ ...attempt, status: "won" }, ended, at(40_000))).toMatchObject({ msRemaining: 0, elapsedMs: 30_000 });
  });

  it("pays only a win, in whole Gold, at the multiplier the attempt stored", () => {
    expect(multiplierPayout({ status: "won", wager: 333, multiplier: 1.5 })).toBe(500);
    for (const status of ["active", "lost", "timed-out"]) {
      expect(multiplierPayout({ status, wager: 1000, multiplier: 2 })).toBe(0);
    }
  });
});

describe("minesweeper attempts", () => {
  const started = (seed = 11) =>
    revealAnteUpMinesweeperCell(startAnteUpMinesweeper("beginner", 1000, seed, NOW), 40, NOW);

  it("refuses every move once the clock has run out, even before a tick lands", () => {
    const attempt = started();
    const late = at(attempt.timeLimitMs + 1);
    const hidden = attempt.board.mines![0];
    expect(anteUpMinesweeperRevealProblem(attempt, hidden, late)).toBe("finished");
    expect(revealAnteUpMinesweeperCell(attempt, hidden, late)).toBe(attempt);
    expect(flagAnteUpMinesweeperCell(attempt, hidden, late)).toBe(attempt);
    expect(chordAnteUpMinesweeperCell(attempt, attempt.board.revealed[0], late)).toBe(attempt);
  });

  it("keeps the clock it was opened with after a retune, and settles once", () => {
    const old = { ...started(), timeLimitMs: 20 * 60_000 };
    expect(tickAnteUpMinesweeper(old, at(15 * 60_000))).toBeNull();
    const settled = tickAnteUpMinesweeper(old, at(20 * 60_000))!;
    expect(settled.status).toBe("timed-out");
    expect(tickAnteUpMinesweeper(settled, at(60 * 60_000))).toBeNull();
    expect(resignAnteUpMinesweeper(settled, NOW)).toBe(settled);
  });

  it("never sends the seed, which would rebuild the mines offline", () => {
    const seed = 1_987_654_321;
    const wire = JSON.stringify(toAnteUpMinesweeperSnapshot(started(seed), META, at(5_000)));
    expect(wire).not.toContain("seed");
    expect(wire).not.toContain(String(seed));
    expect(wire).not.toContain("mines\"");
  });
});

it("refuses a nonogram stroke, undo and hint once the clock has run out", () => {
  const opened = startAnteUpNonogram("easy", 1000, 2026, dealNonogram(2026, "easy"), NOW);
  const attempt = strokeAnteUpNonogram(opened, [opened.board.solution.indexOf("#")], "fill", NOW);
  const late = at(attempt.timeLimitMs + 1);
  expect(strokeAnteUpNonogram(attempt, [0], "cross", late)).toBe(attempt);
  expect(anteUpNonogramUndoProblem(attempt, late)).toBe("finished");
  expect(anteUpNonogramHintProblem(attempt, late)).toBe("finished");
});

it("still plays a blockudoku attempt stored before piece sets existed", () => {
  const fresh = startAnteUpBlockudoku("hardcore", 1000, 11, NOW);
  const board = { ...fresh.board, inventory: [BLOCKUDOKU_SHAPES.find(({ id }) => id === "single")!, null, null] };
  delete board.pieceSet;
  const next = placeAnteUpBlockudokuPiece({ ...fresh, board }, 0, 0, 0, NOW, 99);
  const classic = new Set(BLOCKUDOKU_SHAPES.map(({ id }) => id));
  for (const piece of next.board.inventory) expect(classic.has(piece!.id)).toBe(true);
  expect(tickAnteUpBlockudoku(next, at(next.timeLimitMs))?.status).toBe("timed-out");
});

describe("word fill-in attempts", () => {
  it("shortens Marathon's clock at each stake band and leaves Quick alone", () => {
    const clock = (wager: number) => anteUpWordFillInTerms("marathon", wager).timeLimitMs;
    expect([0, 10_000, 100_000, 1_000_000].map(clock)).toEqual([390_000, 390_000, 300_000, 230_000]);
    expect(anteUpWordFillInTerms("quick", 1_000_000)).toBe(anteUpWordFillInTerms("quick", 0));
  });

  it("still plays a Marathon attempt stored on the old 9x9 grid", () => {
    let attempt = {
      ...startAnteUpWordFillIn("marathon", 1000, 8, NOW),
      round: startWordFillInRound(8, "regular"),
    };
    const snapshot = toAnteUpWordFillInSnapshot(attempt, META, NOW);
    expect(snapshot.gridSize).toBe(9);
    snapshot.board.slots.forEach((cells, slot) => {
      const word = cells.map((cell) => attempt.round.solution[cell]).join("");
      attempt = placeAnteUpWordFillInWord(attempt, slot, word, NOW);
    });
    expect(attempt.status).toBe("won");
  });
});
