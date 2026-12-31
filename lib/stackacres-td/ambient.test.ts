import { describe, expect, it } from "vitest";
import { activeCritters, emberAt, mistAt, MOTH_REACH, mothAt, mothsOut, puddleOn, puddlesStanding, showerAt, wispAlpha } from "./ambient";

describe("who is out", () => {
  it("sends everything with wings to cover in the rain, and leaves the fish rising", () => {
    expect(activeCritters(12).has("butterflies")).toBe(true);
    const wet = activeCritters(12, true);
    expect(wet.has("butterflies")).toBe(false);
    expect(wet.has("birds")).toBe(false);
    expect(wet.has("fish")).toBe(true);
    expect(activeCritters(23, true).has("fireflies")).toBe(false);
  });
});

describe("who is out in winter", () => {
  it("has no butterflies, dragonflies or fireflies, and keeps the birds and the fish", () => {
    const day = activeCritters(12, false, 3);
    expect(day.has("butterflies")).toBe(false);
    expect(day.has("dragonfly")).toBe(false);
    expect(day.has("birds")).toBe(true);
    expect(day.has("fish")).toBe(true);
    expect(activeCritters(23, false, 3).has("fireflies")).toBe(false);
    expect(activeCritters(23, false, 1).has("fireflies")).toBe(true);
  });
});

describe("moths at a lamp", () => {
  it("stay near the bulb and keep moving", () => {
    const spots = Array.from({ length: 400 }, (_, i) => mothAt(3.1, i * 50));
    for (const { dx, dy } of spots) expect(Math.hypot(dx, dy)).toBeLessThanOrEqual(MOTH_REACH);
    expect(new Set(spots.map(({ dx, dy }) => `${Math.round(dx)},${Math.round(dy)}`)).size).toBeGreaterThan(20);
  });

  it("fly out of step with each other", () => {
    expect(mothAt(1, 5000)).not.toEqual(mothAt(3.6, 5000));
  });

  it("come once the lamp is lit, and not in the rain", () => {
    expect(mothsOut(1, false)).toBe(1);
    expect(mothsOut(0.4, false)).toBe(0);
    expect(mothsOut(0.8, false)).toBeCloseTo(0.5);
    expect(mothsOut(1, true)).toBe(0);
  });
});

describe("morning mist on the water", () => {
  it("lies thickest at sunrise and is gone by day, by night and in the rain", () => {
    expect(mistAt(6)).toBe(1);
    expect(mistAt(4.75)).toBeGreaterThan(0);
    expect(mistAt(4.75)).toBeLessThan(1);
    expect(mistAt(7.5)).toBeLessThan(mistAt(7));
    for (const hour of [0, 3, 8, 12, 18, 23]) expect(mistAt(hour)).toBe(0);
    expect(mistAt(6, true)).toBe(0);
  });

  it("has each wisp swell and thin away, so none is seen to arrive", () => {
    expect(wispAlpha(0, 10_000)).toBe(0);
    expect(wispAlpha(10_000, 10_000)).toBe(0);
    expect(wispAlpha(5_000, 10_000)).toBeCloseTo(1);
    expect(wispAlpha(2_000, 10_000)).toBeLessThan(wispAlpha(4_000, 10_000));
  });
});

describe("puddles in the rain", () => {
  it("lie on about one tile in fifteen, and always the same ones", () => {
    let wet = 0;
    for (let tx = 0; tx < 60; tx += 1) for (let ty = 0; ty < 60; ty += 1) if (puddleOn(tx, ty)) wet += 1;
    expect(wet).toBeGreaterThan(160);
    expect(wet).toBeLessThan(330);
    expect(puddleOn(7, 31)).toEqual(puddleOn(7, 31));
  });

  it("start near the top left of their own tile", () => {
    for (let tx = 0; tx < 80; tx += 1) {
      for (let ty = 0; ty < 80; ty += 1) {
        const puddle = puddleOn(tx, ty);
        if (!puddle) continue;
        expect(puddle.dx).toBeGreaterThanOrEqual(0);
        expect(puddle.dx).toBeLessThanOrEqual(2);
        expect(puddle.dy).toBeGreaterThanOrEqual(4);
        expect(puddle.dy).toBeLessThanOrEqual(8);
      }
    }
  });
});

describe("sparks off a fire", () => {
  it("climb from the flames, stay close and go out", () => {
    for (let ms = 0; ms < 6000; ms += 40) {
      const { dx, dy, alpha } = emberAt(2.3, ms);
      expect(dy).toBeLessThanOrEqual(0);
      expect(dy).toBeGreaterThanOrEqual(-18);
      expect(Math.abs(dx)).toBeLessThanOrEqual(4);
      expect(alpha).toBeGreaterThanOrEqual(0);
      expect(alpha).toBeLessThanOrEqual(1);
    }
  });

  it("leave one after another", () => {
    expect(emberAt(1, 3000).dy).not.toBeCloseTo(emberAt(2, 3000).dy, 1);
  });
});

describe("snow drifts", () => {
  it("lie on more tiles than puddles do, and on every tile a puddle would", () => {
    let puddles = 0;
    let drifts = 0;
    for (let tx = 0; tx < 60; tx += 1) {
      for (let ty = 0; ty < 60; ty += 1) {
        const puddle = puddleOn(tx, ty);
        const drift = puddleOn(tx, ty, true);
        if (puddle) {
          puddles += 1;
          expect(drift).toEqual(puddle);
        }
        if (drift) drifts += 1;
      }
    }
    expect(drifts).toBeGreaterThan(puddles * 2);
  });
});

describe("rime on a frosty morning", () => {
  it("lies on about a third of the tiles, always the same ones", () => {
    let rimed = 0;
    for (let tx = 0; tx < 60; tx += 1) for (let ty = 0; ty < 60; ty += 1) if (puddleOn(tx, ty, "rime")) rimed += 1;
    expect(rimed).toBeGreaterThan(1000);
    expect(rimed).toBeLessThan(1400);
    expect(puddleOn(11, 4, "rime")).toEqual(puddleOn(11, 4, "rime"));
  });
});

describe("puddles after the rain", () => {
  it("stand full while it rains", () => {
    expect(puddlesStanding(true, false, 14, 6)).toBe(1);
  });

  it("are left by a wet day and dry through the next morning", () => {
    expect(puddlesStanding(false, true, 6, 6)).toBe(1);
    expect(puddlesStanding(false, true, 7, 6)).toBeCloseTo(0.6);
    expect(puddlesStanding(false, true, 8.5, 6)).toBe(0);
    expect(puddlesStanding(false, true, 15, 6)).toBe(0);
    expect(puddlesStanding(false, true, 3, 6)).toBe(0);
  });

  it("are not there after a dry day", () => {
    expect(puddlesStanding(false, false, 6.2, 6)).toBe(0);
  });
});

describe("rain coming in waves", () => {
  it("eases and returns without ever stopping", () => {
    const levels = Array.from({ length: 600 }, (_, i) => showerAt(i * 250));
    for (const level of levels) {
      expect(level).toBeGreaterThanOrEqual(0.55);
      expect(level).toBeLessThanOrEqual(1);
    }
    expect(Math.max(...levels) - Math.min(...levels)).toBeGreaterThan(0.3);
  });

  it("changes slowly, not by the frame", () => {
    expect(Math.abs(showerAt(10_000) - showerAt(10_033))).toBeLessThan(0.01);
  });
});
