import { describe, expect, it } from "vitest";
import { HOMESTEAD_MAP_HEIGHT, HOMESTEAD_MAP_WIDTH } from "./homestead-ground";
import { cropFieldObstacleOnMapTile } from "./crop-field-obstacles";
import { herdGroundCheck, herdLandings, type HerdGround } from "./herd-ground";
import { herdKey, isHerdMapTile } from "./herd";
import { mapToSoilTile } from "./hoeable";

const BARE: HerdGround = { beds: [], sprinklers: [], fences: [], greenhouse: null, built: new Set(), cleared: new Set() };
const NOBODY = new Set<string>();

const yard: { tx: number; ty: number }[] = [];
for (let ty = 0; ty < HOMESTEAD_MAP_HEIGHT; ty += 1) for (let tx = 0; tx < HOMESTEAD_MAP_WIDTH; tx += 1) if (isHerdMapTile(tx, ty)) yard.push({ tx, ty });
const at = yard.find(({ tx, ty }) => !cropFieldObstacleOnMapTile(tx, ty))!;

describe("where an animal may be set down", () => {
  const ask = (over: Partial<HerdGround>, held = NOBODY) => herdGroundCheck({ ...BARE, ...over }, "homestead")(at.tx, at.ty, held);

  it("takes clear ground and nothing that is already in use", () => {
    expect(ask({})).toBeNull();
    expect(ask({ beds: [mapToSoilTile(at.tx, at.ty)] })).toBe("bed");
    expect(ask({ sprinklers: [mapToSoilTile(at.tx, at.ty)] })).toBe("sprinkler");
    expect(ask({ fences: [at] })).toBe("fence");
    expect(ask({ built: new Set([herdKey(at.tx, at.ty)]) })).toBe("building");
    expect(ask({ greenhouse: at })).toBe("greenhouse");
    expect(ask({}, new Set([herdKey(at.tx, at.ty)]))).toBe("occupied");
  });

  it("stays off brush until it is cleared", () => {
    const wild = yard.map(({ tx, ty }) => cropFieldObstacleOnMapTile(tx, ty)).find((found) => found !== null);
    if (!wild) throw new Error("no brush in the yard to test with");
    expect(herdGroundCheck(BARE, "homestead")(wild.tx, wild.ty, NOBODY)).toBe("overgrown");
    expect(herdGroundCheck({ ...BARE, cleared: new Set([wild.id]) }, "homestead")(wild.tx, wild.ty, NOBODY)).toBeNull();
  });
});

describe("who lands when several are set down at once", () => {
  const move = (id: string, from: number | null, to: number) => ({ id, tx: to, ty: 0, unit: { mapTx: from, mapTy: from === null ? null : 0 } });
  const land = (moves: ReturnType<typeof move>[], shut: number[] = [], standing: number[] = []) =>
    herdLandings(moves, new Set(standing.map((tx) => herdKey(tx, 0))), (tx, ty, held) => !shut.includes(tx) && !held.has(herdKey(tx, ty))).map((landed) => landed.id);

  it("lets two swap squares", () => {
    expect(land([move("a", 1, 2), move("b", 2, 1)])).toEqual(["a", "b"]);
  });

  it("keeps the square of one that cannot move, and of whoever that turns down", () => {
    expect(land([move("a", 1, 2), move("b", 2, 3), move("c", 3, 9), move("d", 4, 5)], [9])).toEqual(["d"]);
  });

  it("keeps the square of one beaten to another, so nobody is sent to stand on it", () => {
    expect(land([move("a", 1, 5), move("b", 2, 5), move("c", 3, 2)])).toEqual(["a"]);
  });

  it("holds the squares of everyone not being moved", () => {
    expect(land([move("a", null, 7), move("b", null, 8)], [], [7])).toEqual(["b"]);
  });
});
