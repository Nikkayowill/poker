import { randomUUID } from "crypto";
import {
  isHoeableMapTile,
  isWildMapTile,
  mapToSoilTile,
  soilToMapTile,
} from "@/lib/stackacres/hoeable";
import { HOMESTEAD_MAP_HEIGHT, HOMESTEAD_MAP_WIDTH } from "@/lib/stackacres/homestead-ground";
import { ACRE_NOT_YOURS, acreAtMapTile } from "@/lib/stackacres/acres";
import { __grantStackAcresAcreForTest, __resetStackAcresAcresForTest } from "./stackacres-acre-store";
import { beforeEach, describe, expect, it } from "vitest";

import {
  createSoilMap,
  soilSlotTile,
  type SoilTile,
} from "@/lib/stackacres/soil";
import { STACKACRES_CROPS } from "@/lib/stackacres/catalogue";
import {
  __resetStackAcresSeedStockForTest,
  adjustStackAcresSeedStock,
} from "./stackacres-seed-store";
import {
  StackAcresRequestError,
  buyStackAcresAcre,
  moveStackAcresSoilTileGroup,
  placeStackAcresSoilTile,
  readStackAcres,
  removeStackAcresSoilTile,
  stockStackAcres,
  workStackAcresLand,
} from "./stackacres-service";
import { OVERGROWN_SQUARE, cropFieldObstaclePlacements, kitchenGardenWeedPlacements } from "@/lib/stackacres/crop-field-obstacles";
import { LAND_OBSTACLE_DEFS, landObstacle } from "@/lib/stackacres/land-clearing";
import {
  __resetStackAcresForTest,
  recordStackAcresCropFieldsUnlocked,
} from "./stackacres-store";
import {
  __resetStackAcresSoilTilesForTest,
} from "./stackacres-soil-store";
import { __resetStackAcresIntentsForTest } from "./stackacres-intent-store";
import { adjustGold, ensureProfile } from "./profile-store";
import { adjustStackAcresInventory } from "./stackacres-store";
import { SECTOR_LADDER } from "@/lib/stackacres/sectors";
import { recordStackAcresSectorCleared } from "./stackacres-store";

const T0 = new Date("2026-09-06T12:00:00.000Z");

async function funded(gold = 500_000) {
  const token = randomUUID();
  const profile = await ensureProfile(token);
  const delta = gold - profile.goldBalance;
  if (delta !== 0) await adjustGold(profile.id, delta);
  ownTheWildPatch(profile.id);
  return token;
}

async function balance(token: string): Promise<number> {
  return (await ensureProfile(token)).goldBalance;
}

async function sowingFarm(gold = 500_000) {
  __resetStackAcresSoilTilesForTest();
  const token = randomUUID();
  const profile = await ensureProfile(token);
  const delta = gold - profile.goldBalance;
  if (delta !== 0) await adjustGold(profile.id, delta);
  for (const sector of SECTOR_LADDER) {
    await recordStackAcresSectorCleared(profile.id, sector, T0);
  }
  await recordStackAcresCropFieldsUnlocked(profile.id, T0);
  ownTheWildPatch(profile.id);
  for (const crop of STACKACRES_CROPS) await adjustStackAcresSeedStock(profile.id, crop, 1000);
  return token;
}

const WILD_NEEDS = [[0, 0], [1, 0], [2, 0], [3, 0], [2, 3], [0, 4], [1, 4]] as const;
const WILD_PATCH = (() => {
  const standing = new Set(cropFieldObstaclePlacements().map((p) => `${p.tx},${p.ty}`));
  const open = (mx: number, my: number) => isWildMapTile(mx, my) && !standing.has(`${mx},${my}`);
  for (let my = 0; my < HOMESTEAD_MAP_HEIGHT; my++) {
    for (let mx = 0; mx < HOMESTEAD_MAP_WIDTH; mx++) {
      if (WILD_NEEDS.every(([dx, dy]) => open(mx + dx, my + dy))) return mapToSoilTile(mx, my);
    }
  }
  throw new Error("no clear spot out in the wild land on the Homestead");
})();

function ownTheWildPatch(profileId: string): void {
  const start = soilToMapTile(WILD_PATCH.tx, WILD_PATCH.ty);
  for (const [dx, dy] of WILD_NEEDS) {
    const acre = acreAtMapTile(start.mx + dx, start.my + dy);
    if (!acre) throw new Error("the wild patch sits outside every acre");
    __grantStackAcresAcreForTest(profileId, acre.id, "bought");
  }
}

function cropFieldTile(offset = 0) {
  return { tx: WILD_PATCH.tx + offset, ty: WILD_PATCH.ty };
}

const BARE_GRASS = (() => {
  const tiles: { tx: number; ty: number }[] = [];
  for (let my = 0; my < HOMESTEAD_MAP_HEIGHT; my++) {
    for (let mx = 0; mx < HOMESTEAD_MAP_WIDTH; mx++) {
      if (!isHoeableMapTile(mx, my) || isWildMapTile(mx, my)) continue;
      tiles.push(mapToSoilTile(mx, my));
    }
  }
  return tiles;
})();

function grassTile(at = 0) {
  if (BARE_GRASS.length === 0) throw new Error("no bare grass on the Homestead");
  return BARE_GRASS[Math.round(at * (BARE_GRASS.length - 1))];
}

const HILL_MAP_TILE = { mx: 55, my: 9 };
const POND_MAP_TILE = { mx: 30, my: 2 };

const FAR_AWAY = { tx: 10_000, ty: 10_000 };

beforeEach(() => {
  __resetStackAcresForTest();
  __resetStackAcresAcresForTest();
  __resetStackAcresSoilTilesForTest();
  __resetStackAcresSeedStockForTest();
  __resetStackAcresIntentsForTest();
});

describe("a new farm opens on bare grass", () => {
  it("has no beds at all until the player digs one", async () => {
    const token = randomUUID();
    await ensureProfile(token);

    const view = await readStackAcres(token, T0);

    expect(view.cropFieldsUnlocked).toBe(false);
    expect(view.soilTiles).toHaveLength(0);
  });

  it("lets a genuinely new player dig a bed and plant a real crop with no Gold spent", async () => {
    const token = randomUUID();
    const profile = await ensureProfile(token);
    await adjustStackAcresSeedStock(profile.id, "carrot", 1);
    const goldBefore = (await ensureProfile(token)).goldBalance;
    const tile = grassTile();

    await placeStackAcresSoilTile(token, tile, T0);
    const view = await stockStackAcres(token, { stock: "carrot", tile }, T0);

    expect(view.units.find((u) => u.stock === "carrot")?.soilSlot).toBe(0);
    expect(view.cropFieldsUnlocked).toBe(false);
    expect((await ensureProfile(token)).goldBalance).toBe(goldBefore);
  });

  it("keeps the Crop Fields shut until the acre under the bed is bought", async () => {
    const token = randomUUID();
    await ensureProfile(token);

    await expect(placeStackAcresSoilTile(token, cropFieldTile(), T0)).rejects.toThrow(ACRE_NOT_YOURS);

    expect((await readStackAcres(token, T0)).soilTiles).toHaveLength(0);
  });

  it("lets a new player break ground in the Crop Fields once they have bought the acre", async () => {
    const token = randomUUID();
    const profile = await ensureProfile(token);
    await adjustGold(profile.id, 1_000 - profile.goldBalance);
    await adjustStackAcresInventory(profile.id, "wood", 100);
    await adjustStackAcresInventory(profile.id, "stone", 100);
    const { mx, my } = soilToMapTile(cropFieldTile().tx, cropFieldTile().ty);
    await buyStackAcresAcre(token, { acreId: acreAtMapTile(mx, my)!.id }, T0);

    const view = await placeStackAcresSoilTile(token, cropFieldTile(), T0);

    expect(view.soilTiles.some((t) => t.origin === "purchased")).toBe(true);
  });
});

describe("clearing the Crop Fields -- the first bed IS the unlock", () => {
  it("lays a bed out there with no unlock, no modal and no 15,000 Gold", async () => {
    const token = await funded();
    expect((await readStackAcres(token, T0)).cropFieldsUnlocked).toBe(false);
    const goldBefore = await balance(token);

    const view = await placeStackAcresSoilTile(token, cropFieldTile(), T0);

    expect(view.cropFieldsUnlocked).toBe(true);
    expect(await balance(token)).toBe(goldBefore);
  });

  it("sows a crop out there straight after, with nothing else unlocked", async () => {
    const token = await funded();
    const profile = await ensureProfile(token);
    await adjustStackAcresSeedStock(profile.id, "carrot", 1);
    const tile = cropFieldTile();
    await placeStackAcresSoilTile(token, tile, T0);

    const view = await stockStackAcres(token, { stock: "carrot", tile }, T0);

    expect(view.units.some((unit) => unit.stock === "carrot")).toBe(true);
  });

  it("keeps the Crop Fields once cleared, even if every bed is lifted again", async () => {
    const token = await funded();
    const tile = cropFieldTile();
    await placeStackAcresSoilTile(token, tile, T0);

    const view = await removeStackAcresSoilTile(token, tile, T0);

    expect(view.cropFieldsUnlocked).toBe(true);
  });
});

describe("placeStackAcresSoilTile: breaking ground is free", () => {
  it("lays a bed and moves no Gold", async () => {
    const token = await funded();
    const start = await balance(token);
    const { tx, ty } = cropFieldTile();

    const view = await placeStackAcresSoilTile(token, { tx, ty }, T0);

    expect(await balance(token)).toBe(start);
    expect(
      view.soilTiles.some((t) => t.tx === tx && t.ty === ty && t.origin === "purchased"),
    ).toBe(true);
  });

  it("refuses a second bed on an occupied coordinate", async () => {
    const token = await funded();
    const { tx, ty } = cropFieldTile();
    await placeStackAcresSoilTile(token, { tx, ty }, T0);

    await expect(placeStackAcresSoilTile(token, { tx, ty }, T0)).rejects.toBeInstanceOf(
      StackAcresRequestError,
    );

    const view = await readStackAcres(token, T0);
    expect(view.soilTiles.filter((t) => t.tx === tx && t.ty === ty)).toHaveLength(1);
  });

  it("refuses a tile off the Homestead entirely", async () => {
    const token = await funded();
    const start = await balance(token);

    await expect(placeStackAcresSoilTile(token, FAR_AWAY, T0)).rejects.toBeInstanceOf(
      StackAcresRequestError,
    );

    expect(await balance(token)).toBe(start);
  });
});

describe("removeStackAcresSoilTile", () => {
  it("removes a purchased tile and refunds nothing", async () => {
    const token = await funded();
    const { tx, ty } = cropFieldTile();
    await placeStackAcresSoilTile(token, { tx, ty }, T0);
    const afterPlace = await balance(token);

    const view = await removeStackAcresSoilTile(token, { tx, ty }, T0);

    expect(await balance(token)).toBe(afterPlace);
    expect(view.soilTiles.some((tile) => tile.tx === tx && tile.ty === ty)).toBe(false);
  });

  it("refuses a coordinate with nothing on it", async () => {
    const token = await funded();
    await expect(
      removeStackAcresSoilTile(token, FAR_AWAY, T0),
    ).rejects.toBeInstanceOf(StackAcresRequestError);
  });

  it("takes the crop standing on the bed with it, no refund of its seed", async () => {
    const token = await sowingFarm();
    const { tx, ty } = cropFieldTile();
    await placeStackAcresSoilTile(token, { tx, ty }, T0);
    const crop = STACKACRES_CROPS[0];
    const sown = await stockStackAcres(token, { stock: crop, tile: { tx, ty } }, T0);
    const planted = sown.units.find((unit) => unit.stock === crop);
    expect(planted?.soilSlot).not.toBeNull();
    const afterSow = await balance(token);

    const view = await removeStackAcresSoilTile(token, { tx, ty }, T0);

    expect(view.soilTiles.some((tile) => tile.tx === tx && tile.ty === ty)).toBe(false);
    expect(view.units.some((unit) => unit.id === planted?.id)).toBe(false);
    expect(await balance(token)).toBe(afterSow);
  });

  it("leaves an unrelated crop alone when a different bed is lifted", async () => {
    const token = await sowingFarm();
    const bedA = cropFieldTile(0);
    const bedB = cropFieldTile(1);
    await placeStackAcresSoilTile(token, bedA, T0);
    await placeStackAcresSoilTile(token, bedB, T0);
    const crop = STACKACRES_CROPS[0];
    const sown = await stockStackAcres(token, { stock: crop, tile: bedA }, T0);
    const planted = sown.units.find((unit) => unit.stock === crop);

    const view = await removeStackAcresSoilTile(token, bedB, T0);

    expect(view.units.some((unit) => unit.id === planted?.id)).toBe(true);
  });

  // A slot was once an index into the bed list, so lifting a bed slid every later crop onto the next bed.
  it("leaves every other crop standing on the same bed when one is lifted", async () => {
    const token = await sowingFarm();
    const beds = [cropFieldTile(0), cropFieldTile(1), cropFieldTile(2), cropFieldTile(3)];
    for (const bed of beds) await placeStackAcresSoilTile(token, bed, T0);

    const sownIds: string[] = [];
    for (let i = 1; i < beds.length; i += 1) {
      const crop = STACKACRES_CROPS[i % STACKACRES_CROPS.length];
      const sown = await stockStackAcres(token, { stock: crop, tile: beds[i] }, T0);
      const planted = sown.units.find((unit) => !sownIds.includes(unit.id) && unit.soilSlot !== null);
      expect(planted).toBeDefined();
      sownIds.push(planted!.id);
    }

    const where = (view: { units: readonly { id: string; soilSlot: number | null }[]; soilTiles: readonly SoilTile[] }) => {
      const soil = createSoilMap([...view.soilTiles]);
      return sownIds.map((id) => {
        const unit = view.units.find((u) => u.id === id);
        const tile = unit?.soilSlot == null ? null : soilSlotTile(soil, unit.soilSlot);
        return tile === null || tile === undefined ? null : { tx: tile.tx, ty: tile.ty };
      });
    };

    const before = where(await readStackAcres(token, T0));
    expect(before).toEqual([beds[1], beds[2], beds[3]].map(({ tx, ty }) => ({ tx, ty })));

    const after = where(await removeStackAcresSoilTile(token, beds[0], T0));

    expect(after).toEqual(before);
  });
});

describe("moveStackAcresSoilTileGroup", () => {
  it("moves a bed to a bare coordinate and refunds/spends nothing", async () => {
    const token = await funded();
    const from = cropFieldTile();
    await placeStackAcresSoilTile(token, from, T0);
    const afterPlace = await balance(token);
    const to = { tx: from.tx + 1, ty: from.ty };

    const view = await moveStackAcresSoilTileGroup(token, { tx: from.tx, ty: from.ty, toTx: to.tx, toTy: to.ty }, T0);

    expect(view.soilTiles.some((tile) => tile.tx === from.tx && tile.ty === from.ty)).toBe(false);
    expect(view.soilTiles.some((tile) => tile.tx === to.tx && tile.ty === to.ty)).toBe(true);
    expect(await balance(token)).toBe(afterPlace);
  });

  it("carries the bed's crop with it -- same unit, same soilSlot, no removal", async () => {
    const token = await sowingFarm();
    const from = cropFieldTile();
    await placeStackAcresSoilTile(token, from, T0);
    const crop = STACKACRES_CROPS[0];
    const sown = await stockStackAcres(token, { stock: crop, tile: from }, T0);
    const planted = sown.units.find((unit) => unit.stock === crop);
    expect(planted?.soilSlot).not.toBeNull();
    const to = { tx: from.tx + 2, ty: from.ty + 3 };

    const view = await moveStackAcresSoilTileGroup(token, { tx: from.tx, ty: from.ty, toTx: to.tx, toTy: to.ty }, T0);

    const stillThere = view.units.find((unit) => unit.id === planted?.id);
    expect(stillThere).toBeDefined();
    expect(stillThere?.soilSlot).toBe(planted?.soilSlot);
  });

  it("moves the whole contiguous group by the same offset, not just the tapped tile", async () => {
    const token = await funded();
    const anchor = cropFieldTile();
    const neighbour = { tx: anchor.tx + 1, ty: anchor.ty };
    await placeStackAcresSoilTile(token, anchor, T0);
    await placeStackAcresSoilTile(token, neighbour, T0);
    const dx = 0;
    const dy = 4;

    const view = await moveStackAcresSoilTileGroup(
      token,
      { tx: anchor.tx, ty: anchor.ty, toTx: anchor.tx + dx, toTy: anchor.ty + dy },
      T0,
    );

    expect(view.soilTiles.some((t) => t.tx === anchor.tx && t.ty === anchor.ty)).toBe(false);
    expect(view.soilTiles.some((t) => t.tx === neighbour.tx && t.ty === neighbour.ty)).toBe(false);
    expect(view.soilTiles.some((t) => t.tx === anchor.tx + dx && t.ty === anchor.ty + dy)).toBe(true);
    expect(view.soilTiles.some((t) => t.tx === neighbour.tx + dx && t.ty === neighbour.ty + dy)).toBe(true);
  });

  it("refuses a seed coordinate with no bed", async () => {
    const token = await funded();
    await expect(
      moveStackAcresSoilTileGroup(token, { tx: FAR_AWAY.tx, ty: FAR_AWAY.ty, toTx: FAR_AWAY.tx + 1, toTy: FAR_AWAY.ty }, T0),
    ).rejects.toBeInstanceOf(StackAcresRequestError);
  });

  it("refuses a destination already held by another bed", async () => {
    const token = await funded();
    const bedA = cropFieldTile(0);
    const bedB = cropFieldTile(3);
    await placeStackAcresSoilTile(token, bedA, T0);
    await placeStackAcresSoilTile(token, bedB, T0);

    await expect(
      moveStackAcresSoilTileGroup(token, { tx: bedA.tx, ty: bedA.ty, toTx: bedB.tx, toTy: bedB.ty }, T0),
    ).rejects.toBeInstanceOf(StackAcresRequestError);
    const view = await readStackAcres(token, T0);
    expect(view.soilTiles.some((t) => t.tx === bedA.tx && t.ty === bedA.ty)).toBe(true);
    expect(view.soilTiles.some((t) => t.tx === bedB.tx && t.ty === bedB.ty)).toBe(true);
  });

  it("refuses a destination outside the Crop Fields", async () => {
    const token = await funded();
    const from = cropFieldTile();
    await expect(
      moveStackAcresSoilTileGroup(token, { tx: from.tx, ty: from.ty, toTx: FAR_AWAY.tx, toTy: FAR_AWAY.ty }, T0),
    ).rejects.toBeInstanceOf(StackAcresRequestError);
  });

  it("refuses tapping the same spot as the destination", async () => {
    const token = await funded();
    const from = cropFieldTile();
    await placeStackAcresSoilTile(token, from, T0);
    await expect(
      moveStackAcresSoilTileGroup(token, { tx: from.tx, ty: from.ty, toTx: from.tx, toTy: from.ty }, T0),
    ).rejects.toBeInstanceOf(StackAcresRequestError);
  });
});

describe("stockStackAcres — plants the bed the player actually tapped", () => {
  it("lands on the named tile rather than the lowest free slot", async () => {
    const token = await sowingFarm();
    const bedA = cropFieldTile(0);
    const bedB = cropFieldTile(1);
    const bedC = cropFieldTile(2);
    await placeStackAcresSoilTile(token, bedA, T0);
    await placeStackAcresSoilTile(token, bedB, T0);
    await placeStackAcresSoilTile(token, bedC, T0);

    await stockStackAcres(token, { stock: "corn" }, T0);

    const view = await stockStackAcres(token, { stock: "corn", tile: bedC }, T0);
    const named = view.units.filter((u) => u.stock === "corn").at(-1)!;
    expect(named.soilSlot).toBe(2);
  });

  it("falls back to the lowest free slot when the named tile has no bed", async () => {
    const token = await sowingFarm();
    await placeStackAcresSoilTile(token, cropFieldTile(), T0);

    const view = await stockStackAcres(token, { stock: "corn", tile: FAR_AWAY }, T0);
    const unit = view.units.filter((u) => u.stock === "corn").at(-1)!;
    expect(unit.soilSlot).toBe(0);
  });

  it("falls back to the lowest free slot when the named tile is already standing on", async () => {
    const token = await sowingFarm();
    const bedA = cropFieldTile(0);
    const bedB = cropFieldTile(1);
    await placeStackAcresSoilTile(token, bedA, T0);
    await placeStackAcresSoilTile(token, bedB, T0);

    await stockStackAcres(token, { stock: "corn", tile: bedA }, T0);
    const view = await stockStackAcres(token, { stock: "corn", tile: bedA }, T0);
    const second = view.units.filter((u) => u.stock === "corn").at(-1)!;
    expect(second.soilSlot).toBe(1);
  });
});

describe("the hoe works on any grass on the Homestead", () => {
  it("lays a bed on bare grass and moves no Gold", async () => {
    const token = await funded();
    const goldBefore = await balance(token);
    const tile = grassTile();

    const view = await placeStackAcresSoilTile(token, tile, T0);

    expect(view.soilTiles.some((t) => t.tx === tile.tx && t.ty === tile.ty)).toBe(true);
    expect(await balance(token)).toBe(goldBefore);
  });

  it("does NOT clear the Crop Fields -- that milestone is for ground broken out there", async () => {
    const token = await funded();

    const view = await placeStackAcresSoilTile(token, grassTile(), T0);

    expect(view.cropFieldsUnlocked).toBe(false);
  });

  it("takes a crop straight away, with no Crop Fields and nothing else unlocked", async () => {
    const token = await funded();
    const profile = await ensureProfile(token);
    await adjustStackAcresSeedStock(profile.id, "carrot", 1);
    const tile = grassTile();
    await placeStackAcresSoilTile(token, tile, T0);

    const view = await stockStackAcres(token, { stock: "carrot", tile }, T0);

    expect(view.units.some((u) => u.stock === "carrot")).toBe(true);
    expect(view.cropFieldsUnlocked).toBe(false);
  });

  it("refuses the hill and the pond", async () => {
    const token = await funded();
    for (const { mx, my } of [HILL_MAP_TILE, POND_MAP_TILE]) {
      expect(isHoeableMapTile(mx, my)).toBe(false);
      await expect(placeStackAcresSoilTile(token, mapToSoilTile(mx, my), T0)).rejects.toBeInstanceOf(
        StackAcresRequestError,
      );
    }
  });
});

describe("the Crop Fields start overgrown", () => {
  beforeEach(() => {
    __resetStackAcresForTest();
    __resetStackAcresSoilTilesForTest();
  });

  const [first] = cropFieldObstaclePlacements();
  const square = mapToSoilTile(first.tx, first.ty);

  const ownFirstSquare = async (token: string) => {
    const acre = acreAtMapTile(first.tx, first.ty);
    if (!acre) throw new Error("the first obstacle sits outside every acre");
    __grantStackAcresAcreForTest((await ensureProfile(token)).id, acre.id, "bought");
  };

  it("refuses to break a bed where something still stands", async () => {
    const token = await funded();
    await ownFirstSquare(token);
    await expect(placeStackAcresSoilTile(token, square, T0)).rejects.toThrow(OVERGROWN_SQUARE);
  });

  it("breaks the bed once that square is cleared, and the clearing pays the barn", async () => {
    const token = await funded();
    await ownFirstSquare(token);
    const obstacle = landObstacle(first.id)!;
    let result = null;
    for (let swing = 0; swing < LAND_OBSTACLE_DEFS[obstacle.kind].hits; swing += 1) {
      result = await workStackAcresLand(token, first.id, T0);
    }
    expect(result?.landCleared).toMatchObject({ ground: "cropfields", cleared: true, sectorOpened: false });
    const view = await placeStackAcresSoilTile(token, square, T0);
    expect(view.soilTiles.some((tile) => tile.tx === square.tx && tile.ty === square.ty)).toBe(true);
  });
});

describe("Ray's Kitchen Garden", () => {
  it("starts with no stock and lets the player clear the weeds and plant on the grass", async () => {
    const token = randomUUID();
    const initial = await readStackAcres(token, T0);
    expect(initial.units).toEqual([]);
    expect(initial.soilTiles).toEqual([]);

    const weed = kitchenGardenWeedPlacements[0];
    const square = mapToSoilTile(weed.tx, weed.ty);
    await expect(placeStackAcresSoilTile(token, square, T0)).rejects.toThrow(OVERGROWN_SQUARE);
    for (let hit = 0; hit < LAND_OBSTACLE_DEFS.scrub.hits; hit += 1) {
      await workStackAcresLand(token, weed.id, T0);
    }

    const reloaded = await readStackAcres(token, T0);
    expect(reloaded.landObstacles.find(({ id }) => id === weed.id)?.cleared).toBe(true);
    const replanted = await placeStackAcresSoilTile(token, square, T0);
    expect(replanted.soilTiles).toEqual([expect.objectContaining(square)]);
    expect(replanted.cropFieldsUnlocked).toBe(false);
  });
});
