import type { StackAcresUnitSnapshot } from "./units";

/**
 * Lays a server answer over the units without undoing newer guesses. Compares by reference:
 * `predictStackAcresAction` reuses the same object for a unit it left alone.
 */
export function touchedUnitIds(
  before: readonly StackAcresUnitSnapshot[],
  after: readonly StackAcresUnitSnapshot[],
): string[] {
  const beforeById = new Map(before.map((u) => [u.id, u]));
  const afterIds = new Set(after.map((u) => u.id));
  const touched: string[] = [];
  for (const u of after) {
    if (beforeById.get(u.id) !== u) touched.push(u.id);
  }
  // A guessed removal is a claim on that id too, so an older answer must not bring the unit back.
  for (const u of before) {
    if (!afterIds.has(u.id)) touched.push(u.id);
  }
  return touched;
}
