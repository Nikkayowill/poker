import { describe, expect, it } from "vitest";

import { FAR_FIELD_MAP_X, isFarFieldHoeable } from "./far-field-ground";
import { isHomesteadHoeableMapTile } from "./hoeable";
import {
  PATH_KINDS,
  floorFrame,
  isPathableMapTile,
  nextPathKind,
  pathKey,
  withPathKinds,
} from "./cobblestone";

describe("paths", () => {
  it("go wherever the hoe could break ground, on either map", () => {
    let home: [number, number] | null = null;
    for (let y = 0; y < 52 && !home; y++) for (let x = 0; x < 64; x++) if (isHomesteadHoeableMapTile(x, y)) { home = [x, y]; break; }
    expect(home).not.toBeNull();
    expect(isPathableMapTile(home![0], home![1])).toBe(true);
    let far: [number, number] | null = null;
    for (let y = 1; y < 29 && !far; y++) for (let x = 1; x < 39; x++) if (isFarFieldHoeable(x, y)) { far = [x, y]; break; }
    expect(isPathableMapTile(FAR_FIELD_MAP_X + far![0], far![1])).toBe(true);
    expect(isPathableMapTile(0, 0)).toBe(false);
  });
});

describe("floor frames", () => {
  it("joins a grass-edged tile to its neighbours, on its own row of the sheet", () => {
    const run = new Set([pathKey(5, 5), pathKey(6, 5)]);
    expect(floorFrame("cobble", run, 5, 5)).toBe(2);
    expect(floorFrame("dirt", run, 6, 5)).toBe(16 + 8);
  });

  it("repeats a 2x2 pattern for pavers, whatever is beside them", () => {
    const flag = PATH_KINDS.indexOf("flagstone") * 16;
    expect([floorFrame("flagstone", new Set(), 4, 4), floorFrame("flagstone", new Set(), 5, 4), floorFrame("flagstone", new Set(), 4, 5)]).toEqual([flag, flag + 1, flag + 2]);
  });

  it("steps through every kind and comes back round", () => {
    expect(PATH_KINDS.reduce((kind) => nextPathKind(kind), PATH_KINDS[0])).toBe(PATH_KINDS[0]);
  });
});

describe("farm copies saved before there was more than one tile", () => {
  it("reads their pieces as cobblestone, and keeps a kind it knows", () => {
    expect(withPathKinds([{ tx: 1, ty: 2 }, { tx: 3, ty: 4, kind: "sand" }, { tx: 5, ty: 6, kind: "marble" }])).toEqual([
      { tx: 1, ty: 2, kind: "cobble" }, { tx: 3, ty: 4, kind: "sand" }, { tx: 5, ty: 6, kind: "cobble" },
    ]);
  });
});
