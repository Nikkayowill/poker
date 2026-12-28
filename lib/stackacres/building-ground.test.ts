import { describe, expect, it } from "vitest";
import { builtSquares, takenGround, type FarmGround, offLimitsGround } from "./building-ground";
import { placementProblemForArea } from "./empire-buildings";
import { cropFieldObstaclePlacements, kitchenGardenWeedPlacements } from "./crop-field-obstacles";
import { farFieldObstaclePlacements } from "./far-field-obstacles";
import type { EmpireBuilding } from "./empire-buildings";
import { FAR_FIELD_MAP_X } from "./far-field-ground";
import { mapToSoilTile } from "./hoeable";

const coop = (area: "homestead" | "empire"): EmpireBuilding => ({ id: area, kind: "coop", area, tx: 39, ty: 32 });

describe("the ground a building covers", () => {
  it("keeps the Homestead's squares apart from the Far Field's at the same tile", () => {
    const home = builtSquares([coop("homestead")]);
    expect(home.size).toBe(18);
    expect(home.has("39,32")).toBe(true);
    expect(home.has(`${FAR_FIELD_MAP_X + 39},32`)).toBe(false);
    expect(builtSquares([coop("empire")]).has(`${FAR_FIELD_MAP_X + 39},32`)).toBe(true);
    expect(builtSquares([coop("empire")]).has("39,32")).toBe(false);
  });

  it("leaves a building in storage out", () => {
    expect(builtSquares([{ ...coop("homestead"), tx: null, ty: null }]).size).toBe(0);
  });
});

describe("the ground already taken", () => {
  const everything = new Set([...kitchenGardenWeedPlacements, ...cropFieldObstaclePlacements(), ...farFieldObstaclePlacements()].map(({ id }) => id));
  const bare: FarmGround = { beds: [], sprinklers: [], fences: [], paths: [], dogs: [], units: [], greenhouse: null, cleared: everything };

  it("counts everything set down on that map, by its own tiles", () => {
    const at = (tx: number) => mapToSoilTile(tx, 5);
    const ground: FarmGround = {
      beds: [at(10), at(FAR_FIELD_MAP_X + 10)],
      sprinklers: [at(11)],
      fences: [{ tx: 12, ty: 5 }],
      paths: [{ tx: 13, ty: 5 }, { tx: FAR_FIELD_MAP_X + 13, ty: 5 }],
      dogs: [{ tx: 14, ty: 5 }],
      units: [{ id: "sheep", stock: "pig", mapTx: 15, mapTy: 5 }, { id: "waiting", stock: "cattle", mapTx: null, mapTy: null }],
      greenhouse: null,
      cleared: bare.cleared,
    };
    expect([...takenGround("homestead", ground)].sort()).toEqual(["10,5", "11,5", "12,5", "13,5", "14,5", "15,5"]);
    expect([...takenGround("empire", ground)].sort()).toEqual(["10,5", "13,5"]);
  });

  it.each([
    ["homestead", cropFieldObstaclePlacements],
    ["empire", farFieldObstaclePlacements],
  ] as const)("counts a tree still standing on the %s until it's cleared", (area, placements) => {
    const tree = placements()[0];
    const at = `${tree.tx},${tree.ty}`;
    expect(takenGround(area, { ...bare, cleared: new Set([...everything].filter((id) => id !== tree.id)) })).toEqual(new Set([at]));
    expect(takenGround(area, bare).size).toBe(0);
  });

  it("won't seal a tree inside a building", () => {
    const beds = takenGround("homestead", { ...bare, cleared: new Set() });
    const acres = offLimitsGround("homestead", new Set(["S01", "S02"]));
    expect(placementProblemForArea("homestead", "coop", 30, 38, [], null, [], beds, acres)).toBe("bed");
    expect(placementProblemForArea("homestead", "coop", 30, 38, [], null, [], new Set(), acres)).toBeNull();
  });
});

describe("offLimitsGround", () => {
  it("keeps buildings off wild land until its acre is bought", () => {
    const at = "26,37";
    const none = offLimitsGround("homestead", new Set());
    const bought = offLimitsGround("homestead", new Set(["S01"]));
    expect(none.has(at)).toBe(true);
    expect(bought.has(at)).toBe(false);
    expect(placementProblemForArea("homestead", "doghouse", 26, 37, [], null, [], new Set(), none)).toBe("unowned");
    expect(placementProblemForArea("homestead", "doghouse", 26, 37, [], null, [], new Set(), bought)).toBeNull();
  });
});
