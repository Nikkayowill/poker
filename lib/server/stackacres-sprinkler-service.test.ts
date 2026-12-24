import { STACKACRES_DAY_MS } from "@/lib/stackacres/clock";
import { randomUUID } from "crypto";
import { beforeEach, describe, expect, it } from "vitest";
import { isHoeableMapTile, isWildMapTile, mapToSoilTile } from "@/lib/stackacres/hoeable";
import { HOMESTEAD_MAP_HEIGHT, HOMESTEAD_MAP_WIDTH } from "@/lib/stackacres/homestead-ground";
import { SPRINKLER_DEFS, SPRINKLER_NOT_HERE, sprinklerNeeds } from "@/lib/stackacres/sprinklers";
import { ensureProfile } from "./profile-store";
import { __resetStackAcresFencesForTest } from "./stackacres-fence-store";
import { __resetStackAcresSoilTilesForTest } from "./stackacres-soil-store";
import { __resetStackAcresSprinklersForTest } from "./stackacres-sprinkler-store";
import {
  moveStackAcresSoilTileGroup,
  placeStackAcresFencePiece,
  placeStackAcresSoilTile,
  placeStackAcresSprinklerPiece,
  readStackAcres,
  removeStackAcresSprinklerPiece,
  stockStackAcres,
} from "./stackacres-service";
import { adjustStackAcresSeedStock } from "./stackacres-seed-store";
import { __resetStackAcresForTest, adjustStackAcresInventory } from "./stackacres-store";

const T0 = new Date("2026-12-12T12:00:00.000Z");

/** Three open grass squares in a row, and a square that is not grass. */
function squares(): { grass: { tx: number; ty: number }; road: { tx: number; ty: number } } {
  let grass: { tx: number; ty: number } | null = null;
  let road: { tx: number; ty: number } | null = null;
  for (let ty = 0; ty < HOMESTEAD_MAP_HEIGHT; ty += 1) {
    for (let tx = 0; tx < HOMESTEAD_MAP_WIDTH - 2; tx += 1) {
      const yard = (x: number) => isHoeableMapTile(x, ty) && !isWildMapTile(x, ty);
      if (!grass && yard(tx) && yard(tx + 1) && yard(tx + 2)) {
        grass = { tx, ty };
      }
      if (!road && ty > 40 && !isHoeableMapTile(tx, ty)) road = { tx, ty };
    }
  }
  if (!grass || !road) throw new Error("no such square");
  return { grass, road };
}
const { grass: GRASS, road: ROAD } = squares();
const soilOf = (map: { tx: number; ty: number }) => mapToSoilTile(map.tx, map.ty);

async function farmWith(wood: number, stone: number) {
  const token = randomUUID();
  const profile = await ensureProfile(token);
  if (wood > 0) await adjustStackAcresInventory(profile.id, "wood", wood);
  if (stone > 0) await adjustStackAcresInventory(profile.id, "stone", stone);
  return token;
}

describe("sprinklers the player builds", () => {
  beforeEach(() => {
    __resetStackAcresForTest();
    __resetStackAcresSoilTilesForTest();
    __resetStackAcresFencesForTest();
    __resetStackAcresSprinklersForTest();
  });

  it("puts one up for its Wood and gives it all back when it comes up", async () => {
    const token = await farmWith(20, 0);
    const spot = soilOf(GRASS);
    const up = await placeStackAcresSprinklerPiece(token, { ...spot, kind: "wooden" }, T0);
    expect(up.sprinklers).toEqual([{ ...spot, kind: "wooden" }]);
    expect(up.inventory.wood).toBe(20 - SPRINKLER_DEFS.wooden.wood);
    const down = await removeStackAcresSprinklerPiece(token, spot, T0);
    expect(down.sprinklers).toEqual([]);
    expect(down.inventory.wood).toBe(20);
  });

  it("takes Wood and Stone for the stone kind, and hands both back", async () => {
    const token = await farmWith(10, 20);
    const spot = soilOf(GRASS);
    const up = await placeStackAcresSprinklerPiece(token, { ...spot, kind: "stone" }, T0);
    expect(up.inventory.wood).toBe(10 - SPRINKLER_DEFS.stone.wood);
    expect(up.inventory.stone).toBe(20 - SPRINKLER_DEFS.stone.stone);
    const down = await removeStackAcresSprinklerPiece(token, spot, T0);
    expect(down.inventory.wood).toBe(10);
    expect(down.inventory.stone).toBe(20);
  });

  it("spends nothing when the Stone is short", async () => {
    const token = await farmWith(10, 3);
    await expect(placeStackAcresSprinklerPiece(token, { ...soilOf(GRASS), kind: "stone" }, T0)).rejects.toThrow(
      sprinklerNeeds("stone"),
    );
    const view = await readStackAcres(token, T0);
    expect(view.sprinklers).toEqual([]);
    expect(view.inventory.wood).toBe(10);
    expect(view.inventory.stone).toBe(3);
  });

  it("refuses off the grass and takes nothing for a kind it does not know", async () => {
    const token = await farmWith(20, 0);
    await expect(placeStackAcresSprinklerPiece(token, { ...soilOf(ROAD), kind: "wooden" }, T0)).rejects.toThrow(
      SPRINKLER_NOT_HERE,
    );
    await expect(placeStackAcresSprinklerPiece(token, { ...soilOf(GRASS), kind: "golden" }, T0)).rejects.toThrow();
  });

  it("pays nothing back for one that was never there", async () => {
    const token = await farmWith(20, 0);
    const view = await removeStackAcresSprinklerPiece(token, soilOf(GRASS), T0);
    expect(view.inventory.wood).toBe(20);
  });

  it("will not stand on a bed, a fence piece or another sprinkler, and none will go on it", async () => {
    const token = await farmWith(60, 0);
    const bed = { tx: GRASS.tx + 1, ty: GRASS.ty };
    await placeStackAcresSoilTile(token, soilOf(bed), T0);
    await expect(placeStackAcresSprinklerPiece(token, { ...soilOf(bed), kind: "wooden" }, T0)).rejects.toThrow();

    const fenced = { tx: GRASS.tx + 2, ty: GRASS.ty };
    await placeStackAcresFencePiece(token, fenced, T0);
    await expect(placeStackAcresSprinklerPiece(token, { ...soilOf(fenced), kind: "wooden" }, T0)).rejects.toThrow();

    await placeStackAcresSprinklerPiece(token, { ...soilOf(GRASS), kind: "wooden" }, T0);
    await expect(placeStackAcresSprinklerPiece(token, { ...soilOf(GRASS), kind: "stone" }, T0)).rejects.toThrow();
    await expect(placeStackAcresFencePiece(token, GRASS, T0)).rejects.toThrow("sprinkler");
    await expect(placeStackAcresSoilTile(token, soilOf(GRASS), T0)).rejects.toThrow("sprinkler");
  });

  it("keeps a crop on a covered bed from drying, and lets it dry again once the sprinkler is picked up", async () => {
    const token = randomUUID();
    const profile = await ensureProfile(token);
    await adjustStackAcresInventory(profile.id, "wood", 20);
    await adjustStackAcresSeedStock(profile.id, "tomato", 2);
    const bed = soilOf({ tx: GRASS.tx + 1, ty: GRASS.ty });
    const far = soilOf({ tx: GRASS.tx + 2, ty: GRASS.ty });
    await placeStackAcresSoilTile(token, bed, T0);
    await placeStackAcresSoilTile(token, far, T0);
    await stockStackAcres(token, { stock: "tomato", tile: bed }, T0);
    await stockStackAcres(token, { stock: "tomato", tile: far }, T0);
    await placeStackAcresSprinklerPiece(token, { ...soilOf(GRASS), kind: "wooden" }, T0);

    // The next morning the soil by the sprinkler is wet and has grown a day. The other bed is dry and has not.
    const later = new Date(T0.getTime() + STACKACRES_DAY_MS);
    const tomatoes = (await readStackAcres(token, later)).units.filter((unit) => unit.stock === "tomato");
    expect(tomatoes).toHaveLength(2);
    expect(tomatoes.filter((unit) => unit.state === "dry")).toHaveLength(1);
    expect(tomatoes.filter((unit) => unit.selfWatering)).toHaveLength(1);
    expect(Math.max(...tomatoes.map((unit) => unit.daysGrown ?? 0))).toBe(1);

    // Picked up, the bed keeps what it grew and is dry again the morning after.
    await removeStackAcresSprinklerPiece(token, soilOf(GRASS), later);
    const after = await readStackAcres(token, new Date(later.getTime() + STACKACRES_DAY_MS));
    expect(after.units.filter((unit) => unit.stock === "tomato" && unit.state === "dry")).toHaveLength(2);
    expect(Math.max(...after.units.map((unit) => unit.daysGrown ?? 0))).toBe(2);
  });

  it("preserves growth when a bed moves off irrigation and only resumes it when moved back", async () => {
    const token = await farmWith(20, 0);
    const profile = await ensureProfile(token);
    await adjustStackAcresSeedStock(profile.id, "tomato", 1);
    const covered = soilOf({ tx: GRASS.tx + 1, ty: GRASS.ty });
    const dry = soilOf({ tx: GRASS.tx + 2, ty: GRASS.ty });
    await placeStackAcresSoilTile(token, covered, T0);
    await stockStackAcres(token, { stock: "tomato", tile: covered }, T0);
    await placeStackAcresSprinklerPiece(token, { ...soilOf(GRASS), kind: "wooden" }, T0);

    const afterDays = (days: number) => new Date(T0.getTime() + days * STACKACRES_DAY_MS);
    const away = await moveStackAcresSoilTileGroup(token, { ...covered, toTx: dry.tx, toTy: dry.ty }, afterDays(2));
    expect(away.units[0]).toMatchObject({ daysGrown: 2, selfWatering: false, isWatered: true });
    const back = await moveStackAcresSoilTileGroup(token, { ...dry, toTx: covered.tx, toTy: covered.ty }, afterDays(5));
    expect(back.units[0]).toMatchObject({ daysGrown: 3, selfWatering: true });
    expect((await readStackAcres(token, afterDays(6))).units[0].daysGrown).toBe(4);
  });
});
