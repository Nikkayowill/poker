import { cropFieldObstaclePlacements } from "./crop-field-obstacles";
import { landTreeThickness } from "./land-tree-thickness";
import { WOOD_HITS_TO_FELL, WOOD_PER_HIT_BY_THICKNESS } from "./wood";
import { HITS_TO_BREAK, STONE_PER_SWING } from "./stone-nodes";
import { treeThickness, WOOD_NODE_IDS } from "./tree-nodes";
import { isWildMapTile, mapToSoilTile } from "./hoeable";
import { acreAtMapTile } from "./acres";
import { isFenceableMapTile } from "./fences";
import { isHerdMapTile } from "./herd";
import { HOMESTEAD_MAP_HEIGHT, HOMESTEAD_MAP_WIDTH } from "./homestead-ground";
import { describe, expect, it } from "vitest";
import type { PlayerProfile } from "@/lib/profile/types";
import { STACKACRES_CATALOGUE } from "./catalogue";
import { stackacresStockPrice } from "./market";
import { HOME_SECTOR } from "./sectors";
import { withLocalClockUnit, type StackAcresUnitSnapshot } from "./units";
import { WATER_CAPACITY } from "./water-can";
import { MACHINE_CATALOGUE } from "./machines";
import { RECIPE_CATALOGUE } from "./recipes";
import { STACKACRES_FEED } from "./catalogue";
import { toolUpgradePrice } from "./equipment";
import { applyInfluenceDiscount } from "./influence-tiers";
import {
  LAND_OBSTACLES,
  LAND_OBSTACLE_DEFS,
  LAND_SWING_ENERGY,
  landObstacleSnapshot,
} from "./land-clearing";
import {
  isOptimisticUnitId,
  predictStackAcresAction,
  predictedTreeSwing,
  unitIdsIn,
  withResolvedUnitIds,
  type FarmPredictContext,
  type MachineView,
} from "./optimistic-actions";

const NOW = new Date("2026-09-05T12:00:00.000Z");
const DAY = 100;

function dryCarrot(id: string): StackAcresUnitSnapshot {
  return unit({ id, stock: "carrot", state: "dry", growDays: 2, daysGrown: 1, settledDay: DAY, wateredDay: DAY - 1 });
}

function profile(overrides: Partial<PlayerProfile> = {}): PlayerProfile {
  return { id: "p1", goldBalance: 100_000, unlimitedGold: false, ...overrides } as PlayerProfile;
}

function unit(overrides: Partial<StackAcresUnitSnapshot> = {}): StackAcresUnitSnapshot {
  return {
    id: "unit-1",
    state: "hungry",
    stock: "hen",
    stake: 25,
    yieldQuantity: 4,
    startedAt: new Date(NOW.getTime() - 20 * 60 * 1000).toISOString(),
    readyAt: new Date(NOW.getTime() + (overrides.state === "working" ? 5 : -5) * 60 * 1000).toISOString(),
    progress: 1,
    // Only a hungry one is past its mealtime.
    hungryAt: new Date(NOW.getTime() + (overrides.state === undefined || overrides.state === "hungry" ? -60 : 60) * 1000).toISOString(),
    thirstyAt: null,
    isWatered: true,
    seed: false,
    muckFee: null,
    permanent: false,
    housedIn: null,
    soilSlot: null,
    ...overrides,
  };
}

function ctx(overrides: Partial<FarmPredictContext> = {}): FarmPredictContext {
  const p = overrides.profile === undefined ? profile() : overrides.profile;
  return {
    profile: p,
    goldBalance: p?.goldBalance ?? 0,
    unlimitedGold: p?.unlimitedGold ?? false,
    units: [],
    feed: 5,
    water: WATER_CAPACITY,
    energy: { level: 100, updatedAt: NOW.toISOString() },
    capacity: {},
    seedStock: {},
    toolTier: "trowel",
    cutters: ["scythe"],
    sectors: [HOME_SECTOR],
    upkeep: { fee: 0, paidToday: 0, due: 0 },
    influence: 0,
    contract: null,
    greenhouse: null,
    cropFieldsUnlocked: false,
    soilTiles: [],
    forageNodes: [],
    landObstacles: [],
    woodNodes: [],
    stoneNodes: [],
    fences: [],
    paths: [],
    sprinklers: [],
    guardDogs: [],
    inventory: {},
    machines: [],
    nowMs: NOW.getTime(),
    day: DAY,
    ...overrides,
  };
}

function machine(overrides: Partial<MachineView> = {}): MachineView {
  return {
    id: "mill-1",
    kind: "mill",
    status: "idle",
    startedAt: null,
    readyAt: null,
    recipeId: null,
    unitsProcessing: 0,
    done: false,
    progress: null,
    autoFeedsLeft: null,
    canStart: false,
    ...overrides,
  };
}

describe("predictStackAcresAction: the processing track", () => {
  it("places a machine: debits its price, adds an idle row, keeps the open contract", () => {
    const contract = { id: "c1", status: "open" } as FarmPredictContext["contract"];
    const patch = predictStackAcresAction(
      { action: "place-machine", kind: "dairy" },
      ctx({ profile: profile({ goldBalance: 1000 }), contract, inventory: { milk: 3 } }),
    );
    expect(patch?.profile?.goldBalance).toBe(1000 - MACHINE_CATALOGUE.dairy.placeCost);
    expect(patch?.machines?.map((m) => m.kind)).toEqual(["dairy"]);
    expect(patch?.machines?.[0].canStart).toBe(true);
    expect(patch?.contract).toBe(contract);
  });

  it("runs an instant recipe through the shelf in one step", () => {
    const patch = predictStackAcresAction(
      { action: "process", recipe: "cheese" },
      ctx({ machines: [machine({ id: "d1", kind: "dairy", canStart: true })], inventory: { milk: 4 } }),
    );
    expect(patch?.inventory).toEqual({ milk: 1, cheese: 1 });
    expect(patch?.machines?.[0].status).toBe("idle");
    expect(patch?.machines?.[0].canStart).toBe(false);
  });

  it("grinds wheat immediately without a queue entry", () => {
    const patch = predictStackAcresAction(
      { action: "process", recipe: "flour" },
      ctx({ machines: [machine({ id: "m1", kind: "mill", canStart: true })], inventory: { wheat: 3 } }),
    );
    expect(patch?.inventory).toEqual({ wheat: 0, flour: 1 });
    expect(patch?.machines?.[0].status).toBe("idle");
  });

  it("refuses a recipe with no idle machine of its kind or too little input", () => {
    expect(
      predictStackAcresAction({ action: "process", recipe: "cheese" }, ctx({ inventory: { milk: 9 } })),
    ).toBeNull();
    const busy = machine({ id: "m1", kind: "mill", status: "working" });
    expect(
      predictStackAcresAction({ action: "process", recipe: "flour" }, ctx({ machines: [busy], inventory: { wheat: 9 } })),
    ).toBeNull();
    expect(
      predictStackAcresAction(
        { action: "process", recipe: "cloth" },
        ctx({ machines: [machine({ id: "l1", kind: "loom" })], inventory: { wool: 3 } }),
      ),
    ).toBeNull();
  });

  it("sells: the goods leave the shelf at once, the Gold waits for the server", () => {
    const contract = { id: "c1", status: "open" } as FarmPredictContext["contract"];
    const patch = predictStackAcresAction(
      { action: "sell", buyer: "market-booth", item: "eggs", quantity: 3 },
      ctx({ inventory: { eggs: 5, milk: 2 }, contract }),
    );
    expect(patch?.inventory).toEqual({ eggs: 2, milk: 2 });
    expect(patch?.profile).toBeUndefined();
    expect(patch?.contract).toBe(contract);
  });

  it("fills a town order: the goods leave with it, and only the order in hand is filled", () => {
    const contract = { id: "c1", status: "open", item: "eggs", quantity: 3, goldReward: 40, influenceReward: 2, createdAt: "" } as const;
    const filled = predictStackAcresAction({ action: "fulfill-contract", contractId: "c1" }, ctx({ inventory: { eggs: 5 }, contract }));
    expect(filled?.inventory).toEqual({ eggs: 2 });
    expect(filled?.contract).toBeNull();
    // The server refuses both of these, so neither is guessed.
    expect(predictStackAcresAction({ action: "fulfill-contract" }, ctx({ inventory: { eggs: 2 }, contract }))).toBeNull();
    expect(predictStackAcresAction({ action: "fulfill-contract", contractId: "c0" }, ctx({ inventory: { eggs: 5 }, contract }))).toBeNull();
  });

  it("puts a Cake in an idle Oven: every input leaves now and the Oven runs for its own time", () => {
    const patch = predictStackAcresAction(
      { action: "process", recipe: "cake" },
      ctx({ machines: [machine({ id: "o1", kind: "oven" })], inventory: { eggs: 2, milk: 1, flour: 1 } }),
    );
    expect(patch?.inventory).toEqual({ eggs: 0, milk: 0, flour: 0 });
    const oven = patch?.machines?.[0];
    expect(oven).toMatchObject({ status: "working", recipeId: "cake", unitsProcessing: 1 });
    expect(Date.parse(oven!.readyAt!)).toBe(NOW.getTime() + RECIPE_CATALOGUE.cake.processingMs);
  });

  it("makes a stack of an instant recipe in one step", () => {
    const patch = predictStackAcresAction(
      { action: "process", recipe: "cheese", batches: 3 },
      ctx({ machines: [machine({ id: "d1", kind: "dairy" })], inventory: { milk: 10 } }),
    );
    expect(patch?.inventory).toEqual({ milk: 1, cheese: 3 });
    expect(
      predictStackAcresAction(
        { action: "process", recipe: "cheese", batches: 4 },
        ctx({ machines: [machine({ id: "d1", kind: "dairy" })], inventory: { milk: 10 } }),
      ),
    ).toBeNull();
  });

  it("queues a stack of Oven batches for N times the wait", () => {
    const patch = predictStackAcresAction(
      { action: "process", recipe: "bread", batches: 4 },
      ctx({ machines: [machine({ id: "o1", kind: "oven" })], inventory: { flour: 5 } }),
    );
    expect(patch?.inventory).toEqual({ flour: 1 });
    expect(patch?.energy?.level).toBe(96);
    const oven = patch?.machines?.[0];
    expect(oven?.unitsProcessing).toBe(8);
    expect(Date.parse(oven!.readyAt!)).toBe(NOW.getTime() + RECIPE_CATALOGUE.bread.processingMs * 4);
  });
});

describe("predictStackAcresAction: feed/water/clear", () => {
  it("feeds a hungry unit and spends one serving", () => {
    const hen = unit({ state: "hungry" });
    const patch = predictStackAcresAction(
      { action: "feed", unitId: hen.id },
      ctx({ units: [hen], feed: 3 }),
    );
    expect(patch?.feed).toBe(2);
    expect(patch?.units?.[0].id).toBe(hen.id);
    expect(Date.parse(patch!.units![0].hungryAt!)).toBeGreaterThan(NOW.getTime());
  });

  it("refuses to feed with no servings in the barn", () => {
    const hen = unit({ state: "hungry" });
    const patch = predictStackAcresAction({ action: "feed", unitId: hen.id }, ctx({ units: [hen], feed: 0 }));
    expect(patch).toBeNull();
  });

  it("waters a dry crop without touching Gold", () => {
    const crop = dryCarrot("c1");
    const patch = predictStackAcresAction({ action: "water", unitId: crop.id }, ctx({ units: [crop] }));
    expect(patch?.units?.[0].id).toBe(crop.id);
    expect(patch?.profile).toBeUndefined();
  });

  it("spends one unit from the watering can", () => {
    const crop = dryCarrot("c1");
    const patch = predictStackAcresAction({ action: "water", unitId: crop.id }, ctx({ units: [crop], water: 4 }));
    expect(patch?.water).toBe(3);
  });

  it("refuses to water from an empty can", () => {
    const crop = dryCarrot("c1");
    expect(predictStackAcresAction({ action: "water", unitId: crop.id }, ctx({ units: [crop], water: 0 }))).toBeNull();
  });

  it("waters a whole group in one patch when unitIds names more than one", () => {
    const a = dryCarrot("c1");
    const b = dryCarrot("c2");
    const c = dryCarrot("c3");
    const patch = predictStackAcresAction(
      { action: "water", unitId: a.id, unitIds: [a.id, b.id, c.id] },
      ctx({ units: [a, b, c], water: 10 }),
    );
    expect(patch?.water).toBe(7);
    for (const before of [a, b, c]) {
      const after = patch?.units?.find((u) => u.id === before.id);
      expect(after?.wateredDay).toBe(DAY);
      expect(after?.state).toBe("working");
    }
  });

  it("clamps a group water to however much water is actually left", () => {
    const a = dryCarrot("c1");
    const b = dryCarrot("c2");
    const c = dryCarrot("c3");
    const patch = predictStackAcresAction(
      { action: "water", unitId: a.id, unitIds: [a.id, b.id, c.id] },
      ctx({ units: [a, b, c], water: 2 }),
    );
    expect(patch?.water).toBe(0);
    const stillDue = patch?.units?.filter((u) => u.wateredDay !== DAY) ?? [];
    expect(stillDue).toHaveLength(1);
  });

  it("fills the can at the well, and guesses nothing for a can already full", () => {
    expect(predictStackAcresAction({ action: "draw-water" }, ctx({ water: 2 }))?.water).toBe(WATER_CAPACITY);
    expect(predictStackAcresAction({ action: "draw-water" }, ctx({ water: WATER_CAPACITY }))).toBeNull();
  });

  it("feeds a pen's hungry animals soonest-hungry first, one serving each", () => {
    // Not due yet: one hungry past its batch has lost it and begun another.
    const readyAt = new Date(NOW.getTime() + 5 * 60_000).toISOString();
    const early = unit({ id: "h1", stock: "hen", state: "hungry", readyAt, hungryAt: new Date(NOW.getTime() - 10 * 60_000).toISOString() });
    const late = unit({ id: "h2", stock: "hen", state: "hungry", hungryAt: new Date(NOW.getTime() - 60_000).toISOString() });
    const fed = unit({ id: "h3", stock: "hen", state: "working" });
    const cow = unit({ id: "c1", stock: "cattle", state: "hungry" });
    const patch = predictStackAcresAction(
      { action: "feed-pen", zone: "henhaven" },
      ctx({ units: [late, fed, early, cow], feed: 1 }),
    );
    expect(patch?.feed).toBe(0);
    const byId = new Map(patch!.units!.map((u) => [u.id, u]));
    expect(Date.parse(byId.get("h1")!.hungryAt!)).toBeGreaterThan(NOW.getTime());
    expect(byId.get("h2")).toBe(late);
    expect(byId.get("h3")).toBe(fed);
    expect(byId.get("c1")).toBe(cow);
  });

  it("asks for no meal for a hen whose lost batch has given way to a new one", () => {
    // Hungry 13 minutes ago and due 6 minutes ago: the new batch is 6 minutes old, and she eats at 8.
    const hen = unit({ hungryAt: new Date(NOW.getTime() - 13 * 60_000).toISOString(), readyAt: new Date(NOW.getTime() - 6 * 60_000).toISOString(), feedBonus: 1 });
    expect(withLocalClockUnit(hen, NOW.getTime(), DAY)).toMatchObject({
      state: "working", startedAt: hen.readyAt, readyAt: new Date(NOW.getTime() + 9 * 60_000).toISOString(), hungryAt: new Date(NOW.getTime() + 2 * 60_000).toISOString(), feedBonus: 0,
    });
    expect(predictStackAcresAction({ action: "feed-pen", zone: "henhaven" }, ctx({ units: [hen], feed: 5 }))).toBeNull();
  });

  it("feeds hens Wheat first, then the Feed Sack, the same as the server", () => {
    const h1 = unit({ id: "h1", stock: "hen", state: "hungry", hungryAt: new Date(NOW.getTime() - 3 * 60_000).toISOString() });
    const h2 = unit({ id: "h2", stock: "hen", state: "hungry", hungryAt: new Date(NOW.getTime() - 2 * 60_000).toISOString() });
    const h3 = unit({ id: "h3", stock: "hen", state: "hungry", hungryAt: new Date(NOW.getTime() - 60_000).toISOString() });
    const patch = predictStackAcresAction(
      { action: "feed-pen", zone: "henhaven" },
      ctx({ units: [h1, h2, h3], feed: 1, inventory: { wheat: 1 } }),
    );
    expect(patch?.inventory?.wheat).toBe(0);
    expect(patch?.feed).toBe(0);
    const byId = new Map(patch!.units!.map((u) => [u.id, u]));
    expect(byId.get("h3")).toBe(h3);

    const single = predictStackAcresAction({ action: "feed", unitId: "h1" }, ctx({ units: [h1], feed: 0, inventory: { wheat: 2 } }));
    expect(single?.inventory?.wheat).toBe(1);
    expect(single?.feed).toBe(0);
  });

  it("feeds hens Spinach before Wheat, Lettuce and Cabbage", () => {
    const h1 = unit({ id: "h1", stock: "hen", state: "hungry", hungryAt: new Date(NOW.getTime() - 2 * 60_000).toISOString() });
    const h2 = unit({ id: "h2", stock: "hen", state: "hungry", hungryAt: new Date(NOW.getTime() - 60_000).toISOString() });
    const patch = predictStackAcresAction(
      { action: "feed-pen", zone: "henhaven" },
      ctx({ units: [h1, h2], feed: 0, inventory: { spinach: 1, lettuce: 3, cabbage: 1 } }),
    );
    expect(patch?.inventory).toMatchObject({ spinach: 0, lettuce: 2, cabbage: 1 });
    expect(patch?.feed).toBe(0);
  });

  it("spends a Radish on a baited cast and never guesses the fish", () => {
    const patch = predictStackAcresAction({ action: "catch-fish", bait: true, cast: 0.5, water: "lake" }, ctx({ inventory: { radish: 2 } }));
    expect(patch?.inventory?.radish).toBe(1);
    expect(patch?.energy?.level).toBe(95);
    expect(patch?.inventory?.bluegill ?? 0).toBe(0);
    expect(predictStackAcresAction({ action: "catch-fish", bait: true, cast: 0.5, water: "lake" }, ctx({ inventory: {} }))).toBeNull();
  });

  it("eats Bread for 20 energy and refuses when there is none or energy is full", () => {
    const hungry = { level: 30, updatedAt: NOW.toISOString() };
    const patch = predictStackAcresAction({ action: "eat", item: "bread" }, ctx({ energy: hungry, inventory: { bread: 2 } }));
    expect(patch?.energy?.level).toBe(50);
    expect(patch?.inventory?.bread).toBe(1);
    expect(predictStackAcresAction({ action: "eat", item: "bread" }, ctx({ energy: hungry, inventory: {} }))).toBeNull();
    expect(predictStackAcresAction({ action: "eat", item: "cake" }, ctx({ inventory: { cake: 1 } }))).toBeNull();
  });

  it("eats berries off a ready bush for energy and picks it over", () => {
    const tired = { level: 20, updatedAt: NOW.toISOString() };
    const bushes = [{ nodeId: "homestead-1" as const, ready: true, respawnProgress: null }];
    const patch = predictStackAcresAction({ action: "gather-forage", nodeId: "homestead-1" }, ctx({ energy: tired, forageNodes: bushes }));
    expect(patch?.energy?.level).toBe(28);
    expect(patch?.forageNodes?.[0]).toMatchObject({ ready: false, respawnProgress: 0 });
    expect(patch?.seedStock).toBeUndefined();
    const full = { level: 50, updatedAt: NOW.toISOString() };
    expect(predictStackAcresAction({ action: "gather-forage", nodeId: "homestead-1" }, ctx({ energy: full, forageNodes: bushes }))).toBeNull();
    const bare = [{ nodeId: "homestead-1" as const, ready: false, respawnProgress: 0.2 }];
    expect(predictStackAcresAction({ action: "gather-forage", nodeId: "homestead-1" }, ctx({ energy: tired, forageNodes: bare }))).toBeNull();
  });

  it("spends 5 energy on a landed cast and guesses nothing when too tired", () => {
    expect(predictStackAcresAction({ action: "catch-fish", bait: false, cast: 0.5, water: "lake" }, ctx())?.energy?.level).toBe(95);
    expect(
      predictStackAcresAction({ action: "catch-fish", bait: false, cast: 0.5, water: "lake" }, ctx({ energy: { level: 4, updatedAt: NOW.toISOString() } })),
    ).toBeNull();
  });

  it("clears a mucked unit and debits its fee", () => {
    const mucked = unit({ id: "m1", state: "mucked", muckFee: 200 });
    const patch = predictStackAcresAction(
      { action: "clear", unitId: mucked.id },
      ctx({ units: [mucked], profile: profile({ goldBalance: 1000 }) }),
    );
    expect(patch?.units).toEqual([]);
    expect(patch?.profile?.goldBalance).toBe(800);
  });

  it("an admin with unlimited Gold is never refused on a debit", () => {
    const mucked = unit({ id: "m1", state: "mucked", muckFee: 999_999 });
    const patch = predictStackAcresAction(
      { action: "clear", unitId: mucked.id },
      ctx({ units: [mucked], profile: profile({ goldBalance: 0, unlimitedGold: true }) }),
    );
    expect(patch?.profile?.goldBalance).toBe(0);
  });
});

describe("predictStackAcresAction: buying and selling stock", () => {
  it("stocks a fresh crop, debiting the seed price and adding a working row", () => {
    const patch = predictStackAcresAction(
      { action: "stock", stock: "hen" },
      ctx({ profile: profile({ goldBalance: 10_000 }) }),
    );
    expect(patch?.profile?.goldBalance).toBe(10_000 - STACKACRES_CATALOGUE.hen.seedCost);
    expect(patch?.units).toHaveLength(1);
    expect(patch?.units?.[0].permanent).toBe(false);
    expect(patch?.units?.[0].state).toBe("working");
  });

  it("buys a unit outright at the outright price, permanent", () => {
    const price = stackacresStockPrice("hen");
    const patch = predictStackAcresAction(
      { action: "buy-stock", stock: "hen" },
      ctx({ profile: profile({ goldBalance: price }) }),
    );
    expect(patch?.profile?.goldBalance).toBe(0);
    expect(patch?.units?.[0].permanent).toBe(true);
  });

  it("refuses to stock without enough Gold", () => {
    const patch = predictStackAcresAction(
      { action: "stock", stock: "cattle" },
      ctx({ profile: profile({ goldBalance: 1 }) }),
    );
    expect(patch).toBeNull();
  });

  const ONE_BED = [{ tx: 0, ty: 0, order: 0, origin: "purchased" as const }];

  it("stocks a crop by spending a seed off the shelf, never Gold", () => {
    const patch = predictStackAcresAction(
      { action: "stock", stock: "corn" },
      ctx({ profile: profile({ goldBalance: 10_000 }), seedStock: { corn: 2 }, soilTiles: ONE_BED }),
    );
    expect(patch?.profile).toBeUndefined();
    expect(patch?.seedStock).toEqual({ corn: 1 });
    expect(patch?.units).toHaveLength(1);
    expect(patch?.units?.[0].permanent).toBe(false);
  });

  it("guesses nothing for a crop when no bed is free", () => {
    const bare = predictStackAcresAction(
      { action: "stock", stock: "corn" },
      ctx({ profile: profile({ goldBalance: 10_000 }), seedStock: { corn: 2 } }),
    );
    expect(bare).toBeNull();

    const standing = unit({ id: "c1", stock: "corn", state: "working", soilSlot: 0 });
    const full = predictStackAcresAction(
      { action: "stock", stock: "corn" },
      ctx({
        profile: profile({ goldBalance: 10_000 }),
        seedStock: { corn: 2 },
        soilTiles: ONE_BED,
        units: [standing],
      }),
    );
    expect(full).toBeNull();
  });

  // Regression: a crop used to guess `soilSlot: null` and jump to its real tile when the response landed.
  it("plants a crop on the exact bed tapped, not scattered, when that bed is free", () => {
    const patch = predictStackAcresAction(
      { action: "stock", stock: "corn", tx: 0, ty: 0 },
      ctx({ profile: profile({ goldBalance: 10_000 }), seedStock: { corn: 2 }, soilTiles: ONE_BED }),
    );
    expect(patch?.units?.[0].soilSlot).toBe(0);
  });

  it("predicts harvest-and-replant on the same bed and spends one seed", () => {
    const ready = unit({ id: "c1", stock: "corn", state: "ready", soilSlot: 0 });
    const patch = predictStackAcresAction(
      { action: "replant", unitId: ready.id },
      ctx({ seedStock: { corn: 2 }, soilTiles: ONE_BED, units: [ready] }),
    );
    expect(patch?.units).toHaveLength(1);
    expect(patch?.units?.[0].id).not.toBe(ready.id);
    expect(patch?.units?.[0].stock).toBe("corn");
    expect(patch?.units?.[0].soilSlot).toBe(0);
    expect(patch?.seedStock).toEqual({ corn: 1 });
  });

  it("guesses nothing for a tapped bed that is already taken", () => {
    const standing = unit({ id: "c1", stock: "corn", state: "working", soilSlot: 0 });
    const twoBeds = [...ONE_BED, { tx: 1, ty: 0, order: 1, origin: "purchased" as const }];
    const patch = predictStackAcresAction(
      { action: "stock", stock: "corn", tx: 0, ty: 0 },
      ctx({
        profile: profile({ goldBalance: 10_000 }),
        seedStock: { corn: 2 },
        soilTiles: twoBeds,
        units: [standing],
      }),
    );
    expect(patch?.units?.[1].soilSlot).toBeNull();
  });

  it.each([[14, 5], [100, 7]])("applies enrichment before the seasonal adjustment on day %i", (day, expected) => {
    const patch = predictStackAcresAction(
      { action: "stock", stock: "corn", tx: 0, ty: 0 },
      ctx({
        day,
        profile: profile({ goldBalance: 10_000 }),
        seedStock: { corn: 2 },
        soilTiles: [{ ...ONE_BED[0], enriched: true }],
      }),
    );
    const sown = patch?.units?.[0];
    expect(sown?.growDays).toBe(expected);
    expect(patch?.soilTiles?.[0].enriched).toBe(false);
  });

  it("marks a bean's bed enriched when the bean is collected", () => {
    const bean = unit({ id: "b1", stock: "green_bean", state: "ready", soilSlot: 0 });
    const patch = predictStackAcresAction(
      { action: "collect", unitIds: ["b1"] },
      ctx({ soilTiles: ONE_BED, units: [bean] }),
    );
    expect(patch?.soilTiles?.[0].enriched).toBe(true);
  });

  it("guesses nothing for a crop bought outright when no bed is free", () => {
    const price = stackacresStockPrice("corn");
    const bare = predictStackAcresAction(
      { action: "buy-stock", stock: "corn" },
      ctx({ profile: profile({ goldBalance: price }) }),
    );
    expect(bare).toBeNull();

    const patch = predictStackAcresAction(
      { action: "buy-stock", stock: "corn" },
      ctx({ profile: profile({ goldBalance: price }), soilTiles: ONE_BED }),
    );
    expect(patch?.units?.[0].permanent).toBe(true);
  });

  it("retires a permanent unit with no refund", () => {
    const owned = unit({ id: "o1", permanent: true, state: "working" });
    const patch = predictStackAcresAction(
      { action: "retire", unitId: owned.id },
      ctx({ units: [owned], profile: profile({ goldBalance: 500 }) }),
    );
    expect(patch?.units).toEqual([]);
    expect(patch?.profile).toBeUndefined();
  });

  it("refuses to retire a unit that was never bought outright", () => {
    const sown = unit({ id: "s1", permanent: false, state: "working" });
    const patch = predictStackAcresAction({ action: "retire", unitId: sown.id }, ctx({ units: [sown] }));
    expect(patch).toBeNull();
  });
});

describe("predictStackAcresAction: laying a soil tile", () => {
  const inFields = (() => {
    const standing = new Set(cropFieldObstaclePlacements().map((p) => `${p.tx},${p.ty}`));
    for (let my = 0; my < HOMESTEAD_MAP_HEIGHT; my++) {
      for (let mx = 0; mx < HOMESTEAD_MAP_WIDTH; mx++) {
        if (isWildMapTile(mx, my) && !standing.has(`${mx},${my}`)) return mapToSoilTile(mx, my);
      }
    }
    throw new Error("no clear wild square on the Homestead");
  })();

  it("lays the bed, and clears the Crop Fields with it", () => {
    const patch = predictStackAcresAction(
      { action: "place-soil-tile", tx: inFields.tx, ty: inFields.ty },
      ctx(),
    );
    expect(patch?.soilTiles).toHaveLength(1);
    expect(patch?.cropFieldsUnlocked).toBe(true);
  });

  it("does not claim the Crop Fields for a bed laid in the yard", () => {
    const yard = (() => {
      for (let my = 0; my < HOMESTEAD_MAP_HEIGHT; my++) {
        for (let mx = 0; mx < HOMESTEAD_MAP_WIDTH; mx++) {
          if (isFenceableMapTile(mx, my) && !isWildMapTile(mx, my)) return mapToSoilTile(mx, my);
        }
      }
      throw new Error("no yard grass on the Homestead");
    })();
    const patch = predictStackAcresAction({ action: "place-soil-tile", tx: yard.tx, ty: yard.ty }, ctx());
    expect(patch?.soilTiles).toHaveLength(1);
    expect(patch?.cropFieldsUnlocked).toBe(false);
  });

  it("lays each bed of a hoe row the way a single press would, skipping one already dug", () => {
    const yardRow = (() => {
      const yard = (mx: number, my: number) => isFenceableMapTile(mx, my) && !isWildMapTile(mx, my);
      for (let my = 0; my < HOMESTEAD_MAP_HEIGHT; my++) {
        for (let mx = 0; mx + 3 <= HOMESTEAD_MAP_WIDTH; mx++) {
          if (yard(mx, my) && yard(mx + 1, my) && yard(mx + 2, my)) {
            const first = mapToSoilTile(mx, my);
            return [0, 1, 2].map((i) => ({ tx: first.tx + i, ty: first.ty }));
          }
        }
      }
      throw new Error("no three yard squares in a row on the Homestead");
    })();
    const dug = { ...yardRow[1], order: 0, origin: "purchased" as const };
    const patch = predictStackAcresAction(
      { action: "place-soil-tile", tx: yardRow[0].tx, ty: yardRow[0].ty, tiles: yardRow },
      ctx({ soilTiles: [dug] }),
    );
    expect(patch?.soilTiles?.map((tile) => `${tile.tx},${tile.ty}`).sort()).toEqual(
      yardRow.map((tile) => `${tile.tx},${tile.ty}`).sort(),
    );
  });

  it("refuses a coordinate that already has a bed", () => {
    const bed = { tx: inFields.tx, ty: inFields.ty, order: 0, origin: "purchased" as const };
    expect(
      predictStackAcresAction(
        { action: "place-soil-tile", tx: inFields.tx, ty: inFields.ty },
        ctx({ soilTiles: [bed] }),
      ),
    ).toBeNull();
  });
});

describe("predictStackAcresAction: the Crop Fields' overgrowth", () => {
  const [first] = cropFieldObstaclePlacements();
  const square = mapToSoilTile(first.tx, first.ty);

  it("does not flash a bed where something still stands", () => {
    expect(predictStackAcresAction({ action: "place-soil-tile", ...square }, ctx())).toBeNull();
  });

  it("breaks the bed once that obstacle is down", () => {
    const obstacle = LAND_OBSTACLES.cropfields.find((o) => o.id === first.id)!;
    const down = landObstacleSnapshot(obstacle, { hitsRemaining: 0, clearedAt: NOW.toISOString() });
    const patch = predictStackAcresAction({ action: "place-soil-tile", ...square }, ctx({ landObstacles: [down] }));
    expect(patch?.soilTiles).toHaveLength(1);
  });
});

describe("predictStackAcresAction: removing a soil tile", () => {
  const bedA = { tx: 0, ty: 0, order: 0, origin: "purchased" as const };
  const bedB = { tx: 1, ty: 0, order: 1, origin: "purchased" as const };

  it("drops the tile and refuses on bare ground", () => {
    const patch = predictStackAcresAction(
      { action: "remove-soil-tile", tx: 0, ty: 0 },
      ctx({ soilTiles: [bedA] }),
    );
    expect(patch?.soilTiles).toEqual([]);
    expect(predictStackAcresAction({ action: "remove-soil-tile", tx: 9, ty: 9 }, ctx({ soilTiles: [bedA] }))).toBeNull();
  });

  it("takes the crop standing on that tile with it, and leaves an unrelated one alone", () => {
    const onBedA = unit({ id: "crop-a", stock: "corn", soilSlot: 0 });
    const onBedB = unit({ id: "crop-b", stock: "wheat", soilSlot: 1 });
    const patch = predictStackAcresAction(
      { action: "remove-soil-tile", tx: 0, ty: 0 },
      ctx({ soilTiles: [bedA, bedB], units: [onBedA, onBedB] }),
    );
    expect(patch?.soilTiles).toEqual([bedB]);
    expect(patch?.units).toEqual([onBedB]);
  });
});

describe("predictStackAcresAction: collect", () => {
  it("removes a ready one-cycle unit, moving no Gold", () => {
    const ready = unit({ id: "r1", state: "ready", permanent: false });
    const patch = predictStackAcresAction(
      { action: "collect", unitIds: [ready.id] },
      ctx({ units: [ready] }),
    );
    expect(patch?.units).toEqual([]);
    expect(patch?.profile).toBeUndefined();
  });

  it("restarts a ready permanent unit instead of removing it", () => {
    const ready = unit({ id: "r1", state: "ready", permanent: true, hungryAt: new Date(NOW.getTime() + 60_000).toISOString() });
    const patch = predictStackAcresAction(
      { action: "collect", unitIds: [ready.id] },
      ctx({ units: [ready] }),
    );
    expect(patch?.units).toHaveLength(1);
    expect(patch?.units?.[0].id).toBe(ready.id);
    expect(patch?.units?.[0].state).toBe("working");
    expect(patch?.units?.[0].progress).toBe(0);
  });

  it("starts the next batch hungry when a meal fell due before the last was collected", () => {
    const late = unit({ id: "r2", state: "ready", permanent: true, hungryAt: new Date(NOW.getTime() - 60_000).toISOString() });
    const [next] = predictStackAcresAction({ action: "collect", unitIds: [late.id] }, ctx({ units: [late] }))?.units ?? [];
    expect(next).toMatchObject({ state: "hungry", hungryAt: NOW.toISOString(), progress: 0 });
  });

  it("a whole-farm sweep (no unitIds) takes every ready unit", () => {
    const a = unit({ id: "a", state: "ready" });
    const b = unit({ id: "b", state: "ready" });
    const stillGrowing = unit({ id: "c", state: "working", readyAt: new Date(NOW.getTime() + 60_000).toISOString() });
    const patch = predictStackAcresAction({ action: "collect" }, ctx({ units: [a, b, stillGrowing] }));
    expect(patch?.units).toEqual([stillGrowing]);
  });

  it("refuses when nothing named is actually ready", () => {
    const growing = unit({ id: "g1", state: "working", readyAt: new Date(NOW.getTime() + 60_000).toISOString() });
    const patch = predictStackAcresAction(
      { action: "collect", unitIds: [growing.id] },
      ctx({ units: [growing] }),
    );
    expect(patch).toBeNull();
  });

  it("removes a crop that ripened on this device's clock since the list last moved", () => {
    const ripened = unit({ id: "c1", stock: "carrot", state: "working", progress: 0.9, hungryAt: null, readyAt: new Date(NOW.getTime() - 60_000).toISOString() });
    const stillGrowing = unit({
      id: "c2",
      stock: "carrot",
      state: "working",
      hungryAt: null,
      readyAt: new Date(NOW.getTime() + 60_000).toISOString(),
    });
    const tapped = predictStackAcresAction(
      { action: "collect", unitIds: [ripened.id] },
      ctx({ units: [ripened, stillGrowing] }),
    );
    expect(tapped?.units).toEqual([stillGrowing]);
    const sweep = predictStackAcresAction({ action: "collect" }, ctx({ units: [ripened, stillGrowing] }));
    expect(sweep?.units).toEqual([stillGrowing]);
  });
});

describe("predictStackAcresAction: the rest of the shop", () => {
  it("upgrades the tool one rung and refuses at the top", () => {
    const patch = predictStackAcresAction(
      { action: "upgrade-tool" },
      ctx({ profile: profile({ goldBalance: 1_000_000 }), toolTier: "trowel" }),
    );
    expect(patch?.tool).toBe("iron-shovel");

    const atTop = predictStackAcresAction(
      { action: "upgrade-tool" },
      ctx({ profile: profile({ goldBalance: 1_000_000 }), toolTier: "golden-spade" }),
    );
    expect(atTop).toBeNull();
  });

  /** Must predict the same number the server charges, or Gold drops too far and snaps back. */
  describe("Town Favor discounted purchases predict what the server charges", () => {
    const RICH = 1_000_000;

    it("discounts a tool upgrade", () => {
      const listed = toolUpgradePrice("trowel");
      expect(listed).not.toBeNull();
      const patch = predictStackAcresAction(
        { action: "upgrade-tool" },
        ctx({ profile: profile({ goldBalance: RICH }), toolTier: "trowel", influence: 300 }),
      );
      expect(patch?.profile?.goldBalance).toBe(RICH - applyInfluenceDiscount(listed!, 300));
    });

    it("discounts the feed unit before multiplying by quantity", () => {
      const item = STACKACRES_FEED.feed_sack;
      const patch = predictStackAcresAction(
        { action: "buy-feed", itemId: "feed_sack", quantity: 3 },
        ctx({ profile: profile({ goldBalance: RICH }), influence: 300 }),
      );
      // buyStackAcresFeed's own order: floor the unit, then multiply.
      expect(patch?.profile?.goldBalance).toBe(RICH - applyInfluenceDiscount(item.cost, 300) * 3);
    });

    it("leaves a stake alone -- sowing a cycle is not shopping", () => {
      const patch = predictStackAcresAction(
        { action: "stock", stock: "hen" },
        ctx({
          profile: profile({ goldBalance: RICH }),
          influence: 750,
          capacity: { hen: 4 },
          sectors: [HOME_SECTOR],
        }),
      );
      expect(patch?.profile?.goldBalance).toBe(RICH - STACKACRES_CATALOGUE.hen.seedCost);
    });
  });

  it("buys the Mower once and leaves the spade alone", () => {
    const patch = predictStackAcresAction(
      { action: "buy-cutter", cutter: "mower" },
      ctx({ profile: profile({ goldBalance: 1_000_000 }) }),
    );
    expect(patch?.cutters).toEqual(["scythe", "mower"]);
    expect(patch?.tool).toBeUndefined();
    expect(patch?.profile?.goldBalance).toBeLessThan(1_000_000);

    const again = predictStackAcresAction(
      { action: "buy-cutter", cutter: "mower" },
      ctx({ profile: profile({ goldBalance: 1_000_000 }), cutters: ["scythe", "mower"] }),
    );
    expect(again).toBeNull();
  });

  it("builds the Greenhouse once", () => {
    const patch = predictStackAcresAction({ action: "build-greenhouse", tx: 40, ty: 20 }, ctx());
    expect(patch?.greenhouse).toEqual({ tx: 40, ty: 20 });
    expect(predictStackAcresAction({ action: "build-greenhouse", tx: 40, ty: 20 }, ctx({ greenhouse: { tx: 1, ty: 1 } }))).toBeNull();
  });
});

describe("predictStackAcresAction: dice rolls stay unpredicted", () => {
  it.each([
    { action: "request-contract" } as const,
    { action: "work" } as const,
  ])("returns null for %o", (body) => {
    expect(predictStackAcresAction(body, ctx())).toBeNull();
  });
});

describe("provisional unit ids", () => {
  it("tells an id this browser invented from one the server issued", () => {
    const patch = predictStackAcresAction(
      { action: "stock", stock: "hen" },
      ctx({ profile: profile({ goldBalance: 10_000 }) }),
    );
    const planted = patch?.units?.at(-1);
    expect(planted).toBeDefined();
    expect(isOptimisticUnitId(planted!.id)).toBe(true);
    expect(isOptimisticUnitId("6d3a1f2e-0b4c-4a7f-9c11-2f8e5d6b7a90")).toBe(false);
  });

  it("reads every unit id an action names", () => {
    expect(unitIdsIn({ action: "feed", unitId: "u1" })).toEqual(["u1"]);
    expect(unitIdsIn({ action: "water", unitId: "u1", unitIds: ["u1", "u2"] })).toEqual(["u1", "u1", "u2"]);
    expect(unitIdsIn({ action: "collect" })).toEqual([]);
    expect(unitIdsIn({ action: "draw-water" })).toEqual([]);
  });
});

describe("withResolvedUnitIds", () => {
  const swap = (id: string) => (id === "provisional" ? "real" : id);

  it("re-points a single-target action", () => {
    expect(withResolvedUnitIds({ action: "water", unitId: "provisional" }, swap)).toEqual({
      action: "water",
      unitId: "real",
    });
    expect(withResolvedUnitIds({ action: "clear", unitId: "provisional" }, swap)).toEqual({
      action: "clear",
      unitId: "real",
    });
  });

  it("waters what it can when only part of a block resolved", () => {
    expect(
      withResolvedUnitIds(
        { action: "water", unitId: "u1", unitIds: ["u1", "u2", "provisional"] },
        (id) => (id === "provisional" ? null : id),
      ),
    ).toEqual({ action: "water", unitId: "u1", unitIds: ["u1", "u2"] });
  });

  it("drops the group when it wears down to one crop, since the route takes two or more", () => {
    expect(
      withResolvedUnitIds({ action: "water", unitId: "u1", unitIds: ["u1", "provisional"] }, (id) =>
        id === "provisional" ? null : id,
      ),
    ).toEqual({ action: "water", unitId: "u1" });
  });

  it("stands a group drop on a surviving crop when its own anchor fell away", () => {
    expect(
      withResolvedUnitIds({ action: "water", unitId: "provisional", unitIds: ["provisional", "u2", "u3"] }, (id) =>
        id === "provisional" ? null : id,
      ),
    ).toEqual({ action: "water", unitId: "u2", unitIds: ["u2", "u3"] });
  });

  it("keeps a whole-farm collect exactly as it was", () => {
    expect(withResolvedUnitIds({ action: "collect" }, swap)).toEqual({ action: "collect" });
  });
});

describe("clearing land", () => {
  const tree = LAND_OBSTACLES.wallow.find((obstacle) => obstacle.kind === "tree")!;
  const def = LAND_OBSTACLE_DEFS.tree;

  function foldAllButOne(standingId: string) {
    return LAND_OBSTACLES.wallow.map((obstacle) =>
      obstacle.id === standingId
        ? landObstacleSnapshot(obstacle, { hitsRemaining: 1, clearedAt: null })
        : landObstacleSnapshot(obstacle, { hitsRemaining: 0, clearedAt: NOW.toISOString() }),
    );
  }

  it("spends energy, pays the barn and counts the swing down", () => {
    const patch = predictStackAcresAction(
      { action: "work-land", obstacleId: tree.id },
      ctx({ energy: { level: 50, updatedAt: NOW.toISOString() } }),
    );
    expect(patch?.energy?.level).toBe(50 - LAND_SWING_ENERGY);
    const thickness = landTreeThickness(tree);
    expect(thickness).toBeDefined();
    expect(patch?.inventory?.wood).toBe(WOOD_PER_HIT_BY_THICKNESS[thickness ?? "medium"]);
    const guessed = patch?.landObstacles?.find((obstacle) => obstacle.id === tree.id);
    expect(guessed?.hitsRemaining).toBe(def.hits - 1);
    expect(guessed?.cleared).toBe(false);
    expect(patch?.profile).toBeUndefined();
  });

  it("refuses a swing nobody has the energy for", () => {
    const flat = ctx({ energy: { level: 1, updatedAt: NOW.toISOString() } });
    expect(predictStackAcresAction({ action: "work-land", obstacleId: tree.id }, flat)).toBeNull();
  });

  it("opens the sector on the swing that takes the last one down, for no Gold", () => {
    const last = LAND_OBSTACLES.wallow[0];
    const patch = predictStackAcresAction(
      { action: "work-land", obstacleId: last.id },
      ctx({ landObstacles: foldAllButOne(last.id) }),
    );
    expect(patch?.sectors).toContain("wallow");
    expect(patch?.profile).toBeUndefined();
  });

  it("leaves the sector shut while anything is still standing", () => {
    const patch = predictStackAcresAction({ action: "work-land", obstacleId: tree.id }, ctx());
    expect(patch?.sectors).toBeUndefined();
  });
});

describe("predictStackAcresAction: fences", () => {
  const grass = (() => {
    for (let ty = 0; ty < HOMESTEAD_MAP_HEIGHT; ty++) {
      for (let tx = 0; tx < HOMESTEAD_MAP_WIDTH; tx++) {
        if (isFenceableMapTile(tx, ty) && !isWildMapTile(tx, ty)) return { tx, ty };
      }
    }
    throw new Error("no yard grass on the Homestead");
  })();

  it("keeps a piece off the Greenhouse once it stands", () => {
    const body = { action: "place-fence" as const, ...grass };
    expect(predictStackAcresAction(body, ctx({ inventory: { wood: 5 }, greenhouse: { tx: grass.tx - 1, ty: grass.ty - 1 } }))).toBeNull();
    expect(predictStackAcresAction(body, ctx({ inventory: { wood: 5 }, greenhouse: { tx: grass.tx + 1, ty: grass.ty + 1 } }))?.fences).toEqual([grass]);
  });

  it("keeps a piece from going up inside a building", () => {
    const body = { action: "place-fence" as const, ...grass };
    expect(predictStackAcresAction(body, ctx({ inventory: { wood: 5 }, built: new Set([`${grass.tx},${grass.ty}`]) }))).toBeNull();
  });

  it("puts the piece up and takes its Wood under the finger", () => {
    const patch = predictStackAcresAction({ action: "place-fence", ...grass }, ctx({ inventory: { wood: 5 } }));
    expect(patch?.fences).toEqual([grass]);
    expect(patch?.inventory?.wood).toBe(3);
  });

  it("gives the Wood back as the piece comes down", () => {
    const patch = predictStackAcresAction({ action: "remove-fence", ...grass }, ctx({ fences: [grass], inventory: { wood: 0 } }));
    expect(patch?.fences).toEqual([]);
    expect(patch?.inventory?.wood).toBe(2);
  });
});

describe("predictStackAcresAction: paths", () => {
  const grass = (() => {
    for (let ty = 0; ty < HOMESTEAD_MAP_HEIGHT; ty++) {
      for (let tx = 0; tx < HOMESTEAD_MAP_WIDTH; tx++) {
        if (isFenceableMapTile(tx, ty) && !isWildMapTile(tx, ty)) return { tx, ty };
      }
    }
    throw new Error("no yard grass on the Homestead");
  })();

  it("lays cobblestone and takes its Stone under the finger", () => {
    const patch = predictStackAcresAction({ action: "place-path", ...grass }, ctx({ inventory: { stone: 3 } }));
    expect(patch?.paths).toEqual([{ ...grass, kind: "cobble" }]);
    expect(patch?.inventory?.stone).toBe(2);
  });

  it("lays a free tile without touching the inventory", () => {
    const patch = predictStackAcresAction({ action: "place-path", ...grass, kind: "planks" }, ctx());
    expect(patch).toEqual({ paths: [{ ...grass, kind: "planks" }] });
  });

  it("gives Stone back for cobblestone only", () => {
    const body = { action: "remove-path" as const, ...grass };
    const cobble = predictStackAcresAction(body, ctx({ paths: [{ ...grass, kind: "cobble" }] }));
    expect(cobble?.inventory?.stone).toBe(1);
    expect(predictStackAcresAction(body, ctx({ paths: [{ ...grass, kind: "sand" }] }))).toEqual({ paths: [] });
  });
});

describe("predictStackAcresAction: ground the farm does not own", () => {
  const wild = (() => {
    for (let ty = 0; ty < HOMESTEAD_MAP_HEIGHT; ty++) {
      for (let tx = 0; tx < HOMESTEAD_MAP_WIDTH; tx++) {
        if (isFenceableMapTile(tx, ty) && isWildMapTile(tx, ty) && acreAtMapTile(tx, ty)) return { tx, ty, acre: acreAtMapTile(tx, ty)!.id };
      }
    }
    throw new Error("no wild ground on the Homestead");
  })();

  it("puts the fence up once the acre is owned", () => {
    const patch = predictStackAcresAction({ action: "place-fence", tx: wild.tx, ty: wild.ty }, ctx({ inventory: { wood: 5 }, ownedAcres: [wild.acre] }));
    expect(patch?.fences).toEqual([{ tx: wild.tx, ty: wild.ty }]);
  });

  it("guesses nothing about ownership it was never told", () => {
    const patch = predictStackAcresAction({ action: "place-fence", tx: wild.tx, ty: wild.ty }, ctx({ inventory: { wood: 5 } }));
    expect(patch?.fences).toEqual([{ tx: wild.tx, ty: wild.ty }]);
  });
});

describe("predictStackAcresAction: hogs and steers", () => {
  const hog = (overrides: Partial<StackAcresUnitSnapshot> = {}) =>
    unit({ id: "hog-1", stock: "hog", state: "ready", stake: 250, yieldQuantity: 6, hungryAt: null, ...overrides });

  it("never guesses a hog away on a harvest", () => {
    const ready = hog();
    const hen = unit({ id: "hen-1", state: "ready" });
    const patch = predictStackAcresAction({ action: "collect" }, ctx({ units: [ready, hen] }));
    expect(patch?.units).toEqual([ready]);
  });

  it("ships the ready hogs that are home, and leaves the rest", () => {
    const ready = hog();
    const away = hog({ id: "hog-2", away: "wandered" });
    const growing = hog({ id: "hog-3", state: "working", readyAt: new Date(NOW.getTime() + 60_000).toISOString() });
    const patch = predictStackAcresAction({ action: "ship-livestock" }, ctx({ units: [ready, away, growing] }));
    expect(patch?.units).toEqual([away, growing]);
    expect(patch?.profile).toBeUndefined();
  });

  it("shows the weight a serving of corn puts on", () => {
    const hungry = hog({ state: "hungry", feedBonus: 1, hungryAt: new Date(NOW.getTime() - 60_000).toISOString() });
    const patch = predictStackAcresAction({ action: "feed", unitId: hungry.id }, ctx({ units: [hungry], inventory: { corn: 2 } }));
    expect(patch?.units?.[0].feedBonus).toBe(2);
    expect(patch?.inventory?.corn).toBe(1);
  });
});

describe("swings at trees and boulders", () => {
  const treeId = WOOD_NODE_IDS[0];
  const tree = { nodeId: treeId, ready: true, hitsRemaining: WOOD_HITS_TO_FELL, respawnProgress: null };
  const boulder = { nodeId: "stone:mine-1" as const, ready: true, hitsRemaining: HITS_TO_BREAK, respawnProgress: null };

  it("takes the tree's health down and pays the Wood on the tap", () => {
    const patch = predictStackAcresAction({ action: "chop-tree", nodeId: treeId }, ctx({ woodNodes: [tree] }));
    expect(patch?.woodNodes?.[0]).toMatchObject({ ready: true, hitsRemaining: WOOD_HITS_TO_FELL - 1 });
    expect(patch?.inventory?.wood).toBe(WOOD_PER_HIT_BY_THICKNESS[treeThickness(treeId)]);
    expect(patch?.energy?.level).toBeLessThan(100);
  });

  it("counts every swing in a quick run: each guess starts from the one before", () => {
    let farm = ctx({ woodNodes: [tree] });
    const lefts: number[] = [];
    for (let swing = 0; swing < WOOD_HITS_TO_FELL; swing += 1) {
      const patch = predictStackAcresAction({ action: "chop-tree", nodeId: treeId }, farm);
      expect(patch).not.toBeNull();
      farm = { ...farm, ...patch } as FarmPredictContext;
      lefts.push(farm.woodNodes[0].hitsRemaining);
    }
    expect(lefts).toEqual([2, 1, 0]);
    expect(farm.woodNodes[0]).toMatchObject({ ready: false, hitsRemaining: 0, respawnProgress: 0 });
    expect(predictStackAcresAction({ action: "chop-tree", nodeId: treeId }, farm)).toBeNull();
    expect(predictedTreeSwing(treeId, farm)).toBeNull();
  });

  it("guesses nothing for a tired farmer, so the server's refusal is the answer", () => {
    const tired = ctx({ woodNodes: [tree], energy: { level: 0, updatedAt: NOW.toISOString() } });
    expect(predictStackAcresAction({ action: "chop-tree", nodeId: treeId }, tired)).toBeNull();
  });

  it("takes a boulder's health down and pays the Stone on the tap, until it breaks", () => {
    let farm = ctx({ stoneNodes: [boulder] });
    for (let swing = 1; swing <= HITS_TO_BREAK; swing += 1) {
      const patch = predictStackAcresAction({ action: "mine-stone", nodeId: boulder.nodeId }, farm);
      expect(patch?.inventory?.stone).toBe(STONE_PER_SWING * swing);
      farm = { ...farm, ...patch } as FarmPredictContext;
    }
    expect(farm.stoneNodes[0]).toMatchObject({ ready: false, hitsRemaining: 0 });
    expect(predictStackAcresAction({ action: "mine-stone", nodeId: boulder.nodeId }, farm)).toBeNull();
  });
});

describe("settling a round-up", () => {
  const TODAY = "2026-09-05";
  const square = (() => {
    const found: { tx: number; ty: number }[] = [];
    for (let ty = 0; ty < HOMESTEAD_MAP_HEIGHT; ty += 1) {
      for (let tx = 0; tx < HOMESTEAD_MAP_WIDTH; tx += 1) if (isHerdMapTile(tx, ty)) found.push({ tx, ty });
    }
    return (n: number) => found[n];
  })();
  const sheep = (id: string, n: number, over: Partial<StackAcresUnitSnapshot> = {}) =>
    unit({ id, stock: "pig", state: "working", mapTx: square(n).tx, mapTy: square(n).ty, ...over });
  const settle = (units: StackAcresUnitSnapshot[], moves: { unitId: string; tx: number; ty: number }[]) =>
    predictStackAcresAction({ action: "settle-herd", moves }, ctx({ units }))?.units;

  it("moves and tends everyone at once, trading squares included", () => {
    const after = settle([sheep("a", 0), sheep("b", 1, { caredOn: TODAY, careStreak: 4 })], [
      { unitId: "a", ...square(1) },
      { unitId: "b", ...square(0) },
    ]);
    expect(after?.[0]).toMatchObject({ mapTx: square(1).tx, mapTy: square(1).ty, caredOn: TODAY });
    expect(after?.[1]).toMatchObject({ mapTx: square(0).tx, mapTy: square(0).ty, careStreak: 4 });
  });

  it("shows nothing when nobody could settle", () => {
    expect(settle([sheep("a", 0), sheep("b", 1)], [{ unitId: "a", ...square(1) }]) ?? null).toBeNull();
  });

  it("names every animal it moves, and drops one that never arrived", () => {
    const body = { action: "settle-herd" as const, moves: [{ unitId: "a", ...square(0) }, { unitId: "b", ...square(1) }] };
    expect(unitIdsIn(body)).toEqual(["a", "b"]);
    expect(withResolvedUnitIds(body, (id) => (id === "a" ? "A" : null))).toEqual({ action: "settle-herd", moves: [{ unitId: "A", ...square(0) }] });
    expect(withResolvedUnitIds(body, () => null)).toBeNull();
  });
});
