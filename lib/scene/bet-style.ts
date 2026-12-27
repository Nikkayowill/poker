export type BetAnimationStyle = "stacked_toss" | "neat_slide" | "splash_chunk";

export const BET_STYLES: readonly BetAnimationStyle[] = [
  "stacked_toss",
  "neat_slide",
  "splash_chunk",
];

export const DEFAULT_BET_STYLE: BetAnimationStyle = "stacked_toss";

export const BET_STYLE_STORAGE_KEY = "stackchips:bet-style";

export function normalizeBetStyle(value: unknown): BetAnimationStyle {
  return BET_STYLES.includes(value as BetAnimationStyle)
    ? (value as BetAnimationStyle)
    : DEFAULT_BET_STYLE;
}

/** The next style in the cycle, for a single menu entry that toggles through. */
export function nextBetStyle(style: BetAnimationStyle): BetAnimationStyle {
  const index = BET_STYLES.indexOf(style);
  return BET_STYLES[(index + 1) % BET_STYLES.length];
}

export function betStyleLabel(style: BetAnimationStyle): string {
  switch (style) {
    case "neat_slide": return "Chip style: Neat slide";
    case "splash_chunk": return "Chip style: Splash";
    default: return "Chip style: Stacked toss";
  }
}

export interface BetStyleMotion {
  arcScale: number;
  staggerScale: number;
  varianceScale: number;
  scatterRadii: number;
}

export function betStyleMotion(style: BetAnimationStyle): BetStyleMotion {
  switch (style) {
    case "neat_slide":
      return { arcScale: 0.35, staggerScale: 0, varianceScale: 0.15, scatterRadii: 0 };
    case "splash_chunk":
      return { arcScale: 1.6, staggerScale: 1.5, varianceScale: 2, scatterRadii: 3.2 };
    default:
      return { arcScale: 1, staggerScale: 1, varianceScale: 1, scatterRadii: 0 };
  }
}
