import { describe, expect, it } from "vitest";
import { LAND_OBSTACLES } from "@/lib/stackacres/land-clearing";
import { tileKey } from "./movement";
import { dealLandObstacles, type LandField } from "./land-obstacles";

function field(overrides: Partial<LandField> = {}): LandField {
  return { width: 28, height: 22, tile: 16, blocked: new Set<string>(), keepClear: [], from: { tx: 1, ty: 1 }, ...overrides };
}

describe("dealLandObstacles", () => {
  it("gives the same field the same layout twice", () => {
    expect(dealLandObstacles(LAND_OBSTACLES.wallow, field(), 7)).toEqual(
      dealLandObstacles(LAND_OBSTACLES.wallow, field(), 7),
    );
  });

  it("never seats two on the same tile", () => {
    const placed = dealLandObstacles(LAND_OBSTACLES.oxfields, field({ width: 36, height: 26 }), 3);
    expect(new Set(placed.map((p) => tileKey(p.tx, p.ty))).size).toBe(placed.length);
  });

  it("keeps a doorway open", () => {
    const keepClear = [{ x: 0, y: 160, width: 48, height: 48 }];
    for (const p of dealLandObstacles(LAND_OBSTACLES.wallow, field({ keepClear }), 5)) {
      const inside = p.x > 0 && p.x < 48 && p.y > 160 && p.y < 208;
      expect(inside).toBe(false);
    }
  });

  it("would rather leave one out than wall the field off behind it", () => {
    const blocked = new Set<string>();
    for (let ty = 0; ty < 22; ty += 1) if (ty !== 5) blocked.add(tileKey(10, ty));
    const placed = dealLandObstacles(LAND_OBSTACLES.wallow, field({ blocked, from: { tx: 1, ty: 5 } }), 9);
    expect(placed.some((p) => p.tx === 10 && p.ty === 5)).toBe(false);
    expect(placed.some((p) => p.tx > 10)).toBe(true);
  });
});

/**
 * The real-map reachability tests that used to live here, "the Fold and the
 * Pasture as they are actually drawn", checking every dealt obstacle against
 * the committed area.json instead of a synthetic field -- went 2026-09-28
 * with those two maps (lib/stackacres/story/travelers.ts's own header).
 * `dealLandObstacles` itself is still exercised above, against synthetic
 * fields shaped like theirs; there is currently no equivalent test running
 * the deal against a real, committed map (the Homestead's own Crop Fields
 * use the same function but a different topology, a broad field around the
 * yard rather than a single-entrance field, so the reachability walk above cannot
 * just be pointed at it). Worth building if `dealLandObstacles` gets real
 * ground to run on again.
 */
