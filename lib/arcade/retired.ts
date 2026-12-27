/**
 * How to stop offering a game without deleting it; kept on purpose while the list is empty. Hiding a
 * catalog row leaves its routes open, so call this where a stake is taken. Do not block moves on a
 * round already open: that player has paid. Ids are the stored `game` keys, not catalog ids.
 */
export const RETIRED_ARCADE_GAMES: readonly string[] = [];

export const RETIRED_GAME_MESSAGE =
  "This game has been retired. Try a duel or a daily puzzle instead.";

export function isRetiredArcadeGame(game: string): boolean {
  return RETIRED_ARCADE_GAMES.includes(game);
}
