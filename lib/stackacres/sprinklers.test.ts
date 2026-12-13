import { describe, expect, it } from "vitest";
import {
  SPRINKLER_DEFS,
  SPRINKLER_KINDS,
  isSprinklerKind,
  sprinkledUnitIds,
  sprinklerCoverage,
  sprinklerNeeds,
  sprinklerWateredSquares,
} from "./sprinklers";

describe("sprinkler coverage", () => {
  it("a wooden sprinkler waters all eight squares round it", () => {
    const squares = sprinklerCoverage({ tx: 5, ty: 5, kind: "wooden" });
    expect(squares).toHaveLength(8);
    expect(squares).toEqual(expect.arrayContaining([{ tx: 5, ty: 4 }, { tx: 6, ty: 5 }, { tx: 5, ty: 6 }, { tx: 4, ty: 5 }, { tx: 6, ty: 6 }, { tx: 4, ty: 4 }]));
  });

  it("a stone sprinkler waters the whole five by five round it", () => {
    const squares = sprinklerCoverage({ tx: 0, ty: 0, kind: "stone" });
    expect(squares).toHaveLength(24);
    expect(squares.some((s) => s.tx === 2 && s.ty === -2)).toBe(true);
    expect(squares.some((s) => s.tx === 3 || s.ty === 3)).toBe(false);
  });

  it("never waters the square it stands on", () => {
    for (const kind of SPRINKLER_KINDS) {
      expect(sprinklerCoverage({ tx: 3, ty: -2, kind }).some((s) => s.tx === 3 && s.ty === -2)).toBe(false);
    }
  });

  it("works on negative squares", () => {
    const squares = sprinklerWateredSquares([{ tx: -3, ty: -3, kind: "wooden" }]);
    expect(squares.has("-4,-3")).toBe(true);
    expect(squares.has("-3,-2")).toBe(true);
    expect(squares.has("-4,-4")).toBe(true);
  });

  it("waters a crop on a covered bed and leaves the rest dry", () => {
    const ids = sprinkledUnitIds(
      [{ tx: 10, ty: 10, kind: "wooden" }],
      [
        { unitId: "near", tx: 11, ty: 10 },
        { unitId: "diagonal", tx: 11, ty: 11 },
        { unitId: "two-away", tx: 12, ty: 10 },
        { unitId: "far", tx: 20, ty: 20 },
      ],
    );
    expect([...ids]).toEqual(["near", "diagonal"]);
  });

  it("two sprinklers together cover both patterns", () => {
    const ids = sprinkledUnitIds(
      [
        { tx: 0, ty: 0, kind: "wooden" },
        { tx: 10, ty: 0, kind: "stone" },
      ],
      [
        { unitId: "a", tx: 1, ty: 0 },
        { unitId: "b", tx: 11, ty: 1 },
      ],
    );
    expect(ids.size).toBe(2);
  });

  it("wooden sprinklers three squares apart leave no square dry", () => {
    const sprinklers = [];
    for (let x = -10; x <= 10; x++) {
      for (let y = -10; y <= 10; y++) if (((x % 3) + 3) % 3 === 1 && ((y % 3) + 3) % 3 === 1) sprinklers.push({ tx: x, ty: y, kind: "wooden" as const });
    }
    const watered = sprinklerWateredSquares(sprinklers);
    const standing = new Set(sprinklers.map((s) => `${s.tx},${s.ty}`));
    for (let x = -5; x <= 5; x++) {
      for (let y = -5; y <= 5; y++) {
        const key = `${x},${y}`;
        expect(standing.has(key) || watered.has(key)).toBe(true);
      }
    }
  });
});

describe("sprinkler kinds and prices", () => {
  it("knows its own kinds", () => {
    expect(isSprinklerKind("wooden")).toBe(true);
    expect(isSprinklerKind("stone")).toBe(true);
    expect(isSprinklerKind("golden")).toBe(false);
    expect(isSprinklerKind(null)).toBe(false);
  });

  it("charges materials only and a bigger pattern costs more", () => {
    expect(SPRINKLER_DEFS.wooden.stone).toBe(0);
    expect(SPRINKLER_DEFS.stone.stone).toBeGreaterThan(0);
    expect(SPRINKLER_DEFS.stone.pattern.length).toBeGreaterThan(SPRINKLER_DEFS.wooden.pattern.length);
  });

  it("says what a kind takes", () => {
    expect(sprinklerNeeds("wooden")).toBe("A Wooden Sprinkler takes 10 Wood.");
    expect(sprinklerNeeds("stone")).toBe("A Stone Sprinkler takes 5 Wood and 15 Stone.");
  });
});
