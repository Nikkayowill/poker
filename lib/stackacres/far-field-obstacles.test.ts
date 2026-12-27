import { describe, expect, it } from "vitest";
import { EMPIRE_BUILDINGS, mapForArea, placementProblem } from "./empire-buildings";

describe("Far Field clearing deal", () => {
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
