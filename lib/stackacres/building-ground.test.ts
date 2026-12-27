import { describe, expect, it } from "vitest";
import { builtSquares, takenGround, type FarmGround } from "./building-ground";
import type { EmpireBuilding } from "./empire-buildings";
import { FAR_FIELD_MAP_X } from "./far-field-ground";
import { mapToSoilTile } from "./hoeable";

const coop = (area: "homestead" | "empire"): EmpireBuilding => ({ id: area, kind: "coop", area, tx: 39, ty: 32 });
const bare: FarmGround = { beds: [], sprinklers: [], fences: [], paths: [], dogs: [], units: [], greenhouse: null };

describe("the ground a building covers", () => {
  it("keeps the Homestead's squares apart from the Far Field's at the same tile", () => {
    const home = builtSquares([coop("homestead")]);
    expect(home.size).toBe(12);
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
    };
    expect([...takenGround("homestead", ground)].sort()).toEqual(["10,5", "11,5", "12,5", "13,5", "14,5", "15,5"]);
    expect([...takenGround("empire", ground)].sort()).toEqual(["10,5", "13,5"]);
  });

  it("counts the Greenhouse, and nothing on an empty farm", () => {
    expect(takenGround("homestead", bare).size).toBe(0);
    expect(takenGround("homestead", { ...bare, greenhouse: { tx: 20, ty: 30 } }).has("20,30")).toBe(true);
  });
});
