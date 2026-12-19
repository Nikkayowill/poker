import { describe, expect, it, vi } from "vitest";
import { sortAt } from "@/components/arcade/stackacres-td/depth";

interface Row {
  depth: number;
  setDepth(value: number): Row;
}

describe("sortAt", () => {
  it("writes a depth only when it changed, since each write queues a sort of the whole scene", () => {
    const setDepth = vi.fn((value: number) => {
      object.depth = value;
      return object;
    });
    const object: Row = { depth: 5, setDepth };
    sortAt(object, 5);
    expect(setDepth).not.toHaveBeenCalled();
    sortAt(object, 6);
    sortAt(object, 6);
    expect(setDepth).toHaveBeenCalledTimes(1);
    expect(object.depth).toBe(6);
  });
});
