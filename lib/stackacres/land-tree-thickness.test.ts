import { describe, expect, it } from "vitest";
import { LAND_OBSTACLES, freshLandObstacleState, swingAtLandObstacle, type LandObstacle } from "./land-clearing";
import { landTreeThickness } from "./land-tree-thickness";
import { WOOD_FELL_BONUS_BY_THICKNESS, WOOD_PER_HIT_BY_THICKNESS } from "./wood";

const NOW = new Date("2026-12-20T12:00:00Z");
const all: LandObstacle[] = Object.values(LAND_OBSTACLES).flat();
const trees = all.filter((obstacle) => obstacle.kind === "tree");

describe("what a land-clearing tree is worth", () => {
  it("gives only trees a thickness, and the same one every time", () => {
    expect(trees.length).toBeGreaterThan(0);
    for (const obstacle of all) {
      const first = landTreeThickness(obstacle);
      expect(landTreeThickness(obstacle)).toBe(first);
      expect(first === undefined).toBe(obstacle.kind !== "tree");
    }
  });

  it("is a mix of sizes across a ground, not one size for every tree", () => {
    const sizes = new Set(trees.filter((tree) => tree.ground === "cropfields").map((tree) => landTreeThickness(tree)));
    expect(sizes.size).toBeGreaterThan(1);
  });

  it("pays each swing by the trunk, and the same total whatever the axe", () => {
    for (const thickness of ["thin", "medium", "thick"] as const) {
      let state = freshLandObstacleState("tree");
      let wood = 0;
      for (let swings = 0; swings < 10; swings += 1) {
        const swing = swingAtLandObstacle("tree", state, NOW, 1, thickness);
        if (!swing) break;
        wood += swing.quantity;
        state = swing.nextState;
      }
      const hits = freshLandObstacleState("tree").hitsRemaining;
      expect(wood).toBe(WOOD_PER_HIT_BY_THICKNESS[thickness] * hits + WOOD_FELL_BONUS_BY_THICKNESS[thickness]);
      const oneBlow = swingAtLandObstacle("tree", freshLandObstacleState("tree"), NOW, hits, thickness);
      expect(oneBlow?.quantity).toBe(wood);
    }
  });

  it("leaves boulders and scrub on their own flat rates", () => {
    const boulder = swingAtLandObstacle("boulder", freshLandObstacleState("boulder"), NOW, 1, "thick");
    expect(boulder?.quantity).toBe(2);
  });
});
