import { randomUUID } from "crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { STACKACRES_DICE_BOOST_ARMED_KEY } from "@/lib/stackacres/secrets";
import { stackacresExchangeDay } from "@/lib/stackacres/exchange";
import { STACKACRES_DAY_MS as DAY, STACKACRES_HOUR_MS as HOUR } from "@/lib/stackacres/clock";
import { applicantsFor, hiringFee } from "@/lib/stackacres/grocery-crew";
import { energyAt } from "@/lib/stackacres/energy";
import { servingOrder } from "@/lib/stackacres/feeding";
import { LAND_OBSTACLES } from "@/lib/stackacres/land-clearing";
import { MENU_RULES } from "@/lib/stackacres/restaurant-menu";
import { SECTOR_LADDER } from "@/lib/stackacres/sectors";
import { stockZone } from "@/lib/stackacres/world";
import { storePerson } from "@/lib/stackacres-td/store-cast";
import { adjustGold, ensureProfile } from "./profile-store";
import { __resetStackAcresGroceryForTest, readGrocery } from "./stackacres-grocery-store";
import { __resetStackAcresHuntForTest } from "./stackacres-hunt-store";
import { __resetStackAcresIntentsForTest } from "./stackacres-intent-store";
import { __resetStackAcresLoungeForTest, readLounge } from "./stackacres-lounge-store";
import { __resetStackAcresRestaurantForTest, readRestaurant } from "./stackacres-restaurant-store";
import { __resetStackAcresSeedStockForTest, adjustStackAcresSeedStock, readStackAcresSeedStock } from "./stackacres-seed-store";
import * as farm from "./stackacres-service";
import { __resetStackAcresSoilTilesForTest, placeStackAcresSoilTile } from "./stackacres-soil-store";
import {
  __resetStackAcresForTest,
  adjustStackAcresFeed,
  adjustStackAcresInventory,
  adjustStackAcresSecretLedger,
  collectStackAcresUnit,
  createStackAcresUnit,
  listStackAcresMachines,
  listStackAcresUnits,
  readStackAcresCapacity,
  readStackAcresEnergy,
  readStackAcresFeed,
  readStackAcresInventory,
  readStackAcresMuseum,
  readStackAcresSecretLedgerQty,
  readStackAcresUpkeep,
  readStackAcresWater,
  recordStackAcresCropFieldsUnlocked,
  recordStackAcresSectorCleared,
  writeStackAcresEnergy,
} from "./stackacres-store";

/**
 * A database write can land and its answer still be lost on the way back. Refunding then hands the thing out free,
 * so every farm purchase is run both ways: the save fails, and the save lands without saying so. A third run has
 * the farm fail to read back afterwards, which must not let a resend buy it again.
 */
const broken = vi.hoisted(() => ({ write: null as string | null, lands: false, after: 0 }));

async function breakable<T extends object>(importOriginal: () => Promise<T>): Promise<T> {
  const actual = await importOriginal();
  return Object.fromEntries(Object.entries(actual).map(([name, value]) => [
    name,
    typeof value !== "function" || /^[A-Z]/.test(name) ? value : (...args: unknown[]) => {
      if (broken.write !== name) return value(...args);
      if (broken.after > 0) {
        broken.after -= 1;
        return value(...args);
      }
      broken.write = null;
      const { lands } = broken;
      return (async () => {
        if (lands) await value(...args);
        throw new Error("no answer");
      })();
    },
  ])) as T;
}
// Rain waters every bed, and it falls by profile id, which is random here.
vi.mock("@/lib/stackacres/weather", async (original) => ({
  ...(await original<typeof import("@/lib/stackacres/weather")>()),
  isRainyDay: () => false,
}));
vi.mock("./stackacres-store", (original) => breakable(original));
vi.mock("./profile-store", (original) => breakable(original));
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
  Object.assign(broken, { write: null, after: 0 });
  __resetStackAcresForTest();
  __resetStackAcresIntentsForTest();
  __resetStackAcresSeedStockForTest();
  __resetStackAcresSoilTilesForTest();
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

  it("is bought once when the farm can't be read back, however often it is sent", async () => {
    const { price, gained } = await normally(purchase);
    const { token, id } = await ready(purchase);
    const [purse, held] = [await gold(token), await purchase.held(id)];
    const key = randomUUID();
    const send = () => farm.runStackAcresAction(token, key, "buy", () => purchase.buy(token, id) as ReturnType<typeof farm.buyStackAcresFeed>, NOON);
    // Only the full read at the end of an action asks for the museum.
    Object.assign(broken, { write: "readStackAcresMuseum", lands: false });
    await expect(send()).rejects.toMatchObject({ status: 503 });
    await send();
    await send();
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

const DICE = "lucky_poker_dice";
const pack = async (id: string, item: "bread" | "flour") => (await readStackAcresInventory(id))[item] ?? 0;
const dice = (id: string) => readStackAcresSecretLedgerQty(id, DICE);
const TODAY = stackacresExchangeDay(NOON);

/** Things handed over: what left the player's hands, and whether what it was for was saved. */
const HANDED_OVER: Record<string, Omit<Purchase, "held"> & { after?: number; left: (id: string) => Promise<number>; done: (id: string) => Promise<boolean> }> = {
  "bread to the Lounge": {
    write: "writeLounge",
    setUp: (token) => farm.buyStackAcresLounge(token, NOON),
    buy: (token) => farm.stockStackAcresLounge(token, { item: "bread", quantity: 4 }, NOON),
    left: (id) => pack(id, "bread"),
    done: async (id) => (await readLounge(id))!.stock.bread === 4,
  },
  "flour to the Market": {
    write: "writeGrocery",
    setUp: market,
    buy: (token) => farm.depositStackAcresGroceryStock(token, { item: "flour", quantity: 4 }, NOON),
    left: (id) => pack(id, "flour"),
    done: async (id) => (await readGrocery(id))!.stock.flour === 4,
  },
  "flour to the restaurant": {
    write: "writeRestaurant",
    setUp: (token) => farm.buyStackAcresRestaurant(token, NOON),
    buy: (token) => farm.stockStackAcresRestaurant(token, { item: "flour", quantity: 4, from: "pack" }, NOON),
    left: (id) => pack(id, "flour"),
    done: async (id) => (await readRestaurant(id))!.fridge.flour === 4,
  },
  "dice for a lucky harvest": {
    write: "adjustStackAcresSecretLedger",
    after: 1,
    buy: (token) => farm.consumeStackAcresSecretItem(token, DICE, NOON),
    left: dice,
    done: async (id) => (await readStackAcresSecretLedgerQty(id, STACKACRES_DICE_BOOST_ARMED_KEY)) === 1,
  },
  "dice to Ray": {
    write: "raiseStackAcresUpkeep",
    setUp: (_token, id) => recordStackAcresCropFieldsUnlocked(id, NOON),
    buy: (token) => farm.tradeStackAcresSecretItemToRay(token, DICE, NOON),
    left: dice,
    done: async (id) => (await readStackAcresUpkeep(id, TODAY)) > 0,
  },
};

describe.each(Object.entries(HANDED_OVER))("handing over %s", (_name, { write, after = 0, setUp, buy, left, done }) => {
  const handing = async () => {
    const { token, id } = await ready({ write, setUp, buy, held: left });
    for (const item of ["bread", "flour"] as const) await adjustStackAcresInventory(id, item, 10);
    await adjustStackAcresSecretLedger(id, DICE, 1);
    return { token, id, had: await left(id) };
  };

  it("does not hand it back when the save lands but its answer is lost", async () => {
    const { token, id, had } = await handing();
    Object.assign(broken, { write, after, lands: true });
    await buy(token, id);
    expect(broken.write).toBeNull();
    expect(await done(id)).toBe(true);
    expect(await left(id)).toBeLessThan(had);
  });

  it("hands it back when the save fails", async () => {
    const { token, id, had } = await handing();
    Object.assign(broken, { write, after, lands: false });
    await expect(buy(token, id)).rejects.toThrow("no answer");
    expect(await done(id)).toBe(false);
    expect(await left(id)).toBe(had);
  });
});

it("keeps donated dice at the museum when the answer is lost", async () => {
  const { token, id } = await ready({ write: "", buy: async () => undefined, held: dice });
  await adjustStackAcresSecretLedger(id, DICE, 1);
  Object.assign(broken, { write: "markStackAcresDonated", lands: true });
  await farm.donateStackAcresSecretItem(token, DICE, NOON);
  expect(await dice(id)).toBe(0);
  expect(await readStackAcresMuseum(id)).toContain(DICE);
});

describe("goods whose bed or machine is already used up", () => {
  const nothing: Purchase = { write: "", buy: async () => undefined, held: async () => 0 };
  const wool = async (id: string) => (await readStackAcresInventory(id)).wool ?? 0;

  /** A farm with sheep ready to shear. */
  async function flock(size = 3) {
    const { token, id } = await ready(nothing);
    for (let sheep = 0; sheep < size; sheep += 1) {
      await createStackAcresUnit(id, {
        stock: "pig", stake: 170, yieldQuantity: 4, startedAt: NOON, readyAt: NOON, lastFedAt: NOON, lastWateredAt: null, permanent: true,
      });
    }
    return { token, id };
  }

  it("shelves what was picked when the harvest is cut short, and leaves the rest ready", async () => {
    const { token, id } = await flock();
    Object.assign(broken, { write: "collectStackAcresUnit", lands: false, after: 2 });
    const { harvest } = await farm.harvestStackAcres(token, {}, NOON);
    expect(harvest.units).toBe(2);
    const first = await wool(id);
    expect(first).toBeGreaterThan(0);
    await farm.harvestStackAcres(token, {}, NOON);
    expect(await wool(id)).toBeGreaterThan(first);
  });

  it("picks the rest of a big flock when one of them fails", async () => {
    const { token } = await flock(20);
    Object.assign(broken, { write: "collectStackAcresUnit", lands: false, after: 2 });
    expect((await farm.harvestStackAcres(token, {}, NOON)).harvest.units).toBe(19);
    expect((await farm.harvestStackAcres(token, {}, NOON)).harvest.units).toBe(1);
  });

  it("refuses a harvest that picked nothing", async () => {
    const { token, id } = await flock(1);
    Object.assign(broken, { write: "collectStackAcresUnit", lands: false });
    await expect(farm.harvestStackAcres(token, {}, NOON)).rejects.toThrow("no answer");
    expect(await wool(id)).toBe(0);
  });

  it("still shelves a harvest when the lucky dice can't be checked", async () => {
    const { token, id } = await flock();
    Object.assign(broken, { write: "readStackAcresSecretLedgerQty", lands: false });
    await farm.harvestStackAcres(token, {}, NOON);
    expect(broken.write).toBeNull();
    expect(await wool(id)).toBeGreaterThan(0);
  });

  it("tries again to shelve what a machine made", async () => {
    const { token, id } = await ready(nothing);
    await farm.placeStackAcresMachine(token, "mill", NOON);
    await adjustStackAcresInventory(id, "corn", 1);
    await farm.processStackAcresRecipeAction(token, "cattle_feed", NOON);
    Object.assign(broken, { write: "creditStackAcresHarvest", lands: false });
    await farm.workStackAcres(token, new Date(NOON.getTime() + HOUR));
    expect(broken.write).toBeNull();
    expect((await readStackAcresInventory(id)).cattle_feed).toBe(4);
  });

  it("starts a machine once and keeps its ingredients when the answer is lost", async () => {
    const { token, id } = await ready(nothing);
    await farm.placeStackAcresMachine(token, "mill", NOON);
    await adjustStackAcresInventory(id, "corn", 1);
    Object.assign(broken, { write: "startStackAcresMachine", lands: true });
    await farm.processStackAcresRecipeAction(token, "cattle_feed", NOON);
    expect((await readStackAcresInventory(id)).corn ?? 0).toBe(0);
    expect((await listStackAcresMachines(id))[0].status).toBe("working");
  });

  it("gives the ingredients back when the machine never started", async () => {
    const { token, id } = await ready(nothing);
    await farm.placeStackAcresMachine(token, "mill", NOON);
    await adjustStackAcresInventory(id, "corn", 1);
    Object.assign(broken, { write: "startStackAcresMachine", lands: false });
    await expect(farm.processStackAcresRecipeAction(token, "cattle_feed", NOON)).rejects.toThrow("no answer");
    expect((await readStackAcresInventory(id)).corn).toBe(1);
  });

  describe("feeding a sheep", () => {
    async function hungrySheep(token: string, id: string) {
      const fedAt = new Date(NOON.getTime() - 40 * DAY);
      const unit = await createStackAcresUnit(id, { stock: "pig", stake: 100, yieldQuantity: 3, startedAt: fedAt, readyAt: NOON, lastFedAt: fedAt, lastWateredAt: null, permanent: true });
      await adjustStackAcresInventory(id, "straw", 1);
      await adjustStackAcresFeed(id, 1);
      return unit.id;
    }
    const stores = async (id: string) => [(await readStackAcresInventory(id)).straw ?? 0, await readStackAcresFeed(id)];

    it.each(["pen", "one"])("puts the straw back when the feed can't be taken (%s)", async (way) => {
      const { token, id } = await ready(nothing);
      const sheep = await hungrySheep(token, id);
      Object.assign(broken, { write: "adjustStackAcresFeed", lands: false });
      const zone = stockZone("pig");
      await expect(way === "one" ? farm.feedStackAcres(token, sheep, NOON) : farm.feedStackAcresPen(token, zone, NOON)).rejects.toThrow("no answer");
      expect(await stores(id)).toEqual([1, 1]);
    });

    it("keeps the meal spent when the sheep ate it and only the answer was lost", async () => {
      const { token, id } = await ready(nothing);
      const sheep = await hungrySheep(token, id);
      Object.assign(broken, { write: "feedStackAcresUnit", lands: true });
      await farm.feedStackAcres(token, sheep, NOON);
      expect(await stores(id)).toEqual([0, 0]);
    });

    it("tries again when the straw won't go back", async () => {
      const { token, id } = await ready(nothing);
      const sheep = await hungrySheep(token, id);
      await adjustStackAcresFeed(id, -1);
      // Taking the straw and looking on every shelf go through; putting the straw back fails.
      Object.assign(broken, { write: "adjustStackAcresInventory", lands: false, after: servingOrder("pig").length });
      await expect(farm.feedStackAcres(token, sheep, NOON)).rejects.toThrow("out of feed");
      expect(broken.write).toBeNull();
      expect(await stores(id)).toEqual([1, 0]);
    });
  });

  describe("clearing land", () => {
    const tree = LAND_OBSTACLES.cropfields.find((obstacle) => obstacle.kind === "tree")!.id;
    const energy = async (id: string) => energyAt(await readStackAcresEnergy(id), NOON);

    it.each([["getOrCreateStackAcresLandObstacle"], ["writeStackAcresLandObstacle"]])("costs no energy when %s fails", async (write) => {
      const { token, id } = await ready(nothing);
      Object.assign(broken, { write, lands: false });
      await expect(farm.workStackAcresLand(token, tree, NOON)).rejects.toThrow("no answer");
      expect(await energy(id)).toBe(100);
    });

    it("counts a swing that landed without saying so", async () => {
      const { token, id } = await ready(nothing);
      Object.assign(broken, { write: "writeStackAcresLandObstacle", lands: true });
      const { landCleared } = await farm.workStackAcresLand(token, tree, NOON);
      expect(landCleared?.obstacleId).toBe(tree);
      expect(await energy(id)).toBeLessThan(100);
    });
  });

  it("doesn't touch the pack when the Market isn't yours", async () => {
    const { token, id } = await ready(nothing);
    await adjustStackAcresInventory(id, "eggs", 5);
    Object.assign(broken, { write: "adjustStackAcresInventory", lands: false });
    await expect(farm.depositStackAcresGroceryStock(token, { item: "eggs", quantity: 5 }, NOON)).rejects.toThrow("isn't yours");
    broken.write = null;
    expect((await readStackAcresInventory(id)).eggs).toBe(5);
  });

  it("answers plainly when two taps place the same machine", async () => {
    const { token, id } = await ready(nothing);
    const taps = await Promise.allSettled([1, 2].map(() => farm.placeStackAcresMachine(token, "mill", NOON)));
    const refused = taps.find((tap) => tap.status === "rejected") as PromiseRejectedResult;
    expect(refused.reason).toBeInstanceOf(farm.StackAcresRequestError);
    expect((await listStackAcresMachines(id)).length).toBe(1);
  });
});

it("waters the rest of a row when one bed fails, and puts that water back", async () => {
  const { token, id } = await ready({ write: "", buy: async () => undefined, held: async () => 0 });
  await adjustStackAcresSeedStock(id, "carrot", 3);
  for (let bed = 0; bed < 3; bed += 1) await placeStackAcresSoilTile(id, bed, 0);
  for (let seed = 0; seed < 3; seed += 1) await farm.stockStackAcres(token, { stock: "carrot" }, NOON);
  const beds = (await listStackAcresUnits(id)).map((unit) => unit.id);
  const full = await readStackAcresWater(id);
  Object.assign(broken, { write: "waterStackAcresUnit", lands: false });
  await farm.waterStackAcresGroup(token, beds, NOON);
  expect((await listStackAcresUnits(id)).filter((unit) => unit.lastWateredAt !== null)).toHaveLength(2);
  expect(await readStackAcresWater(id)).toBe(full - 2);
});

it("tries a Gold refund again when the first try fails", async () => {
  const { token } = await ready({ write: "", setUp: (owner) => farm.buyStackAcresRestaurant(owner, NOON), buy: async () => undefined, held: async () => 0 });
  const purse = await gold(token);
  Object.assign(broken, { write: "creditGoldByProfileLedgered", lands: false });
  const tooMuch = MENU_RULES.fridgeHolds + 1;
  await expect(farm.stockStackAcresRestaurant(token, { item: "potato", quantity: tooMuch, from: "market" }, NOON)).rejects.toThrow("can't hold");
  expect(broken.write).toBeNull();
  expect(await gold(token)).toBe(purse);
});
