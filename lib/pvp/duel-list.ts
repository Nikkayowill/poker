/** The duels, for client pickers. Not read from registry.ts: that imports the server-only question and word banks. */
export const CHALLENGEABLE_DUELS: readonly { id: string; label: string }[] = [
  { id: "chess", label: "Chess" },
  { id: "checkers", label: "Checkers" },
  { id: "othello", label: "Othello" },
  { id: "liars-dice", label: "Liar's Dice" },
  { id: "mancala", label: "Mancala" },
  { id: "trivia", label: "Trivia Showdown" },
  { id: "word-race", label: "Word Race" },
];
