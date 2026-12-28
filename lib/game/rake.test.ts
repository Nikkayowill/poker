import { describe, expect, it } from "vitest";
import { rakeFor } from "./rake";

describe("rakeFor", () => {
  it("takes nothing from a pot under ten big blinds", () => {
    expect(rakeFor(99, 10)).toBe(0);
  });

  it("takes 4% rounded down, up to three big blinds", () => {
    expect(rakeFor(100, 10)).toBe(4);
    expect(rakeFor(349, 10)).toBe(13);
    expect(rakeFor(5_000, 10)).toBe(30);
  });
});
