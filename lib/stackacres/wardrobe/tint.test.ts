import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import type { BakeData } from "./bake";
import { hexToRgb, isHexColour, rgbToHex, tintRamp } from "./tint";

const bake = JSON.parse(readFileSync(join(__dirname, "..", "..", "..", "public", "stackacres-td", "wardrobe", "bake.json"), "utf8")) as BakeData;

const luma = ([r, g, b]: readonly [number, number, number]) => 0.2126 * r + 0.7152 * g + 0.0722 * b;

describe("isHexColour", () => {
  it("takes only lower-case #rrggbb", () => {
    expect(isHexColour("#0a1b2c")).toBe(true);
    for (const bad of ["#0A1B2C", "#abc", "0a1b2c", "#0a1b2c0", "cloth:red", "", null, 12]) expect(isHexColour(bad)).toBe(false);
  });
  it("round-trips with rgb", () => {
    expect(rgbToHex(hexToRgb("#0a1b2c"))).toBe("#0a1b2c");
    expect(rgbToHex([255, 0, 7])).toBe("#ff0007");
  });
});

describe("tintRamp", () => {
  const picks = ["#d94fa0", "#3fa07a", "#c98a5e", "#ffffff", "#000000", "#808080", "#ff0000", "#0000ff", "#fff200", "#101010"];
  for (const [material, profile] of Object.entries(bake.tints)) {
    it(`${material}: the pick is the swatch tone and the tones are in range, in order of lightness`, () => {
      for (const hex of picks) {
        const ramp = tintRamp(profile, hex);
        expect(ramp).toHaveLength(profile.light.length);
        expect(rgbToHex(ramp[profile.anchor])).toBe(hex);
        for (const tone of ramp) for (const c of tone) expect(c >= 0 && c <= 255 && Number.isInteger(c)).toBe(true);
        // Shadows get darker toward tone 0. Pure blue is left out: its Rec. 709 luma is so low that a
        // greyer, perceptually darker blue can still measure brighter.
        if (hex !== "#0000ff") {
          for (let i = 1; i < profile.anchor; i++) expect(luma(ramp[i - 1])).toBeLessThanOrEqual(luma(ramp[i]) + 1);
        }
      }
    });
  }

  it("is deterministic", () => {
    expect(tintRamp(bake.tints.cloth, "#d94fa0")).toEqual(tintRamp(bake.tints.cloth, "#d94fa0"));
  });

  it("stays close to LPC's own ramps when handed one of their swatches", () => {
    // The model is fitted to the palette, so a swatch of LPC's own red should land near LPC's red.
    const real = bake.ramps.cloth.red;
    const made = tintRamp(bake.tints.cloth, rgbToHex(real[bake.tints.cloth.anchor] as [number, number, number]));
    const worst = Math.max(...real.map((c, i) => Math.max(...c.map((v, k) => Math.abs(v - made[i][k])))));
    expect(worst).toBeLessThan(60);
  });
});
