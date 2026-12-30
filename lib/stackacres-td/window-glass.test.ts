import { describe, expect, it } from "vitest";
import { findPanes, groundCovered, isDarkGlass, isGlass, lampHidden, joinPanes, paneShowing, paneStrips } from "./window-glass";

const GLASS = [143, 163, 199] as const;
const ROOF = [172, 74, 58] as const;

function picture(width: number, height: number, patches: { x: number; y: number; w: number; h: number; colour: readonly number[] }[]) {
  const data = new Uint8ClampedArray(width * height * 4);
  for (const { x, y, w, h, colour } of patches) {
    for (let py = y; py < y + h; py += 1) {
      for (let px = x; px < x + w; px += 1) data.set([...colour, 255], (py * width + px) * 4);
    }
  }
  return data;
}

describe("finding a building's windows", () => {
  it("knows the packs' glass from a roof, a wall and a clear pixel", () => {
    expect(isGlass(...GLASS, 255)).toBe(true);
    expect(isGlass(...ROOF, 255)).toBe(false);
    expect(isGlass(201, 138, 85, 255)).toBe(false);
    expect(isGlass(...GLASS, 0)).toBe(false);
  });

  it("finds a window low on the wall, and nothing else", () => {
    const data = picture(80, 80, [
      { x: 0, y: 0, w: 80, h: 80, colour: ROOF },
      { x: 20, y: 50, w: 12, h: 10, colour: GLASS },
      // Too high to be a window, too big to be one, and too small to be one.
      { x: 20, y: 5, w: 12, h: 10, colour: GLASS },
      { x: 0, y: 62, w: 70, h: 18, colour: GLASS },
      { x: 60, y: 40, w: 2, h: 2, colour: GLASS },
    ]);
    const { panes, mask } = findPanes(data, 80, 80);
    expect(panes).toEqual([{ x: 20, y: 50, w: 12, h: 10 }]);
    expect(mask[50 * 80 + 20]).toBe(1);
    expect(mask[5 * 80 + 20]).toBe(0);
  });

  it("treats panes a mullion apart as one window", () => {
    const joined = joinPanes([
      { x: 0, y: 0, w: 6, h: 8 },
      { x: 8, y: 0, w: 6, h: 8 },
      { x: 30, y: 0, w: 6, h: 8 },
    ]);
    expect(joined).toEqual([
      { x: 0, y: 0, w: 14, h: 8 },
      { x: 30, y: 0, w: 6, h: 8 },
    ]);
  });
});

describe("what is too thin to be a window", () => {
  it("passes over a glint two pixels wide on blue iron, and keeps the pane beside it", () => {
    const data = picture(40, 40, [
      { x: 4, y: 20, w: 2, h: 9, colour: GLASS },
      { x: 20, y: 20, w: 6, h: 8, colour: GLASS },
    ]);
    expect(findPanes(data, 40, 40).panes).toEqual([{ x: 20, y: 20, w: 6, h: 8 }]);
  });
});

describe("a house whose glass is the colour of its walls", () => {
  const SLATE = [58, 58, 80] as const;
  const FRAME = [120, 80, 60] as const;

  it("is not lit by colour alone", () => {
    const data = picture(40, 40, [{ x: 10, y: 20, w: 12, h: 8, colour: SLATE }]);
    expect(findPanes(data, 40, 40).panes).toEqual([]);
  });

  it("is lit where a window was marked, glass only and not the frame across it", () => {
    const data = picture(40, 40, [
      { x: 10, y: 20, w: 12, h: 8, colour: SLATE },
      { x: 10, y: 23, w: 12, h: 1, colour: FRAME },
    ]);
    const { panes, mask } = findPanes(data, 40, 40, [{ x: 10, y: 20, w: 12, h: 8, slate: true }]);
    expect(panes).toEqual([{ x: 10, y: 20, w: 12, h: 8 }]);
    expect(mask[20 * 40 + 12]).toBe(1);
    expect(mask[23 * 40 + 12]).toBe(0);
    expect(isDarkGlass(...FRAME, 255)).toBe(false);
  });

  it("ignores a mark with no glass under it", () => {
    const data = picture(40, 40, [{ x: 10, y: 20, w: 12, h: 8, colour: FRAME }]);
    expect(findPanes(data, 40, 40, [{ x: 10, y: 20, w: 12, h: 8, slate: true }]).panes).toEqual([]);
  });

  it("lights a marked window too small to pass for one, and leaves the slate stone round it", () => {
    const data = picture(40, 40, [
      { x: 8, y: 18, w: 10, h: 10, colour: SLATE },
      { x: 11, y: 21, w: 2, h: 2, colour: GLASS },
      { x: 14, y: 21, w: 2, h: 2, colour: GLASS },
    ]);
    expect(findPanes(data, 40, 40).panes).toEqual([]);
    const { panes, mask } = findPanes(data, 40, 40, [{ x: 10, y: 20, w: 7, h: 4 }]);
    expect(panes).toEqual([{ x: 10, y: 20, w: 7, h: 4 }]);
    expect(mask[21 * 40 + 11]).toBe(1);
    expect(mask[20 * 40 + 10]).toBe(0);
  });
});

describe("somebody walking past a lit window", () => {
  const pane = { x: 100, y: 200, w: 16, h: 12 };

  it("covers only the part of a wide window they stand in front of", () => {
    const strips = paneStrips({ x: 100, y: 200, w: 50, h: 12 });
    expect(strips.reduce((sum, strip) => sum + strip.w, 0)).toBe(50);
    expect(strips[0].x).toBe(100);
    const covered = strips.filter((strip) => paneShowing(strip, 220, [{ x: 104, y: 236 }]) < strip.h);
    expect(covered.length).toBeGreaterThan(0);
    expect(covered.length).toBeLessThan(strips.length);
  });

  it("covers it from their head down when they stand in front", () => {
    expect(paneShowing(pane, 220, [{ x: 108, y: 236 }])).toBe(6);
    expect(paneShowing(pane, 220, [{ x: 108, y: 221 }])).toBe(0);
  });

  it("leaves it alone when they are behind the house, off to one side or too far down", () => {
    expect(paneShowing(pane, 220, [{ x: 108, y: 210 }, { x: 160, y: 230 }, { x: 108, y: 300 }])).toBe(12);
  });

  it("goes dark behind a barn the player built in front of the house, and stays lit beside it", () => {
    const barn = { x: 110, y: 300, halfWidth: 30, height: 110 };
    expect(paneShowing(pane, 220, [barn])).toBe(0);
    expect(paneShowing(pane, 220, [{ ...barn, x: 200 }])).toBe(12);
    expect(paneShowing(pane, 220, [{ ...barn, y: 215 }])).toBe(12);
  });

  it("throws no light onto the roof of a piece standing on the spot, though it does round a person", () => {
    expect(groundCovered({ x: 110, y: 226 }, [{ x: 110, y: 300, halfWidth: 30, height: 80 }])).toBe(true);
    expect(groundCovered({ x: 110, y: 226 }, [{ x: 110, y: 300, halfWidth: 30, height: 40 }])).toBe(false);
    expect(groundCovered({ x: 110, y: 226 }, [{ x: 110, y: 236 }])).toBe(false);
  });

  it("hides a lamp behind a silo, and not one in front of it or beside it", () => {
    const silo = { x: 110, y: 300, halfWidth: 30, height: 110 };
    expect(lampHidden({ x: 110, y: 212 }, 260, [silo])).toBe(true);
    expect(lampHidden({ x: 110, y: 272 }, 320, [silo])).toBe(false);
    expect(lampHidden({ x: 160, y: 212 }, 260, [silo])).toBe(false);
    expect(lampHidden({ x: 110, y: 212 }, 260, [{ x: 110, y: 280 }])).toBe(false);
  });
});
