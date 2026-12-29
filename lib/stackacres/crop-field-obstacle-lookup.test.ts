import { describe, expect, it } from "vitest";
import { cropFieldObstaclePlacements, kitchenGardenWeedPlacements, landObstaclePlacementById } from "./crop-field-obstacles";

describe("finding a land obstacle by its id", () => {
  it("answers what a search of the garden and then the Crop Fields answers, for every id", () => {
    const all = [...kitchenGardenWeedPlacements, ...cropFieldObstaclePlacements()];
    expect(all.length).toBeGreaterThan(0);
    for (const { id } of all) {
      const searched = kitchenGardenWeedPlacements.find((p) => p.id === id) ?? cropFieldObstaclePlacements().find((p) => p.id === id);
      expect(landObstaclePlacementById(id)).toBe(searched);
    }
  });

  it("knows nothing of an id no obstacle has", () => {
    expect(landObstaclePlacementById("nothing-here")).toBeUndefined();
  });
});
