/**
 * What a character is called on screen, by their stored id.
 *
 * Kayo's personality board (2026-12-19) renamed four people. Their ids stay as they were, since `ivy` keys a
 * friendship row and the story document, and townsfolk ids key routines, sprites and portraits. Only what the
 * player reads changes here.
 */

const RENAMED: Readonly<Record<string, string>> = {
  ivy: "Beara",
  kiko: "Kito",
  maya: "Mateo",
  uma: "Umar",
};

/** "Beara" for `ivy`, "Gemma" for `gemma`: the board's name where it gave one, else the id in title case. */
export function displayName(id: string): string {
  return RENAMED[id] ?? id.charAt(0).toUpperCase() + id.slice(1);
}
