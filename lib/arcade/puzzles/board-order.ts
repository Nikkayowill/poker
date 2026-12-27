import type { RandomInt } from "@/lib/game/deck";

export const CONNECTIONS_BOARD_COLUMNS = 4;

export function shuffleBoardOrder(words: readonly string[], randomInt: RandomInt): string[] {
  const next = [...words];
  for (let index = next.length - 1; index > 0; index -= 1) {
    const swapWith = randomInt(index + 1);
    [next[index], next[swapWith]] = [next[swapWith], next[index]];
  }
  return next;
}

export function alignSelectionInline(
  words: readonly string[],
  selection: readonly string[],
  randomInt: RandomInt,
): string[] {
  const live = new Set(words);
  const seated: string[] = [];
  selection.forEach((word) => {
    if (live.has(word) && !seated.includes(word)) seated.push(word);
  });

  const row = seated.slice(0, CONNECTIONS_BOARD_COLUMNS);
  if (row.length === 0) return shuffleBoardOrder(words, randomInt);

  const rest = words.filter((word) => !row.includes(word));
  return [...row, ...shuffleBoardOrder(rest, randomInt)];
}

export function selectionKey(selection: readonly string[]): string {
  return [...selection].sort().join("|");
}
