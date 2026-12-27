import { mulberry32Step } from "@/lib/seeded-random";

export type BlockudokuRoundStatus = "active" | "over";

export type BlockudokuMoveProblem =
  | "finished"
  | "invalid-slot"
  | "empty-slot"
  | "out-of-bounds"
  | "occupied";

export type BlockudokuClearGroupKind = "row" | "column" | "box";

export interface BlockudokuClearGroup {
  readonly kind: BlockudokuClearGroupKind;
  readonly index: number;
  readonly cells: readonly number[];
}

export interface BlockudokuShape {
  readonly id: string;
  readonly cells: readonly (readonly [number, number])[];
}

export const BLOCKUDOKU_SHAPES: readonly BlockudokuShape[] = [
  { id: "single", cells: [[0, 0]] },
  { id: "domino-h", cells: [[0, 0], [0, 1]] },
  { id: "domino-v", cells: [[0, 0], [1, 0]] },
  { id: "tromino-i-h", cells: [[0, 0], [0, 1], [0, 2]] },
  { id: "tromino-i-v", cells: [[0, 0], [1, 0], [2, 0]] },
  { id: "tromino-l-1", cells: [[0, 0], [0, 1], [1, 0]] },
  { id: "tromino-l-2", cells: [[0, 0], [0, 1], [1, 1]] },
  { id: "tromino-l-3", cells: [[0, 0], [1, 0], [1, 1]] },
  { id: "tromino-l-4", cells: [[0, 1], [1, 0], [1, 1]] },
  { id: "tetromino-i-h", cells: [[0, 0], [0, 1], [0, 2], [0, 3]] },
  { id: "tetromino-i-v", cells: [[0, 0], [1, 0], [2, 0], [3, 0]] },
  { id: "tetromino-o", cells: [[0, 0], [0, 1], [1, 0], [1, 1]] },
  { id: "tetromino-t", cells: [[0, 0], [0, 1], [0, 2], [1, 1]] },
  { id: "tetromino-s", cells: [[0, 1], [0, 2], [1, 0], [1, 1]] },
  { id: "tetromino-z", cells: [[0, 0], [0, 1], [1, 1], [1, 2]] },
  { id: "tetromino-l", cells: [[0, 0], [1, 0], [2, 0], [2, 1]] },
  { id: "tetromino-j", cells: [[0, 1], [1, 1], [2, 1], [2, 0]] },
];

const BIG_SHAPES: readonly BlockudokuShape[] = [
  { id: "pentomino-i-h", cells: [[0, 0], [0, 1], [0, 2], [0, 3], [0, 4]] },
  { id: "pentomino-i-v", cells: [[0, 0], [1, 0], [2, 0], [3, 0], [4, 0]] },
  { id: "pentomino-l", cells: [[0, 0], [1, 0], [2, 0], [3, 0], [3, 1]] },
  { id: "pentomino-j", cells: [[0, 1], [1, 1], [2, 1], [3, 1], [3, 0]] },
  { id: "pentomino-l-h", cells: [[0, 0], [1, 0], [1, 1], [1, 2], [1, 3]] },
  { id: "pentomino-j-h", cells: [[0, 3], [1, 0], [1, 1], [1, 2], [1, 3]] },
];

const AWKWARD_SHAPES: readonly BlockudokuShape[] = [
  { id: "corner-1", cells: [[0, 0], [1, 0], [2, 0], [2, 1], [2, 2]] },
  { id: "corner-2", cells: [[0, 0], [0, 1], [0, 2], [1, 0], [2, 0]] },
  { id: "corner-3", cells: [[0, 0], [0, 1], [0, 2], [1, 2], [2, 2]] },
  { id: "corner-4", cells: [[0, 2], [1, 2], [2, 2], [2, 1], [2, 0]] },
  { id: "plus", cells: [[0, 1], [1, 0], [1, 1], [1, 2], [2, 1]] },
  { id: "big-t-down", cells: [[0, 0], [0, 1], [0, 2], [1, 1], [2, 1]] },
  { id: "big-t-up", cells: [[0, 1], [1, 1], [2, 0], [2, 1], [2, 2]] },
  { id: "big-t-right", cells: [[0, 0], [1, 0], [2, 0], [1, 1], [1, 2]] },
  { id: "big-t-left", cells: [[0, 2], [1, 2], [2, 2], [1, 0], [1, 1]] },
];

const EXPERT_SHAPES: readonly BlockudokuShape[] = [
  { id: "u-up", cells: [[0, 0], [0, 2], [1, 0], [1, 1], [1, 2]] },
  { id: "u-down", cells: [[0, 0], [0, 1], [0, 2], [1, 0], [1, 2]] },
  { id: "square-3", cells: [[0, 0], [0, 1], [0, 2], [1, 0], [1, 1], [1, 2], [2, 0], [2, 1], [2, 2]] },
];

export type BlockudokuPieceSet = "classic" | "big" | "expert" | "master";

export const BLOCKUDOKU_PIECE_SETS: Readonly<Record<BlockudokuPieceSet, readonly BlockudokuShape[]>> = {
  classic: BLOCKUDOKU_SHAPES,
  big: [...BLOCKUDOKU_SHAPES, ...BIG_SHAPES, ...AWKWARD_SHAPES],
  expert: [...BLOCKUDOKU_SHAPES, ...BIG_SHAPES, ...AWKWARD_SHAPES, ...EXPERT_SHAPES],
  master: [
    ...BLOCKUDOKU_SHAPES.filter((shape) => shape.cells.length > 2),
    ...BIG_SHAPES,
    ...AWKWARD_SHAPES,
    ...EXPERT_SHAPES,
  ],
};

export const GRID_SIDE = 9;
export const GRID_CELLS = GRID_SIDE * GRID_SIDE;
export const INVENTORY_SIZE = 3;

const PLACEMENT_POINT_PER_CELL = 1;

const CLEAR_BONUS_PER_LINE = 18;
const STREAK_BONUS_PER_MOVE = 9;

export interface BlockudokuRound {
  board: number[];
  inventory: (BlockudokuShape | null)[];
  score: number;
  streak?: number;
  lastClearGroups?: readonly BlockudokuClearGroup[];
  status: BlockudokuRoundStatus;
  /** Never sent to the client: it predicts every later piece. */
  rngState: number;
  /** Absent on rounds stored before piece sets existed, which play "classic". */
  pieceSet?: BlockudokuPieceSet;
  moves: number;
  startedAt: string | null;
  endedAt: string | null;
}

function drawShape(
  rngState: number,
  shapes: readonly BlockudokuShape[],
): { shape: BlockudokuShape; nextState: number } {
  const [nextState, value] = mulberry32Step(rngState);
  const index = Math.min(shapes.length - 1, Math.floor(value * shapes.length));
  return { shape: shapes[index], nextState };
}

function drawInventory(
  rngState: number,
  pieceSet: BlockudokuPieceSet,
  board?: readonly number[],
): { inventory: BlockudokuShape[]; nextState: number } {
  const shapes = BLOCKUDOKU_PIECE_SETS[pieceSet];
  const inventory: BlockudokuShape[] = [];
  let state = rngState;
  for (let i = 0; i < INVENTORY_SIZE; i += 1) {
    const drawn = drawShape(state, shapes);
    inventory.push(drawn.shape);
    state = drawn.nextState;
  }

  // Swap out pieces with nowhere to go while any shape still fits, so a refill cannot end the run.
  if (board) {
    const playable = shapes.filter((shape) => canPlaceAnywhere(board, shape));
    if (playable.length > 0) {
      const minimumChoices = INVENTORY_SIZE;
      const playableSlots = inventory.reduce(
        (count, shape) => count + (canPlaceAnywhere(board, shape) ? 1 : 0),
        0,
      );
      let choices = playableSlots;
      for (let slot = 0; slot < inventory.length && choices < minimumChoices; slot += 1) {
        if (canPlaceAnywhere(board, inventory[slot])) continue;
        const [nextState, value] = mulberry32Step(state);
        const shape = playable[Math.min(playable.length - 1, Math.floor(value * playable.length))];
        inventory[slot] = shape;
        state = nextState;
        choices += 1;
      }
    }
  }
  return { inventory, nextState: state };
}

export function startBlockudokuRound(seed: number, pieceSet: BlockudokuPieceSet = "classic"): BlockudokuRound {
  const { inventory, nextState } = drawInventory(seed >>> 0, pieceSet);
  return {
    pieceSet,
    board: new Array(GRID_CELLS).fill(0),
    inventory,
    score: 0,
    status: "active",
    rngState: nextState,
    moves: 0,
    startedAt: null,
    endedAt: null,
  };
}

export function targetCells(
  shape: BlockudokuShape,
  anchorRow: number,
  anchorCol: number,
): number[] | null {
  const indices: number[] = [];
  for (const [dr, dc] of shape.cells) {
    const row = anchorRow + dr;
    const col = anchorCol + dc;
    if (row < 0 || row >= GRID_SIDE || col < 0 || col >= GRID_SIDE) return null;
    indices.push(row * GRID_SIDE + col);
  }
  return indices;
}

export function canPlaceAt(
  board: readonly number[],
  shape: BlockudokuShape,
  anchorRow: number,
  anchorCol: number,
): boolean {
  const indices = targetCells(shape, anchorRow, anchorCol);
  if (indices === null) return false;
  return indices.every((index) => board[index] === 0);
}

export function canPlaceAnywhere(board: readonly number[], shape: BlockudokuShape): boolean {
  for (let row = 0; row < GRID_SIDE; row += 1) {
    for (let col = 0; col < GRID_SIDE; col += 1) {
      if (canPlaceAt(board, shape, row, col)) return true;
    }
  }
  return false;
}

export function blockudokuPlacementProblem(
  round: BlockudokuRound,
  slot: number,
  anchorRow: number,
  anchorCol: number,
): BlockudokuMoveProblem | null {
  if (round.status !== "active") return "finished";
  if (!Number.isInteger(slot) || slot < 0 || slot >= INVENTORY_SIZE) return "invalid-slot";
  const shape = round.inventory[slot];
  if (!shape) return "empty-slot";
  if (!Number.isInteger(anchorRow) || !Number.isInteger(anchorCol)) return "out-of-bounds";

  const indices = targetCells(shape, anchorRow, anchorCol);
  if (indices === null) return "out-of-bounds";
  if (indices.some((index) => round.board[index] !== 0)) return "occupied";
  return null;
}

function rowIndices(row: number): number[] {
  const out: number[] = [];
  for (let col = 0; col < GRID_SIDE; col += 1) out.push(row * GRID_SIDE + col);
  return out;
}

function colIndices(col: number): number[] {
  const out: number[] = [];
  for (let row = 0; row < GRID_SIDE; row += 1) out.push(row * GRID_SIDE + col);
  return out;
}

function regionIndices(regionRow: number, regionCol: number): number[] {
  const out: number[] = [];
  for (let dr = 0; dr < 3; dr += 1) {
    for (let dc = 0; dc < 3; dc += 1) {
      out.push((regionRow * 3 + dr) * GRID_SIDE + (regionCol * 3 + dc));
    }
  }
  return out;
}

function clearCompletedLines(board: readonly number[]): { board: number[]; groups: BlockudokuClearGroup[] } {
  const toClear = new Set<number>();
  const groups: BlockudokuClearGroup[] = [];

  for (let row = 0; row < GRID_SIDE; row += 1) {
    const indices = rowIndices(row);
    if (indices.every((index) => board[index] === 1)) {
      groups.push({ kind: "row", index: row, cells: indices });
      for (const index of indices) toClear.add(index);
    }
  }
  for (let col = 0; col < GRID_SIDE; col += 1) {
    const indices = colIndices(col);
    if (indices.every((index) => board[index] === 1)) {
      groups.push({ kind: "column", index: col, cells: indices });
      for (const index of indices) toClear.add(index);
    }
  }
  for (let regionRow = 0; regionRow < 3; regionRow += 1) {
    for (let regionCol = 0; regionCol < 3; regionCol += 1) {
      const indices = regionIndices(regionRow, regionCol);
      if (indices.every((index) => board[index] === 1)) {
        groups.push({ kind: "box", index: regionRow * 3 + regionCol, cells: indices });
        for (const index of indices) toClear.add(index);
      }
    }
  }

  const next = board.slice() as number[];
  for (const index of toClear) next[index] = 0;
  return { board: next, groups };
}

function clearBonus(linesCleared: number): number {
  if (linesCleared <= 0) return 0;
  return (CLEAR_BONUS_PER_LINE * linesCleared * (linesCleared + 1)) / 2;
}

export function placeBlockudokuPiece(
  round: BlockudokuRound,
  slot: number,
  anchorRow: number,
  anchorCol: number,
  now: Date,
  entropy = 0,
): BlockudokuRound {
  if (blockudokuPlacementProblem(round, slot, anchorRow, anchorCol)) return round;

  const shape = round.inventory[slot] as BlockudokuShape;
  const indices = targetCells(shape, anchorRow, anchorCol) as number[];
  const placedBoard = round.board.slice();
  for (const index of indices) placedBoard[index] = 1;

  const { board, groups } = clearCompletedLines(placedBoard);
  const linesCleared = groups.length;
  const streak = linesCleared > 0 ? (round.streak ?? 0) + 1 : 0;
  const streakBonus = linesCleared > 0 ? STREAK_BONUS_PER_MOVE * streak : 0;
  const points = shape.cells.length * PLACEMENT_POINT_PER_CELL + clearBonus(linesCleared) + streakBonus;

  const afterPlay = round.inventory.slice();
  afterPlay[slot] = null;

  let inventory = afterPlay;
  let rngState = round.rngState;
  if (inventory.every((entry) => entry === null)) {
    // Fresh entropy on each refill, so knowing the seed does not reveal the pieces to come.
    const refill = drawInventory((rngState ^ entropy) >>> 0, round.pieceSet ?? "classic", board);
    inventory = refill.inventory;
    rngState = refill.nextState;
  }

  const jammed = !inventory.some((piece) => piece !== null && canPlaceAnywhere(board, piece));

  return {
    ...round,
    board,
    inventory,
    score: round.score + points,
    streak,
    lastClearGroups: groups,
    status: jammed ? "over" : "active",
    rngState,
    moves: round.moves + 1,
    startedAt: round.startedAt ?? now.toISOString(),
    endedAt: jammed ? now.toISOString() : null,
  };
}

export function resignBlockudokuRound(round: BlockudokuRound, now: Date): BlockudokuRound {
  if (round.status !== "active") return round;
  return {
    ...round,
    status: "over",
    startedAt: round.startedAt ?? now.toISOString(),
    endedAt: now.toISOString(),
  };
}

export interface BlockudokuView {
  board: readonly number[];
  inventory: readonly (BlockudokuShape | null)[];
  score: number;
  streak: number;
  lastClearGroups: readonly BlockudokuClearGroup[];
  status: BlockudokuRoundStatus;
  moves: number;
  startedAt: string | null;
  endedAt: string | null;
}

export function blockudokuView(round: BlockudokuRound): BlockudokuView {
  return {
    board: round.board,
    inventory: round.inventory,
    score: round.score,
    streak: round.streak ?? 0,
    lastClearGroups: round.lastClearGroups ?? [],
    status: round.status,
    moves: round.moves,
    startedAt: round.startedAt,
    endedAt: round.endedAt,
  };
}
