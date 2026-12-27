import { describe, expect, it } from "vitest";
import {
  EMPIRE_BUILDINGS,
  EMPIRE_BUILDING_KINDS,
  EMPIRE_MAP,
  buildingTiles,
  doorTile,
  hasFencedCoop,
  layoutFingerprint,
  placementProblem,
  placementProblemForArea,
  type PlacedEmpireBuilding,
  type EmpireBuildingKind,
} from "./empire-buildings";

const barnAt = (id: string, tx: number, ty: number): PlacedEmpireBuilding => ({ id, kind: "barn", area: "empire", tx, ty });

/** The first top-left tile, scanning from the map's middle outward, where `kind` fits beside `placed`. */
function firstFit(kind: EmpireBuildingKind, placed: PlacedEmpireBuilding[] = []): { tx: number; ty: number } {
  for (let ty = 0; ty < EMPIRE_MAP.height; ty++) {
    for (let tx = 0; tx < EMPIRE_MAP.width; tx++) {
      if (placementProblem(kind, tx, ty, placed) === null) return { tx, ty };
    }
  }
  throw new Error(`no room for a ${kind}`);
}

describe("empire buildings", () => {
  it("every kind costs Gold and Wood, and the coop its bedding Straw", () => {
    for (const kind of EMPIRE_BUILDING_KINDS) {
      const def = EMPIRE_BUILDINGS[kind];
      expect(def.gold).toBeGreaterThan(0);
      expect(def.materials.map((m) => m.item).sort()).toEqual(kind === "coop" ? ["straw", "wood"] : ["wood"]);
      if (def.doorDx !== null) expect(def.doorDx).toBeLessThan(def.w);
    }
  });

  it("covers its plan and opens onto the square below its door", () => {
    expect(buildingTiles("barn", 10, 5)).toHaveLength(EMPIRE_BUILDINGS.barn.w * EMPIRE_BUILDINGS.barn.h);
    expect(doorTile("barn", 10, 5)).toEqual({ tx: 10 + EMPIRE_BUILDINGS.barn.doorDx!, ty: 5 + EMPIRE_BUILDINGS.barn.h });
  });

  it("fits somewhere on the Far Field as it comes", () => {
    for (const kind of EMPIRE_BUILDING_KINDS) expect(() => firstFit(kind)).not.toThrow();
  });

  it("refuses the map's edge", () => {
    expect(placementProblem("barn", -1, 10, [])).toBe("edge");
    expect(placementProblem("barn", EMPIRE_MAP.width - 3, 10, [])).toBe("edge");
    // Its door would open off the bottom of the map.
    expect(placementProblem("barn", 12, EMPIRE_MAP.height - EMPIRE_BUILDINGS.barn.h, [])).toBe("edge");
  });

  it("keeps the way in over the bridge clear", () => {
    const { spawn } = EMPIRE_MAP;
    expect(placementProblem("barn", spawn.tx - 1, spawn.ty - 2, [])).toBe("bridge");
  });

  it("won't stand on a tree, a rock or the map's own walls", () => {
    const [blocked] = [...EMPIRE_MAP.blocked].filter((k) => {
      const [tx, ty] = k.split(",").map(Number);
      // Inside the treeline, clear of the edge (which has its own answer), wherever a tree or rock still stands.
      return tx > 0 && ty > 3 && tx < EMPIRE_MAP.width - 10 && ty < EMPIRE_MAP.height - 10;
    });
    const [tx, ty] = blocked.split(",").map(Number);
    expect(placementProblem("barn", tx, ty, [])).toBe("blocked");
  });

  it("won't cover a bed, but covers the squares around one fine", () => {
    const fit = firstFit("barn");
    const bed = new Set([`${fit.tx + 1},${fit.ty + 1}`]);
    expect(placementProblem("barn", fit.tx, fit.ty, [], null, [], bed)).toBe("bed");
    expect(placementProblem("barn", fit.tx, fit.ty, [], null, [], new Set())).toBeNull();
    const elsewhere = new Set([`${fit.tx + 20},${fit.ty + 20}`]);
    expect(placementProblem("barn", fit.tx, fit.ty, [], null, [], elsewhere)).toBeNull();
  });

  it("won't stand on another building, but a building doesn't block its own move", () => {
    const spot = firstFit("barn");
    const barn = barnAt("a", spot.tx, spot.ty);
    expect(placementProblem("barn", spot.tx, spot.ty, [barn])).toBe("overlap");
    expect(placementProblem("barn", spot.tx, spot.ty, [barn], "a")).toBeNull();
  });

  it("won't cover the square in front of another building's door", () => {
    const spot = firstFit("barn");
    const barn = barnAt("a", spot.tx, spot.ty);
    const door = doorTile("barn", spot.tx, spot.ty)!;
    // Put a second barn's top-left row on the first one's doorstep.
    const problem = placementProblem("barn", door.tx - 1, door.ty, [barn]);
    expect(problem === "overlap" || problem === "path" || problem === "blocked" || problem === "bridge").toBe(true);
    expect(problem).not.toBeNull();
  });

  it("two buildings can stand side by side with both doors reachable", () => {
    const first = firstFit("barn");
    const barn = barnAt("a", first.tx, first.ty);
    const second = firstFit("barn", [barn]);
    expect(placementProblem("barn", second.tx, second.ty, [barn])).toBeNull();
  });

  it("fingerprints the layout the same way place_empire_building does: placed only, by id, id:tx:ty", () => {
    const a = "cf412476-e2df-4bda-89cd-4f79871b5b7b";
    const b = "c50bf165-5e3d-4cc1-bc3d-c7b035d83eda";
    // The same buildings and the same string the migration test in Postgres produced.
    expect(
      layoutFingerprint([
        { id: a, kind: "barn", tx: 5, ty: 5 },
        { id: "0f000000-0000-0000-0000-000000000000", kind: "barn", tx: null, ty: null },
        { id: b, kind: "barn", tx: 20, ty: 5 },
      ]),
    ).toBe(`${b}:20:5,${a}:5:5`);
    expect(layoutFingerprint([])).toBe("");
  });

  it("keeps an extra square (the farmer's) reachable", () => {
    const spot = firstFit("barn");
    // On the doorstep, which the rule already keeps open.
    const farmer = doorTile("barn", spot.tx, spot.ty)!;
    expect(placementProblem("barn", spot.tx, spot.ty, [], null, [farmer])).toBeNull();
    // Standing inside the plan he can't be reached at all.
    expect(placementProblem("barn", spot.tx, spot.ty, [], null, [{ tx: spot.tx + 1, ty: spot.ty + 1 }])).toBe("path");
  });
});

describe("the coop's fence", () => {
  // Open lawn south of the barn, with grass on every side.
  const coop: PlacedEmpireBuilding = { id: "coop", kind: "coop", area: "homestead", tx: 39, ty: 32 };
  const section = (tx: number, ty: number, area: "homestead" | "empire" = "homestead"): PlacedEmpireBuilding => ({ id: `${area}:${tx},${ty}`, kind: "fence", area, tx, ty });
  /** The four squares down the coop's right side and along its back. */
  const beside = [[43, 32], [43, 33], [43, 34], [40, 31]] as const;

  it("lets bought sections stand one below another and against the back of the coop", () => {
    const placed = [coop];
    for (const [tx, ty] of beside) {
      expect(placementProblemForArea("homestead", "fence", tx, ty, placed)).toBeNull();
      placed.push(section(tx, ty));
    }
    expect(hasFencedCoop(placed, [])).toBe(true);
  });

  it("still won't let a section block the coop's own door", () => {
    const door = doorTile("coop", coop.tx, coop.ty)!;
    expect(placementProblemForArea("homestead", "fence", door.tx, door.ty, [coop])).toBe("path");
  });

  it("counts the tool belt's pieces for a Homestead coop, four of them and not three", () => {
    const pieces = beside.map(([tx, ty]) => ({ tx, ty }));
    expect(hasFencedCoop([coop], pieces)).toBe(true);
    expect(hasFencedCoop([coop], pieces.slice(0, 3))).toBe(false);
    // A corner touches nothing.
    expect(hasFencedCoop([coop], [...pieces.slice(0, 3), { tx: 43, ty: 35 }])).toBe(false);
  });

  it("never counts one map's fence for a coop on the other", () => {
    const far: PlacedEmpireBuilding = { ...coop, area: "empire" };
    expect(hasFencedCoop([far], beside.map(([tx, ty]) => ({ tx, ty })))).toBe(false);
    expect(hasFencedCoop([coop, ...beside.map(([tx, ty]) => section(tx, ty, "empire"))], [])).toBe(false);
    expect(hasFencedCoop([far, ...beside.map(([tx, ty]) => section(tx, ty, "empire"))], [])).toBe(true);
  });

  it("is satisfied by any one coop, not only the first bought", () => {
    const bare: PlacedEmpireBuilding = { id: "bare", kind: "coop", area: "homestead", tx: 50, ty: 34 };
    expect(hasFencedCoop([bare, coop], beside.map(([tx, ty]) => ({ tx, ty })))).toBe(true);
  });
});
