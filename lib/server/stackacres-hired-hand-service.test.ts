import { randomUUID } from "crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { STACKACRES_DAY_MS } from "@/lib/stackacres/clock";
import {
  HIRED_HAND_BEDS_TO_HIRE,
  HIRED_HAND_CANT_PAY,
  HIRED_HAND_CHORES_EVERY_MS,
  HIRED_HAND_DAILY_WAGE,
  HIRED_HAND_NOT_ENOUGH_BEDS,
  outOfSeedLine,
} from "@/lib/stackacres/hired-hand";
import { mapToSoilTile } from "@/lib/stackacres/hoeable";
import { layoutFingerprint } from "@/lib/stackacres/empire-buildings";
import { placeStackAcresFence, removeStackAcresFence } from "./stackacres-fence-store";
import { placeEmpireBuilding, pickUpEmpireBuilding } from "./stackacres-empire-building-store";
import { adjustGold, ensureProfile } from "./profile-store";
import { __resetStackAcresHiredHandForTest, readStackAcresHiredHand } from "./stackacres-hired-hand-store";
import { __resetStackAcresIntentsForTest } from "./stackacres-intent-store";
import { __resetStackAcresRevisionsForTest } from "./stackacres-revision-store";
import { __resetStackAcresSeedStockForTest, adjustStackAcresSeedStock, readStackAcresSeedStock } from "./stackacres-seed-store";
import {
  StackAcresRequestError,
  dismissStackAcresHand,
  hireStackAcresHand,
  readStackAcres,
  runStackAcresHiredHand,
  stockStackAcres,
  stockStackAcresGreenhouse,
  waterStackAcres,
} from "./stackacres-service";
import { __resetStackAcresSoilTilesForTest, placeStackAcresSoilTile } from "./stackacres-soil-store";
import {
  __resetStackAcresForTest,
  adjustStackAcresInventory,
  buildStackAcresGreenhouseRow,
  readStackAcresWater,
  recordStackAcresCropFieldsUnlocked,
} from "./stackacres-store";

vi.mock("@/lib/stackacres/weather", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/stackacres/weather")>()),
  isRainyDay: () => false,
}));

const T0 = new Date(Math.floor(Date.parse("2026-10-04T12:00:00.000Z") / STACKACRES_DAY_MS) * STACKACRES_DAY_MS + 60_000);
const PASS = HIRED_HAND_CHORES_EVERY_MS;
const at = (ms: number) => new Date(T0.getTime() + ms);
const RIPE = 4 * STACKACRES_DAY_MS;

async function farm(gold: number, beds = HIRED_HAND_BEDS_TO_HIRE) {
  const token = randomUUID();
  const profile = await ensureProfile(token);
  const delta = gold - profile.goldBalance;
  if (delta !== 0) await adjustGold(profile.id, delta);
  await recordStackAcresCropFieldsUnlocked(profile.id, T0);
  await adjustStackAcresSeedStock(profile.id, "wheat", 100);
  await adjustStackAcresSeedStock(profile.id, "carrot", 100);
  const origin = mapToSoilTile(17, 12);
  const tiles = Array.from({ length: beds }, (_, i) => ({ tx: origin.tx + (i % 3), ty: origin.ty + Math.floor(i / 3) }));
  for (const tile of tiles) await placeStackAcresSoilTile(profile.id, tile.tx, tile.ty);
  return { token, profileId: profile.id, tiles };
}

async function gold(token: string): Promise<number> {
  return (await ensureProfile(token)).goldBalance;
}

async function refusal(promise: Promise<unknown>): Promise<StackAcresRequestError> {
  const error = await promise.then(
    () => null,
    (caught: unknown) => caught,
  );
  expect(error).toBeInstanceOf(StackAcresRequestError);
  return error as StackAcresRequestError;
}

beforeEach(() => {
  __resetStackAcresForTest();
  __resetStackAcresSoilTilesForTest();
  __resetStackAcresHiredHandForTest();
  __resetStackAcresSeedStockForTest();
  __resetStackAcresIntentsForTest();
  __resetStackAcresRevisionsForTest();
});

describe("hiring Earl", () => {
  it("is nobody's hand until hired: reading and chores passes add no row and take nothing", async () => {
    const { token, profileId } = await farm(1_000);
    expect((await readStackAcres(token, T0)).hand).toBeNull();
    const pass = await runStackAcresHiredHand(token, T0);
    expect(pass.hand).toBeNull();
    expect(pass.handChores).toEqual({ watered: [], harvested: [], wagePaid: 0, quit: false, outOfSeed: [] });
    expect(await readStackAcresHiredHand(profileId)).toBeNull();
    expect(await gold(token)).toBe(1_000);
  });

  it("takes the first day's wage once and puts him on the farm", async () => {
    const { token } = await farm(1_000);
    const view = await hireStackAcresHand(token, T0);
    expect(view.hand).toMatchObject({ name: "Earl", wage: HIRED_HAND_DAILY_WAGE });
    expect(await gold(token)).toBe(1_000 - HIRED_HAND_DAILY_WAGE);
  });

  it("charges a double tap once", async () => {
    const { token } = await farm(1_000);
    const results = await Promise.allSettled([hireStackAcresHand(token, T0), hireStackAcresHand(token, T0)]);
    expect(results.filter((result) => result.status === "fulfilled")).toHaveLength(1);
    expect(await gold(token)).toBe(1_000 - HIRED_HAND_DAILY_WAGE);
  });

  it("won't sign on to a farm with too few beds, and takes nothing", async () => {
    const { token } = await farm(1_000, HIRED_HAND_BEDS_TO_HIRE - 1);
    expect((await refusal(hireStackAcresHand(token, T0))).message).toBe(HIRED_HAND_NOT_ENOUGH_BEDS);
    expect(await gold(token)).toBe(1_000);
  });

  it("wants his first day up front", async () => {
    const { token } = await farm(HIRED_HAND_DAILY_WAGE - 1);
    expect((await refusal(hireStackAcresHand(token, T0))).message).toBe(HIRED_HAND_CANT_PAY);
    expect((await readStackAcres(token, T0)).hand).toBeNull();
  });
});

describe("Earl's wage", () => {
  it("is not charged again on the day he was hired", async () => {
    const { token } = await farm(1_000);
    await hireStackAcresHand(token, T0);
    const pass = await runStackAcresHiredHand(token, at(PASS));
    expect(pass.handChores.wagePaid).toBe(0);
    expect(await gold(token)).toBe(1_000 - HIRED_HAND_DAILY_WAGE);
  });

  it("is charged once on a new game day, however many tabs ask", async () => {
    const { token } = await farm(1_000);
    await hireStackAcresHand(token, T0);
    const nextDay = at(STACKACRES_DAY_MS);
    const passes = await Promise.all([runStackAcresHiredHand(token, nextDay), runStackAcresHiredHand(token, nextDay)]);
    expect(passes.map((pass) => pass.handChores.wagePaid).sort()).toEqual([0, HIRED_HAND_DAILY_WAGE]);
    expect(await gold(token)).toBe(1_000 - 2 * HIRED_HAND_DAILY_WAGE);
    await runStackAcresHiredHand(token, at(STACKACRES_DAY_MS + PASS));
    expect(await gold(token)).toBe(1_000 - 2 * HIRED_HAND_DAILY_WAGE);
  });

  it("bills one day after a long time away, not every day missed", async () => {
    const { token } = await farm(1_000);
    await hireStackAcresHand(token, T0);
    await runStackAcresHiredHand(token, at(30 * STACKACRES_DAY_MS));
    expect(await gold(token)).toBe(1_000 - 2 * HIRED_HAND_DAILY_WAGE);
  });

  it("quits when the wage can't be paid", async () => {
    const { token, profileId } = await farm(HIRED_HAND_DAILY_WAGE + 10);
    await hireStackAcresHand(token, T0);
    const pass = await runStackAcresHiredHand(token, at(STACKACRES_DAY_MS));
    expect(pass.handChores.quit).toBe(true);
    expect(pass.hand).toBeNull();
    expect(await readStackAcresHiredHand(profileId)).toBeNull();
    expect(await gold(token)).toBe(10);
  });

  it("stops costing anything once let go", async () => {
    const { token } = await farm(1_000);
    await hireStackAcresHand(token, T0);
    expect((await dismissStackAcresHand(token, T0)).hand).toBeNull();
    const pass = await runStackAcresHiredHand(token, at(STACKACRES_DAY_MS));
    expect(pass.handChores).toEqual({ watered: [], harvested: [], wagePaid: 0, quit: false, outOfSeed: [] });
    expect(await gold(token)).toBe(1_000 - HIRED_HAND_DAILY_WAGE);
  });
});

describe("Earl's chores", () => {
  it("skips a sealed bed, works the next one and notices when a gap opens", async () => {
    const { token, profileId, tiles } = await farm(1_000);
    await adjustStackAcresInventory(profileId, "wood", 50);
    const remote = mapToSoilTile(38, 24);
    await placeStackAcresSoilTile(profileId, remote.tx, remote.ty);
    await stockStackAcres(token, { stock: "carrot", tile: remote }, T0);
    await stockStackAcres(token, { stock: "carrot", tile: tiles[0] }, T0);
    await hireStackAcresHand(token, T0);
    for (const [x, y] of [[37, 24], [39, 24], [38, 23], [38, 25]]) {
      expect(await placeStackAcresFence(profileId, x, y)).toBe("placed");
    }
    const pass = await runStackAcresHiredHand(token, at(PASS));
    expect(pass.handChores.blocked).toBe(true);
    expect(pass.handChores.watered).toHaveLength(1);

    await removeStackAcresFence(profileId, 37, 24);
    const tree = await placeEmpireBuilding(profileId, null, "apple-tree", "homestead", 37, 24, layoutFingerprint([]));
    if (typeof tree === "string") throw new Error(tree);
    expect((await runStackAcresHiredHand(token, at(2 * PASS))).handChores.watered).toEqual([]);
    await pickUpEmpireBuilding(profileId, tree.placed);
    const opened = await runStackAcresHiredHand(token, at(3 * PASS));
    expect(opened.handChores.watered).toHaveLength(1);
    const id = opened.handChores.watered[0];
    expect(opened.handChores.slots?.[id]).toBe(opened.soilTiles.find(t => t.tx === remote.tx && t.ty === remote.ty)?.order);
    expect((await runStackAcresHiredHand(token, at(3 * PASS))).handChores.watered).toEqual([]);
  });

  it("waters sown seed from the well, never the player's can", async () => {
    const { token, profileId, tiles } = await farm(1_000);
    await stockStackAcres(token, { stock: "carrot", tile: tiles[0] }, T0);
    await hireStackAcresHand(token, T0);
    const can = await readStackAcresWater(profileId);
    const pass = await runStackAcresHiredHand(token, at(PASS));
    expect(pass.handChores.watered).toHaveLength(1);
    expect(pass.units.find((unit) => unit.id === pass.handChores.watered[0])?.isWatered).toBe(true);
    expect(await readStackAcresWater(profileId)).toBe(can);
  });

  it("earns no hand-watering bonus for the beds he waters, as the hiring card says", async () => {
    const { token, tiles } = await farm(1_000);
    await stockStackAcres(token, { stock: "carrot", tile: tiles[0] }, T0);
    await stockStackAcres(token, { stock: "carrot", tile: tiles[1] }, T0);
    const [mine] = (await readStackAcres(token, T0)).units;
    await waterStackAcres(token, mine.id, T0);
    await hireStackAcresHand(token, T0);
    const { units, handChores } = await runStackAcresHiredHand(token, at(PASS));
    const bonus = (id: string) => units.find((unit) => unit.id === id)?.careBonus ?? 0;
    expect(handChores.watered).toHaveLength(1);
    expect([bonus(mine.id), bonus(handChores.watered[0])]).toEqual([1, 0]);
  });

  it("brings in ripe wheat to the shelf", async () => {
    const { token, tiles } = await farm(1_000);
    await stockStackAcres(token, { stock: "wheat", tile: tiles[0] }, T0);
    await hireStackAcresHand(token, T0);
    await runStackAcresHiredHand(token, at(PASS));
    const before = (await readStackAcres(token, at(PASS))).inventory.wheat ?? 0;
    const pass = await runStackAcresHiredHand(token, at(RIPE));
    expect(pass.handChores.harvested).toHaveLength(1);
    expect(pass.inventory.wheat ?? 0).toBeGreaterThan(before);
  });

  it("sows each bed he picks again from the player's seed, and stops when it runs out", async () => {
    const { token, profileId, tiles } = await farm(1_000);
    await stockStackAcres(token, { stock: "wheat", tile: tiles[0] }, T0);
    await stockStackAcres(token, { stock: "wheat", tile: tiles[1] }, T0);
    await hireStackAcresHand(token, T0);
    await runStackAcresHiredHand(token, at(PASS));
    const held = (await readStackAcresSeedStock(profileId)).wheat ?? 0;
    await adjustStackAcresSeedStock(profileId, "wheat", 1 - held);
    const pass = await runStackAcresHiredHand(token, at(RIPE));
    expect(pass.handChores.harvested).toHaveLength(2);
    const resown = pass.units.filter((unit) => unit.stock === "wheat");
    expect(resown).toHaveLength(1);
    expect(resown[0].isWatered).toBe(true);
    expect(resown[0].state).toBe("working");
    expect((await readStackAcresSeedStock(profileId)).wheat ?? 0).toBe(0);
    expect(await gold(token)).toBe(1_000 - 2 * HIRED_HAND_DAILY_WAGE);
  });

  it("skips a bed whose crop is out of seed and still sows the rest", async () => {
    const { token, profileId, tiles } = await farm(1_000);
    await adjustStackAcresSeedStock(profileId, "potato", 1);
    await stockStackAcres(token, { stock: "potato", tile: tiles[0] }, T0);
    await stockStackAcres(token, { stock: "wheat", tile: tiles[1] }, T0);
    await stockStackAcres(token, { stock: "wheat", tile: tiles[2] }, T0);
    await hireStackAcresHand(token, T0);
    await runStackAcresHiredHand(token, at(PASS));
    for (const days of [1, 2]) await runStackAcresHiredHand(token, at(days * STACKACRES_DAY_MS + PASS));
    const wheatSeed = (await readStackAcresSeedStock(profileId)).wheat ?? 0;

    const pass = await runStackAcresHiredHand(token, at(RIPE));
    expect(pass.handChores.harvested).toHaveLength(3);
    const resown = pass.units.filter((unit) => unit.state === "working");
    expect(resown.map((unit) => unit.stock)).toEqual(["wheat", "wheat"]);
    const seed = await readStackAcresSeedStock(profileId);
    expect(seed.wheat ?? 0).toBe(wheatSeed - 2);
    expect(seed.potato ?? 0).toBe(0);
    expect(pass.handChores.outOfSeed).toEqual(["potato"]);
    expect(outOfSeedLine(pass.handChores.outOfSeed)).toBe("Earl has no potato seed left to sow.");
  });

  it("sows the Greenhouse beds he picks again too, waters them, and says when the seed is gone", async () => {
    const { token, profileId } = await farm(5_000);
    await adjustStackAcresInventory(profileId, "flour", 50);
    await adjustStackAcresInventory(profileId, "cloth", 50);
    expect(await buildStackAcresGreenhouseRow(profileId, { tx: 40, ty: 20 })).toBe(true);
    await adjustStackAcresSeedStock(profileId, "lettuce", 3);
    await stockStackAcresGreenhouse(token, { stock: "lettuce", beds: 2 }, T0);
    await hireStackAcresHand(token, T0);
    await runStackAcresHiredHand(token, at(PASS));

    const picked = await runStackAcresHiredHand(token, at(STACKACRES_DAY_MS + PASS));
    expect(picked.handChores.harvested).toHaveLength(2);
    expect(picked.handChores.outOfSeed).toEqual(["lettuce"]);
    const glass = picked.units.filter((unit) => unit.housedIn === "greenhouse");
    expect(glass.map((unit) => [unit.stock, unit.state])).toEqual([["lettuce", "working"]]);
    expect((await readStackAcresSeedStock(profileId)).lettuce ?? 0).toBe(0);
  });

  it("takes one pass per interval", async () => {
    const { token, tiles } = await farm(1_000);
    for (const tile of tiles) await stockStackAcres(token, { stock: "carrot", tile }, T0);
    await hireStackAcresHand(token, T0);
    const passes = await Promise.all([runStackAcresHiredHand(token, at(PASS)), runStackAcresHiredHand(token, at(PASS))]);
    expect(passes.map((pass) => pass.handChores.watered.length).sort()).toEqual([0, 4]);
    expect((await runStackAcresHiredHand(token, at(PASS + 1_000))).handChores.watered).toHaveLength(0);
    expect((await runStackAcresHiredHand(token, at(2 * PASS))).handChores.watered).toHaveLength(2);
  });
});
