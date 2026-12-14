import { describe, expect, it } from "vitest";
import { boardWidth, canLetter, paintSignpost, SIGN_PALETTE } from "./signpost-art";

describe("signpost art", () => {
  const sign = paintSignpost([{ text: "DEEP WOODS", points: "right" }]);

  it("is a clean grid with every cell in the palette", () => {
    expect(sign.rows).toHaveLength(sign.height);
    for (const row of sign.rows) {
      expect(row).toHaveLength(sign.width);
      for (const cell of row) expect(cell === "." || SIGN_PALETTE[cell] !== undefined).toBe(true);
    }
  });

  it("stands the post on its anchor, inside the picture", () => {
    expect(sign.anchorX).toBeGreaterThan(0);
    expect(sign.anchorX).toBeLessThan(sign.width);
    expect(sign.anchorY).toBe(sign.height - 1);
    // The row the post ends on has post in it, and the row under it is only margin.
    expect(sign.rows[sign.anchorY - 1]).toMatch(/[pq]/);
  });

  it("puts lettering on the plank", () => {
    expect(sign.rows.join("")).toContain("t");
  });

  it("makes a longer name a longer plank", () => {
    expect(boardWidth("SUPPLY TRUCK")).toBeGreaterThan(boardWidth("INN"));
    expect(paintSignpost([{ text: "SUPPLY TRUCK", points: "right" }]).width).toBeGreaterThan(paintSignpost([{ text: "INN", points: "right" }]).width);
  });

  it("flips the post to the other side for a plank pointing left", () => {
    const left = paintSignpost([{ text: "DEEP WOODS", points: "left" }]);
    expect(left.width).toBe(sign.width);
    expect(left.anchorX).toBeGreaterThan(sign.width / 2);
    expect(sign.anchorX).toBeLessThan(sign.width / 2);
  });

  it("stacks planks taller", () => {
    const two = paintSignpost([
      { text: "BARN", points: "right" },
      { text: "WOODS", points: "left" },
    ]);
    expect(two.height).toBeGreaterThan(sign.height);
  });

  it("refuses letters it has no face for, and an empty post", () => {
    expect(canLetter("INN & LOUNGE")).toBe(true);
    expect(canLetter("cafe")).toBe(false);
    expect(() => paintSignpost([{ text: "9", points: "left" }])).toThrow();
    expect(() => paintSignpost([])).toThrow();
  });
});
