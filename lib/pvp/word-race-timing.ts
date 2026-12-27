/** Separate from word-race.ts, whose import would ship the word bank to the browser. */

export const WORD_RACE_ROUND_MS = 30_000;

/** How long the answer stays on screen between rounds. Also the only window in which the solution may leave the server. */
export const WORD_RACE_REVEAL_MS = 2_500;
