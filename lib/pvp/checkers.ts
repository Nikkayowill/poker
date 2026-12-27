import {
  defineDuelGame,
  otherSeat,
  remainingTime,
  type DuelMoveResult,
  type DuelOutcome,
  type DuelSeat,
} from "./match-contract";

export type CheckersCell = "." | "r" | "R" | "b" | "B";

/** A player's claim about what they want to play. Untrusted until checked. */
export interface CheckersMove {
  from: number;
  path: number[];
}

export interface LegalCheckersMove extends CheckersMove {
  captures: number[];
}

export interface CheckersState {
  board: string;
  turn: DuelSeat;
  /** When the current turn's clock started running, in epoch ms. */
  turnStartedAt: number;
  clocks: [number, number];
  idlePlies: number;
  repetitions: Record<string, number>;
  outcome: DuelOutcome | null;
}

export interface CheckersSnapshot {
  board: string;
  turn: DuelSeat;
  legalMoves: LegalCheckersMove[];
  mustJump: boolean;
  /** Live remaining ms for [seat 0, seat 1], computed against `now`. */
  clocks: [number, number];
  pieces: [number, number];
  idlePlies: number;
  outcome: DuelOutcome | null;
}

export const BOARD_SIDE = 8;
export const BOARD_SQUARES = BOARD_SIDE * BOARD_SIDE;

export const CHECKERS_CLOCK_MS = 5 * 60 * 1000;
export const CHECKERS_INCREMENT_MS = 3 * 1000;

export const CHECKERS_IDLE_PLY_LIMIT = 80;

export const CHECKERS_REPETITION_LIMIT = 3;

const MAX_PATH_LENGTH = 12;

const DIAGONALS: ReadonlyArray<readonly [number, number]> = [
  [-1, -1],
  [-1, 1],
  [1, -1],
  [1, 1],
];

const REASON_NO_PIECES = "No pieces left";
const REASON_NO_MOVES = "No moves left";
const REASON_TIMEOUT = "Timeout";
const REASON_RESIGNED = "Resigned";
const REASON_IDLE_DRAW = "40-move rule";
const REASON_REPETITION = "Threefold repetition";

export function rowOf(square: number): number {
  return Math.floor(square / BOARD_SIDE);
}

export function colOf(square: number): number {
  return square % BOARD_SIDE;
}

function squareAt(row: number, col: number): number {
  return row * BOARD_SIDE + col;
}

function onBoard(row: number, col: number): boolean {
  return row >= 0 && row < BOARD_SIDE && col >= 0 && col < BOARD_SIDE;
}

/** Play happens on the dark squares only; the light half is never occupied. */
export function isPlayableSquare(square: number): boolean {
  return (rowOf(square) + colOf(square)) % 2 === 1;
}

/** Which seat owns a cell, or null for an empty square. */
export function cellOwner(cell: CheckersCell): DuelSeat | null {
  if (cell === "r" || cell === "R") return 0;
  if (cell === "b" || cell === "B") return 1;
  return null;
}

export function isKingCell(cell: CheckersCell): boolean {
  return cell === "R" || cell === "B";
}

function crownRow(seat: DuelSeat): number {
  return seat === 0 ? 0 : BOARD_SIDE - 1;
}

function kingCell(seat: DuelSeat): CheckersCell {
  return seat === 0 ? "R" : "B";
}

function toCells(board: string): CheckersCell[] {
  return board.split("") as CheckersCell[];
}

function directionsFor(cell: CheckersCell, seat: DuelSeat): ReadonlyArray<readonly [number, number]> {
  if (isKingCell(cell)) return DIAGONALS;
  return seat === 0 ? [DIAGONALS[0], DIAGONALS[1]] : [DIAGONALS[2], DIAGONALS[3]];
}

export function openingBoard(): string {
  const cells = new Array<CheckersCell>(BOARD_SQUARES).fill(".");
  for (let square = 0; square < BOARD_SQUARES; square += 1) {
    if (!isPlayableSquare(square)) continue;
    const row = rowOf(square);
    if (row <= 2) cells[square] = "b";
    else if (row >= 5) cells[square] = "r";
  }
  return cells.join("");
}

/** A jumped piece stays on the board until the move is finished, so it cannot be jumped twice and still blocks. */
function collectJumps(
  cells: CheckersCell[],
  taken: boolean[],
  seat: DuelSeat,
  piece: CheckersCell,
  origin: number,
  at: number,
  path: number[],
  captures: number[],
  out: LegalCheckersMove[],
): void {
  let extended = false;

  for (const [dr, dc] of directionsFor(piece, seat)) {
    const midRow = rowOf(at) + dr;
    const midCol = colOf(at) + dc;
    const landRow = rowOf(at) + dr * 2;
    const landCol = colOf(at) + dc * 2;
    if (!onBoard(landRow, landCol)) continue;

    const mid = squareAt(midRow, midCol);
    const land = squareAt(landRow, landCol);
    if (taken[mid]) continue;
    if (cellOwner(cells[mid]) !== otherSeat(seat)) continue;
    if (cells[land] !== ".") continue;

    taken[mid] = true;
    path.push(land);
    captures.push(mid);

    if (!isKingCell(piece) && landRow === crownRow(seat)) {
      out.push({ from: origin, path: [...path], captures: [...captures] });
    } else {
      collectJumps(cells, taken, seat, piece, origin, land, path, captures, out);
    }

    taken[mid] = false;
    path.pop();
    captures.pop();
    extended = true;
  }

  if (!extended && path.length > 0) {
    out.push({ from: origin, path: [...path], captures: [...captures] });
  }
}

export function legalCheckersMoves(board: string, seat: DuelSeat): LegalCheckersMove[] {
  const cells = toCells(board);
  const jumps: LegalCheckersMove[] = [];
  const taken = new Array<boolean>(BOARD_SQUARES).fill(false);

  for (let square = 0; square < BOARD_SQUARES; square += 1) {
    const piece = cells[square];
    if (cellOwner(piece) !== seat) continue;
    cells[square] = ".";
    collectJumps(cells, taken, seat, piece, square, square, [], [], jumps);
    cells[square] = piece;
  }
  if (jumps.length > 0) return jumps;

  const quiet: LegalCheckersMove[] = [];
  for (let square = 0; square < BOARD_SQUARES; square += 1) {
    const piece = cells[square];
    if (cellOwner(piece) !== seat) continue;
    for (const [dr, dc] of directionsFor(piece, seat)) {
      const row = rowOf(square) + dr;
      const col = colOf(square) + dc;
      if (!onBoard(row, col)) continue;
      const target = squareAt(row, col);
      if (cells[target] !== ".") continue;
      quiet.push({ from: square, path: [target], captures: [] });
    }
  }
  return quiet;
}

function boardAfter(board: string, move: LegalCheckersMove): string {
  const cells = toCells(board);
  const piece = cells[move.from];
  const seat = cellOwner(piece);
  if (seat === null) return board;

  cells[move.from] = ".";
  for (const square of move.captures) cells[square] = ".";

  const land = move.path[move.path.length - 1];
  const crowned = !isKingCell(piece) && rowOf(land) === crownRow(seat);
  cells[land] = crowned ? kingCell(seat) : piece;
  return cells.join("");
}

function countPieces(board: string, seat: DuelSeat): number {
  let count = 0;
  for (const cell of board) {
    if (cellOwner(cell as CheckersCell) === seat) count += 1;
  }
  return count;
}

export function remainingMs(state: CheckersState, seat: DuelSeat, now: number): number {
  return remainingTime(state.clocks[seat], seat, state.turn, state.turnStartedAt, now, state.outcome !== null);
}

function bankedClocks(state: CheckersState, now: number): [number, number] {
  const clocks: [number, number] = [state.clocks[0], state.clocks[1]];
  clocks[state.turn] = remainingMs(state, state.turn, now);
  return clocks;
}

export function createCheckersState(_seed: number, now: number): CheckersState {
  return {
    board: openingBoard(),
    turn: 0,
    turnStartedAt: now,
    clocks: [CHECKERS_CLOCK_MS, CHECKERS_CLOCK_MS],
    idlePlies: 0,
    repetitions: {},
    outcome: null,
  };
}

function positionKey(board: string, turn: DuelSeat): string {
  return `${board}|${turn}`;
}

/** `move` is untrusted (`z.unknown()` in the route): any shape must come back as a rejection, never a throw. */
function parseMove(move: unknown): CheckersMove | null {
  if (typeof move !== "object" || move === null || Array.isArray(move)) return null;
  const claim = move as { from?: unknown; path?: unknown };
  if (!isSquare(claim.from)) return null;
  if (!Array.isArray(claim.path)) return null;

  const raw = claim.path as unknown[];
  if (raw.length === 0 || raw.length > MAX_PATH_LENGTH) return null;
  const path: number[] = [];
  for (const step of raw) {
    if (!isSquare(step)) return null;
    path.push(step);
  }
  return { from: claim.from, path };
}

function isSquare(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 0 && value < BOARD_SQUARES;
}

function samePath(a: number[], b: number[]): boolean {
  return a.length === b.length && a.every((square, index) => square === b[index]);
}

function isStrictPrefix(prefix: number[], path: number[]): boolean {
  return prefix.length < path.length && prefix.every((square, index) => square === path[index]);
}

export function applyCheckersMove(
  state: CheckersState,
  seat: DuelSeat,
  move: unknown,
  now: number,
): DuelMoveResult<CheckersState> {
  if (state.outcome !== null) return { reject: "This match is already over." };

  const claim = parseMove(move);
  if (claim === null) return { reject: "That is not a move." };
  if (seat !== state.turn) return { reject: "It is not your turn." };

  if (remainingMs(state, seat, now) <= 0) return { next: flagFallen(state, now) };

  const legal = legalCheckersMoves(state.board, seat);
  const played = legal.find(
    (candidate) => candidate.from === claim.from && samePath(candidate.path, claim.path),
  );

  if (!played) {
    if (legal.some((candidate) => candidate.from === claim.from && isStrictPrefix(claim.path, candidate.path))) {
      return { reject: "Finish the jump -- that piece has to keep taking." };
    }
    if (legal.some((candidate) => candidate.captures.length > 0)) {
      return { reject: "A jump is available, so you have to take it." };
    }
    return { reject: "That is not a legal move." };
  }

  const board = boardAfter(state.board, played);
  const mover = seat;
  const next = otherSeat(seat);

  const irreversible = played.captures.length > 0 || !isKingCell(toCells(state.board)[played.from]);
  const idlePlies = irreversible ? 0 : state.idlePlies + 1;
  const repetitions = irreversible ? {} : { ...state.repetitions };
  const key = positionKey(board, next);
  const seen = (repetitions[key] ?? 0) + 1;
  repetitions[key] = seen;

  const clocks: [number, number] = [state.clocks[0], state.clocks[1]];
  clocks[mover] = remainingMs(state, mover, now) + CHECKERS_INCREMENT_MS;

  const settled: CheckersState = {
    board,
    turn: next,
    turnStartedAt: now,
    clocks,
    idlePlies,
    repetitions,
    outcome: null,
  };

  // Winning beats drawing: the opponent has no move left to claim the draw with.
  if (countPieces(board, next) === 0) {
    settled.outcome = { winner: mover, reason: REASON_NO_PIECES };
  } else if (legalCheckersMoves(board, next).length === 0) {
    settled.outcome = { winner: mover, reason: REASON_NO_MOVES };
  } else if (seen >= CHECKERS_REPETITION_LIMIT) {
    settled.outcome = { winner: null, reason: REASON_REPETITION };
  } else if (idlePlies >= CHECKERS_IDLE_PLY_LIMIT) {
    settled.outcome = { winner: null, reason: REASON_IDLE_DRAW };
  }

  return { next: settled };
}

function flagFallen(state: CheckersState, now: number): CheckersState {
  const clocks = bankedClocks(state, now);
  clocks[state.turn] = 0;
  return {
    ...state,
    clocks,
    outcome: { winner: otherSeat(state.turn), reason: REASON_TIMEOUT },
  };
}

/**
 * A fallen flag. Must return null when nothing changed: a fresh object each poll would bump the version and
 * livelock both players.
 */
export function tickCheckers(state: CheckersState, now: number): CheckersState | null {
  if (state.outcome !== null) return null;
  if (remainingMs(state, state.turn, now) > 0) return null;
  return flagFallen(state, now);
}

/** Whatever ended the match, or null while it is still being played. */
export function checkersResult(state: CheckersState): DuelOutcome | null {
  return state.outcome;
}

export function resignCheckers(state: CheckersState, seat: DuelSeat, now: number): CheckersState {
  if (state.outcome !== null) return state;
  return {
    ...state,
    clocks: bankedClocks(state, now),
    outcome: { winner: otherSeat(seat), reason: REASON_RESIGNED },
  };
}

export function checkersSnapshot(
  state: CheckersState,
  seat: DuelSeat | null,
  now: number,
): CheckersSnapshot {
  const live = state.outcome === null;
  const moves = live ? legalCheckersMoves(state.board, state.turn) : [];
  const yours = live && seat === state.turn;

  return {
    board: state.board,
    turn: state.turn,
    legalMoves: yours ? moves : [],
    mustJump: moves.some((move) => move.captures.length > 0),
    clocks: [remainingMs(state, 0, now), remainingMs(state, 1, now)],
    pieces: [countPieces(state.board, 0), countPieces(state.board, 1)],
    idlePlies: state.idlePlies,
    outcome: state.outcome,
  };
}

export const CHECKERS_DUEL = defineDuelGame<CheckersState, unknown, CheckersSnapshot>({
  id: "checkers",
  label: "Checkers",
  createState: createCheckersState,
  applyMove: applyCheckersMove,
  tick: tickCheckers,
  result: checkersResult,
  snapshot: checkersSnapshot,
  resign: resignCheckers,
});
