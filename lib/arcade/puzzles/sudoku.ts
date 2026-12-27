import { hashString, mulberry32 } from "@/lib/seeded-random";

export const SUDOKU_SIZE = 9;
export const SUDOKU_CELLS = SUDOKU_SIZE * SUDOKU_SIZE;

export type SudokuDifficulty = "easy" | "medium" | "hard" | "expert";

export const SUDOKU_DIFFICULTIES = ["easy", "medium", "hard", "expert"] as const;

export const DIFFICULTY_CLUES: Record<SudokuDifficulty, number> = {
  easy: 42,
  medium: 34,
  hard: 29,
  expert: 25,
};

export function isSudokuDifficulty(value: string): value is SudokuDifficulty {
  return (SUDOKU_DIFFICULTIES as readonly string[]).includes(value);
}

function shuffled<T>(items: readonly T[], random: () => number): T[] {
  const result = [...items];
  for (let index = result.length - 1; index > 0; index -= 1) {
    const swapWith = Math.floor(random() * (index + 1));
    [result[index], result[swapWith]] = [result[swapWith], result[index]];
  }
  return result;
}

export function rowOf(index: number): number {
  return Math.floor(index / SUDOKU_SIZE);
}
export function columnOf(index: number): number {
  return index % SUDOKU_SIZE;
}
export function boxOf(index: number): number {
  return Math.floor(rowOf(index) / 3) * 3 + Math.floor(columnOf(index) / 3);
}

export function isPlacementLegal(grid: readonly number[], index: number, value: number): boolean {
  const row = rowOf(index);
  const column = columnOf(index);
  const boxRow = Math.floor(row / 3) * 3;
  const boxColumn = Math.floor(column / 3) * 3;

  for (let step = 0; step < SUDOKU_SIZE; step += 1) {
    const inRow = row * SUDOKU_SIZE + step;
    if (inRow !== index && grid[inRow] === value) return false;
    const inColumn = step * SUDOKU_SIZE + column;
    if (inColumn !== index && grid[inColumn] === value) return false;
    const inBox = (boxRow + Math.floor(step / 3)) * SUDOKU_SIZE + boxColumn + (step % 3);
    if (inBox !== index && grid[inBox] === value) return false;
  }
  return true;
}

function bitCount(mask: number): number {
  let count = 0;
  for (let bits = mask; bits !== 0; bits &= bits - 1) count += 1;
  return count;
}

export function countSolutions(grid: readonly number[], limit = 2): number {
  const working = [...grid];

  for (let index = 0; index < SUDOKU_CELLS; index += 1) {
    const value = working[index];
    if (value !== 0 && !isPlacementLegal(working, index, value)) return 0;
  }

  const rows = new Array<number>(SUDOKU_SIZE).fill(0);
  const columns = new Array<number>(SUDOKU_SIZE).fill(0);
  const boxes = new Array<number>(SUDOKU_SIZE).fill(0);
  const empty: number[] = [];
  for (let index = 0; index < SUDOKU_CELLS; index += 1) {
    const value = working[index];
    if (value === 0) {
      empty.push(index);
      continue;
    }
    rows[rowOf(index)] |= 1 << value;
    columns[columnOf(index)] |= 1 << value;
    boxes[boxOf(index)] |= 1 << value;
  }

  const search = (depth: number): number => {
    if (depth === empty.length) return 1;

    let bestAt = -1;
    let bestOptions = 0;
    let bestCount = 10;
    for (let at = depth; at < empty.length; at += 1) {
      const index = empty[at];
      const options = ~(rows[rowOf(index)] | columns[columnOf(index)] | boxes[boxOf(index)]) & 0b1111111110;
      const count = bitCount(options);
      if (count === 0) return 0;
      if (count < bestCount) {
        bestAt = at;
        bestOptions = options;
        bestCount = count;
        if (count === 1) break;
      }
    }

    [empty[depth], empty[bestAt]] = [empty[bestAt], empty[depth]];
    const index = empty[depth];
    const row = rowOf(index);
    const column = columnOf(index);
    const box = boxOf(index);

    let found = 0;
    for (let value = 1; value <= SUDOKU_SIZE && found < limit; value += 1) {
      const bit = 1 << value;
      if ((bestOptions & bit) === 0) continue;
      rows[row] |= bit;
      columns[column] |= bit;
      boxes[box] |= bit;
      found += search(depth + 1);
      rows[row] &= ~bit;
      columns[column] &= ~bit;
      boxes[box] &= ~bit;
    }
    [empty[depth], empty[bestAt]] = [empty[bestAt], empty[depth]];
    return found;
  };

  return search(0);
}

export function hasUniqueSolution(grid: readonly number[]): boolean {
  return countSolutions(grid, 2) === 1;
}

export type SudokuLogicLevel = 1 | 2 | 3;

const UNITS: readonly (readonly number[])[] = (() => {
  const units: number[][] = [];
  for (let n = 0; n < SUDOKU_SIZE; n += 1) {
    const row: number[] = [];
    const column: number[] = [];
    const box: number[] = [];
    for (let step = 0; step < SUDOKU_SIZE; step += 1) {
      row.push(n * SUDOKU_SIZE + step);
      column.push(step * SUDOKU_SIZE + n);
      box.push((Math.floor(n / 3) * 3 + Math.floor(step / 3)) * SUDOKU_SIZE + (n % 3) * 3 + (step % 3));
    }
    units.push(row, column, box);
  }
  return units;
})();
const ROWS = UNITS.filter((_, at) => at % 3 === 0);
const COLUMNS = UNITS.filter((_, at) => at % 3 === 1);

const PEERS: readonly (readonly number[])[] = Array.from({ length: SUDOKU_CELLS }, (_, index) => {
  const peers = new Set<number>();
  for (const unit of UNITS) {
    if (unit.includes(index)) for (const cell of unit) if (cell !== index) peers.add(cell);
  }
  return [...peers];
});

const ALL_DIGITS = 0b1111111110;

function subsets<T>(items: readonly T[], k: number): T[][] {
  const out: T[][] = [];
  const pick = (start: number, chosen: T[]) => {
    if (chosen.length === k) {
      out.push([...chosen]);
      return;
    }
    for (let at = start; at < items.length; at += 1) {
      chosen.push(items[at]);
      pick(at + 1, chosen);
      chosen.pop();
    }
  };
  pick(0, []);
  return out;
}

export function sudokuLogicLevel(puzzle: readonly number[]): SudokuLogicLevel | null {
  return gradeSudoku(puzzle).level;
}

export function gradeSudoku(puzzle: readonly number[]): { level: SudokuLogicLevel | null; grid: number[] } {
  const grid = [...puzzle];
  const candidates = new Array<number>(SUDOKU_CELLS).fill(0);
  for (let index = 0; index < SUDOKU_CELLS; index += 1) {
    if (grid[index] !== 0) continue;
    let mask = ALL_DIGITS;
    for (const peer of PEERS[index]) if (grid[peer] !== 0) mask &= ~(1 << grid[peer]);
    candidates[index] = mask;
  }

  const place = (index: number, value: number) => {
    grid[index] = value;
    candidates[index] = 0;
    for (const peer of PEERS[index]) candidates[peer] &= ~(1 << value);
  };

  const nakedSingle = (): boolean => {
    for (let index = 0; index < SUDOKU_CELLS; index += 1) {
      if (grid[index] === 0 && bitCount(candidates[index]) === 1) {
        place(index, Math.log2(candidates[index]));
        return true;
      }
    }
    return false;
  };

  const hiddenSingle = (): boolean => {
    for (const unit of UNITS) {
      for (let value = 1; value <= SUDOKU_SIZE; value += 1) {
        let only = -1;
        let count = 0;
        for (const cell of unit) {
          if (candidates[cell] & (1 << value)) {
            only = cell;
            count += 1;
          }
        }
        if (count === 1) {
          place(only, value);
          return true;
        }
      }
    }
    return false;
  };

  const eliminate = (unit: readonly number[], keep: readonly number[], mask: number): boolean => {
    let changed = false;
    for (const cell of unit) {
      if (keep.includes(cell) || (candidates[cell] & mask) === 0) continue;
      candidates[cell] &= ~mask;
      changed = true;
    }
    return changed;
  };

  const lockedCandidates = (): boolean => {
    for (const unit of UNITS) {
      for (let value = 1; value <= SUDOKU_SIZE; value += 1) {
        const cells = unit.filter((cell) => candidates[cell] & (1 << value));
        if (cells.length < 2) continue;
        for (const other of UNITS) {
          if (other === unit || !cells.every((cell) => other.includes(cell))) continue;
          if (eliminate(other, cells, 1 << value)) return true;
        }
      }
    }
    return false;
  };

  const subsetsInUnits = (size: number): boolean => {
    for (const unit of UNITS) {
      const open = unit.filter((cell) => grid[cell] === 0);
      if (open.length <= size) continue;
      for (const group of subsets(open, size)) {
        let mask = 0;
        for (const cell of group) mask |= candidates[cell];
        if (bitCount(mask) === size && eliminate(unit, group, mask)) return true;
      }
      const digits = [1, 2, 3, 4, 5, 6, 7, 8, 9].filter((value) =>
        open.some((cell) => candidates[cell] & (1 << value)),
      );
      for (const group of subsets(digits, size)) {
        let mask = 0;
        for (const value of group) mask |= 1 << value;
        const places = open.filter((cell) => candidates[cell] & mask);
        if (places.length !== size) continue;
        let changed = false;
        for (const cell of places) {
          if (candidates[cell] & ~mask) {
            candidates[cell] &= mask;
            changed = true;
          }
        }
        if (changed) return true;
      }
    }
    return false;
  };

  const xWing = (): boolean => {
    for (const lines of [ROWS, COLUMNS]) {
      const crossing = lines === ROWS ? COLUMNS : ROWS;
      for (let value = 1; value <= SUDOKU_SIZE; value += 1) {
        const bit = 1 << value;
        const spots = lines.map((line) =>
          line.map((cell, at) => (candidates[cell] & bit ? at : -1)).filter((at) => at >= 0),
        );
        for (let a = 0; a < SUDOKU_SIZE; a += 1) {
          if (spots[a].length !== 2) continue;
          for (let b = a + 1; b < SUDOKU_SIZE; b += 1) {
            if (spots[b].length !== 2 || spots[b][0] !== spots[a][0] || spots[b][1] !== spots[a][1]) continue;
            const keep = [lines[a][spots[a][0]], lines[a][spots[a][1]], lines[b][spots[b][0]], lines[b][spots[b][1]]];
            let changed = false;
            for (const at of spots[a]) changed = eliminate(crossing[at], keep, bit) || changed;
            if (changed) return true;
          }
        }
      }
    }
    return false;
  };

  const xyWing = (): boolean => {
    for (let pivot = 0; pivot < SUDOKU_CELLS; pivot += 1) {
      if (bitCount(candidates[pivot]) !== 2) continue;
      const pincers = PEERS[pivot].filter((cell) => {
        const mask = candidates[cell];
        return bitCount(mask) === 2 && bitCount(mask & candidates[pivot]) === 1;
      });
      for (let a = 0; a < pincers.length; a += 1) {
        for (let b = a + 1; b < pincers.length; b += 1) {
          const first = candidates[pincers[a]];
          const second = candidates[pincers[b]];
          const shared = first & second;
          if (bitCount(shared) !== 1 || shared & candidates[pivot]) continue;
          if (((first | second) & ~shared) !== candidates[pivot]) continue;
          let changed = false;
          for (const cell of PEERS[pincers[a]]) {
            if (cell === pincers[b] || !PEERS[pincers[b]].includes(cell)) continue;
            if (candidates[cell] & shared) {
              candidates[cell] &= ~shared;
              changed = true;
            }
          }
          if (changed) return true;
        }
      }
    }
    return false;
  };

  let level: SudokuLogicLevel = 1;
  while (grid.includes(0)) {
    if (nakedSingle()) continue;
    if (hiddenSingle()) {
      level = Math.max(level, 2) as SudokuLogicLevel;
      continue;
    }
    if (lockedCandidates() || subsetsInUnits(2) || subsetsInUnits(3) || xWing() || xyWing()) {
      level = 3;
      continue;
    }
    return { level: null, grid };
  }
  return { level, grid };
}

export function solvedGrid(random: () => number): number[] {
  const digits = shuffled([1, 2, 3, 4, 5, 6, 7, 8, 9], random);
  const bands = shuffled([0, 1, 2], random);
  const stacks = shuffled([0, 1, 2], random);
  const rowsIn = [0, 1, 2].map(() => shuffled([0, 1, 2], random));
  const columnsIn = [0, 1, 2].map(() => shuffled([0, 1, 2], random));

  const grid = new Array<number>(SUDOKU_CELLS).fill(0);
  for (let row = 0; row < SUDOKU_SIZE; row += 1) {
    for (let column = 0; column < SUDOKU_SIZE; column += 1) {
      const sourceRow = bands[Math.floor(row / 3)] * 3 + rowsIn[Math.floor(row / 3)][row % 3];
      const sourceColumn = stacks[Math.floor(column / 3)] * 3 + columnsIn[Math.floor(column / 3)][column % 3];
      const base = (sourceRow * 3 + Math.floor(sourceRow / 3) + sourceColumn) % SUDOKU_SIZE;
      grid[row * SUDOKU_SIZE + column] = digits[base];
    }
  }
  return grid;
}

export function carvePuzzle(solution: readonly number[], targetClues: number, random: () => number): number[] {
  const puzzle = [...solution];
  let clues = SUDOKU_CELLS;

  for (const index of shuffled(Array.from({ length: SUDOKU_CELLS }, (_, i) => i), random)) {
    if (clues <= targetClues) break;
    const removed = puzzle[index];
    puzzle[index] = 0;
    if (hasUniqueSolution(puzzle)) {
      clues -= 1;
    } else {
      puzzle[index] = removed;
    }
  }
  return puzzle;
}

export interface SudokuBoard {
  puzzle: number[];
  solution: number[];
}

/** The hardest technique a puzzle may need, by difficulty. Null means it needs trial and error. */
export const DIFFICULTY_LOGIC: Record<SudokuDifficulty, readonly (SudokuLogicLevel | null)[]> = {
  easy: [1, 2, 3, null],
  medium: [1, 2, 3, null],
  hard: [2, 3],
  expert: [3],
};

/** Bounds generation time; past it the closest board found is dealt. */
const GRADED_ATTEMPTS = 14;
const DEEPEN_SLACK = 3;

function deepenToGrade(
  puzzle: readonly number[],
  floor: number,
  accepted: readonly (SudokuLogicLevel | null)[],
  random: () => number,
  onTooHard: (puzzle: number[]) => void,
): number[] | null {
  const working = [...puzzle];
  let clues = working.filter((cell) => cell !== 0).length;
  const hardest = Math.max(...accepted.map((level) => level ?? 4));

  for (const index of shuffled(Array.from({ length: SUDOKU_CELLS }, (_, i) => i), random)) {
    if (clues <= floor) break;
    if (working[index] === 0) continue;
    const removed = working[index];
    working[index] = 0;
    if (!hasUniqueSolution(working)) {
      working[index] = removed;
      continue;
    }
    const level = sudokuLogicLevel(working);
    if (accepted.includes(level)) return working;
    if ((level ?? 4) > hardest) {
      onTooHard([...working]);
      working[index] = removed;
      continue;
    }
    clues -= 1;
  }
  return null;
}

/** Deterministic: the same day and difficulty must give everyone the same board. */
export function generateSudoku(day: string, difficulty: SudokuDifficulty): SudokuBoard {
  const random = mulberry32(hashString(`sudoku:${day}:${difficulty}`));
  const target = DIFFICULTY_CLUES[difficulty];
  const accepted = DIFFICULTY_LOGIC[difficulty];

  let tooHard: SudokuBoard | null = null;
  let last: SudokuBoard | null = null;
  for (let attempt = 0; attempt < GRADED_ATTEMPTS; attempt += 1) {
    const solution = solvedGrid(random);
    const puzzle = carvePuzzle(solution, target, random);
    const level = sudokuLogicLevel(puzzle);
    if (accepted.includes(level)) return { puzzle, solution };

    last = { puzzle, solution };
    if (level === null || level > Math.max(...accepted.map((entry) => entry ?? 4))) {
      tooHard ??= { puzzle, solution };
      continue;
    }
    const deeper = deepenToGrade(puzzle, target - DEEPEN_SLACK, accepted, random, (harder) => {
      tooHard ??= { puzzle: harder, solution };
    });
    if (deeper) return { puzzle: deeper, solution };
  }
  return tooHard ?? last!;
}

export type SudokuStatus = "playing" | "solved";

export interface SudokuRound {
  difficulty: SudokuDifficulty;
  puzzle: number[];
  solution: number[];
  entries: number[];
  mistakes: number;
  status: SudokuStatus;
  startedAt: string;
  finishedAt: string | null;
}

export function startSudokuRound(board: SudokuBoard, difficulty: SudokuDifficulty, now: Date): SudokuRound {
  return {
    difficulty,
    puzzle: [...board.puzzle],
    solution: [...board.solution],
    entries: new Array<number>(SUDOKU_CELLS).fill(0),
    mistakes: 0,
    status: "playing",
    startedAt: now.toISOString(),
    finishedAt: null,
  };
}

export function isEditable(round: Pick<SudokuRound, "puzzle">, index: number): boolean {
  return Number.isInteger(index) && index >= 0 && index < SUDOKU_CELLS && round.puzzle[index] === 0;
}

export type SudokuFillProblem = "finished" | "not-editable" | "out-of-range";

export function sudokuFillProblem(round: SudokuRound, index: number, value: number): SudokuFillProblem | null {
  if (round.status !== "playing") return "finished";
  if (!Number.isInteger(value) || value < 0 || value > SUDOKU_SIZE) return "out-of-range";
  if (!isEditable(round, index)) return "not-editable";
  return null;
}

export interface SudokuFillResult {
  round: SudokuRound;
  correct: boolean;
}

export function fillSudokuCell(round: SudokuRound, index: number, value: number, now: Date): SudokuFillResult {
  if (sudokuFillProblem(round, index, value)) return { round, correct: false };

  if (value === 0) {
    const entries = [...round.entries];
    entries[index] = 0;
    return { round: { ...round, entries }, correct: true };
  }

  if (value !== round.solution[index]) {
    return { round: { ...round, mistakes: round.mistakes + 1 }, correct: false };
  }

  const entries = [...round.entries];
  entries[index] = value;
  const solved = entries.every((entry, cell) => round.puzzle[cell] !== 0 || entry !== 0);

  return {
    round: {
      ...round,
      entries,
      status: solved ? "solved" : "playing",
      finishedAt: solved ? now.toISOString() : null,
    },
    correct: true,
  };
}

export function formatDuration(ms: number): string {
  const total = Math.floor(ms / 1000);
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}

