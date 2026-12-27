export type NonogramDifficulty = "easy" | "medium" | "hard" | "expert" | "master";

export type NonogramRoundStatus = "active" | "cleared" | "lost";

export type NonogramMark = "fill" | "cross" | "clear";

export type NonogramMoveProblem = "finished" | "out-of-bounds" | "already-known" | "no-change";

export interface NonogramDifficultyConfig {
  readonly id: NonogramDifficulty;
  readonly label: string;
  readonly size: number;
  readonly mistakes: number;
}

export const NONOGRAM_DIFFICULTIES: readonly NonogramDifficultyConfig[] = [
  { id: "easy", label: "Easy", size: 5, mistakes: 3 },
  { id: "medium", label: "Medium", size: 10, mistakes: 3 },
  { id: "hard", label: "Hard", size: 15, mistakes: 4 },
  { id: "expert", label: "Expert", size: 20, mistakes: 5 },
  { id: "master", label: "Master", size: 25, mistakes: 6 },
];

export const NONOGRAM_MAX_CELLS = NONOGRAM_DIFFICULTIES.reduce(
  (most, entry) => Math.max(most, entry.size * entry.size),
  0,
);

export function nonogramConfig(id: NonogramDifficulty): NonogramDifficultyConfig {
  const found = NONOGRAM_DIFFICULTIES.find((entry) => entry.id === id);
  if (!found) throw new Error(`unknown nonogram difficulty: ${id}`);
  return found;
}

export function isNonogramDifficulty(value: unknown): value is NonogramDifficulty {
  return NONOGRAM_DIFFICULTIES.some((entry) => entry.id === value);
}

export const SOLUTION_FILLED = "#";
export const SOLUTION_EMPTY = ".";

export const MARK_UNKNOWN = "?";
export const MARK_FILLED = "#";
export const MARK_CROSSED = "x";

const UNKNOWN = 0;
const FILLED = 1;
const EMPTY = 2;

export interface NonogramClues {
  rows: number[][];
  cols: number[][];
}

function runsOf(cells: readonly number[]): number[] {
  const runs: number[] = [];
  let run = 0;
  for (const cell of cells) {
    if (cell === FILLED) {
      run += 1;
    } else if (run > 0) {
      runs.push(run);
      run = 0;
    }
  }
  if (run > 0) runs.push(run);
  return runs;
}

function toCells(solution: string): number[] {
  return [...solution].map((cell) => (cell === SOLUTION_FILLED ? FILLED : EMPTY));
}

export function nonogramClues(solution: string, size: number): NonogramClues {
  const cells = toCells(solution);
  const rows: number[][] = [];
  const cols: number[][] = [];

  for (let row = 0; row < size; row += 1) {
    rows.push(runsOf(cells.slice(row * size, row * size + size)));
  }
  for (let col = 0; col < size; col += 1) {
    const line: number[] = [];
    for (let row = 0; row < size; row += 1) line.push(cells[row * size + col]);
    cols.push(runsOf(line));
  }
  return { rows, cols };
}

/** Every square forced by this line's clue alone, or null if the clue cannot fit. */
export function solveNonogramLine(line: readonly number[], clue: readonly number[]): number[] | null {
  const n = line.length;
  const k = clue.length;

  const memo = new Int8Array((n + 2) * (k + 1)).fill(-1);
  const canFill = new Uint8Array(n);
  const canEmpty = new Uint8Array(n);

  const fits = (i: number, j: number): boolean => {
    const length = clue[j];
    if (i + length > n) return false;
    for (let cell = i; cell < i + length; cell += 1) {
      if (line[cell] === EMPTY) return false;
    }
    return i + length >= n || line[i + length] !== FILLED;
  };

  const after = (i: number, j: number): number => Math.min(i + clue[j] + 1, n);

  const satisfiable = (i: number, j: number): boolean => {
    if (j === k) {
      for (let cell = i; cell < n; cell += 1) {
        if (line[cell] === FILLED) return false;
      }
      return true;
    }
    if (i >= n) return false;

    const key = i * (k + 1) + j;
    if (memo[key] !== -1) return memo[key] === 1;
    memo[key] = 0;

    let ok = false;
    if (line[i] !== FILLED) ok = satisfiable(i + 1, j);
    if (!ok && fits(i, j)) ok = satisfiable(after(i, j), j + 1);
    memo[key] = ok ? 1 : 0;
    return ok;
  };

  if (!satisfiable(0, 0)) return null;

  const seen = new Uint8Array((n + 2) * (k + 1));
  const walk = (i: number, j: number): void => {
    const key = i * (k + 1) + j;
    if (seen[key]) return;
    seen[key] = 1;

    if (j === k) {
      for (let cell = i; cell < n; cell += 1) canEmpty[cell] = 1;
      return;
    }
    if (i >= n) return;

    if (line[i] !== FILLED && satisfiable(i + 1, j)) {
      canEmpty[i] = 1;
      walk(i + 1, j);
    }
    if (fits(i, j) && satisfiable(after(i, j), j + 1)) {
      for (let cell = i; cell < i + clue[j]; cell += 1) canFill[cell] = 1;
      if (i + clue[j] < n) canEmpty[i + clue[j]] = 1;
      walk(after(i, j), j + 1);
    }
  };
  walk(0, 0);

  const out: number[] = [];
  for (let cell = 0; cell < n; cell += 1) {
    if (canFill[cell] && !canEmpty[cell]) out.push(FILLED);
    else if (canEmpty[cell] && !canFill[cell]) out.push(EMPTY);
    else if (!canFill[cell] && !canEmpty[cell]) return null;
    else out.push(line[cell]);
  }
  return out;
}

export function solveNonogram(clues: NonogramClues, size: number): number[] | null {
  const grid = new Array<number>(size * size).fill(UNKNOWN);

  let progressed = true;
  while (progressed) {
    progressed = false;

    for (let row = 0; row < size; row += 1) {
      const line = grid.slice(row * size, row * size + size);
      const solved = solveNonogramLine(line, clues.rows[row]);
      if (solved === null) return null;
      for (let col = 0; col < size; col += 1) {
        if (solved[col] !== grid[row * size + col]) {
          grid[row * size + col] = solved[col];
          progressed = true;
        }
      }
    }

    for (let col = 0; col < size; col += 1) {
      const line: number[] = [];
      for (let row = 0; row < size; row += 1) line.push(grid[row * size + col]);
      const solved = solveNonogramLine(line, clues.cols[col]);
      if (solved === null) return null;
      for (let row = 0; row < size; row += 1) {
        if (solved[row] !== grid[row * size + col]) {
          grid[row * size + col] = solved[row];
          progressed = true;
        }
      }
    }
  }

  return grid;
}

export function isNoGuessNonogram(solution: string, size: number): boolean {
  const solved = solveNonogram(nonogramClues(solution, size), size);
  if (solved === null) return false;
  return solved.every((cell) => cell !== UNKNOWN);
}

export interface NonogramDeal {
  readonly solution: string;
  readonly title: string | null;
}

/** Bounded because the history is stored in the row on every stroke. */
export const NONOGRAM_UNDO_DEPTH = 20;

export interface NonogramUndoCell {
  index: number;
  was: string;
}

export interface NonogramRound {
  difficulty: NonogramDifficulty;
  size: number;
  seed: number;
  solution: string;
  title: string | null;
  marks: string;
  mistakes: number;
  mistakeLimit: number;
  autoCross: boolean;
  hints: number;
  history: NonogramUndoCell[][];
  status: NonogramRoundStatus;
  moves: number;
  startedAt: string | null;
  endedAt: string | null;
}

export interface NonogramRoundOptions {
  autoCross?: boolean;
}

export function startNonogramRound(
  difficulty: NonogramDifficulty,
  seed: number,
  deal: NonogramDeal,
  options: NonogramRoundOptions = {},
): NonogramRound {
  const config = nonogramConfig(difficulty);
  return {
    difficulty,
    size: config.size,
    seed: seed >>> 0,
    solution: deal.solution,
    title: deal.title,
    marks: MARK_UNKNOWN.repeat(config.size * config.size),
    mistakes: 0,
    mistakeLimit: config.mistakes,
    autoCross: options.autoCross ?? true,
    hints: 0,
    history: [],
    status: "active",
    moves: 0,
    startedAt: null,
    endedAt: null,
  };
}

function inBounds(round: NonogramRound, index: number): boolean {
  return Number.isInteger(index) && index >= 0 && index < round.size * round.size;
}

function isCleared(round: NonogramRound, marks: readonly string[]): boolean {
  for (let index = 0; index < round.solution.length; index += 1) {
    if (round.solution[index] === SOLUTION_FILLED && marks[index] !== MARK_FILLED) return false;
  }
  return true;
}

export function nonogramMarkProblem(
  round: NonogramRound,
  index: number,
  mark: NonogramMark,
): NonogramMoveProblem | null {
  if (round.status !== "active") return "finished";
  if (!inBounds(round, index)) return "out-of-bounds";

  const current = round.marks[index];
  if (current === MARK_FILLED) return "already-known";
  if (mark === "clear" && current === MARK_UNKNOWN) return "no-change";
  if (mark === "cross" && current === MARK_CROSSED) return "no-change";
  return null;
}

function markedRuns(cells: readonly string[]): number[] {
  const runs: number[] = [];
  let run = 0;
  for (const cell of cells) {
    if (cell === MARK_FILLED) {
      run += 1;
    } else if (run > 0) {
      runs.push(run);
      run = 0;
    }
  }
  if (run > 0) runs.push(run);
  return runs;
}

function sameRuns(a: readonly number[], b: readonly number[]): boolean {
  return a.length === b.length && a.every((run, i) => run === b[i]);
}

function autoCrossThrough(
  round: NonogramRound,
  clues: NonogramClues,
  cells: string[],
  index: number,
  changed: NonogramUndoCell[],
): void {
  const size = round.size;
  const row = Math.floor(index / size);
  const col = index % size;

  const rowCells = cells.slice(row * size, row * size + size);
  if (sameRuns(markedRuns(rowCells), clues.rows[row])) {
    for (let c = 0; c < size; c += 1) {
      const at = row * size + c;
      if (cells[at] === MARK_UNKNOWN) {
        changed.push({ index: at, was: MARK_UNKNOWN });
        cells[at] = MARK_CROSSED;
      }
    }
  }

  const colCells: string[] = [];
  for (let r = 0; r < size; r += 1) colCells.push(cells[r * size + col]);
  if (sameRuns(markedRuns(colCells), clues.cols[col])) {
    for (let r = 0; r < size; r += 1) {
      const at = r * size + col;
      if (cells[at] === MARK_UNKNOWN) {
        changed.push({ index: at, was: MARK_UNKNOWN });
        cells[at] = MARK_CROSSED;
      }
    }
  }
}

export function satisfiedNonogramClues(
  cells: readonly string[],
  clue: readonly number[],
): boolean[] {
  const done = clue.map(() => false);
  if (clue.length === 0) return done;

  let head = 0;
  let at = 0;
  while (at < cells.length && head < clue.length) {
    const cell = cells[at];
    if (cell === MARK_CROSSED) { at += 1; continue; }
    if (cell === MARK_UNKNOWN) break;

    let end = at;
    while (end < cells.length && cells[end] === MARK_FILLED) end += 1;
    if (end < cells.length && cells[end] === MARK_UNKNOWN) break;
    if (end - at !== clue[head]) break;
    done[head] = true;
    head += 1;
    at = end;
  }

  let tail = clue.length - 1;
  at = cells.length - 1;
  while (at >= 0 && tail >= head) {
    const cell = cells[at];
    if (cell === MARK_CROSSED) { at -= 1; continue; }
    if (cell === MARK_UNKNOWN) break;

    let end = at;
    while (end >= 0 && cells[end] === MARK_FILLED) end -= 1;
    if (end >= 0 && cells[end] === MARK_UNKNOWN) break;
    if (at - end !== clue[tail]) break;
    done[tail] = true;
    tail -= 1;
    at = end;
  }

  return done;
}

export function nonogramClueProgress(
  marks: string,
  size: number,
  clues: NonogramClues,
): { rows: boolean[][]; cols: boolean[][] } {
  const cells = [...marks];
  const rows: boolean[][] = [];
  const cols: boolean[][] = [];

  for (let row = 0; row < size; row += 1) {
    rows.push(satisfiedNonogramClues(cells.slice(row * size, row * size + size), clues.rows[row]));
  }
  for (let col = 0; col < size; col += 1) {
    const line: string[] = [];
    for (let row = 0; row < size; row += 1) line.push(cells[row * size + col]);
    cols.push(satisfiedNonogramClues(line, clues.cols[col]));
  }
  return { rows, cols };
}

export interface NonogramStrokeResult {
  round: NonogramRound;
  applied: number;
  aborted: boolean;
}

/**
 * One stroke. It stops at the first wrong square, so a drag costs at most one mistake, and a fill
 * skips squares already crossed out.
 */
export function markNonogramCells(
  round: NonogramRound,
  indexes: readonly number[],
  mark: NonogramMark,
  now: Date,
): NonogramStrokeResult {
  if (round.status !== "active") return { round, applied: 0, aborted: false };

  const cells = [...round.marks];
  const changed: NonogramUndoCell[] = [];
  const clues = round.autoCross ? nonogramClues(round.solution, round.size) : null;

  let mistakes = round.mistakes;
  let applied = 0;
  let aborted = false;

  for (const index of indexes) {
    if (!inBounds(round, index)) continue;
    const current = cells[index];
    if (current === MARK_FILLED) continue;
    if (mark === "clear" && current === MARK_UNKNOWN) continue;
    if (mark === "cross" && current === MARK_CROSSED) continue;
    if (mark === "fill" && current === MARK_CROSSED) continue;

    changed.push({ index, was: current });
    applied += 1;

    if (mark === "clear") {
      cells[index] = MARK_UNKNOWN;
    } else if (mark === "cross") {
      cells[index] = MARK_CROSSED;
    } else if (round.solution[index] === SOLUTION_FILLED) {
      cells[index] = MARK_FILLED;
      if (clues) autoCrossThrough(round, clues, cells, index, changed);
    } else {
      cells[index] = MARK_CROSSED;
      mistakes += 1;
      aborted = true;
      break;
    }
  }

  if (changed.length === 0) return { round, applied: 0, aborted };

  let status: NonogramRoundStatus = "active";
  if (mistakes >= round.mistakeLimit) status = "lost";
  else if (isCleared(round, cells)) status = "cleared";

  const history = [...round.history, changed].slice(-NONOGRAM_UNDO_DEPTH);

  return {
    round: {
      ...round,
      marks: cells.join(""),
      mistakes,
      history,
      status,
      moves: round.moves + applied,
      startedAt: round.startedAt ?? now.toISOString(),
      endedAt: status === "active" ? null : now.toISOString(),
    },
    applied,
    aborted,
  };
}

export function markNonogramCell(
  round: NonogramRound,
  index: number,
  mark: NonogramMark,
  now: Date,
): NonogramRound {
  if (nonogramMarkProblem(round, index, mark)) return round;
  return markNonogramCells(round, [index], mark, now).round;
}

export type NonogramUndoProblem = "finished" | "nothing-to-undo";

export function nonogramUndoProblem(round: NonogramRound): NonogramUndoProblem | null {
  if (round.status !== "active") return "finished";
  if (round.history.length === 0) return "nothing-to-undo";
  return null;
}

/** Never takes back a filled square or a mistake, or undo would be a free answer checker. */
export function undoNonogram(round: NonogramRound): NonogramRound {
  if (nonogramUndoProblem(round)) return round;

  const cells = [...round.marks];
  const stroke = round.history[round.history.length - 1];
  for (let i = stroke.length - 1; i >= 0; i -= 1) {
    const { index, was } = stroke[i];
    if (cells[index] === MARK_FILLED) continue;
    cells[index] = was;
  }

  return { ...round, marks: cells.join(""), history: round.history.slice(0, -1) };
}

export type NonogramHintProblem = "finished" | "budget" | "nothing-left";

export function nonogramHintProblem(round: NonogramRound): NonogramHintProblem | null {
  if (round.status !== "active") return "finished";
  // A hint costs a mistake, so it may never spend the last one.
  if (round.mistakes + 1 >= round.mistakeLimit) return "budget";
  for (let index = 0; index < round.solution.length; index += 1) {
    if (round.solution[index] === SOLUTION_FILLED && round.marks[index] !== MARK_FILLED) return null;
  }
  return "nothing-left";
}

export function hintNonogramCell(round: NonogramRound, now: Date): NonogramRound {
  if (nonogramHintProblem(round)) return round;

  const candidates: number[] = [];
  for (let index = 0; index < round.solution.length; index += 1) {
    if (round.solution[index] === SOLUTION_FILLED && round.marks[index] !== MARK_FILLED) {
      candidates.push(index);
    }
  }

  const pick = candidates[(round.seed + round.moves * 31) % candidates.length];
  const cells = [...round.marks];
  const changed: NonogramUndoCell[] = [{ index: pick, was: cells[pick] }];
  cells[pick] = MARK_FILLED;
  if (round.autoCross) {
    autoCrossThrough(round, nonogramClues(round.solution, round.size), cells, pick, changed);
  }

  const status: NonogramRoundStatus = isCleared(round, cells) ? "cleared" : "active";

  return {
    ...round,
    marks: cells.join(""),
    mistakes: round.mistakes + 1,
    hints: round.hints + 1,
    history: [...round.history, changed].slice(-NONOGRAM_UNDO_DEPTH),
    status,
    moves: round.moves + 1,
    startedAt: round.startedAt ?? now.toISOString(),
    endedAt: status === "active" ? null : now.toISOString(),
  };
}

export function resignNonogramRound(round: NonogramRound, now: Date): NonogramRound {
  if (round.status !== "active") return round;
  return {
    ...round,
    status: "lost",
    startedAt: round.startedAt ?? now.toISOString(),
    endedAt: now.toISOString(),
  };
}

export interface NonogramView {
  difficulty: NonogramDifficulty;
  size: number;
  clues: NonogramClues;
  status: NonogramRoundStatus;
  marks: string;
  solution: string | null;
  title: string | null;
  mistakes: number;
  mistakeLimit: number;
  hints: number;
  autoCross: boolean;
  canUndo: boolean;
  filled: number;
  filledTotal: number;
  moves: number;
  startedAt: string | null;
  endedAt: string | null;
}

/** What the client may see: the solution and the picture's name stay out until the round is over. */
export function nonogramView(round: NonogramRound): NonogramView {
  const clues = nonogramClues(round.solution, round.size);
  const filledTotal = clues.rows.reduce(
    (total, runs) => total + runs.reduce((sum, run) => sum + run, 0),
    0,
  );
  let filled = 0;
  for (const mark of round.marks) {
    if (mark === MARK_FILLED) filled += 1;
  }

  return {
    difficulty: round.difficulty,
    size: round.size,
    clues,
    status: round.status,
    marks: round.marks,
    solution: round.status === "active" ? null : round.solution,
    title: round.status === "active" ? null : round.title,
    mistakes: round.mistakes,
    mistakeLimit: round.mistakeLimit,
    hints: round.hints,
    autoCross: round.autoCross,
    canUndo: round.status === "active" && round.history.length > 0,
    filled,
    filledTotal,
    moves: round.moves,
    startedAt: round.startedAt,
    endedAt: round.endedAt,
  };
}
