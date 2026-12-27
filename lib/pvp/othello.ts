import {
  defineDuelGame,
  otherSeat,
  remainingTime,
  type DuelMoveResult,
  type DuelOutcome,
  type DuelSeat,
} from "./match-contract";

export type OthelloCell = "." | "b" | "w";

/** A player's claim about what they want to play. Untrusted until checked. */
export interface OthelloMove {
  square: number;
}

export interface LegalOthelloMove extends OthelloMove {
  flips: number[];
}

export interface OthelloState {
  board: string;
  turn: DuelSeat;
  /** When the current turn's clock started running, in epoch ms. */
  turnStartedAt: number;
  clocks: [number, number];
  passed: boolean;
  outcome: DuelOutcome | null;
}

export interface OthelloSnapshot {
  board: string;
  turn: DuelSeat;
  legalMoves: LegalOthelloMove[];
  discs: [number, number];
  empty: number;
  /** Live remaining ms for [seat 0, seat 1], computed against `now`. */
  clocks: [number, number];
  passed: boolean;
  outcome: DuelOutcome | null;
}

export const BOARD_SIDE = 8;
export const BOARD_SQUARES = BOARD_SIDE * BOARD_SIDE;

export const OTHELLO_CLOCK_MS = 5 * 60 * 1000;
export const OTHELLO_INCREMENT_MS = 3 * 1000;

const REASON_TIMEOUT = "Timeout";
const REASON_RESIGNED = "Resigned";
const REASON_SWEPT = "Wiped out";

const RAYS: ReadonlyArray<readonly [number, number]> = [
  [-1, -1], [-1, 0], [-1, 1],
  [0, -1], [0, 1],
  [1, -1], [1, 0], [1, 1],
];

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

/** Which seat owns a cell, or null for an empty square. */
export function cellOwner(cell: OthelloCell): DuelSeat | null {
  if (cell === "b") return 0;
  if (cell === "w") return 1;
  return null;
}

export function discOf(seat: DuelSeat): OthelloCell {
  return seat === 0 ? "b" : "w";
}

function toCells(board: string): OthelloCell[] {
  return board.split("") as OthelloCell[];
}

export function openingBoard(): string {
  const cells = new Array<OthelloCell>(BOARD_SQUARES).fill(".");
  cells[squareAt(3, 3)] = "w";
  cells[squareAt(4, 4)] = "w";
  cells[squareAt(3, 4)] = "b";
  cells[squareAt(4, 3)] = "b";
  return cells.join("");
}

export function flipsFor(cells: readonly OthelloCell[], seat: DuelSeat, square: number): number[] {
  if (cells[square] !== ".") return [];

  const mine = seat;
  const theirs = otherSeat(seat);
  const flips: number[] = [];

  for (const [dr, dc] of RAYS) {
    let row = rowOf(square) + dr;
    let col = colOf(square) + dc;
    const run: number[] = [];

    // Walk the opponent's discs; a ray only counts once it closes on one of
    // ours, so a run that reaches the edge or an empty square flips nothing.
    while (onBoard(row, col) && cellOwner(cells[squareAt(row, col)]) === theirs) {
      run.push(squareAt(row, col));
      row += dr;
      col += dc;
    }
    if (run.length === 0) continue;
    if (!onBoard(row, col)) continue;
    if (cellOwner(cells[squareAt(row, col)]) !== mine) continue;
    flips.push(...run);
  }

  return flips;
}

export function legalOthelloMoves(board: string, seat: DuelSeat): LegalOthelloMove[] {
  const cells = toCells(board);
  const moves: LegalOthelloMove[] = [];

  for (let square = 0; square < BOARD_SQUARES; square += 1) {
    if (cells[square] !== ".") continue;
    const flips = flipsFor(cells, seat, square);
    if (flips.length > 0) moves.push({ square, flips });
  }
  return moves;
}

function boardAfter(board: string, seat: DuelSeat, move: LegalOthelloMove): string {
  const cells = toCells(board);
  cells[move.square] = discOf(seat);
  for (const square of move.flips) cells[square] = discOf(seat);
  return cells.join("");
}

export function countDiscs(board: string, seat: DuelSeat): number {
  let count = 0;
  for (const cell of board) {
    if (cellOwner(cell as OthelloCell) === seat) count += 1;
  }
  return count;
}

function countEmpty(board: string): number {
  let count = 0;
  for (const cell of board) {
    if (cell === ".") count += 1;
  }
  return count;
}

export function remainingMs(state: OthelloState, seat: DuelSeat, now: number): number {
  return remainingTime(state.clocks[seat], seat, state.turn, state.turnStartedAt, now, state.outcome !== null);
}

function bankedClocks(state: OthelloState, now: number): [number, number] {
  const clocks: [number, number] = [state.clocks[0], state.clocks[1]];
  clocks[state.turn] = remainingMs(state, state.turn, now);
  return clocks;
}

export function createOthelloState(_seed: number, now: number): OthelloState {
  return {
    board: openingBoard(),
    turn: 0,
    turnStartedAt: now,
    clocks: [OTHELLO_CLOCK_MS, OTHELLO_CLOCK_MS],
    passed: false,
    outcome: null,
  };
}

export function finalOutcome(board: string): DuelOutcome {
  const black = countDiscs(board, 0);
  const white = countDiscs(board, 1);
  if (black === 0 || white === 0) {
    return { winner: black === 0 ? 1 : 0, reason: REASON_SWEPT };
  }
  if (black === white) return { winner: null, reason: `${black} - ${white}` };
  return { winner: black > white ? 0 : 1, reason: `${Math.max(black, white)} - ${Math.min(black, white)}` };
}

/** `move` is untrusted: any shape must come back as a rejection, never a throw. */
function parseMove(move: unknown): OthelloMove | null {
  if (typeof move !== "object" || move === null || Array.isArray(move)) return null;
  const claim = move as { square?: unknown };
  if (!isSquare(claim.square)) return null;
  return { square: claim.square };
}

function isSquare(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 0 && value < BOARD_SQUARES;
}

export function applyOthelloMove(
  state: OthelloState,
  seat: DuelSeat,
  move: unknown,
  now: number,
): DuelMoveResult<OthelloState> {
  if (state.outcome !== null) return { reject: "This match is already over." };

  const claim = parseMove(move);
  if (claim === null) return { reject: "That is not a move." };
  if (seat !== state.turn) return { reject: "It is not your turn." };

  if (remainingMs(state, seat, now) <= 0) return { next: flagFallen(state, now) };

  const legal = legalOthelloMoves(state.board, seat);
  const played = legal.find((candidate) => candidate.square === claim.square);
  if (!played) {
    const cells = toCells(state.board);
    if (cells[claim.square] !== ".") return { reject: "That square is taken." };
    return { reject: "That square flips nothing, so it is not a move." };
  }

  const board = boardAfter(state.board, seat, played);
  const clocks: [number, number] = [state.clocks[0], state.clocks[1]];
  clocks[seat] = remainingMs(state, seat, now) + OTHELLO_INCREMENT_MS;

  const opponent = otherSeat(seat);
  const opponentCanMove = legalOthelloMoves(board, opponent).length > 0;
  const moverCanMove = opponentCanMove ? true : legalOthelloMoves(board, seat).length > 0;

  return {
    next: {
      board,
      turn: opponentCanMove ? opponent : seat,
      turnStartedAt: now,
      clocks,
      passed: !opponentCanMove && moverCanMove,
      outcome: opponentCanMove || moverCanMove ? null : finalOutcome(board),
    },
  };
}

function flagFallen(state: OthelloState, now: number): OthelloState {
  const clocks = bankedClocks(state, now);
  clocks[state.turn] = 0;
  return {
    ...state,
    clocks,
    outcome: { winner: otherSeat(state.turn), reason: REASON_TIMEOUT },
  };
}

/** A fallen flag. Must return null when nothing changed, or both players livelock on the version guard. */
export function tickOthello(state: OthelloState, now: number): OthelloState | null {
  if (state.outcome !== null) return null;
  if (remainingMs(state, state.turn, now) > 0) return null;
  return flagFallen(state, now);
}

/** Whatever ended the match, or null while it is still being played. */
export function othelloResult(state: OthelloState): DuelOutcome | null {
  return state.outcome;
}

export function resignOthello(state: OthelloState, seat: DuelSeat, now: number): OthelloState {
  if (state.outcome !== null) return state;
  return {
    ...state,
    clocks: bankedClocks(state, now),
    outcome: { winner: otherSeat(seat), reason: REASON_RESIGNED },
  };
}

export function othelloSnapshot(
  state: OthelloState,
  seat: DuelSeat | null,
  now: number,
): OthelloSnapshot {
  const live = state.outcome === null;
  const yours = live && seat === state.turn;

  return {
    board: state.board,
    turn: state.turn,
    legalMoves: yours ? legalOthelloMoves(state.board, state.turn) : [],
    discs: [countDiscs(state.board, 0), countDiscs(state.board, 1)],
    empty: countEmpty(state.board),
    clocks: [remainingMs(state, 0, now), remainingMs(state, 1, now)],
    passed: state.passed,
    outcome: state.outcome,
  };
}

export const OTHELLO_DUEL = defineDuelGame<OthelloState, unknown, OthelloSnapshot>({
  id: "othello",
  label: "Othello",
  createState: createOthelloState,
  applyMove: applyOthelloMove,
  tick: tickOthello,
  result: othelloResult,
  snapshot: othelloSnapshot,
  resign: resignOthello,
});
