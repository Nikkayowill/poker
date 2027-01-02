import { randomUUID } from "crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { __resetStackAcresIntentsForTest } from "@/lib/server/stackacres-intent-store";
import { __resetStackAcresRevisionsForTest } from "@/lib/server/stackacres-revision-store";
import { __resetStackAcresSeedStockForTest, adjustStackAcresSeedStock } from "@/lib/server/stackacres-seed-store";
import { __resetStackAcresSoilTilesForTest, placeStackAcresSoilTile } from "@/lib/server/stackacres-soil-store";
import {
  feedStackAcres,
  fulfillStackAcresTownContract,
  harvestStackAcres,
  nameStackAcresAnimalFor,
  shipStackAcresLivestock,
  placeStackAcresSprinklerPiece,
  readStackAcres,
  requestStackAcresContract,
  sellStackAcresItem,
  stockStackAcres,
  waterStackAcres,
  type StackAcresView,
} from "@/lib/server/stackacres-service";
import {
  __resetStackAcresForTest,
  adjustStackAcresInventory,
  createStackAcresMachine,
  createStackAcresUnit,
  recordStackAcresCropFieldsUnlocked,
  recordStackAcresFlag,
} from "@/lib/server/stackacres-store";
import { __giveStackAcresBatchesForTest, __resetStackAcresHerdsForTest } from "@/lib/server/stackacres-herd-book-store";
import { LIVES, lifeBatches } from "@/lib/stackacres/bloodlines";
import { adjustGold, ensureProfile } from "@/lib/server/profile-store";
import { STACKACRES_CATALOGUE, type StackAcresCrop } from "@/lib/stackacres/catalogue";
import { STACKACRES_DAY_MS, STACKACRES_HOUR_MS, WAKE_HOUR } from "@/lib/stackacres/clock";
import { __setTrowelCritChanceForTest } from "@/lib/stackacres/equipment";
import { ACRES, acreGate } from "@/lib/stackacres/acres";
import { __grantStackAcresAcreForTest } from "@/lib/server/stackacres-acre-store";
import { isHoeableSoilTile, soilToMapTile } from "@/lib/stackacres/hoeable";
import { STARTING_CREW } from "@/lib/stackacres-td/store-cast";
import { groceryRates, hourEstimate } from "@/lib/stackacres/grocery-economy";
import { DEFAULT_GROCERY_LAYOUT, layoutCapacity } from "@/lib/stackacres/grocery-layout";
import { resourceUses } from "@/lib/stackacres/resource-guide";
import { marketDay } from "./businesses";
import { recipeRows } from "./making";
import { animalRows, cropRows, cyclesPerDay, feedsPerCycle, lifetimeRows, stageAfter } from "./farm";
import { huntingPerStalk } from "./professions";
import { authoritativePrices, withOverrides } from "./prices";
import { buildReport } from "./run";
import { simulate } from "./simulate";
import { PROFILES } from "./profiles";

__setTrowelCritChanceForTest(0);

// Weather is seeded from a random farm id. These compare farm actions with the model on a dry, mild farm.
vi.mock("@/lib/stackacres/weather", async (original) => ({
  ...(await original<typeof import("@/lib/stackacres/weather")>()),
  isRainyDay: () => false,
  cropStress: () => 0,
}));

const T0 = new Date("2026-09-30T12:00:00.000Z");
const day = (d: number) => new Date(T0.getTime() + WAKE_HOUR * STACKACRES_HOUR_MS + d * STACKACRES_DAY_MS + 1_000);
/** A bed on ground every farm owns, with room beside it for a sprinkler. */
function openGround(): { tx: number; ty: number } {
  for (let tx = 0; tx < 200; tx++) for (let ty = 0; ty < 200; ty++) {
    const free = (x: number, y: number) => {
      const { mx, my } = soilToMapTile(x, y);
      return isHoeableSoilTile(x, y) && acreGate(mx, my, new Set()).ok;
    };
    if (free(tx, ty) && free(tx + 1, ty)) return { tx, ty };
  }
  throw new Error("no open ground");
}
const bed = openGround();

async function farm(crop: StackAcresCrop) {
  const token = randomUUID();
  const profile = await ensureProfile(token);
  await adjustGold(profile.id, 10_000 - profile.goldBalance);
  await recordStackAcresCropFieldsUnlocked(profile.id, T0);
  await adjustStackAcresSeedStock(profile.id, crop, 5);
  await placeStackAcresSoilTile(profile.id, bed.tx, bed.ty, "dirt", async () => []);
  return { token, id: profile.id };
}

function unitOf(view: StackAcresView, crop: StackAcresCrop) {
  const unit = view.units.find((u) => u.stock === crop);
  if (!unit) throw new Error(`no ${crop}`);
  return unit;
}

describe("the model against the real farm actions", () => {
  beforeEach(() => {
    __resetStackAcresForTest();
    __resetStackAcresHerdsForTest();
    __resetStackAcresSeedStockForTest();
    __resetStackAcresSoilTilesForTest();
    __resetStackAcresRevisionsForTest();
    __resetStackAcresIntentsForTest();
  });

  it("matches a hand-watered carrot from sowing to the town sale", async () => {
    const row = cropRows(authoritativePrices()).find((c) => c.crop === "carrot")!;
    const { token } = await farm("carrot");
    const sown = await stockStackAcres(token, { stock: "carrot", tile: bed }, day(0));
    const unit = unitOf(sown, "carrot");
    for (let d = 0; d < unit.growDays!; d++) await waterStackAcres(token, unit.id, day(d));
    const harvested = await harvestStackAcres(token, {}, day(unit.growDays!));
    const quantity = harvested.harvest.tally[0].quantity;
    expect(quantity).toBe(row.yieldHandWatered);

    const before = (await ensureProfile(token)).goldBalance;
    await recordStackAcresFlag(harvested.profile.id, "market-booth");
    const sale = await sellStackAcresItem(token, { item: "carrot", quantity, buyer: "market-booth", key: randomUUID() }, day(unit.growDays!));
    expect(sale.sold.gold).toBe(quantity * row.sell);
    // An open crop field costs nothing to keep, so the whole sale is the player's.
    expect((await ensureProfile(token)).goldBalance - before).toBe(quantity * row.sell);
  });

  it("ages a bought hen by each batch collected, and retires it where the model and the shop say", async () => {
    const { token, id } = await farm("wheat");
    const minute = (n: number) => new Date(day(0).getTime() + n * 60_000);
    const unit = await createStackAcresUnit(id, {
      stock: "hen", stake: 35, yieldQuantity: 4, startedAt: minute(0), readyAt: minute(5), lastFedAt: minute(0), lastWateredAt: null, permanent: true,
    });
    const read = async (at: Date) => {
      const view = await readStackAcres(token, at);
      return { life: view.units.find((u) => u.id === unit.id)!.life, record: view.herd!.animals[0] };
    };
    // Naming it opens the herd book, and doing it again on later days is time on the farm without a batch.
    for (const at of [minute(0), day(1), day(2)]) await nameStackAcresAnimalFor(token, { unitId: unit.id, name: "Ada" }, at);
    const { record } = await read(day(2));
    expect(record.batches).toBe(0);
    // Its batch was done before the next meal fell due, so it is collected without one.
    await harvestStackAcres(token, {}, day(2));
    expect((await read(day(2))).record.batches).toBe(1);

    const whole = lifeBatches("hen", record.traits.hardy);
    expect(whole).toBeGreaterThanOrEqual(LIVES.hen.batches);
    __giveStackAcresBatchesForTest(id, unit.id, whole - 2);
    expect((await read(day(2))).life).toMatchObject({ idle: null, bonus: -1 });
    __giveStackAcresBatchesForTest(id, unit.id, 1);
    expect((await read(day(2))).life?.idle).toBe("resting");
    expect([-1, 0].map((d) => stageAfter("hen", LIVES.hen.batches + d))).toEqual(["old", "resting"]);
  });

  it("matches a sprinkled crop that grows with nobody there", async () => {
    const row = cropRows(authoritativePrices()).find((c) => c.crop === "eggplant")!;
    const { token, id } = await farm("eggplant");
    await adjustStackAcresInventory(id, "wood", 100);
    await adjustStackAcresInventory(id, "stone", 100);
    await placeStackAcresSprinklerPiece(token, { tx: bed.tx + 1, ty: bed.ty, kind: "stone" }, day(0));
    const sown = await stockStackAcres(token, { stock: "eggplant", tile: bed }, day(0));
    const unit = unitOf(sown, "eggplant");

    const later = day(unit.growDays! + 1);
    expect(unitOf(await readStackAcres(token, later), "eggplant").state).toBe("ready");
    const harvested = await harvestStackAcres(token, {}, later);
    expect(harvested.harvest.tally[0].quantity).toBe(row.yieldSprinkled);
  });
});

describe("the model's market animals against the sale barn", () => {
  beforeEach(() => {
    __resetStackAcresForTest();
    __resetStackAcresRevisionsForTest();
    __resetStackAcresIntentsForTest();
  });

  it.each(["hog", "steer"] as const)("matches a %s fed every time it gets hungry", async (animal) => {
    const row = animalRows(authoritativePrices()).find((a) => a.animal === animal)!;
    const def = STACKACRES_CATALOGUE[animal];
    const token = randomUUID();
    const profile = await ensureProfile(token);
    await adjustGold(profile.id, 100_000 - profile.goldBalance);
    await adjustStackAcresInventory(profile.id, "corn", 20);
    await adjustStackAcresInventory(profile.id, "cattle_feed", 20);
    const bought = await stockStackAcres(token, { stock: animal }, T0);
    const unit = bought.units.find((u) => u.stock === animal)!;
    for (let n = 1; n <= row.feeds; n++) await feedStackAcres(token, unit.id, new Date(T0.getTime() + n * def.hungerMs!));

    const ready = new Date(T0.getTime() + def.durationMs);
    const shipped = await shipStackAcresLivestock(token, ready);
    expect(shipped.shipped.gold).toBe(row.revenue);
  });
});

describe("the model's own arithmetic", () => {
  const run = (seed: number) =>
    simulate({ profile: PROFILES.find((p) => p.id === "entrepreneur")!, farmDays: 60, seed, startGold: 1_000, prices: authoritativePrices() });

  it("gives the same result for the same seed", () => {
    expect(run(7)).toEqual(run(7));
  });

  it("accounts for every Gold: end = start + income - spending", () => {
    for (const profile of PROFILES) {
      const r = simulate({ profile, farmDays: 100, seed: 2, startGold: 1_000, prices: authoritativePrices() });
      const income = Object.values(r.income).reduce((a, b) => a + b, 0);
      const spent = Object.values(r.sinks).reduce((a, b) => a + b, 0);
      expect(Math.abs(r.endGold - (r.startGold + income - spent))).toBeLessThanOrEqual(1);
      expect(r.endGold).toBeGreaterThanOrEqual(0);
      expect(r.wealth).toBe(Math.round(r.endGold + r.invested));
      expect(r.passiveIncome + r.activeIncome).toBe(income);
      expect(r.invested).toBeGreaterThanOrEqual(r.bought.reduce((sum, b) => sum + b.cost, 0));
    }
  });

  it("feeds sheep and cows only as far as the wheat beds give straw", () => {
    const herder = PROFILES.find((p) => p.id === "livestock")!;
    const profile = { ...herder, marketAnimals: { hog: 0, steer: 0 }, goals: [{ kind: "animal", id: "cattle", count: 3 } as const] };
    const play = (beds: number) => simulate({ profile: { ...profile, beds }, farmDays: 30, seed: 1, startGold: 100_000, prices: authoritativePrices() });
    expect(play(0).income.animals).toBe(0);
    expect(play(40).income.animals).toBeGreaterThan(0);
  });

  it("changes only its own copy of a price, and refuses a name it does not know", () => {
    const listed = authoritativePrices();
    const changed = withOverrides(listed, { "machine.barn": 12_000 });
    expect(changed["machine.barn"]).toBe(12_000);
    expect(authoritativePrices()["machine.barn"]).toBe(listed["machine.barn"]);
    expect(() => withOverrides(listed, { "machine.barnn": 1 })).toThrow(/Unknown price/);
    expect(() => withOverrides(listed, { "machine.barn": -1 })).toThrow(/zero or more/);
  });

  it("counts a feed each time the hunger window closes before the batch is ready", () => {
    // Hunger that runs out at the very moment the batch finishes still has to be fed before collecting.
    expect(feedsPerCycle(24, 8)).toBe(3);
    expect(feedsPerCycle(15, 8)).toBe(1);
    expect(feedsPerCycle(8, 8)).toBe(1);
    expect(feedsPerCycle(24, null)).toBe(0);
  });

  it("earns its owner the same over an animal's life however they play, and more than it cost", () => {
    for (const kind of ["hen", "pig", "cattle"]) {
      const nets = lifetimeRows(authoritativePrices()).filter((row) => row.animal === kind).map((row) => row.net);
      expect(new Set(nets).size).toBe(1);
      expect(nets[0]).toBeGreaterThan(0);
    }
  });

  it("charges a hunter for tags, and stops at the few the Store sells", () => {
    const prices = authoritativePrices();
    const at = (tag: number) => huntingPerStalk("expert", { ...prices, "price.huntingTag": tag }, 1);
    // Three tags in seventy stalks, so 50 Gold more on each is at most 150 in 70.
    expect(at(0) - at(50)).toBeGreaterThan(0);
    expect(at(0) - at(50)).toBeLessThanOrEqual(150 / 70 + 0.01);
  });

  it("never finishes more batches than the clock allows", () => {
    expect(cyclesPerDay(86_400_000, 3_600_000, 10, 15)).toBeLessThanOrEqual(1);
  });

  it("shows a Supply Board price only for goods the board orders", () => {
    const rows = recipeRows(authoritativePrices());
    expect(rows.find((r) => r.recipe === "cheese")!.boardPerBatch).toBeNull();
    expect(rows.find((r) => r.recipe === "flour")!.boardPerBatch).toBe(26);
  });

  it("builds a report whose totals agree with its rows", () => {
    const report = buildReport({ days: [7], seeds: [1], profiles: ["casual"], startGold: [500, 50_000], overrides: { "sell.carrot": 6 } });
    expect(report.results).toHaveLength(2);
    expect(report.summary.map((s) => s.startGold)).toEqual([500, 50_000]);
    expect(report.summary[0].endGold).toBe(report.results[0].endGold);
    expect(report.overridden).toEqual([{ name: "sell.carrot", listed: 5, value: 6 }]);
    expect(report.crops.find((c) => c.crop === "carrot")!.sell).toBe(6);
  });
});

describe("money shown to the player", () => {
  it("says how much of an order's reward the land fee kept, and the wallet gets the rest", async () => {
    const { token, id } = await farm("carrot");
    await createStackAcresMachine(id, "mill", T0);
    __grantStackAcresAcreForTest(id, ACRES[0].id, "bought");
    const { contract } = await requestStackAcresContract(token, day(1));
    await adjustStackAcresInventory(id, contract!.item, contract!.quantity);
    const before = (await ensureProfile(token)).goldBalance;
    const { contractReward } = await fulfillStackAcresTownContract(token, day(1), contract!.id);
    const paid = (await ensureProfile(token)).goldBalance - before;
    expect(contractReward.upkeep).toBeGreaterThan(0);
    expect(paid).toBe(contractReward.gold - contractReward.upkeep!);
  });

  const rates = () => groceryRates(STARTING_CREW, layoutCapacity(DEFAULT_GROCERY_LAYOUT));

  it("estimates the Market's next hour the way the till settles it", () => {
    const prices = authoritativePrices();
    for (const [stock, day] of [[{}, marketDay("", {}, prices)], [{ eggplant: 100_000 }, marketDay("", { eggplant: 100_000 }, prices)]] as const) {
      // Whole units are sold each settlement, so a day of hours can differ from one long day by under 2%.
      expect(Math.abs(hourEstimate(stock, rates()).takings * 24 - day.takings)).toBeLessThan(day.takings * 0.05);
    }
  });

  it("calls a moving crop price approximate and a fixed one exact", () => {
    const sell = (item: "tomato" | "carrot") => resourceUses(item).find((use) => use.kind === "sell")!.label;
    expect(sell("tomato")).toBe("Sell for about 25 Gold each");
    expect(sell("carrot")).toBe("Sell for 5 Gold each");
  });
});
