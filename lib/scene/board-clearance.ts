import { BOARD_CARD_FLOP_OVERLAP_FRACTION, BOARD_CARD_REVEAL_GAP_FRACTION } from "./table-anchors";

/**
 * The board and pot are fixed felt positions, but the pixels between them change with every camera fit, so the
 * card width is limited here.
 */
const MIN_ZONE_GAP_PX = 18;

/** Mirrors the gap rules for `.community-cards` in app/styles/42-racetrack-table.css. */
function rowWidthAt(cardPx: number, revealGapFraction: number, flopOverlapFraction: number): number {
  const flopOverlap = cardPx * flopOverlapFraction * 2;
  const revealGaps = cardPx * revealGapFraction * 2;
  return cardPx * 5 - flopOverlap + revealGaps;
}

export interface ClampBoardCardWidthOptions {
  min: number;
  max: number;
  revealGapFraction?: number;
  flopOverlapFraction?: number;
}

export function clampBoardCardWidth(
  rawWidthPx: number,
  board: { x: number; y: number },
  pot: { x: number; y: number },
  options: ClampBoardCardWidthOptions,
): number {
  const {
    min, max,
    revealGapFraction = BOARD_CARD_REVEAL_GAP_FRACTION,
    flopOverlapFraction = BOARD_CARD_FLOP_OVERLAP_FRACTION,
  } = options;
  const gapPx = Math.hypot(pot.x - board.x, pot.y - board.y);
  let width = Math.min(max, Math.max(min, rawWidthPx));
  while (
    width > min
    && rowWidthAt(width, revealGapFraction, flopOverlapFraction) + MIN_ZONE_GAP_PX > gapPx
  ) {
    width -= 1;
  }
  return width;
}
