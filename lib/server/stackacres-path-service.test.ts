import { cropFieldObstacleOnMapTile } from "@/lib/stackacres/crop-field-obstacles";
import { randomUUID } from "crypto";
import { beforeEach, describe, expect, it } from "vitest";
import { PATH_CAP, PATH_NEEDS_STONE, PATH_NOT_HERE, PATH_STONE_COST } from "@/lib/stackacres/cobblestone";
import { overgrownSoilTile, OVERGROWN_SQUARE } from "@/lib/stackacres/crop-field-obstacles";
import { EMPIRE_MAP, buildingTiles, placementProblem } from "@/lib/stackacres/empire-buildings";
import { FAR_FIELD_MAP_X, isFarFieldHoeable } from "@/lib/stackacres/far-field-ground";
import { farFieldObstacleKeys } from "@/lib/stackacres/far-field-obstacles";
import { isHoeableMapTile, isWildMapTile, mapToSoilTile } from "@/lib/stackacres/hoeable";
import { HOMESTEAD_MAP_HEIGHT, HOMESTEAD_MAP_WIDTH } from "@/lib/stackacres/homestead-ground";
import { adjustGold, ensureProfile } from "./profile-store";
import { __resetStackAcresEmpireBuildingsForTest } from "./stackacres-empire-building-store";
import { __resetStackAcresFencesForTest } from "./stackacres-fence-store";
import { __resetStackAcresPathsForTest } from "./stackacres-path-store";
import { __resetStackAcresSoilTilesForTest } from "./stackacres-soil-store";
import { __resetStackAcresSprinklersForTest } from "./stackacres-sprinkler-store";
import {
  buyEmpireBuilding,
  placeStackAcresFencePiece,
  placeStackAcresPathPiece,
  placeStackAcresSoilTile,
  placeStackAcresSprinklerPiece,
  readStackAcres,
  removeStackAcresPathPiece,
} from "./stackacres-service";
import { __resetStackAcresForTest, adjustStackAcresInventory } from "./stackacres-store";

const T0 = new Date("2026-12-12T12:00:00.000Z");

function squares(): { grass: { tx: number; ty: number }; road: { tx: number; ty: number } } {
  let grass: { tx: number; ty: number } | null = null;
  let road: { tx: number; ty: number } | null = null;
  for (let ty = 0; ty < HOMESTEAD_MAP_HEIGHT; ty += 1) {
    for (let tx = 0; tx < HOMESTEAD_MAP_WIDTH - 2; tx += 1) {
      const yard = (x: number, y = ty) =>
        isHoeableMapTile(x, y) && !isWildMapTile(x, y) && !cropFieldObstacleOnMapTile(x, y);
      if (!grass && yard(tx) && yard(tx + 1) && yard(tx + 2) && yard(tx, ty + 1)) grass = { tx, ty };
      if (!road && ty > 40 && !isHoeableMapTile(tx, ty)) road = { tx, ty };
    }
  }
  if (!grass || !road) throw new Error("no such square");
  return { grass, road };
}
const { grass: GRASS, road: ROAD } = squares();
const soilOf = (map: { tx: number; ty: number }) => mapToSoilTile(map.tx, map.ty);

async function farmWith(stone: number) {
  const token = randomUUID();
  const profile = await ensureProfile(token);
  await adjustGold(profile.id, 100_000 - profile.goldBalance);
  await adjustStackAcresInventory(profile.id, "wood", 500);
  if (stone > 0) await adjustStackAcresInventory(profile.id, "stone", stone);
  return token;
}

describe("cobblestone paths the player lays", () => {
  beforeEach(() => {
    __resetStackAcresForTest();
    __resetStackAcresSoilTilesForTest();
    __resetStackAcresFencesForTest();
    __resetStackAcresSprinklersForTest();
    __resetStackAcresPathsForTest();
    __resetStackAcresEmpireBuildingsForTest();
  });

  it("takes a Stone a piece and gives it back when the piece comes up", async () => {
    const token = await farmWith(5);
    const up = await placeStackAcresPathPiece(token, GRASS, T0);
    expect(up.paths).toEqual([{ ...GRASS, kind: "cobble" }]);
    expect(up.inventory.stone).toBe(5 - PATH_STONE_COST);
    const down = await removeStackAcresPathPiece(token, GRASS, T0);
    expect(down.paths).toEqual([]);
    expect(down.inventory.stone).toBe(5);
  });

  it("spends nothing when the Stone is short", async () => {
    const token = await farmWith(0);
    await expect(placeStackAcresPathPiece(token, GRASS, T0)).rejects.toThrow(PATH_NEEDS_STONE);
    expect((await readStackAcres(token, T0)).paths).toEqual([]);
  });

  it("refuses off the ground and pays nothing back for a piece that was never there", async () => {
    const token = await farmWith(5);
    await expect(placeStackAcresPathPiece(token, ROAD, T0)).rejects.toThrow(PATH_NOT_HERE);
    const view = await removeStackAcresPathPiece(token, GRASS, T0);
    expect(view.inventory.stone).toBe(5);
  });

  it("lays one piece to a square, and takes the Stone once", async () => {
    const token = await farmWith(5);
    await placeStackAcresPathPiece(token, GRASS, T0);
    await expect(placeStackAcresPathPiece(token, GRASS, T0)).rejects.toThrow();
    expect((await readStackAcres(token, T0)).inventory.stone).toBe(5 - PATH_STONE_COST);
  });

  it("will not go on a bed, a fence piece or a sprinkler, and none will go on it", async () => {
    const token = await farmWith(10);
    const bed = { tx: GRASS.tx + 1, ty: GRASS.ty };
    await placeStackAcresSoilTile(token, soilOf(bed), T0);
    await expect(placeStackAcresPathPiece(token, bed, T0)).rejects.toThrow();
    const fenced = { tx: GRASS.tx + 2, ty: GRASS.ty };
    await placeStackAcresFencePiece(token, fenced, T0);
    await expect(placeStackAcresPathPiece(token, fenced, T0)).rejects.toThrow();
    await placeStackAcresSprinklerPiece(token, { ...soilOf(GRASS), kind: "wooden" }, T0);
    await expect(placeStackAcresPathPiece(token, GRASS, T0)).rejects.toThrow();

    const laid = { tx: GRASS.tx, ty: GRASS.ty + 1 };
    await placeStackAcresPathPiece(token, laid, T0);
    await expect(placeStackAcresFencePiece(token, laid, T0)).rejects.toThrow("A path is in the way.");
    await expect(placeStackAcresSprinklerPiece(token, { ...soilOf(laid), kind: "wooden" }, T0)).rejects.toThrow("A path is in the way.");
    await expect(placeStackAcresSoilTile(token, soilOf(laid), T0)).rejects.toThrow("A path is in the way.");
  });

  it("works on the Far Field too, and a building can't go over a piece", async () => {
    const token = await farmWith(10);
    let fx = 1;
    let fy = 1;
    outer: for (fy = 1; fy < EMPIRE_MAP.height - 1; fy++) {
      for (fx = 1; fx < EMPIRE_MAP.width - 1; fx++) if (isFarFieldHoeable(fx, fy)) break outer;
    }
    let at: { tx: number; ty: number } | null = null;
    for (let ty = 0; ty < EMPIRE_MAP.height && !at; ty++) {
      for (let tx = 0; tx < EMPIRE_MAP.width; tx++) if (
        placementProblem("pen", tx, ty, [], null, [], new Set(), farFieldObstacleKeys(new Set())) === null &&
        buildingTiles("barn", tx, ty).every((tile) => isFarFieldHoeable(tile.tx, tile.ty))
      ) { at = { tx, ty }; break; }
    }
    if (!at) throw new Error("no room");
    const [under] = buildingTiles("barn", at.tx, at.ty);
    const piece = { tx: FAR_FIELD_MAP_X + under.tx, ty: under.ty };
    const up = await placeStackAcresPathPiece(token, piece, T0);
    expect(up.paths).toEqual([{ ...piece, kind: "cobble" }]);
    await expect(buyEmpireBuilding(token, { kind: "pen", ...at }, T0)).rejects.toThrow("Something is standing there. Clear it first.");
    await removeStackAcresPathPiece(token, piece, T0);
    await expect(buyEmpireBuilding(token, { kind: "pen", ...at }, T0)).resolves.toBeDefined();
    await expect(placeStackAcresPathPiece(token, piece, T0)).rejects.toThrow("Something you placed is in the way.");
  });

  it("lays the other tiles free, and picking one up mints no Stone", async () => {
    const token = await farmWith(0);
    const up = await placeStackAcresPathPiece(token, { ...GRASS, kind: "dirt" }, T0);
    expect(up.paths).toEqual([{ ...GRASS, kind: "dirt" }]);
    const down = await removeStackAcresPathPiece(token, GRASS, T0);
    expect(down.paths).toEqual([]);
    expect(down.inventory.stone ?? 0).toBe(0);
  });

  it("will not go under a tree or rock that is still standing", async () => {
    const token = await farmWith(5);
    let standing: { tx: number; ty: number } | null = null;
    for (let ty = 0; ty < HOMESTEAD_MAP_HEIGHT && !standing; ty++) {
      for (let tx = 0; tx < HOMESTEAD_MAP_WIDTH; tx++) {
        const at = mapToSoilTile(tx, ty);
        if (isHoeableMapTile(tx, ty) && overgrownSoilTile(at.tx, at.ty, new Set())) { standing = { tx, ty }; break; }
      }
    }
    if (!standing) throw new Error("nothing standing on open grass");
    await expect(placeStackAcresPathPiece(token, standing, T0)).rejects.toThrow(OVERGROWN_SQUARE);
  });

  it("stops at the cap", async () => {
    const token = await farmWith(PATH_CAP + 5);
    const pieces: { tx: number; ty: number }[] = [];
    for (let ty = 0; ty < HOMESTEAD_MAP_HEIGHT && pieces.length < PATH_CAP + 1; ty++) {
      for (let tx = 0; tx < HOMESTEAD_MAP_WIDTH && pieces.length < PATH_CAP + 1; tx++) {
        const at = mapToSoilTile(tx, ty);
        if (isHoeableMapTile(tx, ty) && !isWildMapTile(tx, ty) && !overgrownSoilTile(at.tx, at.ty, new Set())) pieces.push({ tx, ty });
      }
    }
    expect(pieces).toHaveLength(PATH_CAP + 1);
    for (const piece of pieces.slice(0, PATH_CAP)) await placeStackAcresPathPiece(token, piece, T0);
    await expect(placeStackAcresPathPiece(token, pieces[PATH_CAP], T0)).rejects.toThrow("as much path");
  }, 120_000);
});
