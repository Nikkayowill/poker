export const HEAD_TO_HEAD_GAMES: ReadonlySet<string> = new Set([
  "chess", "checkers", "othello", "trivia", "word-race", "cribbage", "liars-dice", "mancala", "sit-and-go", "heads-up",
]);

export function formatRecord(wins: number, losses: number, draws: number): string {
  return draws > 0 ? `${wins}-${losses}-${draws}` : `${wins}-${losses}`;
}
