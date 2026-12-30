import { adjustStackAcresSeedStock } from "./stackacres-seed-store";
import { cropFieldObstacleKeys } from "@/lib/stackacres/crop-field-obstacles";
import { randomUUID } from "crypto";
import { beforeEach, describe, expect, it } from "vitest";
import { GREENHOUSE_BUILD_COST, GREENHOUSE_BUILD_GOLD } from "@/lib/stackacres/greenhouse";
import {
  GREENHOUSE_PROBLEM_MESSAGES,
  greenhouseDoor,
  greenhousePlacementProblem,
  type GreenhouseSite,
} from "@/lib/stackacres/greenhouse-site";
import { HOMESTEAD_MAP_HEIGHT, HOMESTEAD_MAP_WIDTH } from "@/lib/stackacres/homestead-ground";
import { mapToSoilTile } from "@/lib/stackacres/hoeable";
import { adjustGold, ensureProfile } from "./profile-store";
import { __resetStackAcresFencesForTest } from "./stackacres-fence-store";
import { __resetStackAcresSoilTilesForTest } from "./stackacres-soil-store";
import {
  buildStackAcresGreenhouse,
  placeStackAcresFencePiece,
  placeStackAcresSoilTile,
  placeStackAcresSprinklerPiece,
  readStackAcres,
  stockStackAcresGreenhouse,
} from "./stackacres-service";
import { __resetStackAcresForTest, adjustStackAcresInventory } from "./stackacres-store";

const T0 = new Date("2026-12-12T12:00:00.000Z");
const EMPTY = { debris: cropFieldObstacleKeys(new Set()), beds: new Set<string>(), fences: new Set<string>(), animals: new Set<string>(), buildings: new Set<string>() };

function openSites(): GreenhouseSite[] {
  const sites: GreenhouseSite[] = [];
  for (let ty = 0; ty < HOMESTEAD_MAP_HEIGHT; ty += 1) {
    for (let tx = 0; tx < HOMESTEAD_MAP_WIDTH; tx += 1) if (greenhousePlacementProblem({ tx, ty }, EMPTY) === null) sites.push({ tx, ty });
  }
  return sites;
}
const SITE = openSites()[0];
const OTHER = openSites().find((site) => Math.abs(site.tx - SITE.tx) > 10 || Math.abs(site.ty - SITE.ty) > 8);
if (!OTHER) throw new Error("no second yard site");

async function farm({ gold = 50_000, flour = 20, cloth = 12 } = {}) {
  const token = randomUUID();
  const profile = await ensureProfile(token);
  if (gold !== profile.goldBalance) await adjustGold(profile.id, gold - profile.goldBalance);
  if (flour > 0) await adjustStackAcresInventory(profile.id, "flour", flour);
  if (cloth > 0) await adjustStackAcresInventory(profile.id, "cloth", cloth);
  return { token, id: profile.id };
}

const goldOf = async (token: string) => (await ensureProfile(token)).goldBalance;

describe("building the Greenhouse where the player chose", () => {
  beforeEach(() => {
    __resetStackAcresForTest();
    __resetStackAcresSoilTilesForTest();
    __resetStackAcresFencesForTest();
  });

  it("starts with none, then stands on the chosen square for Gold and materials", async () => {
    const { token } = await farm();
    expect((await readStackAcres(token, T0)).greenhouse).toBeNull();

    const view = await buildStackAcresGreenhouse(token, SITE, T0);
    expect(view.greenhouse).toEqual(SITE);
    expect(await goldOf(token)).toBe(50_000 - GREENHOUSE_BUILD_GOLD);
    expect(view.inventory.flour ?? 0).toBe(0);
    expect(view.inventory.cloth ?? 0).toBe(0);
    expect((await readStackAcres(token, T0)).greenhouse).toEqual(SITE);
  });

  it("charges nothing when the Gold is short", async () => {
    const { token } = await farm({ gold: GREENHOUSE_BUILD_GOLD - 1 });
    await expect(buildStackAcresGreenhouse(token, SITE, T0)).rejects.toThrow("Gold");
    expect(await goldOf(token)).toBe(GREENHOUSE_BUILD_GOLD - 1);
    expect((await readStackAcres(token, T0)).greenhouse).toBeNull();
  });

  it("charges nothing when a material is short", async () => {
    const { token, id } = await farm({ cloth: GREENHOUSE_BUILD_COST.cloth - 1 });
    await expect(buildStackAcresGreenhouse(token, SITE, T0)).rejects.toThrow("cloth");
    expect(await goldOf(token)).toBe(50_000);
    expect((await readStackAcres(token, T0)).inventory.flour).toBe(GREENHOUSE_BUILD_COST.flour);
    expect(id).toBeTruthy();
  });

  it("is one per farm, and a second try spends nothing", async () => {
    const { token, id } = await farm();
    await buildStackAcresGreenhouse(token, SITE, T0);
    await adjustStackAcresInventory(id, "flour", 20);
    await adjustStackAcresInventory(id, "cloth", 12);
    await expect(buildStackAcresGreenhouse(token, OTHER, T0)).rejects.toThrow("already stands");
    expect(await goldOf(token)).toBe(50_000 - GREENHOUSE_BUILD_GOLD);
    expect((await readStackAcres(token, T0)).greenhouse).toEqual(SITE);
  });

  it("gives the Gold back, once, to the build that loses a race", async () => {
    const { token } = await farm({ flour: 40, cloth: 24 });
    const results = await Promise.allSettled([buildStackAcresGreenhouse(token, SITE, T0), buildStackAcresGreenhouse(token, OTHER, T0)]);
    expect(results.filter((result) => result.status === "fulfilled")).toHaveLength(1);
    expect(await goldOf(token)).toBe(50_000 - GREENHOUSE_BUILD_GOLD);
    const stands = (await readStackAcres(token, T0)).greenhouse;
    expect(stands).not.toBeNull();
    expect((await readStackAcres(token, T0)).inventory.flour).toBe(40 - GREENHOUSE_BUILD_COST.flour);
  });

  it("refuses a square that is not open yard grass, without taking anything", async () => {
    const { token } = await farm();
    await expect(buildStackAcresGreenhouse(token, { tx: -1, ty: 3 }, T0)).rejects.toThrow(GREENHOUSE_PROBLEM_MESSAGES.ground);
    expect(await goldOf(token)).toBe(50_000);
    expect((await readStackAcres(token, T0)).inventory.flour).toBe(GREENHOUSE_BUILD_COST.flour);
  });

  it("refuses over a bed or a fence", async () => {
    const { token, id } = await farm();
    await adjustStackAcresInventory(id, "wood", 10);
    const inside = { tx: SITE.tx + 1, ty: SITE.ty + 1 };
    await placeStackAcresSoilTile(token, mapToSoilTile(inside.tx, inside.ty), T0);
    await expect(buildStackAcresGreenhouse(token, SITE, T0)).rejects.toThrow(GREENHOUSE_PROBLEM_MESSAGES.bed);

    const door = greenhouseDoor(OTHER);
    await placeStackAcresFencePiece(token, door, T0);
    await expect(buildStackAcresGreenhouse(token, OTHER, T0)).rejects.toThrow(GREENHOUSE_PROBLEM_MESSAGES.door);
    expect(await goldOf(token)).toBe(50_000);
  });

  it("keeps beds, fences and sprinklers off the square once it stands", async () => {
    const { token, id } = await farm();
    await adjustStackAcresInventory(id, "wood", 10);
    await buildStackAcresGreenhouse(token, SITE, T0);
    const inside = { tx: SITE.tx + 2, ty: SITE.ty + 2 };
    await expect(placeStackAcresSoilTile(token, mapToSoilTile(inside.tx, inside.ty), T0)).rejects.toThrow("Greenhouse");
    await expect(placeStackAcresFencePiece(token, inside, T0)).rejects.toThrow("Greenhouse");
    await expect(
      placeStackAcresSprinklerPiece(token, { ...mapToSoilTile(inside.tx, inside.ty), kind: "wooden" }, T0),
    ).rejects.toThrow("Greenhouse");
  });
});

describe("sowing the Greenhouse in one go", () => {
  it("fills what is empty, spends one seed a bed and never goes past the last", async () => {
    const { token, id } = await farm();
    await adjustStackAcresSeedStock(id, "lettuce", 9);
    await expect(stockStackAcresGreenhouse(token, { stock: "lettuce", beds: 6 }, T0)).rejects.toThrow("Build the Greenhouse first");
    await buildStackAcresGreenhouse(token, SITE, T0);
    expect((await stockStackAcresGreenhouse(token, { stock: "lettuce", beds: 4 }, T0)).units.filter((unit) => unit.housedIn === "greenhouse")).toHaveLength(4);
    const full = await stockStackAcresGreenhouse(token, { stock: "lettuce", beds: 6 }, T0);
    expect(full.units.filter((unit) => unit.housedIn === "greenhouse")).toHaveLength(6);
    expect(full.seedStock.lettuce).toBe(3);
    await expect(stockStackAcresGreenhouse(token, { stock: "lettuce", beds: 2 }, T0)).rejects.toThrow(/full/i);
    expect((await readStackAcres(token, T0)).seedStock.lettuce).toBe(3);
  });

  it("sows what there is seed for, and refuses when there is none or it is no crop", async () => {
    const { token, id } = await farm();
    await buildStackAcresGreenhouse(token, SITE, T0);
    await adjustStackAcresSeedStock(id, "lettuce", 2);
    expect((await stockStackAcresGreenhouse(token, { stock: "lettuce", beds: 6 }, T0)).units.filter((unit) => unit.housedIn === "greenhouse")).toHaveLength(2);
    await expect(stockStackAcresGreenhouse(token, { stock: "lettuce", beds: 4 }, T0)).rejects.toThrow("no Lettuce seeds");
    await expect(stockStackAcresGreenhouse(token, { stock: "hen", beds: 2 }, T0)).rejects.toThrow("only houses crops");
  });
});
