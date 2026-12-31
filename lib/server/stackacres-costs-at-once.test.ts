import { randomUUID } from "crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";

/** What an action costs and what it gives, when the save lands without an answer and when it can't be made at all. */
vi.mock("server-only", () => ({}));
vi.mock("@/lib/stackacres/weather", async (original) => ({
  ...(await original<typeof import("@/lib/stackacres/weather")>()),
  isRainyDay: () => false,
}));
vi.mock("./stackacres-tables/at-once", () => import("./stackacres-database-stand-in"));

import { energyAt } from "@/lib/stackacres/energy";
import { FORAGE_NODE_IDS } from "@/lib/stackacres/forage";
import { MACHINE_CATALOGUE } from "@/lib/stackacres/machines";
import { SECTOR_LADDER } from "@/lib/stackacres/sectors";
import { database, resetDatabase } from "./stackacres-database-stand-in";
import { adjustGold, ensureProfile } from "./profile-store";
import { __resetStackAcresGroceryForTest, readGrocery } from "./stackacres-grocery-store";
import { __resetStackAcresLoungeForTest, readLounge } from "./stackacres-lounge-store";
import { __resetStackAcresRestaurantForTest, readRestaurant } from "./stackacres-restaurant-store";
import * as farm from "./stackacres-service";
import {
  __resetStackAcresForTest,
  adjustStackAcresInventory,
  adjustStackAcresWater,
  createStackAcresUnit,
  listStackAcresMachines,
  listStackAcresUnits,
  readStackAcresEnergy,
  readStackAcresInventory,
  readStackAcresWater,
  recordStackAcresSectorCleared,
  waterStackAcresUnit,
  writeStackAcresEnergy,
} from "./stackacres-store";

const HOUR = 60 * 60 * 1000;
const NOON = new Date("2026-12-20T12:00:00Z");
const pack = async (id: string, item: "corn" | "bread" | "flour" | "wood" | "stone") => (await readStackAcresInventory(id))[item] ?? 0;
const gold = async (token: string) => (await ensureProfile(token)).goldBalance;

async function player(purse = 2_000_000) {
  const token = randomUUID();
  const { id, goldBalance } = await ensureProfile(token);
  await adjustGold(id, purse - goldBalance);
  for (const sector of SECTOR_LADDER) await recordStackAcresSectorCleared(id, sector, NOON);
  return { token, id };
}

/** The next save lands and only its answer is lost; or every try is lost and nothing lands. */
const losesAnAnswer = () => Object.assign(database, { failures: 1, landsFirst: true });
const cannotSave = () => Object.assign(database, { failures: 3, landsFirst: false });

beforeEach(() => {
  __resetStackAcresForTest();
  __resetStackAcresLoungeForTest();
  __resetStackAcresGroceryForTest();
  __resetStackAcresRestaurantForTest();
  resetDatabase(true);
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("starting a machine", () => {
  async function mill() {
    const who = await player();
    await adjustStackAcresInventory(who.id, "wood", 100);
    await farm.placeStackAcresMachine(who.token, "mill", NOON);
    await adjustStackAcresInventory(who.id, "corn", 3);
    return who;
  }
  const start = (token: string) => farm.processStackAcresRecipeAction(token, "cattle_feed", NOON);
  const status = async (id: string) => (await listStackAcresMachines(id))[0].status;

  it("takes the corn once", async () => {
    const { token, id } = await mill();
    losesAnAnswer();
    await start(token);
    expect([await pack(id, "corn"), await status(id)]).toEqual([2, "working"]);
  });

  it("keeps the corn when it can't be started", async () => {
    const { token, id } = await mill();
    cannotSave();
    await expect(start(token)).rejects.toMatchObject({ status: 503 });
    expect([await pack(id, "corn"), await status(id)]).toEqual([3, "idle"]);
  });

  it("does not fail the farm's own round when it can't be started, and starts on the next", async () => {
    const { token } = await mill();
    cannotSave();
    const first = await farm.workStackAcres(token, NOON);
    const second = await farm.workStackAcres(token, NOON);
    expect(first.work.machinesStarted).toBe(0);
    expect(second.work.machinesStarted).toBeGreaterThanOrEqual(first.work.machinesStarted);
  });
});

describe("picking a bush", () => {
  const [bush] = FORAGE_NODE_IDS;
  const level = async (id: string) => energyAt(await readStackAcresEnergy(id), NOON);
  async function tired() {
    const who = await player();
    await writeStackAcresEnergy(who.id, 0, { level: 10, updatedAt: NOON.toISOString() });
    return who;
  }

  it("gives the energy once", async () => {
    const { token, id } = await tired();
    losesAnAnswer();
    const { foraged } = await farm.gatherStackAcresForage(token, bush, NOON);
    expect(foraged!.energy).toBeGreaterThan(0);
    expect(await level(id)).toBe(10 + foraged!.energy);
    expect((await farm.gatherStackAcresForage(token, bush, NOON)).foraged).toBeNull();
  });

  it("leaves the berries on the bush when it can't be saved", async () => {
    const { token, id } = await tired();
    cannotSave();
    await expect(farm.gatherStackAcresForage(token, bush, NOON)).rejects.toMatchObject({ status: 503 });
    expect(await level(id)).toBe(10);
    expect((await farm.gatherStackAcresForage(token, bush, NOON)).foraged).not.toBeNull();
  });
});

describe("watering", () => {
  const DRY = { growDays: 3, daysGrown: 0, settledDay: 0, wateredDay: null };

  async function field(beds: number, water?: number) {
    const who = await player();
    for (let bed = 0; bed < beds; bed += 1) {
      await createStackAcresUnit(who.id, { stock: "carrot", stake: 5, yieldQuantity: 2, startedAt: NOON, readyAt: new Date(NOON.getTime() + 48 * HOUR), lastFedAt: null, lastWateredAt: null, permanent: false, crop: DRY });
    }
    const full = await readStackAcresWater(who.id);
    if (water !== undefined) await adjustStackAcresWater(who.id, water - full);
    return { ...who, ids: (await listStackAcresUnits(who.id)).map(({ id }) => id), can: water ?? full };
  }
  const wet = async (id: string) => (await listStackAcresUnits(id)).filter(({ lastWateredAt }) => lastWateredAt !== null).length;

  it("waters a field in one save, once", async () => {
    const { token, id, ids, can } = await field(4);
    losesAnAnswer();
    await farm.waterStackAcresGroup(token, ids, NOON);
    expect(database.calls).toBe(2);
    expect([await wet(id), await readStackAcresWater(id)]).toEqual([4, can - 4]);
  });

  it("goes as far as the can does, then says it is empty", async () => {
    const { token, id, ids } = await field(4, 3);
    await farm.waterStackAcresGroup(token, ids, NOON);
    expect(database.calls).toBe(1);
    expect([await wet(id), await readStackAcresWater(id)]).toEqual([3, 0]);
    await expect(farm.waterStackAcresGroup(token, ids, NOON)).rejects.toThrow("can is empty");
  });

  it("tips out nothing when it can't be saved", async () => {
    const { token, id, ids, can } = await field(2);
    cannotSave();
    await expect(farm.waterStackAcresGroup(token, ids, NOON)).rejects.toMatchObject({ status: 503 });
    expect([await wet(id), await readStackAcresWater(id)]).toEqual([0, can]);
  });

  it("tries a bed again that changed between being read and being watered", async () => {
    const { token, id, ids, can } = await field(2);
    const [bed] = await listStackAcresUnits(id);
    // Moves the bed's version on and leaves it dry.
    database.before = (call) => (call === 1 ? waterStackAcresUnit(bed, NOON, DRY) : null);
    await farm.waterStackAcresGroup(token, ids, NOON);
    expect(database.calls).toBe(2);
    expect((await listStackAcresUnits(id)).every(({ wateredDay }) => wateredDay != null)).toBe(true);
    expect(await readStackAcresWater(id)).toBe(can - 2);
  });
});

describe.each([
  ["the Lounge", "bread", (token: string) => farm.buyStackAcresLounge(token, NOON), (token: string) => farm.stockStackAcresLounge(token, { item: "bread", quantity: 4 }, NOON), async (id: string) => (await readLounge(id))!.stock.bread ?? 0],
  ["the Market", "flour", (token: string) => farm.buyStackAcresMarket(token, { payment: "cash" }, NOON), (token: string) => farm.depositStackAcresGroceryStock(token, { item: "flour", quantity: 4 }, NOON), async (id: string) => (await readGrocery(id))!.stock.flour ?? 0],
  ["the restaurant", "flour", (token: string) => farm.buyStackAcresRestaurant(token, NOON), (token: string) => farm.stockStackAcresRestaurant(token, { item: "flour", quantity: 4, from: "pack" }, NOON), async (id: string) => (await readRestaurant(id))!.fridge.flour ?? 0],
] as const)("stocking %s", (_name, item, buy, stock, shelf) => {
  async function owner(had: number) {
    const who = await player();
    await buy(who.token);
    if (had > 0) await adjustStackAcresInventory(who.id, item, had);
    return { ...who, before: await shelf(who.id) };
  }

  it("moves the goods once", async () => {
    const { token, id, before } = await owner(10);
    losesAnAnswer();
    await stock(token);
    expect([await pack(id, item), (await shelf(id)) - before]).toEqual([6, 4]);
  });

  it("leaves them in the pack when it can't be saved, or there are too few", async () => {
    const { token, id, before } = await owner(3);
    await expect(stock(token)).rejects.toMatchObject({ status: 400 });
    cannotSave();
    await expect(stock(token)).rejects.toMatchObject({ status: 503 });
    expect([await pack(id, item), await shelf(id)]).toEqual([3, before]);
  });
});

describe("materials set aside for a purchase", () => {
  const [{ quantity: needs }] = MACHINE_CATALOGUE.mill.materials!;
  const build = (token: string) => farm.placeStackAcresMachine(token, "mill", NOON);
  async function builder(purse?: number, wood = 100) {
    const who = await player(purse);
    await adjustStackAcresInventory(who.id, "wood", wood);
    return who;
  }

  it("are used up once by a purchase that lands, whose holding and settling both lost an answer", async () => {
    const { token, id } = await builder();
    losesAnAnswer();
    await build(token);
    expect(await pack(id, "wood")).toBe(100 - needs);
    expect(database.held.size).toBe(0);
  });

  it("go back when there isn't the Gold for it", async () => {
    const { token, id } = await builder(MACHINE_CATALOGUE.mill.placeCost - 1);
    await expect(build(token)).rejects.toMatchObject({ status: 400 });
    expect(await pack(id, "wood")).toBe(100);
    expect(database.held.size).toBe(0);
  });

  it("are not taken, nor is any Gold, when there are too few or they can't be set aside", async () => {
    const { token, id } = await builder(undefined, needs - 1);
    const purse = await gold(token);
    await expect(build(token)).rejects.toThrow(`needs ${needs} Wood`);
    cannotSave();
    await expect(build(token)).rejects.toMatchObject({ status: 503 });
    expect([await pack(id, "wood"), await gold(token)]).toEqual([needs - 1, purse]);
  });

  it("stay set aside, to be put back later, when putting them back can't be saved", async () => {
    const { token, id } = await builder(MACHINE_CATALOGUE.mill.placeCost - 1);
    // The hold is the first call, and every try at returning it is lost.
    database.before = (call) => (call === 2 ? cannotSave() : null);
    await expect(build(token)).rejects.toMatchObject({ status: 400 });
    expect(await pack(id, "wood")).toBe(100 - needs);
    expect([...database.held.values()]).toEqual([{ profileId: id, goods: [{ item: "wood", quantity: needs }] }]);
  });
});
