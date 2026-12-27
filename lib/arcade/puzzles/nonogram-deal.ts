import "server-only";

import { mulberry32 } from "@/lib/seeded-random";
import {
  SOLUTION_EMPTY,
  SOLUTION_FILLED,
  nonogramClues,
  nonogramConfig,
  solveNonogram,
  type NonogramDeal,
  type NonogramDifficulty,
} from "./nonogram";
import { nonogramPicturesFor } from "./nonogram-pictures";

const UNKNOWN = 0;

const SEED_DENSITY = 0.5;

const SMOOTHING_PASSES = 3;

/** Turns and mirrors a drawing. Clues turn with it, so a solvable board stays solvable. */
export function transformNonogramCells(cells: ArrayLike<string>, size: number, transform: number): string[] {
  const last = size - 1;
  const out: string[] = new Array<string>(size * size);
  for (let row = 0; row < size; row += 1) {
    for (let col = 0; col < size; col += 1) {
      let r = row;
      let c = col;
      if (transform & 4) c = last - c;
      for (let turn = 0; turn < (transform & 3); turn += 1) [r, c] = [c, last - r];
      out[r * size + c] = cells[row * size + col];
    }
  }
  return out;
}

export const NONOGRAM_TRANSFORMS = 8;

function dealPicture(random: () => number, size: number): NonogramDeal | null {
  const library = nonogramPicturesFor(size);
  if (library.length === 0) return null;

  const picture = library[Math.floor(random() * library.length)];
  const transform = Math.floor(random() * NONOGRAM_TRANSFORMS);
  return { solution: transformNonogramCells(picture.cells, size, transform).join(""), title: picture.name };
}

function smooth(cells: readonly number[], size: number): number[] {
  const out = new Array<number>(size * size);
  for (let row = 0; row < size; row += 1) {
    for (let col = 0; col < size; col += 1) {
      let filled = 0;
      for (let dr = -1; dr <= 1; dr += 1) {
        for (let dc = -1; dc <= 1; dc += 1) {
          const r = row + dr;
          const c = col + dc;
          if (r >= 0 && r < size && c >= 0 && c < size && cells[r * size + c] === 1) filled += 1;
        }
      }
      out[row * size + col] = filled >= 5 ? 1 : 0;
    }
  }
  return out;
}

function growShape(random: () => number, size: number): string[] {
  const half = Math.ceil(size / 2);
  let cells = new Array<number>(size * size).fill(0);

  for (let row = 0; row < size; row += 1) {
    for (let col = 0; col < half; col += 1) {
      const on = random() < SEED_DENSITY ? 1 : 0;
      cells[row * size + col] = on;
      cells[row * size + (size - 1 - col)] = on;
    }
  }

  for (let pass = 0; pass < SMOOTHING_PASSES; pass += 1) {
    const next = smooth(cells, size);
    for (let row = 0; row < size; row += 1) {
      for (let col = 0; col < half; col += 1) {
        next[row * size + (size - 1 - col)] = next[row * size + col];
      }
    }
    cells = next;
  }

  return cells.map((cell) => (cell === 1 ? SOLUTION_FILLED : SOLUTION_EMPTY));
}

function dealGrown(random: () => number, size: number): NonogramDeal {
  const cells = growShape(random, size);

  // Fill squares until line logic alone solves it. Each pass adds at least one, so it always ends.
  for (let repair = 0; repair <= size * size; repair += 1) {
    const solved = solveNonogram(nonogramClues(cells.join(""), size), size);
    if (solved !== null) {
      const stuck: number[] = [];
      for (let index = 0; index < solved.length; index += 1) {
        if (solved[index] === UNKNOWN) stuck.push(index);
      }
      if (stuck.length === 0) return { solution: cells.join(""), title: null };

      const addable = stuck.filter((index) => cells[index] === SOLUTION_EMPTY);
      if (addable.length > 0) {
        cells[addable[Math.floor(random() * addable.length)]] = SOLUTION_FILLED;
        continue;
      }
      const row = Math.floor(stuck[0] / size);
      for (let col = 0; col < size; col += 1) cells[row * size + col] = SOLUTION_FILLED;
      continue;
    }

    for (let col = 0; col < size; col += 1) cells[col] = SOLUTION_FILLED;
  }

  return { solution: cells.join(""), title: null };
}

export function dealNonogram(seed: number, difficulty: NonogramDifficulty): NonogramDeal {
  const { size } = nonogramConfig(difficulty);
  const random = mulberry32(seed >>> 0);
  const picture = dealPicture(random, size);
  if (picture) return picture;
  const grown = dealGrown(random, size);
  const transform = Math.floor(random() * NONOGRAM_TRANSFORMS);
  return { ...grown, solution: transformNonogramCells(grown.solution, size, transform).join("") };
}
