import { describe, expect, it } from "vitest";
import { hexToHsl, hslToHex } from "./hsl";

describe("hsl", () => {
  it("knows the primaries and greys", () => {
    expect(hslToHex({ h: 0, s: 100, l: 50 })).toBe("#ff0000");
    expect(hslToHex({ h: 120, s: 100, l: 50 })).toBe("#00ff00");
    expect(hslToHex({ h: 240, s: 100, l: 50 })).toBe("#0000ff");
    expect(hslToHex({ h: 0, s: 0, l: 100 })).toBe("#ffffff");
    expect(hslToHex({ h: 200, s: 40, l: 0 })).toBe("#000000");
    expect(hexToHsl("#808080")).toEqual({ h: 0, s: 0, l: 50 });
  });

  it("comes back to within a shade of where it started", () => {
    for (const hex of ["#d94fa0", "#3fa07a", "#c98a5e", "#fff200", "#101010"]) {
      const back = hslToHex(hexToHsl(hex));
      const a = parseInt(hex.slice(1), 16);
      const b = parseInt(back.slice(1), 16);
      for (const shift of [16, 8, 0]) expect(Math.abs(((a >> shift) & 255) - ((b >> shift) & 255))).toBeLessThanOrEqual(3);
    }
  });
});
