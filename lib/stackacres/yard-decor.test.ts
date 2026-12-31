import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { groundTakenFor, takenGround, type FarmGround } from "./building-ground";
import { cropFieldObstaclePlacements, yardObstaclePlacements } from "./crop-field-obstacles";
import {
  EMPIRE_BUILDING_KINDS,
  isFree,
  isSoldIn,
  mapForArea,
  placementProblemForArea,
  type EmpireBuildingKind,
  type PlacedEmpireBuilding,
} from "./empire-buildings";
import { isHomesteadGrass } from "./homestead-grass";
import { isYardDecor, YARD_DECOR, YARD_DECOR_CAP, YARD_DECOR_KINDS, yardDecorFrames } from "./yard-decor";

const HOME = mapForArea("homestead");
const problem = (kind: EmpireBuildingKind, tx: number, ty: number, placed: PlacedEmpireBuilding[] = [], reach: { tx: number; ty: number }[] = []) =>
  placementProblemForArea("homestead", kind, tx, ty, placed, null, reach);
const at = (id: string, kind: EmpireBuildingKind, tx: number, ty: number): PlacedEmpireBuilding => ({ id, kind, area: "homestead", tx, ty });

function open(w: number, h: number): { tx: number; ty: number } {
  for (let ty = 1; ty < HOME.height - h; ty++) {
    for (let tx = 1; tx < HOME.width - w; tx++) {
      let fits = true;
      for (let y = ty; fits && y < ty + h; y++) {
        for (let x = tx; fits && x < tx + w; x++) fits = problem("bucket", x, y) === null;
      }
      if (fits) return { tx, ty };
    }
  }
  throw new Error("no open ground");
}

describe("yard pieces", () => {
  it("are free, sold on the Homestead only, and never clash with a building's name", () => {
    expect(new Set(EMPIRE_BUILDING_KINDS).size).toBe(EMPIRE_BUILDING_KINDS.length);
    for (const kind of YARD_DECOR_KINDS) {
      expect(isFree(kind), kind).toBe(true);
      expect(isSoldIn(kind, "homestead")).toBe(true);
      expect(isSoldIn(kind, "empire")).toBe(false);
    }
    expect(EMPIRE_BUILDING_KINDS.filter((kind) => !isYardDecor(kind) && isFree(kind))).toEqual([]);
  });

  it("each have their drawings, wide enough for the squares they stand on", () => {
    const { frames } = JSON.parse(readFileSync("public/stackacres-td/common/yard-decor.json", "utf8")) as { frames: Record<string, { frame: { w: number; h: number } }> };
    expect(Object.keys(frames).sort()).toEqual(YARD_DECOR_KINDS.flatMap(yardDecorFrames).sort());
    for (const kind of YARD_DECOR_KINDS) {
      const { w } = frames[kind].frame;
      expect(w % 2, `${kind} lands on half pixels`).toBe(0);
      expect(w, `${kind} takes more squares than it covers`).toBeGreaterThan((YARD_DECOR[kind].w - 1) * 16);
    }
  });

  it("are all allowed by the newest rule in the database", () => {
    const newest = readdirSync("supabase/migrations").sort().map((file) => readFileSync(`supabase/migrations/${file}`, "utf8"))
      .filter((sql) => sql.includes("add constraint empire_buildings_kind_check")).at(-1)!;
    const allowed = [...newest.slice(newest.indexOf("add constraint empire_buildings_kind_check")).matchAll(/'([a-z-]+)'/g)].map(([, kind]) => kind);
    expect(allowed.sort()).toEqual([...EMPIRE_BUILDING_KINDS].sort());
  });

  it("stand on open grass, and not on each other", () => {
    const { tx, ty } = open(6, 2);
    expect(isHomesteadGrass(tx, ty)).toBe(true);
    expect(problem("park-bench", tx, ty)).toBeNull();
    const bench = [at("bench", "park-bench", tx, ty)];
    expect(problem("lamp-post", tx + 2, ty, bench)).toBe("overlap");
    expect(problem("lamp-post", tx + 3, ty, bench)).toBeNull();
    expect(problem("apple-tree", HOME.spawn.tx, HOME.spawn.ty)).toBe("bridge");
  });

  it("may stand on a path, which a building may not", () => {
    const cleared = new Set([...yardObstaclePlacements, ...cropFieldObstaclePlacements()].map(({ id }) => id));
    const ground: FarmGround = { beds: [], sprinklers: [], fences: [{ tx: 21, ty: 30 }], paths: [{ tx: 20, ty: 30 }], dogs: [], units: [], greenhouse: null, cleared };
    expect([...groundTakenFor("park-bench", "homestead", ground)]).toEqual(["21,30"]);
    expect(groundTakenFor("coop", "homestead", ground)).toEqual(takenGround("homestead", ground));
    expect(groundTakenFor("coop", "homestead", ground).has("20,30")).toBe(true);
  });

  it("can't wall the farmer in, but a blanket is walked over", () => {
    const { tx, ty } = open(5, 5);
    const farmer = { tx: tx + 2, ty: ty + 2 };
    const ring = [[1, 1], [2, 1], [3, 1], [1, 2], [1, 3], [2, 3], [3, 3]].map(([dx, dy], i) => at(`${i}`, "crate", tx + dx, ty + dy));
    expect(problem("crate", tx + 3, ty + 2, ring, [farmer])).toBe("path");
    expect(problem("picnic-blanket", tx + 3, ty + 2, ring, [farmer])).not.toBe("path");
    // With a blanket over the only way out, the farmer can still leave, so other pieces may go down.
    const covered = [...ring, at("blanket", "picnic-blanket", tx + 3, ty + 2)];
    expect(problem("bucket", tx, ty, covered, [farmer])).toBeNull();
  });

  it("stop at the farm's limit, and one already out can still move", () => {
    const { tx, ty } = open(2, 1);
    const crowd = Array.from({ length: YARD_DECOR_CAP }, (_, i) => at(`${i}`, "bucket", -i - 5, -5));
    expect(problem("bucket", tx, ty, crowd)).toBe("full");
    expect(placementProblemForArea("homestead", "bucket", tx, ty, crowd, "0")).toBeNull();
    expect(problem("doghouse", tx, ty, crowd)).not.toBe("full");
  });
});
