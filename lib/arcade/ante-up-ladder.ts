export type WagerLadder = Readonly<Record<number, number>>;

/**
 * The ladder stored on the wager wins over the live one. `floor` covers a result past the last rung,
 * so it must be no higher than the lowest rung.
 */
export function ladderMultiplier(
  stored: WagerLadder | undefined,
  live: WagerLadder,
  rung: number,
  floor: number,
): number {
  return (stored ?? live)[rung] ?? floor;
}
