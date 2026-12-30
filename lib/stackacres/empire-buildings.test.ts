import { describe, expect, it } from "vitest";
import {
  EMPIRE_BUILDINGS,
  EMPIRE_MAP,
  doorTile,
  coopFencesLeft,
  layoutFingerprint,
  isSoldIn,
  yardCounterAt,
  placementProblem,
  placementProblemForArea,
  type EmpireBuilding,
  type PlacedEmpireBuilding,
  type EmpireBuildingKind,
} from "./empire-buildings";
import { coopFenceSquares, henHomeMissing } from "./fences";

const barnAt = (id: string, tx: number, ty: number): PlacedEmpireBuilding => ({ id, kind: "barn", area: "empire", tx, ty });

function firstFit(kind: EmpireBuildingKind, placed: PlacedEmpireBuilding[] = []): { tx: number; ty: number } {
  for (let ty = 0; ty < EMPIRE_MAP.height; ty++) {
    for (let tx = 0; tx < EMPIRE_MAP.width; tx++) {
      if (placementProblem(kind, tx, ty, placed) === null) return { tx, ty };
    }
  }
  throw new Error(`no room for a ${kind}`);
}

describe("empire buildings", () => {
  it("refuses the map's edge", () => {
    expect(placementProblem("barn", -1, 10, [])).toBe("edge");
    expect(placementProblem("barn", EMPIRE_MAP.width - 3, 10, [])).toBe("edge");
    expect(placementProblem("barn", 12, EMPIRE_MAP.height - EMPIRE_BUILDINGS.barn.h, [])).toBe("edge");
  });

  it("keeps the way in over the bridge clear", () => {
    const { spawn } = EMPIRE_MAP;
    expect(placementProblem("barn", spawn.tx - 1, spawn.ty - 2, [])).toBe("bridge");
  });

  it("won't stand on a tree, a rock or the map's own walls", () => {
    const [blocked] = [...EMPIRE_MAP.blocked].filter((k) => {
      const [tx, ty] = k.split(",").map(Number);
      return tx > 0 && ty > 3 && tx < EMPIRE_MAP.width - 10 && ty < EMPIRE_MAP.height - 10;
    });
    const [tx, ty] = blocked.split(",").map(Number);
    expect(placementProblem("barn", tx, ty, [])).toBe("blocked");
  });

  it("won't stand inside the open shelter, whose posts touch only its last row", () => {
    expect(placementProblem("coop", 21, 13, [])).toBe("blocked");
    expect(placementProblem("doghouse", 26, 13, [])).toBe("blocked");
    expect(placementProblem("coop", 18, 13, [])).toBeNull();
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
    const farmer = doorTile("barn", spot.tx, spot.ty)!;
    expect(placementProblem("barn", spot.tx, spot.ty, [], null, [farmer])).toBeNull();
    expect(placementProblem("barn", spot.tx, spot.ty, [], null, [{ tx: spot.tx + 1, ty: spot.ty + 1 }])).toBe("path");
  });
});

describe("a home for hens", () => {
  const coop: EmpireBuilding = { id: "coop", kind: "coop", area: "homestead", tx: 39, ty: 32 };
  const fence = [[45, 33], [45, 34], [40, 31], [41, 31]].map(([tx, ty]) => ({ tx, ty }));

  it("asks for the coop, then its fence, then nothing", () => {
    expect(henHomeMissing([], fence)).toContain("need a Chicken Coop");
    expect(henHomeMissing([{ ...coop, tx: null, ty: null }], fence)).toContain("need a Chicken Coop");
    expect(henHomeMissing([coop], [])).toContain("4 pieces of fence");
    expect(henHomeMissing([coop], fence.slice(0, 3))).toContain("needs 1 piece of fence");
    expect(henHomeMissing([coop], fence)).toBeNull();
  });

  it("points at clear squares where a fence counts, until the coop has enough", () => {
    const spots = coopFenceSquares([coop], [], new Set(["45,33"]));
    expect(spots).not.toContainEqual({ tx: 45, ty: 33 });
    expect(spots.length).toBeGreaterThanOrEqual(4);
    expect(henHomeMissing([coop], spots.slice(0, 4)), "four of the squares it points at are enough").toBeNull();
    expect(coopFenceSquares([coop], fence, new Set())).toEqual([]);
    expect(coopFenceSquares([], [], new Set())).toEqual([]);
  });
});

describe("Homestead ground", () => {
  it("takes buildings on open grass only, not the yard, the path or the dock", () => {
    expect(placementProblemForArea("homestead", "coop", 41, 5, [])).toBeNull();
    expect(placementProblemForArea("homestead", "coop", 30, 28, [])).toBe("grass");
    expect(placementProblemForArea("homestead", "doghouse", 24, 9, [])).toBe("grass");
    expect(placementProblemForArea("homestead", "doghouse", 16, 9, [])).toBe("grass");
  });
});

describe("what's for sale", () => {
  it("offers the Barn only at home and keeps the greenhouse in the Workshop", () => {
    for (const area of ["homestead", "empire"] as const) {
      expect(isSoldIn("barn", area)).toBe(area === "homestead");
      expect(isSoldIn("greenhouse", area)).toBe(false);
      expect(isSoldIn("coop", area)).toBe(true);
    }
  });

  it("sells the Gold fence only where the Wood one can't go", () => {
    expect(isSoldIn("fence", "homestead")).toBe(false);
    expect(isSoldIn("fence", "empire")).toBe(true);
  });
});

describe("the coop's fence", () => {
  const coop: PlacedEmpireBuilding = { id: "coop", kind: "coop", area: "homestead", tx: 39, ty: 32 };
  const section = (tx: number, ty: number, area: "homestead" | "empire" = "homestead"): PlacedEmpireBuilding => ({ id: `${area}:${tx},${ty}`, kind: "fence", area, tx, ty });
  const beside = [[45, 33], [45, 34], [40, 31], [41, 31]] as const;

  it("lets bought sections stand one below another and against the back of the coop", () => {
    const placed = [coop];
    for (const [tx, ty] of beside) {
      expect(placementProblemForArea("homestead", "fence", tx, ty, placed)).toBeNull();
      placed.push(section(tx, ty));
    }
    expect(coopFencesLeft(placed, [])).toBe(0);
  });

  it("still won't let a section block the coop's own door", () => {
    const door = doorTile("coop", coop.tx, coop.ty)!;
    expect(placementProblemForArea("homestead", "fence", door.tx, door.ty, [coop])).toBe("path");
  });

  it("counts the tool belt's pieces for a Homestead coop, four of them and not three", () => {
    const pieces = beside.map(([tx, ty]) => ({ tx, ty }));
    expect(coopFencesLeft([coop], pieces)).toBe(0);
    expect(coopFencesLeft([coop], pieces.slice(0, 3))).toBeGreaterThan(0);
    expect(coopFencesLeft([coop], [...pieces.slice(0, 3), { tx: 45, ty: 35 }])).toBeGreaterThan(0);
  });

  it("never counts one map's fence for a coop on the other", () => {
    const far: PlacedEmpireBuilding = { ...coop, area: "empire" };
    expect(coopFencesLeft([far], beside.map(([tx, ty]) => ({ tx, ty })))).toBeGreaterThan(0);
    expect(coopFencesLeft([coop, ...beside.map(([tx, ty]) => section(tx, ty, "empire"))], [])).toBeGreaterThan(0);
    expect(coopFencesLeft([far, ...beside.map(([tx, ty]) => section(tx, ty, "empire"))], [])).toBe(0);
  });

  it("is satisfied by any one coop, not only the first bought", () => {
    const bare: PlacedEmpireBuilding = { id: "bare", kind: "coop", area: "homestead", tx: 50, ty: 34 };
    expect(coopFencesLeft([bare, coop], beside.map(([tx, ty]) => ({ tx, ty })))).toBe(0);
  });
});

it.each(["barn", "woodshed", "stall"] as const)("moves the %s counter with its building", (kind) => {
  const piece = { kind, id: "one", area: "homestead", tx: 30, ty: 10 } as const;
  expect(yardCounterAt([piece], 31, 11)?.door).toEqual(doorTile(kind, 30, 10));
  const moved = { ...piece, tx: 45 };
  expect(yardCounterAt([moved], 31, 11)).toBeNull();
  expect(yardCounterAt([moved], 45, 10)?.door).toEqual(doorTile(kind, 45, 10));
});
