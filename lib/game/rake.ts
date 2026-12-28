/**
 * The house's cut of a cash-table pot: bot-funded tables would otherwise create Gold without limit. Apart from the
 * engine so the pages that tell players about it read the same numbers.
 */
export const RAKE_PERCENT = 4;
export const RAKE_CAP_BB = 3;
export const RAKE_MIN_POT_BB = 10;

export function rakeFor(pot: number, bigBlind: number): number {
  if (pot < bigBlind * RAKE_MIN_POT_BB) return 0;
  return Math.min(Math.floor((pot * RAKE_PERCENT) / 100), bigBlind * RAKE_CAP_BB);
}
