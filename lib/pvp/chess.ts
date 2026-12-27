import { defineDuelGame, otherSeat, remainingTime, type DuelOutcome, type DuelSeat } from "./match-contract";

export type PieceLetter = "P" | "N" | "B" | "R" | "Q" | "K";
export type ChessPiece = PieceLetter | Lowercase<PieceLetter>;
/** A square holds a piece or nothing. "" rather than null so the array is one type. */
export type ChessSquare = ChessPiece | "";
export type PieceColor = "w" | "b";
export type PromotionPiece = "q" | "r" | "b" | "n";

export interface ChessMove {
  from: number;
  to: number;
  promotion?: PromotionPiece;
}

export interface CastlingRights {
  whiteKing: boolean;
  whiteQueen: boolean;
  blackKing: boolean;
  blackQueen: boolean;
}

export interface ChessState {
  board: ChessSquare[];
  turn: DuelSeat;
  castling: CastlingRights;
  enPassant: number | null;
  halfmoveClock: number;
  fullmoveNumber: number;
  repetition: Record<string, number>;
  lastMove: { from: number; to: number } | null;
  /** Remaining milliseconds, indexed by seat. */
  clock: [number, number];
  turnStartedAt: number;
  /** Non-null exactly when the match is finished; `result()` returns it verbatim. */
  over: DuelOutcome | null;
}

export interface ChessSnapshot {
  board: ChessSquare[];
  turn: DuelSeat;
  check: boolean;
  lastMove: { from: number; to: number } | null;
  /** Live remaining milliseconds per seat, derived from `now`. Frozen once over. */
  clock: [number, number];
  /** Every legal move for the seat to move; null for the other seat and for spectators. */
  legalMoves: ChessMove[] | null;
  over: DuelOutcome | null;
  halfmoveClock: number;
  fullmoveNumber: number;
}

export const CLOCK_START_MS = 5 * 60_000;
export const CLOCK_INCREMENT_MS = 3_000;

export const FIFTY_MOVE_PLIES = 100;
export const REPETITION_LIMIT = 3;

const PROMOTION_PIECES: readonly PromotionPiece[] = ["q", "r", "b", "n"];

const REASON = {
  checkmate: "Checkmate",
  stalemate: "Stalemate",
  insufficient: "Insufficient material",
  repetition: "Threefold repetition",
  fiftyMove: "Fifty-move rule",
  timeout: "Timeout",
  resigned: "Resigned",
} as const;

const KNIGHT_STEPS: readonly (readonly [number, number])[] = [
  [1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2],
];
const BISHOP_DIRS: readonly (readonly [number, number])[] = [[1, 1], [1, -1], [-1, -1], [-1, 1]];
const ROOK_DIRS: readonly (readonly [number, number])[] = [[1, 0], [0, 1], [-1, 0], [0, -1]];
const KING_STEPS: readonly (readonly [number, number])[] = [...BISHOP_DIRS, ...ROOK_DIRS];

function fileOf(square: number): number {
  return square % 8;
}

function rankOf(square: number): number {
  return (square / 8) | 0;
}

function squareAt(file: number, rank: number): number {
  if (file < 0 || file > 7 || rank < 0 || rank > 7) return -1;
  return rank * 8 + file;
}

function pieceColor(piece: ChessPiece): PieceColor {
  return piece === piece.toUpperCase() ? "w" : "b";
}

function pieceLetter(piece: ChessPiece): PieceLetter {
  return piece.toUpperCase() as PieceLetter;
}

/** The colour of any square, admitting null for an empty one. */
export function colorOf(square: ChessSquare): PieceColor | null {
  return square === "" ? null : pieceColor(square);
}

export function seatColor(seat: DuelSeat): PieceColor {
  return seat === 0 ? "w" : "b";
}

function pieceFor(color: PieceColor, letter: PieceLetter): ChessPiece {
  return (color === "w" ? letter : letter.toLowerCase()) as ChessPiece;
}

/** 0 or 1, which colour a square is. Only insufficient-material needs it. */
function squareShade(square: number): number {
  return (fileOf(square) + rankOf(square)) % 2;
}

const STARTING_BACK_RANK: readonly PieceLetter[] = ["R", "N", "B", "Q", "K", "B", "N", "R"];

export function startingBoard(): ChessSquare[] {
  const board: ChessSquare[] = new Array<ChessSquare>(64).fill("");
  for (let file = 0; file < 8; file += 1) {
    board[squareAt(file, 0)] = STARTING_BACK_RANK[file];
    board[squareAt(file, 1)] = "P";
    board[squareAt(file, 6)] = "p";
    board[squareAt(file, 7)] = STARTING_BACK_RANK[file].toLowerCase() as ChessPiece;
  }
  return board;
}

export interface ChessPosition {
  board: ChessSquare[];
  turn: DuelSeat;
  castling: CastlingRights;
  enPassant: number | null;
  halfmoveClock: number;
  fullmoveNumber: number;
}

export function positionKey(position: ChessPosition): string {
  const placement = position.board.map((square) => (square === "" ? "." : square)).join("");
  const rights =
    (position.castling.whiteKing ? "K" : "") +
    (position.castling.whiteQueen ? "Q" : "") +
    (position.castling.blackKing ? "k" : "") +
    (position.castling.blackQueen ? "q" : "");
  return `${placement} ${position.turn} ${rights || "-"} ${position.enPassant ?? "-"}`;
}

export function isAttacked(board: readonly ChessSquare[], target: number, color: PieceColor): boolean {
  const file = fileOf(target);
  const rank = rankOf(target);

  const pawn = pieceFor(color, "P");
  const pawnRank = color === "w" ? rank - 1 : rank + 1;
  for (const step of [-1, 1]) {
    const square = squareAt(file + step, pawnRank);
    if (square >= 0 && board[square] === pawn) return true;
  }

  const knight = pieceFor(color, "N");
  for (const [df, dr] of KNIGHT_STEPS) {
    const square = squareAt(file + df, rank + dr);
    if (square >= 0 && board[square] === knight) return true;
  }

  const king = pieceFor(color, "K");
  for (const [df, dr] of KING_STEPS) {
    const square = squareAt(file + df, rank + dr);
    if (square >= 0 && board[square] === king) return true;
  }

  const queen = pieceFor(color, "Q");
  const rook = pieceFor(color, "R");
  const bishop = pieceFor(color, "B");
  for (const [dirs, slider] of [[ROOK_DIRS, rook], [BISHOP_DIRS, bishop]] as const) {
    for (const [df, dr] of dirs) {
      for (let step = 1; step < 8; step += 1) {
        const square = squareAt(file + df * step, rank + dr * step);
        if (square < 0) break;
        const occupant = board[square];
        if (occupant === "") continue;
        if (occupant === slider || occupant === queen) return true;
        break;
      }
    }
  }

  return false;
}

export function findKing(board: readonly ChessSquare[], color: PieceColor): number {
  const king = pieceFor(color, "K");
  return board.indexOf(king);
}

export function inCheck(board: readonly ChessSquare[], color: PieceColor): boolean {
  const king = findKing(board, color);
  if (king < 0) return false;
  return isAttacked(board, king, color === "w" ? "b" : "w");
}

const CASTLE_SQUARES = {
  w: { king: 4, kingRook: 7, queenRook: 0 },
  b: { king: 60, kingRook: 63, queenRook: 56 },
} as const;

function addPawnMoves(position: ChessPosition, from: number, color: PieceColor, out: ChessMove[]): void {
  const { board } = position;
  const forward = color === "w" ? 1 : -1;
  const startRank = color === "w" ? 1 : 6;
  const lastRank = color === "w" ? 7 : 0;
  const file = fileOf(from);
  const rank = rankOf(from);

  const push = (to: number) => {
    if (rankOf(to) === lastRank) {
      for (const promotion of PROMOTION_PIECES) out.push({ from, to, promotion });
    } else {
      out.push({ from, to });
    }
  };

  const oneUp = squareAt(file, rank + forward);
  if (oneUp >= 0 && board[oneUp] === "") {
    push(oneUp);
    const twoUp = squareAt(file, rank + forward * 2);
    if (rank === startRank && twoUp >= 0 && board[twoUp] === "") out.push({ from, to: twoUp });
  }

  for (const step of [-1, 1]) {
    const to = squareAt(file + step, rank + forward);
    if (to < 0) continue;
    const occupant = board[to];
    if (occupant !== "" && colorOf(occupant) !== color) push(to);
    else if (occupant === "" && to === position.enPassant) out.push({ from, to });
  }
}

function addCastlingMoves(position: ChessPosition, color: PieceColor, out: ChessMove[]): void {
  const { board, castling } = position;
  const home = CASTLE_SQUARES[color];
  const enemy = color === "w" ? "b" : "w";
  const king = pieceFor(color, "K");
  const rook = pieceFor(color, "R");
  if (board[home.king] !== king) return;
  if (isAttacked(board, home.king, enemy)) return;

  const kingSideRight = color === "w" ? castling.whiteKing : castling.blackKing;
  const queenSideRight = color === "w" ? castling.whiteQueen : castling.blackQueen;

  if (kingSideRight && board[home.kingRook] === rook) {
    const through = home.king + 1;
    const landing = home.king + 2;
    if (
      board[through] === "" &&
      board[landing] === "" &&
      !isAttacked(board, through, enemy) &&
      !isAttacked(board, landing, enemy)
    ) {
      out.push({ from: home.king, to: landing });
    }
  }

  if (queenSideRight && board[home.queenRook] === rook) {
    const through = home.king - 1;
    const landing = home.king - 2;
    // b1/b8 must be empty too, even though the king never stands on it: the
    // rook passes over it. It does not have to be safe, only vacant.
    const rookPath = home.king - 3;
    if (
      board[through] === "" &&
      board[landing] === "" &&
      board[rookPath] === "" &&
      !isAttacked(board, through, enemy) &&
      !isAttacked(board, landing, enemy)
    ) {
      out.push({ from: home.king, to: landing });
    }
  }
}

export function pseudoLegalMoves(position: ChessPosition, color: PieceColor): ChessMove[] {
  const out: ChessMove[] = [];
  const { board } = position;

  for (let from = 0; from < 64; from += 1) {
    const piece = board[from];
    if (piece === "" || pieceColor(piece) !== color) continue;
    const letter = pieceLetter(piece);
    const file = fileOf(from);
    const rank = rankOf(from);

    if (letter === "P") {
      addPawnMoves(position, from, color, out);
      continue;
    }

    if (letter === "N" || letter === "K") {
      const steps = letter === "N" ? KNIGHT_STEPS : KING_STEPS;
      for (const [df, dr] of steps) {
        const to = squareAt(file + df, rank + dr);
        if (to < 0) continue;
        if (board[to] === "" || colorOf(board[to]) !== color) out.push({ from, to });
      }
      if (letter === "K") addCastlingMoves(position, color, out);
      continue;
    }

    const dirs = letter === "B" ? BISHOP_DIRS : letter === "R" ? ROOK_DIRS : KING_STEPS;
    for (const [df, dr] of dirs) {
      for (let step = 1; step < 8; step += 1) {
        const to = squareAt(file + df * step, rank + dr * step);
        if (to < 0) break;
        const occupant = board[to];
        if (occupant === "") {
          out.push({ from, to });
          continue;
        }
        if (colorOf(occupant) !== color) out.push({ from, to });
        break;
      }
    }
  }

  return out;
}

/** No legality check: only call it on a generated move. */
export function applyLegalMove(position: ChessPosition, move: ChessMove): ChessPosition {
  const board = [...position.board];
  const piece = board[move.from] as ChessPiece;
  const color = pieceColor(piece);
  const letter = pieceLetter(piece);
  const captured = board[move.to];
  let irreversible = captured !== "" || letter === "P";

  board[move.to] = piece;
  board[move.from] = "";

  if (letter === "P" && move.to === position.enPassant && captured === "") {
    board[move.to + (color === "w" ? -8 : 8)] = "";
    irreversible = true;
  }

  const lastRank = color === "w" ? 7 : 0;
  if (letter === "P" && rankOf(move.to) === lastRank) {
    const promotion = move.promotion ?? "q";
    board[move.to] = pieceFor(color, promotion.toUpperCase() as PieceLetter);
  }

  if (letter === "K" && Math.abs(move.to - move.from) === 2) {
    const home = CASTLE_SQUARES[color];
    const kingSide = move.to > move.from;
    const rookFrom = kingSide ? home.kingRook : home.queenRook;
    const rookTo = kingSide ? move.to - 1 : move.to + 1;
    board[rookTo] = board[rookFrom];
    board[rookFrom] = "";
  }

  const castling: CastlingRights = { ...position.castling };
  if (letter === "K") {
    if (color === "w") {
      castling.whiteKing = false;
      castling.whiteQueen = false;
    } else {
      castling.blackKing = false;
      castling.blackQueen = false;
    }
  }
  // Capturing a rook in its corner also kills that castling right.
  for (const square of [move.from, move.to]) {
    if (square === CASTLE_SQUARES.w.kingRook) castling.whiteKing = false;
    if (square === CASTLE_SQUARES.w.queenRook) castling.whiteQueen = false;
    if (square === CASTLE_SQUARES.b.kingRook) castling.blackKing = false;
    if (square === CASTLE_SQUARES.b.queenRook) castling.blackQueen = false;
  }

  let enPassant: number | null = null;
  if (letter === "P" && Math.abs(move.to - move.from) === 16) {
    const enemyPawn = pieceFor(color === "w" ? "b" : "w", "P");
    const rank = rankOf(move.to);
    const hasTaker = [-1, 1].some((step) => {
      const beside = squareAt(fileOf(move.to) + step, rank);
      return beside >= 0 && board[beside] === enemyPawn;
    });
    if (hasTaker) enPassant = (move.from + move.to) / 2;
  }

  return {
    board,
    turn: position.turn === 0 ? 1 : 0,
    castling,
    enPassant,
    halfmoveClock: irreversible ? 0 : position.halfmoveClock + 1,
    fullmoveNumber: position.turn === 1 ? position.fullmoveNumber + 1 : position.fullmoveNumber,
  };
}

export function legalMoves(position: ChessPosition): ChessMove[] {
  const color = seatColor(position.turn);
  return pseudoLegalMoves(position, color).filter((move) => {
    const next = applyLegalMove(position, move);
    return !inCheck(next.board, color);
  });
}

interface MaterialCount {
  heavy: boolean;
  knights: number;
  bishopShades: number[];
}

function countMaterial(board: readonly ChessSquare[], color: PieceColor): MaterialCount {
  const count: MaterialCount = { heavy: false, knights: 0, bishopShades: [] };
  for (let square = 0; square < 64; square += 1) {
    const piece = board[square];
    if (piece === "" || pieceColor(piece) !== color) continue;
    const letter = pieceLetter(piece);
    if (letter === "P" || letter === "R" || letter === "Q") count.heavy = true;
    if (letter === "N") count.knights += 1;
    if (letter === "B") count.bishopShades.push(squareShade(square));
  }
  return count;
}

export function canMate(board: readonly ChessSquare[], color: PieceColor): boolean {
  const count = countMaterial(board, color);
  if (count.heavy) return true;
  return count.knights + count.bishopShades.length >= 2;
}

export function insufficientMaterial(board: readonly ChessSquare[]): boolean {
  const white = countMaterial(board, "w");
  const black = countMaterial(board, "b");
  if (white.heavy || black.heavy) return false;

  const whiteMinors = white.knights + white.bishopShades.length;
  const blackMinors = black.knights + black.bishopShades.length;
  if (whiteMinors === 0 && blackMinors === 0) return true;
  if (whiteMinors + blackMinors === 1) return true;
  if (
    white.bishopShades.length === 1 &&
    black.bishopShades.length === 1 &&
    white.knights === 0 &&
    black.knights === 0 &&
    white.bishopShades[0] === black.bishopShades[0]
  ) {
    return true;
  }
  return false;
}

export function remainingClock(state: ChessState, seat: DuelSeat, now: number): number {
  return remainingTime(state.clock[seat], seat, state.turn, state.turnStartedAt, now, state.over !== null);
}

function flagFallen(state: ChessState, seat: DuelSeat, now: number): ChessState {
  const opponent = otherSeat(seat);
  const clock: [number, number] = [...state.clock];
  clock[seat] = 0;
  return {
    ...state,
    clock,
    turnStartedAt: now,
    over: canMate(state.board, seatColor(opponent))
      ? { winner: opponent, reason: REASON.timeout }
      : { winner: null, reason: REASON.insufficient },
  };
}

/** Mate and stalemate first: a position that is both mate and the hundredth quiet ply is mate. */
function conclude(position: ChessPosition, repetitionCount: number): DuelOutcome | null {
  const color = seatColor(position.turn);
  if (legalMoves(position).length === 0) {
    return inCheck(position.board, color)
      ? { winner: otherSeat(position.turn), reason: REASON.checkmate }
      : { winner: null, reason: REASON.stalemate };
  }
  if (insufficientMaterial(position.board)) return { winner: null, reason: REASON.insufficient };
  if (repetitionCount >= REPETITION_LIMIT) return { winner: null, reason: REASON.repetition };
  if (position.halfmoveClock >= FIFTY_MOVE_PLIES) return { winner: null, reason: REASON.fiftyMove };
  return null;
}

function isSquareIndex(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 0 && value < 64;
}

function parseMove(claim: unknown): ChessMove | null {
  if (typeof claim !== "object" || claim === null) return null;
  const candidate = claim as { from?: unknown; to?: unknown; promotion?: unknown };
  if (!isSquareIndex(candidate.from) || !isSquareIndex(candidate.to)) return null;
  if (candidate.from === candidate.to) return null;
  const { promotion } = candidate;
  if (promotion === undefined || promotion === null) {
    return { from: candidate.from, to: candidate.to };
  }
  if (typeof promotion !== "string" || !PROMOTION_PIECES.includes(promotion as PromotionPiece)) {
    return null;
  }
  return { from: candidate.from, to: candidate.to, promotion: promotion as PromotionPiece };
}

function matchLegalMove(position: ChessPosition, claim: ChessMove): ChessMove | null {
  const candidates = legalMoves(position).filter(
    (move) => move.from === claim.from && move.to === claim.to,
  );
  if (candidates.length === 0) return null;
  if (candidates.length === 1) return candidates[0];
  const wanted = claim.promotion ?? "q";
  return candidates.find((move) => move.promotion === wanted) ?? candidates[0];
}

export const CHESS_DUEL = defineDuelGame<ChessState, ChessMove, ChessSnapshot>({
  id: "chess",
  label: "Chess",

  createState: (_seed, now) => {
    const board = startingBoard();
    const position: ChessPosition = {
      board,
      turn: 0,
      castling: { whiteKing: true, whiteQueen: true, blackKing: true, blackQueen: true },
      enPassant: null,
      halfmoveClock: 0,
      fullmoveNumber: 1,
    };
    return {
      ...position,
      repetition: { [positionKey(position)]: 1 },
      lastMove: null,
      clock: [CLOCK_START_MS, CLOCK_START_MS],
      turnStartedAt: now,
      over: null,
    };
  },

  applyMove: (state, seat, move, now) => {
    if (state.over !== null) return { reject: "This match is already over." };
    if (seat !== state.turn) return { reject: "It is not your turn." };

    const claim = parseMove(move);
    if (claim === null) return { reject: "That is not a move." };

    const legal = matchLegalMove(state, claim);
    if (legal === null) return { reject: "That move is not legal." };

    const spent = Math.max(0, now - state.turnStartedAt);
    const left = state.clock[seat] - spent;
    if (left <= 0) return { next: flagFallen(state, seat, now) };

    const position = applyLegalMove(state, legal);
    const key = positionKey(position);
    // A position from before a capture or a pawn move can never recur, so the
    // ledger is thrown away rather than searched forever.
    const repetition: Record<string, number> =
      position.halfmoveClock === 0 ? {} : { ...state.repetition };
    repetition[key] = (repetition[key] ?? 0) + 1;

    const clock: [number, number] = [...state.clock];
    clock[seat] = left + CLOCK_INCREMENT_MS;

    return {
      next: {
        ...position,
        repetition,
        lastMove: { from: legal.from, to: legal.to },
        clock,
        turnStartedAt: now,
        over: conclude(position, repetition[key]),
      },
    };
  },

  /**
   * Must return null when nothing changed: a fresh object each poll would bump the version and livelock both
   * players.
   */
  tick: (state, now) => {
    if (state.over !== null) return null;
    if (remainingClock(state, state.turn, now) > 0) return null;
    return flagFallen(state, state.turn, now);
  },

  result: (state) => state.over,

  snapshot: (state, seat, now) => ({
    board: [...state.board],
    turn: state.turn,
    check: inCheck(state.board, seatColor(state.turn)),
    lastMove: state.lastMove,
    clock: [remainingClock(state, 0, now), remainingClock(state, 1, now)],
    // Only the seat to move, and only while there is a move to make. A
    // spectator's null seat gets the restrictive answer, per the contract.
    legalMoves: seat !== null && seat === state.turn && state.over === null ? legalMoves(state) : null,
    over: state.over,
    halfmoveClock: state.halfmoveClock,
    fullmoveNumber: state.fullmoveNumber,
  }),

  resign: (state, seat, now) => {
    if (state.over !== null) return state;
    return {
      ...state,
      turnStartedAt: now,
      over: { winner: otherSeat(seat), reason: REASON.resigned },
    };
  },
});

export function squareName(square: number): string {
  return `${"abcdefgh"[fileOf(square)]}${rankOf(square) + 1}`;
}

export function squareIndex(name: string): number {
  const file = "abcdefgh".indexOf(name[0] ?? "");
  const rank = Number(name[1]) - 1;
  if (file < 0 || !Number.isInteger(rank)) return -1;
  return squareAt(file, rank);
}
