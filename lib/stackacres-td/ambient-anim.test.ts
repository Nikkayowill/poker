import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { type AmbientAnim, frameAt, inHours, spotPhase, travelAt } from "@/components/arcade/stackacres-td/ambient-anim";

const AREAS = ["homestead", "city", "empire", "thicket", "barn", "workshop", "farmhouse", "grocery", "lounge"];

interface AnimSheet {
  frames: Record<string, { frame: { w: number; h: number } }>;
  anims: AmbientAnim[];
}

describe("the looping animations", () => {
  it("steps through every frame in turn and wraps", () => {
    const spec = { frames: ["a", "b", "c"], ms: 100 };
    expect([0, 99, 100, 250, 300].map((t) => frameAt(spec, t, 0))).toEqual([0, 0, 1, 2, 0]);
  });

  it("drives a van along its street then leaves it empty until the next run", () => {
    const run = { x: 300, y: 0, ms: 1000, rest: 500 };
    expect([0, 500, 999].map((t) => travelAt(run, t, 0))).toEqual([0, 0.5, 0.999]);
    expect(travelAt(run, 1000, 0)).toBeNull();
    expect(travelAt(run, 1499, 0)).toBeNull();
    expect(travelAt(run, 1500, 0)).toBe(0);
    expect(travelAt(run, 0, 0.5)).toBe(0.75);
    expect(travelAt(run, 0, 0.9)).toBeNull();
  });

  it("starts two copies at different points", () => {
    expect(spotPhase(100, 200)).not.toBe(spotPhase(140, 200));
    expect(spotPhase(100, 200)).toBeGreaterThanOrEqual(0);
    expect(spotPhase(100, 200)).toBeLessThan(1);
  });

  it("reads an evening-to-morning span across midnight", () => {
    expect(inHours(20, [18, 7])).toBe(true);
    expect(inHours(3, [18, 7])).toBe(true);
    expect(inHours(12, [18, 7])).toBe(false);
    expect(inHours(9, [8, 17])).toBe(true);
  });

  it.each(AREAS)("%s: every loop's frames are in its sheet and it sits on the map", (area) => {
    const sheet = JSON.parse(readFileSync(`public/stackacres-td/areas/${area}/anims.json`, "utf8")) as AnimSheet;
    const map = JSON.parse(readFileSync(`public/stackacres-td/areas/${area}/area.json`, "utf8")) as { width: number; height: number; tile: number };
    for (const loop of sheet.anims) {
      expect(loop.frames.length).toBeGreaterThan(1);
      expect(loop.ms).toBeGreaterThan(0);
      for (const frame of loop.frames) expect(sheet.frames[frame]).toBeDefined();
      expect(loop.x).toBeGreaterThanOrEqual(0);
      expect(loop.y).toBeGreaterThanOrEqual(0);
      expect(loop.x).toBeLessThanOrEqual(map.width * map.tile);
      expect(loop.y).toBeLessThanOrEqual(map.height * map.tile);
    }
  });
});
