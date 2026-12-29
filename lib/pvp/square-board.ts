/** Cell arithmetic for the 8x8 boards, numbered row by row from the top left. */

export const BOARD_SIDE = 8;

export function rowOf(square: number): number {
  return Math.floor(square / BOARD_SIDE);
}

export function colOf(square: number): number {
  return square % BOARD_SIDE;
}

export function squareAt(row: number, col: number): number {
  return row * BOARD_SIDE + col;
}

export function onBoard(row: number, col: number): boolean {
  return row >= 0 && row < BOARD_SIDE && col >= 0 && col < BOARD_SIDE;
}
