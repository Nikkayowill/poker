import { randomUUID } from "crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { STACKACRES_DAY_MS as DAY, STACKACRES_HOUR_MS as HOUR } from "@/lib/stackacres/clock";
import { applicantsFor, hiringFee } from "@/lib/stackacres/grocery-crew";
import { SECTOR_LADDER } from "@/lib/stackacres/sectors";
import { storePerson } from "@/lib/stackacres-td/store-cast";
import { adjustGold, ensureProfile } from "./profile-store";
import { __resetStackAcresGroceryForTest, readGrocery } from "./stackacres-grocery-store";
import { __resetStackAcresHuntForTest } from "./stackacres-hunt-store";
import { __resetStackAcresLoungeForTest, readLounge } from "./stackacres-lounge-store";
import { __resetStackAcresRestaurantForTest, readRestaurant } from "./stackacres-restaurant-store";
import { __resetStackAcresSeedStockForTest, readStackAcresSeedStock } from "./stackacres-seed-store";
import * as farm from "./stackacres-service";
import {
  __resetStackAcresForTest,
  adjustStackAcresInventory,
  collectStackAcresUnit,
  createStackAcresUnit,
  listStackAcresMachines,
  listStackAcresUnits,
  readStackAcresCapacity,
  readStackAcresEnergy,
  readStackAcresFeed,
  readStackAcresInventory,
  recordStackAcresSectorCleared,
  writeStackAcresEnergy,
} from "./stackacres-store";

/**
 * A database write can land and its answer still be lost on the way back. Refunding then hands the thing out free,
 * so every farm purchase is run both ways: the save fails, and the save lands without saying so.
 */
const broken = vi.hoisted(() => ({ write: null as string | null, lands: false }));

async function breakable<T extends object>(importOriginal: () => Promise<T>): Promise<T> {
  const actual = await importOriginal();
  return Object.fromEntries(Object.entries(actual).map(([name, value]) => [
    name,
    typeof value !== "function" || /^[A-Z]/.test(name) ? value : (...args: unknown[]) => {
      if (broken.write !== name) return value(...args);
      broken.write = null;
      const { lands } = broken;
      return (async () => {
        if (lands) await value(...args);
        throw new Error("no answer");
      })();
    },
  ])) as T;
}
vi.mock("./stackacres-store", (original) => breakable(original));
vi.mock("./stackacres-seed-store", (original) => breakable(original));
vi.mock("./stackacres-lounge-store", (original) => breakable(original));
vi.mock("./stackacres-grocery-store", (original) => breakable(original));
vi.mock("./stackacres-restaurant-store", (original) => breakable(original));

const NOON = new Date(Math.floor(Date.parse("2026-12-20T12:00:00Z") / DAY) * DAY + 8 * HOUR);

interface Purchase {
  /** The store function that saves it. */
  write: string;
  setUp?: (token: string, id: string) => Promise<unknown>;
  buy: (token: string, id: string) => Promise<unknown>;
  /** What the player has to show for it: a number that goes up. */
  held: (id: string) => Promise<number>;
  /** Left out, whatever the same purchase costs when nothing goes wrong. */
  price?: (id: string) => number;
}

const hopeful = (id: string) => applicantsFor(id, NOON.toISOString().slice(0, 10), [])[0].name;
const fee = (id: string) => hiringFee(storePerson(hopeful(id))!);
const market = (token: string) => farm.buyStackAcresMarket(token, { payment: "cash" }, NOON);
const PURCHASES: Record<string, Purchase> = {
  "a pen place": {
    write: "adjustStackAcresCapacity",
    buy: (token) => farm.expandStackAcresCapacity(token, "pig", NOON),
    held: async (id) => (await readStackAcresCapacity(id)).pig ?? 0,
  },
  "a sheep": {
    write: "createStackAcresUnit",
    buy: (token) => farm.buyStackAcresStock(token, { stock: "pig" }, NOON),
    held: async (id) => (await listStackAcresUnits(id)).length,
  },
  "a market hog": {
    write: "createStackAcresUnit",
    buy: (token) => farm.stockStackAcres(token, { stock: "hog" }, NOON),
    held: async (id) => (await listStackAcresUnits(id)).length,
  },
  feed: {
    write: "adjustStackAcresFeed",
    buy: (token) => farm.buyStackAcresFeed(token, { itemId: "feed_sack" }, NOON),
    held: readStackAcresFeed,
  },
  seeds: {
    write: "adjustStackAcresSeedStock",
    buy: (token) => farm.buyStackAcresSeed(token, { crop: "wheat", quantity: 3 }, NOON),
    held: async (id) => (await readStackAcresSeedStock(id)).wheat ?? 0,
  },
  "a Feed Grinder": {
    write: "createStackAcresMachine",
    buy: (token) => farm.placeStackAcresMachine(token, "mill", NOON),
    held: async (id) => (await listStackAcresMachines(id)).length,
  },
  "a hunting tag": {
    write: "adjustStackAcresInventory",
    buy: (token) => farm.buyStackAcresHuntingTag(token, NOON),
    held: async (id) => (await readStackAcresInventory(id)).hunting_tag ?? 0,
  },
  "a drink at the Lounge": {
    write: "writeStackAcresEnergy",
    setUp: (_token, id) => writeStackAcresEnergy(id, 0, { level: 10, updatedAt: NOON.toISOString() }),
    buy: (token) => farm.buyStackAcresLoungeRefreshment(token, "stew", NOON),
    held: async (id) => (await readStackAcresEnergy(id))?.version ?? 0,
  },
  "the Lounge": {
    write: "createLounge",
    buy: (token) => farm.buyStackAcresLounge(token, NOON),
    held: async (id) => ((await readLounge(id)) ? 1 : 0),
  },
  "the Market": {
    write: "createGrocery",
    buy: market,
    held: async (id) => ((await readGrocery(id)) ? 1 : 0),
  },
  "the Market's loan": {
    write: "writeGrocery",
    setUp: (token) => farm.buyStackAcresMarket(token, { payment: "loan", down: 0 }, NOON),
    buy: (token) => farm.payStackAcresMarketLoan(token, { amount: 500 }, NOON),
    held: async (id) => -(await readGrocery(id))!.loanOwed,
  },
  "a Market worker": {
    write: "writeGrocery",
    setUp: async (token, id) => {
      await market(token);
      for (const name of (await readGrocery(id))!.staff) await farm.fireStackAcresGroceryWorker(token, { name }, NOON);
    },
    buy: async (token, id) => farm.hireStackAcresGroceryWorker(token, { name: hopeful(id) }, NOON),
    held: async (id) => (await readGrocery(id))!.staff.length,
    price: fee,
  },
  "the restaurant": {
    write: "createRestaurant",
    buy: (token) => farm.buyStackAcresRestaurant(token, NOON),
    held: async (id) => ((await readRestaurant(id)) ? 1 : 0),
  },
  "a restaurant worker": {
    write: "writeRestaurant",
    setUp: (token) => farm.buyStackAcresRestaurant(token, NOON),
    buy: (token, id) => farm.hireStackAcresRestaurantWorker(token, { name: hopeful(id), role: "cook" }, NOON),
    held: async (id) => (await readRestaurant(id))!.staff.length,
    price: fee,
  },
  "a restaurant delivery": {
    write: "writeRestaurant",
    setUp: (token) => farm.buyStackAcresRestaurant(token, NOON),
    buy: (token) => farm.stockStackAcresRestaurant(token, { item: "potato", quantity: 4, from: "market" }, NOON),
    held: async (id) => (await readRestaurant(id))!.fridge.potato ?? 0,
  },
  "a plant for the restaurant": {
    write: "writeRestaurant",
    setUp: (token) => farm.buyStackAcresRestaurant(token, NOON),
    buy: (token) => farm.buyStackAcresRestaurantItem(token, { kind: "palm", tx: 9, ty: 9 }, NOON),
    held: async (id) => (await readRestaurant(id))!.layout.length,
  },
  "clearing a mucked pen": {
    write: "clearStackAcresMuck",
    setUp: async (_token, id) => {
      const unit = await createStackAcresUnit(id, {
        stock: "pig", stake: 170, yieldQuantity: 4, startedAt: NOON, readyAt: NOON, lastFedAt: NOON, lastWateredAt: null, permanent: true,
      });
      await collectStackAcresUnit(unit, NOON, 40, null);
    },
    buy: async (token, id) => farm.clearStackAcresUnit(token, (await listStackAcresUnits(id))[0].id, NOON),
    held: async (id) => -(await listStackAcresUnits(id)).length,
  },
};

const gold = async (token: string) => (await ensureProfile(token)).goldBalance;

async function ready({ setUp }: Purchase) {
  const token = randomUUID();
  const { id, goldBalance } = await ensureProfile(token);
  await adjustGold(id, 2_000_000 - goldBalance);
  for (const sector of SECTOR_LADDER) await recordStackAcresSectorCleared(id, sector, NOON);
  for (const item of ["wood", "stone"] as const) await adjustStackAcresInventory(id, item, 1_000);
  await setUp?.(token, id);
  return { token, id };
}

/** The price and what it brings when nothing goes wrong. */
async function normally(purchase: Purchase) {
  const { token, id } = await ready(purchase);
  const [purse, held] = [await gold(token), await purchase.held(id)];
  await purchase.buy(token, id);
  return { price: purse - (await gold(token)), gained: (await purchase.held(id)) - held };
}

beforeEach(() => {
  broken.write = null;
  __resetStackAcresForTest();
  __resetStackAcresSeedStockForTest();
  __resetStackAcresHuntForTest();
  __resetStackAcresLoungeForTest();
  __resetStackAcresGroceryForTest();
  __resetStackAcresRestaurantForTest();
});

describe.each(Object.entries(PURCHASES))("buying %s", (_name, purchase) => {
  it("costs its price once when the save lands but its answer is lost", async () => {
    const { price, gained } = await normally(purchase);
    expect(price).toBeGreaterThan(0);
    expect(gained).toBeGreaterThan(0);
    const { token, id } = await ready(purchase);
    const [purse, held] = [await gold(token), await purchase.held(id)];
    Object.assign(broken, { write: purchase.write, lands: true });
    await purchase.buy(token, id);
    expect(broken.write).toBeNull();
    expect((await purchase.held(id)) - held).toBe(gained);
    expect(purse - (await gold(token))).toBe(purchase.price?.(id) ?? price);
  });

  it("costs nothing when the save fails", async () => {
    const { token, id } = await ready(purchase);
    const [purse, held] = [await gold(token), await purchase.held(id)];
    Object.assign(broken, { write: purchase.write, lands: false });
    await expect(purchase.buy(token, id)).rejects.toThrow("no answer");
    expect(await purchase.held(id)).toBe(held);
    expect(await gold(token)).toBe(purse);
  });
});
