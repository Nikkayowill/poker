import { describe, expect, it } from "vitest";
import { LAND_OBSTACLES } from "./land-clearing";
import { farFieldObstaclePlacements } from "./far-field-obstacles";
import { FAR_FIELD_WILD_ROWS } from "./far-field-ground";
import { EMPIRE_BUILDINGS, mapForArea, placementProblem } from "./empire-buildings";

describe("Far Field clearing deal", () => {
  it("deals the complete seeded mix onto wild ground", () => {
    const placed = farFieldObstaclePlacements();
    expect(placed).toHaveLength(LAND_OBSTACLES.empire.length);
    expect(placed.filter((obstacle) => obstacle.kind === "tree")).toHaveLength(34);
    expect(placed.filter((obstacle) => obstacle.kind === "boulder")).toHaveLength(18);
    expect(placed.filter((obstacle) => obstacle.kind === "scrub")).toHaveLength(52);
    expect(new Set(placed.map((obstacle) => `${obstacle.tx},${obstacle.ty}`)).size).toBe(placed.length);
    for (const obstacle of placed) expect(FAR_FIELD_WILD_ROWS[obstacle.ty]?.[obstacle.tx]).toBe("1");
  });

  it("makes a standing obstacle block building placement until its id is cleared", () => {
    const map = mapForArea("empire");
    let fit: { tx: number; ty: number } | null = null;
    for (let ty = 0; ty < map.height && !fit; ty += 1) {
      for (let tx = 0; tx < map.width && !fit; tx += 1) {
        if (placementProblem("barn", tx, ty, []) === null) fit = { tx, ty };
      }
    }
    expect(fit).not.toBeNull();
    const spot = fit as { tx: number; ty: number };
    expect(placementProblem("barn", spot.tx, spot.ty, [])).toBeNull();
    expect(placementProblem("barn", spot.tx, spot.ty, [], null, [], new Set(), new Set([`${spot.tx},${spot.ty}`]))).toBe("blocked");
    expect(EMPIRE_BUILDINGS.barn.w).toBeGreaterThan(0);
  });
});
