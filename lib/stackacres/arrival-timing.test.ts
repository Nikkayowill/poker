import { describe, expect, it } from "vitest";
import { ARRIVAL_FPS, ARRIVAL_SECONDS, LANDINGS, walkCell } from "./arrival-timing";

describe("Homecoming contact sheet", () => {
  it("matches the 16 measured impacts in the 45-second mix", () => {
    expect(ARRIVAL_SECONDS * ARRIVAL_FPS).toBe(1080);
    expect(Object.values(LANDINGS).flat().sort((a, b) => a - b)).toEqual([
      276, 291, 306, 321, 522, 534, 540, 546, 552, 558, 564, 570, 576, 582, 594, 606,
    ]);
  });

  it("alternates planted boots and stops before cutting away", () => {
    for (const [contacts, firstCell, cut] of [
      [LANDINGS.stairs, 152, 14.5],
      [LANDINGS.farmer, 170, 26],
      [LANDINGS.ray, 28, 26],
    ] as const) {
      const actual: number[] = [];
      for (let f = 0; f < ARRIVAL_SECONDS * ARRIVAL_FPS; f++) {
        const cell = walkCell(f, contacts, firstCell);
        if (cell === null) continue;
        expect(f).toBeLessThan(cut * ARRIVAL_FPS);
        if (walkCell(f - 1, contacts, firstCell) === cell) continue;
        if (cell === firstCell + 1 || cell === firstCell + 4) actual.push(f);
      }
      expect(actual).toEqual(contacts);
    }
  });
});
