export function slotWord(guesses: string, cells: readonly number[]): string {
  return cells.map((cell) => guesses[cell]).join("");
}

export function slotFilled(guesses: string, cells: readonly number[]): boolean {
  return cells.every((cell) => /^[A-Z]$/.test(guesses[cell]));
}

export function clearedSlotGuesses(guesses: string, slots: readonly (readonly number[])[], slotIndex: number): string {
  const keep = new Set<number>();
  slots.forEach((cells, index) => {
    if (index !== slotIndex && slotFilled(guesses, cells)) cells.forEach((cell) => keep.add(cell));
  });
  const next = guesses.split("");
  for (const cell of slots[slotIndex] ?? []) {
    if (!keep.has(cell)) next[cell] = "_";
  }
  return next.join("");
}

export function placedSlotGuesses(
  guesses: string,
  slots: readonly (readonly number[])[],
  slotIndex: number,
  word: string,
): string {
  const elsewhere = slots.findIndex((cells, index) => index !== slotIndex && slotWord(guesses, cells) === word);
  const base = elsewhere === -1 ? guesses : clearedSlotGuesses(guesses, slots, elsewhere);
  const next = base.split("");
  (slots[slotIndex] ?? []).forEach((cell, i) => {
    next[cell] = word[i];
  });
  return next.join("");
}
