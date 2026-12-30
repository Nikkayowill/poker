import { describe, expect, it } from "vitest";
import { FAR_FIELD_MAP_X } from "./far-field-ground";
import { herdKey, type HerdUnit } from "./herd";
import { herdRisk, herdShelter } from "./herd-risk";
import { penTrouble, penTroubleLine } from "./pen-trouble";

const sheep = (id: string, mapTx: number | null, mapTy: number | null): HerdUnit => ({ id, stock: "pig", mapTx, mapTy });

/** A ring of fence round `w` by `h` squares from (10, 10). */
function ring(w: number, h: number): Set<string> {
  const fences = new Set<string>();
  for (let x = 9; x <= 10 + w; x++) for (let y = 9; y <= 10 + h; y++) {
    if (x === 9 || y === 9 || x === 10 + w || y === 10 + h) fences.add(herdKey(x, y));
  }
  return fences;
}

describe("what is wrong with a pen", () => {
  const one = sheep("a", 10, 10);

  it("finds nothing wrong with a closed one, or with a dog by", () => {
    expect(penTrouble(one, ring(3, 3), [one], [])).toBeNull();
    expect(penTrouble(one, new Set(), [one], [{ tx: 12, ty: 11 }])).toBeNull();
  });

  it("tells a gap from a pen that is only too big", () => {
    const gap = ring(3, 3);
    gap.delete(herdKey(9, 11));
    expect(penTrouble(one, gap, [one], [])).toEqual({ kind: "open" });
    expect(penTrouble(one, ring(7, 6), [one], [])).toEqual({ kind: "big", squares: 42 });
    expect(penTroubleLine({ kind: "big", squares: 42 })).toBe("Its pen is 42 squares, too big to hold it. Fence it into 36 or fewer, or it may be gone 1 real night in 5.");
  });

  it("says a pen is crowded, and the room it asks for is enough", () => {
    const herd = [one, sheep("b", 11, 10)];
    expect(penTrouble(one, ring(3, 1), herd, [])).toEqual({ kind: "crowded", squares: 3 });
    expect(penTroubleLine({ kind: "crowded", squares: 3 })).toContain("1 real night in 10");
    expect(penTrouble(one, ring(2, 2), herd, [])).toBeNull();
  });

  it("warns of exactly the animals the night can take", () => {
    const herd = [one, sheep("b", 11, 10), sheep("c", 30, 30), sheep("d", null, null)];
    for (const fences of [new Set<string>(), ring(2, 1), ring(3, 3), ring(8, 8)]) {
      for (const unit of herd) expect(penTrouble(unit, fences, herd, []) !== null).toBe(herdRisk(herdShelter(unit, fences, herd)) > 0);
    }
    expect(penTrouble(sheep("far", FAR_FIELD_MAP_X + 2, 3), new Set(), [], [])).toBeNull();
  });
});
