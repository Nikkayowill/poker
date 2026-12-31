/**
 * For tests. The database's all-or-nothing functions, stood in for by the same writes done in memory, so the farm's
 * own code can be run through them. The real ones are checked in stackacres-save-lifecycle.sql.test.ts.
 *
 *   vi.mock("./stackacres-tables/at-once", () => import("./stackacres-database-stand-in"));
 *   vi.mock("./stackacres-tables/harvest", () => import("./stackacres-database-stand-in"));
 */
import { addStackAcresSkillXp } from "./stackacres-skill-store";
import { bumpStackAcresRevision } from "./stackacres-revision-store";
import { readGrocery, writeGrocery } from "./stackacres-grocery-store";
import { readStackAcresHunt, writeStackAcresHunt } from "./stackacres-hunt-store";
import { readLounge, writeLounge } from "./stackacres-lounge-store";
import { readRestaurant, writeRestaurant } from "./stackacres-restaurant-store";
import { setStackAcresSoilTileEnriched } from "./stackacres-soil-store";
import * as energyTable from "./stackacres-tables/energy";
import * as feedAndWater from "./stackacres-tables/feed-and-water";
import * as gathering from "./stackacres-tables/gathering";
import * as inventory from "./stackacres-tables/inventory";
import * as machines from "./stackacres-tables/machines";
import * as units from "./stackacres-tables/units";

const store = { ...energyTable, ...feedAndWater, ...gathering, ...inventory, ...machines, ...units };

type Store = typeof store & typeof import("./stackacres-tables/at-once") & typeof import("./stackacres-tables/harvest");
type Goods = readonly { readonly item: Parameters<Store["adjustStackAcresInventory"]>[1]; readonly quantity: number }[];

/** Off, every function answers null, as on a database that does not have it. */
export const database = {
  on: false,
  /** How many of the next calls get no answer. */
  failures: 0,
  /** Whether those calls are saved all the same. */
  landsFirst: false,
  calls: 0,
  /** Run just before each call, given its number, for whatever happens in between. */
  before: null as ((call: number) => unknown) | null,
  kept: new Map<string, unknown>(),
  /** Materials set aside, by key. */
  held: new Map<string, { profileId: string; goods: Goods }>(),
};

export function resetDatabase(on = false): void {
  Object.assign(database, { on, failures: 0, landsFirst: false, calls: 0, before: null });
  database.kept.clear();
  database.held.clear();
}

/** One at a time, as the real ones are by the farm's lock. */
let turn: Promise<unknown> = Promise.resolve();

async function answered<T>(work: () => Promise<T>): Promise<T | null> {
  if (!database.on) return null;
  const run = () => {
    const mine = turn.then(work);
    turn = mine.catch(() => undefined);
    return mine;
  };
  database.calls += 1;
  await database.before?.(database.calls);
  if (database.failures > 0) {
    database.failures -= 1;
    if (database.landsFirst) await run();
    throw new Error("no answer");
  }
  return run();
}

/** Only an answer that settled something is kept under its key, like the real ones. */
function keyed<T>(key: string, settled: (answer: T) => boolean, write: () => Promise<T>): Promise<T | null> {
  return answered(async () => {
    if (database.kept.has(key)) return structuredClone(database.kept.get(key)) as T;
    const answer = await write();
    if (settled(answer)) database.kept.set(key, structuredClone(answer));
    return answer;
  });
}

const count = (goods: Goods) => {
  const wanted = new Map<Goods[number]["item"], number>();
  for (const { item, quantity } of goods) wanted.set(item, (wanted.get(item) ?? 0) + quantity);
  return wanted;
};
/** All of it or none: null when taken, or what is short. */
const take = async (profileId: string, goods: Goods) => {
  const shelf = await store.readStackAcresInventory(profileId);
  for (const [item, quantity] of count(goods)) if ((shelf[item] ?? 0) < quantity) return item;
  await give(profileId, goods.map(({ item, quantity }) => ({ item, quantity: -quantity })));
  return null;
};
const give = async (profileId: string, goods: Goods) => {
  for (const { item, quantity } of goods) await store.adjustStackAcresInventory(profileId, item, quantity);
};
const energyVersion = async (profileId: string) => (await store.readStackAcresEnergy(profileId))?.version ?? 0;
const VENUES = {
  lounge: { read: readLounge, write: writeLounge },
  grocery: { read: readGrocery, write: writeGrocery },
  restaurant: { read: readRestaurant, write: writeRestaurant },
  bakery: { read: (id: string) => readRestaurant(id, "bakery"), write: writeRestaurant },
};

export const swingStackAcresLandAtOnce: Store["swingStackAcresLandAtOnce"] = (current, next, goods, energy, xp, key) =>
  keyed(key, (answer) => answer.kind === "landed", async () => {
    const { profileId } = current;
    if ((await energyVersion(profileId)) !== energy.expectedVersion) return { kind: "energy-stale" };
    if (!(await store.writeStackAcresLandObstacle(current, next))) return { kind: "stale" };
    await store.writeStackAcresEnergy(profileId, energy.expectedVersion, energy.next);
    if (goods.item && goods.quantity > 0) await give(profileId, [{ item: goods.item, quantity: goods.quantity }]);
    await addStackAcresSkillXp(profileId, "forestry", xp);
    return { kind: "landed", revision: await bumpStackAcresRevision(profileId) };
  });

export const pickStackAcresForageAtOnce: Store["pickStackAcresForageAtOnce"] = (current, next, energy, key) =>
  keyed(key, (answer) => answer.kind === "landed", async () => {
    const { profileId } = current;
    if ((await energyVersion(profileId)) !== energy.expectedVersion) return { kind: "energy-stale" };
    if (!(await store.writeStackAcresForagePick(current, next))) return { kind: "stale" };
    await store.writeStackAcresEnergy(profileId, energy.expectedVersion, energy.next);
    return { kind: "landed", revision: await bumpStackAcresRevision(profileId) };
  });

export const landStackAcresFishAtOnce: Store["landStackAcresFishAtOnce"] = (profileId, caught, bait, xp, key) =>
  keyed(key, (answer) => answer !== "no-bait", async () => {
    if (bait && (await take(profileId, [{ item: bait, quantity: 1 }]))) return "no-bait";
    await give(profileId, [{ item: caught.species as Goods[number]["item"], quantity: 1 }]);
    await addStackAcresSkillXp(profileId, "fishing", xp);
    return { caught, revision: await bumpStackAcresRevision(profileId) };
  });

export const feedStackAcresUnitAtOnce: Store["feedStackAcresUnitAtOnce"] = (unit, clock, meals, key) =>
  keyed(key, (answer) => typeof answer === "object", async () => {
    const { profileId } = unit;
    const row = await store.getStackAcresUnit(profileId, unit.id);
    if (!row || row.version !== unit.version || row.status !== "working") return "moved-on";
    const shelf = await store.readStackAcresInventory(profileId);
    const sacks = await store.readStackAcresFeed(profileId);
    const bedded = meals.filter(({ straw }) => (shelf.straw ?? 0) >= straw);
    if (bedded.length === 0) return "no-bedding";
    const meal = meals.findIndex((plan) => bedded.includes(plan) && plan.servings.every((source) =>
      (source === "feed" ? sacks : shelf[source] ?? 0) >= plan.servings.filter((other) => other === source).length));
    if (meal < 0) return "no-feed";
    const { servings, straw, fedAt, feedBonus } = meals[meal];
    if (straw > 0) await store.adjustStackAcresInventory(profileId, "straw", -straw);
    for (const source of servings) {
      await (source === "feed" ? store.adjustStackAcresFeed(profileId, -1) : store.adjustStackAcresInventory(profileId, source, -1));
    }
    await store.feedStackAcresUnit(unit, fedAt, clock.readyAt, clock.startedAt, feedBonus - (clock.startedAt ? 0 : unit.feedBonus));
    return { meal };
  });

export const waterStackAcresUnitsAtOnce: Store["waterStackAcresUnitsAtOnce"] = (profileId, now, capacity, beds, xpEach, key) =>
  keyed(key, (answer) => typeof answer === "object" && answer.watered.size > 0, async () => {
    const level = await store.readStackAcresWater(profileId, capacity);
    if (level < 1) return "empty";
    const watered = new Set<string>();
    for (const { unit, crop, careBonus } of beds) {
      if (watered.size >= level) break;
      if (await store.waterStackAcresUnit(unit, now, crop, careBonus)) watered.add(unit.id);
    }
    if (watered.size === 0) return { watered, revision: null };
    await store.adjustStackAcresWater(profileId, -watered.size, capacity);
    await addStackAcresSkillXp(profileId, "farming", xpEach * watered.size);
    return { watered, revision: await bumpStackAcresRevision(profileId) };
  });

export const startStackAcresMachineAtOnce: Store["startStackAcresMachineAtOnce"] = (machine, run, inputs, key) =>
  keyed(key, (answer) => answer === "started", async () => {
    const row = (await store.listStackAcresMachines(machine.profileId)).find(({ id }) => id === machine.id);
    if (!row || row.version !== machine.version || row.status !== "idle") return "lost";
    if (await take(machine.profileId, inputs)) return "short";
    await store.startStackAcresMachine(machine, run.startedAt, run.readyAt, run.recipeId, run.units);
    return "started";
  });

export const harvestStackAcresUnitsAtOnce: Store["harvestStackAcresUnitsAtOnce"] = (profileId, now, plan, key) =>
  keyed(key, () => true, async () => {
    const settled = new Set<string>();
    for (const { unit, muckFee, restart, credits, enrichSlot } of plan()) {
      if (!(await store.collectStackAcresUnit(unit, now, muckFee, restart))) continue;
      settled.add(unit.id);
      await give(profileId, credits);
      if (enrichSlot !== null) await setStackAcresSoilTileEnriched(profileId, enrichSlot, true);
    }
    return { settled, revision: await bumpStackAcresRevision(profileId) };
  });

export const settleStackAcresHuntAtOnce: Store["settleStackAcresHuntAtOnce"] = (profileId, version, quietUntilMs, shot, key) =>
  keyed(key, (answer) => answer !== "moved", async () => {
    const hunt = await readStackAcresHunt(profileId);
    if (hunt.version !== version || !hunt.attempt) return "moved";
    await writeStackAcresHunt(profileId, version, { ...hunt, attempt: null, quietUntilMs }, new Date());
    const tag = shot.tag && (await take(profileId, [{ item: "hunting_tag", quantity: 1 }])) === null;
    if (tag || !shot.tag) {
      await give(profileId, shot.goods);
      if (shot.xp >= 1) await addStackAcresSkillXp(profileId, "hunting", shot.xp);
    }
    return { tag, revision: await bumpStackAcresRevision(profileId) };
  });

/** Reads the shop back out of the columns, for the parts that stocking or the time since can change. */
export const stockStackAcresVenueAtOnce: Store["stockStackAcresVenueAtOnce"] = (profileId, venue, version, row, goods, key) =>
  keyed(key, (answer) => answer === "stocked", async () => {
    const { read, write } = VENUES[venue];
    const shop = await read(profileId);
    if (!shop || shop.version !== version) return "moved";
    if (await take(profileId, goods)) return "short";
    const shelf = venue === "lounge" || venue === "grocery" ? { stock: row.stock } : { fridge: row.fridge };
    const till = {
      ...shop.till,
      takings: row.till_takings,
      openedAt: row.till_opened_at,
      ...(row.till_wages === undefined ? {} : { wages: row.till_wages }),
      ...(row.till_since === undefined ? {} : { since: row.till_since }),
    };
    await write(profileId, version, { ...shop, ...shelf, ...(row.shift ? { shift: row.shift } : {}), till, collected: row.collected } as never);
    return "stocked";
  });

export const holdStackAcresGoods: Store["holdStackAcresGoods"] = (profileId, goods, key) =>
  answered(async () => {
    if (database.held.has(key)) return "held";
    const short = await take(profileId, goods);
    if (short) return { short };
    database.held.set(key, { profileId, goods });
    return "held";
  });

export const settleStackAcresHeldGoods: Store["settleStackAcresHeldGoods"] = async (_profileId, key, spent) => {
  await answered(async () => {
    const held = database.held.get(key);
    database.held.delete(key);
    if (held && !spent) await give(held.profileId, held.goods);
  });
};

export const returnStrandedStackAcresGoods: Store["returnStrandedStackAcresGoods"] = async () => ({ returned: 0 });
