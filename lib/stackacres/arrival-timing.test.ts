import { describe, expect, it } from "vitest";
import { ARRIVAL_FPS, ARRIVAL_SECONDS, LANDINGS, arrivalCamera, arrivalLine, walkCell } from "./arrival-timing";

describe("Homecoming contact sheet", () => {
  it("matches the 16 measured impacts in the 59-second mix", () => {
    expect(ARRIVAL_SECONDS * ARRIVAL_FPS).toBe(1418);
    expect(Object.values(LANDINGS).flat().sort((a, b) => a - b)).toEqual([
      276, 291, 306, 321, 522, 534, 540, 546, 552, 558, 564, 570, 576, 582, 594, 606,
    ]);
  });

  it("alternates planted boots and stops before the next beat", () => {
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

  it("moves the road camera without a cut and never past the painting", () => {
    let last = arrivalCamera(0);
    for (let f = 0; f < ARRIVAL_SECONDS * ARRIVAL_FPS; f++) {
      const now = arrivalCamera(f / ARRIVAL_FPS);
      expect(now.x - 320 / now.zoom).toBeGreaterThanOrEqual(-0.001);
      expect(now.x + 320 / now.zoom).toBeLessThanOrEqual(640.001);
      expect(now.y - 180 / now.zoom).toBeGreaterThanOrEqual(-0.001);
      expect(now.y + 180 / now.zoom).toBeLessThanOrEqual(360.001);
      expect(Math.abs(now.x - last.x)).toBeLessThan(6);
      expect(Math.abs(Math.log(now.zoom / last.zoom))).toBeLessThan(0.05);
      last = now;
    }
  });

  it("gives Ray his lines in order, each up long enough to type out and read", () => {
    const said: string[] = [];
    for (let f = 0; f < ARRIVAL_SECONDS * ARRIVAL_FPS; f++) {
      const line = arrivalLine(f);
      if (line && line !== said.at(-1)) said.push(line);
    }
    expect(said).toHaveLength(6);
    expect(said[0]).toBe("There you are. Glad to see you!");
    expect(said[5]).toBe("Welcome home, bud.");
    for (const line of said) {
      let frames = 0;
      for (let f = 0; f < ARRIVAL_SECONDS * ARRIVAL_FPS; f++) if (arrivalLine(f) === line) frames++;
      // No quicker than 18 letters a second.
      expect(frames / ARRIVAL_FPS, line).toBeGreaterThan(line.length / 18);
    }
  });
});
