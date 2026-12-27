import { describe, expect, it } from "vitest";
import { SETTLE_REACH, settleSquares } from "./herd-settle";

const TILE = 16;
const feet = (tx: number, ty: number) => ({ x: (tx + 0.5) * TILE, y: (ty + 1) * TILE - 2 });

describe("settleSquares", () => {
  it("settles an animal on the square it is standing on", () => {
    expect(settleSquares([{ id: "a", ...feet(5, 6) }], TILE, () => true)).toEqual([{ unitId: "a", tx: 5, ty: 6 }]);
  });

  it("never gives two animals one square, however tightly they bunch", () => {
    const herd = Array.from({ length: 12 }, (_, i) => ({ id: `a${i}`, x: 100 + (i % 3), y: 100 + (i % 2) }));
    const moves = settleSquares(herd, TILE, () => true);
    expect(moves).toHaveLength(12);
    expect(new Set(moves.map((m) => `${m.tx},${m.ty}`)).size).toBe(12);
  });

  it("takes the next free square when its own is a bed", () => {
    const [move] = settleSquares([{ id: "a", ...feet(5, 6) }], TILE, (tx, ty) => !(tx === 5 && ty === 6));
    expect(Math.abs(move.tx - 5) + Math.abs(move.ty - 6)).toBe(1);
  });

  it("does not settle anybody through a fence, or further than it would walk", () => {
    // A fence down x = 6: everything past it is free, but out of reach.
    expect(settleSquares([{ id: "a", ...feet(5, 6) }], TILE, (tx) => tx > 6, (_, tx) => tx < 6)).toEqual([]);
    expect(settleSquares([{ id: "a", ...feet(5, 6) }], TILE, (tx) => tx > 5 + SETTLE_REACH)).toEqual([]);
  });
});
