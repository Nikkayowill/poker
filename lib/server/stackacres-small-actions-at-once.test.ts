import { randomUUID } from "crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Swings, catches and meals through the database's all-or-nothing functions. Each function is stood in for by the
 * same writes done in memory, so the farm's own code runs both ways and must leave the same farm. What the real
 * functions do is checked in stackacres-save-lifecycle.sql.test.ts.
 */
const db = vi.hoisted(() => ({ on: false, failures: 0, landsFirst: false, calls: 0, kept: new Map<string, unknown>() }));

vi.mock("server-only", () => ({}));
vi.mock("./stackacres-store", async (original) => {
  const actual = await original<typeof import("./stackacres-store")>();
  const { addStackAcresSkillXp } = await import("./stackacres-skill-store");
  type Fn<K extends keyof typeof actual> = (typeof actual)[K];

  /** Keyed like the real ones: only an answer that settled something is kept. */
  async function keyed<T>(key: string, settled: (answer: T) => boolean, write: () => Promise<T>): Promise<T | null> {
    if (!db.on) return null;
    db.calls += 1;
    const run = async () => {
      if (db.kept.has(key)) return structuredClone(db.kept.get(key)) as T;
      const answer = await write();
      if (settled(answer)) db.kept.set(key, structuredClone(answer));
      return answer;
    };
    if (db.failures > 0) {
      db.failures -= 1;
      if (db.landsFirst) await run();
      throw new Error("no answer");
    }
    return run();
  }

  const swing: Fn<"swingStackAcresLandAtOnce"> = (current, next, goods, energy, xp, key) =>
    keyed(key, (answer) => answer.kind === "landed", async () => {
      if (((await actual.readStackAcresEnergy(current.profileId))?.version ?? 0) !== energy.expectedVersion) return { kind: "energy-stale" };
      if (!(await actual.writeStackAcresLandObstacle(current, next))) return { kind: "stale" };
      await actual.writeStackAcresEnergy(current.profileId, energy.expectedVersion, energy.next);
      if (goods.item && goods.quantity > 0) await actual.adjustStackAcresInventory(current.profileId, goods.item, goods.quantity);
      await addStackAcresSkillXp(current.profileId, "forestry", xp);
      return { kind: "landed", revision: 7 };
    });
  const fish: Fn<"landStackAcresFishAtOnce"> = (profileId, caught, bait, xp, key) =>
    keyed(key, (answer) => answer !== "no-bait", async () => {
      if (bait && (await actual.adjustStackAcresInventory(profileId, bait, -1)) === null) return "no-bait" as const;
      await actual.adjustStackAcresInventory(profileId, caught.species as "wheat", 1);
      await addStackAcresSkillXp(profileId, "fishing", xp);
      return { caught, revision: 7 };
    });
  const feed: Fn<"feedStackAcresUnitAtOnce"> = (unit, clock, meals, key) =>
    keyed(key, (answer) => typeof answer === "object", async () => {
      const row = await actual.getStackAcresUnit(unit.profileId, unit.id);
      if (!row || row.version !== unit.version) return "moved-on" as const;
      const shelf = await actual.readStackAcresInventory(unit.profileId);
      const sacks = await actual.readStackAcresFeed(unit.profileId);
      const bedded = meals.filter(({ straw }) => (shelf.straw ?? 0) >= straw);
      if (bedded.length === 0) return "no-bedding" as const;
      const meal = meals.findIndex((plan) => bedded.includes(plan) && plan.servings.every((source) =>
        (source === "feed" ? sacks : shelf[source] ?? 0) >= plan.servings.filter((other) => other === source).length));
      if (meal < 0) return "no-feed" as const;
      const { servings, straw, fedAt, feedBonus } = meals[meal];
      if (straw > 0) await actual.adjustStackAcresInventory(unit.profileId, "straw", -straw);
      for (const source of servings) {
        await (source === "feed" ? actual.adjustStackAcresFeed(unit.profileId, -1) : actual.adjustStackAcresInventory(unit.profileId, source, -1));
      }
      await actual.feedStackAcresUnit(unit, fedAt, clock.readyAt, clock.startedAt, feedBonus - (clock.startedAt ? 0 : unit.feedBonus));
      return { meal };
    });
  return { ...actual, swingStackAcresLandAtOnce: swing, landStackAcresFishAtOnce: fish, feedStackAcresUnitAtOnce: feed };
});

import { LAND_OBSTACLES } from "@/lib/stackacres/land-clearing";
import { energyAt } from "@/lib/stackacres/energy";
import type { StackAcresStock } from "@/lib/stackacres/catalogue";
import { ensureProfile } from "./profile-store";
import { __resetStackAcresIntentsForTest } from "./stackacres-intent-store";
import { readStackAcresSkillXp } from "./stackacres-skill-store";
import * as farm from "./stackacres-service";
import {
  __resetStackAcresForTest,
  adjustStackAcresFeed,
  adjustStackAcresInventory,
  createStackAcresMachine,
  createStackAcresUnit,
  getStackAcresUnit,
  listStackAcresLandObstacleStates,
  listStackAcresMachines,
  readStackAcresEnergy,
  readStackAcresFeed,
  readStackAcresInventory,
} from "./stackacres-store";

const HOUR = 60 * 60 * 1000;
const NOON = new Date("2026-12-20T12:00:00Z");

async function player() {
  const token = randomUUID();
  return { token, id: (await ensureProfile(token)).id };
}
const energy = async (id: string) => energyAt(await readStackAcresEnergy(id), NOON);

beforeEach(() => {
  __resetStackAcresForTest();
  __resetStackAcresIntentsForTest();
  Object.assign(db, { on: false, failures: 0, landsFirst: false, calls: 0 });
  db.kept.clear();
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("a swing at the land", () => {
  const { id: tree } = LAND_OBSTACLES.cropfields[0];
  const swing = (token: string) => farm.workStackAcresLand(token, tree, NOON);
  const standing = async (id: string) => ({
    land: await listStackAcresLandObstacleStates(id),
    shelf: await readStackAcresInventory(id),
    energy: await energy(id),
    xp: (await readStackAcresSkillXp(id)).forestry,
  });

  it("leaves the farm as the separate writes do", async () => {
    const [apart, whole] = [await player(), await player()];
    const expected = [await swing(apart.token), await swing(apart.token)].map(({ landCleared }) => landCleared);
    db.on = true;
    expect([await swing(whole.token), await swing(whole.token)].map(({ landCleared }) => landCleared)).toEqual(expected);
    expect(await standing(whole.id)).toEqual(await standing(apart.id));
    expect(db.calls).toBe(2);
  });

  it("costs and gives once when its answer was lost", async () => {
    const [once, lost] = [await player(), await player()];
    db.on = true;
    await swing(once.token);
    Object.assign(db, { failures: 2, landsFirst: true });
    expect((await swing(lost.token)).landCleared).not.toBeNull();
    expect(await standing(lost.id)).toEqual(await standing(once.id));
  });

  it("takes no energy when it cannot be saved", async () => {
    const { token, id } = await player();
    const before = await energy(id);
    Object.assign(db, { on: true, failures: 3 });
    await expect(swing(token)).rejects.toMatchObject({ status: 503 });
    expect(await energy(id)).toBe(before);
  });
});

describe("landing a fish", () => {
  const cast = (castId?: string) => ({ water: "lake" as const, bait: true, cast: 0.5, castId });
  const FISHLESS = new Set(["radish"]);
  const bag = async (id: string) => Object.entries(await readStackAcresInventory(id)).filter(([item]) => !FISHLESS.has(item)).reduce((sum, [, count]) => sum + (count ?? 0), 0);
  async function angler(radishes = 3) {
    const who = await player();
    if (radishes > 0) await adjustStackAcresInventory(who.id, "radish", radishes);
    return who;
  }
  const radishes = async (id: string) => (await readStackAcresInventory(id)).radish ?? 0;

  it("spends one bait and bags one fish", async () => {
    db.on = true;
    const { token, id } = await angler();
    expect((await farm.catchStackAcresFish(token, cast(randomUUID()), NOON)).fishCaught).toBeTruthy();
    expect([await bag(id), await radishes(id)]).toEqual([1, 2]);
    expect((await readStackAcresSkillXp(id)).fishing).toBeGreaterThan(0);
  });

  it("lands one fish for a cast sent again after every answer was lost", async () => {
    Object.assign(db, { on: true, failures: 3, landsFirst: true });
    const { token, id } = await angler();
    const castId = randomUUID();
    await expect(farm.catchStackAcresFish(token, cast(castId), NOON)).rejects.toMatchObject({ status: 503 });
    const kept = db.kept.get(`fish:${castId}`) as { caught: { species: string } };
    // A Fishing level later, the same cast would work out to another fish. The one in the bag is the one answered.
    const again = await farm.catchStackAcresFish(token, cast(castId), NOON);
    expect(again.fishCaught).toEqual(kept.caught);
    expect([await bag(id), await radishes(id)]).toEqual([1, 2]);
  });

  it("gives the energy back and takes no fish without bait", async () => {
    db.on = true;
    const { token, id } = await angler(0);
    const before = await energy(id);
    await expect(farm.catchStackAcresFish(token, cast(randomUUID()), NOON)).rejects.toThrow("no radishes");
    expect([await bag(id), await energy(id)]).toEqual([0, before]);
  });
});

describe("a meal", () => {
  async function hungry(stock: StackAcresStock, stores: { feed?: number; straw?: number; spinach?: number }) {
    const who = await player();
    const past = new Date(NOON.getTime() - 100 * HOUR);
    const unit = (await createStackAcresUnit(who.id, {
      stock, stake: 10, yieldQuantity: 2, startedAt: past, readyAt: new Date(NOON.getTime() + HOUR), lastFedAt: past, lastWateredAt: null, permanent: true,
    }))!;
    if (stores.feed) await adjustStackAcresFeed(who.id, stores.feed);
    if (stores.straw) await adjustStackAcresInventory(who.id, "straw", stores.straw);
    if (stores.spinach) await adjustStackAcresInventory(who.id, "spinach", stores.spinach);
    return { ...who, unit: unit.id };
  }
  const left = async (who: { id: string; unit: string }) => {
    const { lastFedAt, readyAt, startedAt, feedBonus, version } = (await getStackAcresUnit(who.id, who.unit))!;
    return { feed: await readStackAcresFeed(who.id), shelf: await readStackAcresInventory(who.id), row: { lastFedAt, readyAt, startedAt, feedBonus, version } };
  };

  it.each([
    ["hen", { feed: 2, spinach: 1 }],
    ["hen", { feed: 2 }],
    ["pig", { feed: 2, straw: 2 }],
  ] as const)("leaves a %s and the stores (%o) as the separate writes do", async (stock, stores) => {
    const [apart, whole] = [await hungry(stock, stores), await hungry(stock, stores)];
    await farm.feedStackAcres(apart.token, apart.unit, NOON);
    db.on = true;
    await farm.feedStackAcres(whole.token, whole.unit, NOON);
    expect(await left(whole)).toEqual(await left(apart));
    expect(db.calls).toBe(1);
  });

  it("eats one serving when its answer was lost", async () => {
    const who = await hungry("pig", { feed: 2, straw: 2 });
    Object.assign(db, { on: true, failures: 2, landsFirst: true });
    await farm.feedStackAcres(who.token, who.unit, NOON);
    expect(await left(who)).toMatchObject({ feed: 1, shelf: { straw: 1 }, row: { lastFedAt: NOON.toISOString(), version: 2 } });
  });

  it("says which is short, and takes nothing", async () => {
    db.on = true;
    const [strawless, feedless] = [await hungry("pig", { feed: 1 }), await hungry("pig", { straw: 1 })];
    await expect(farm.feedStackAcres(strawless.token, strawless.unit, NOON)).rejects.toThrow("Straw goes with the feed");
    await expect(farm.feedStackAcres(feedless.token, feedless.unit, NOON)).rejects.toThrow("out of feed");
    expect([(await left(strawless)).feed, (await left(feedless)).shelf.straw]).toEqual([1, 1]);
  });

  describe("from the Feed Silo", () => {
    async function silo() {
      const who = await hungry("hen", { feed: 50 });
      await createStackAcresMachine(who.id, "feed_silo", new Date(NOON.getTime() - 200 * HOUR));
      return who;
    }
    const counted = async (id: string) => (await listStackAcresMachines(id)).find(({ kind }) => kind === "feed_silo")!.autoFeeds;

    it("leaves the animal, the feed and its count as the separate writes do", async () => {
      const [apart, whole] = [await silo(), await silo()];
      await farm.workStackAcres(apart.token, NOON);
      db.on = true;
      await farm.workStackAcres(whole.token, NOON);
      expect(await left(whole)).toEqual(await left(apart));
      expect(await counted(whole.id)).toBe(await counted(apart.id));
      expect((await left(whole)).feed).toBe(50 - (await counted(whole.id)));
      expect(await counted(whole.id)).toBeGreaterThan(0);
    });

    it("keeps a meal it can't confirm on the day's count", async () => {
      Object.assign(db, { on: true, failures: 3, landsFirst: true });
      const who = await silo();
      await farm.workStackAcres(who.token, NOON);
      expect((await left(who)).feed).toBe(50 - (await counted(who.id)));
      expect((await left(who)).feed).toBeLessThan(50);
    });
  });
});
