/**
 * Every game played against a named opponent, which is what gets a win/loss
 * record between two players (lib/server/head-to-head-store.ts). Poker is
 * absent: a pot at a six-handed table is not a result between two players.
 */
export const HEAD_TO_HEAD_GAMES: ReadonlySet<string> = new Set([
  "chess", "checkers", "othello", "trivia", "word-race", "cribbage", "liars-dice", "mancala", "sit-and-go", "heads-up",
]);

/** "4-2", or "4-2-1" once a draw has happened. */
export function formatRecord(wins: number, losses: number, draws: number): string {
  return draws > 0 ? `${wins}-${losses}-${draws}` : `${wins}-${losses}`;
}
