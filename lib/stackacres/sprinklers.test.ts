import { describe, expect, it } from "vitest";
import {
  SPRINKLER_KINDS,
  sprinkledUnitIds,
  sprinklerCoverage,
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
});

