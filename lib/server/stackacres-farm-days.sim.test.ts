import { createHash } from "node:crypto";
import { writeFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

/**
 * A farm played for many days through the real server actions, on the memory stores.
 *
 *   pnpm exec vitest run lib/server/stackacres-farm-days.sim.test.ts            a 14-day smoke run
 *   STACKACRES_SIM=1 pnpm exec vitest run lib/server/stackacres-farm-days.sim.test.ts
 *                                              100 days, written to docs/stackacres-agricultural-simulation-data.json
 *
 * It is a model of a player, not a player: docs/stackacres-agricultural-simulation.md lists what it assumes.
 * Every id and random roll is seeded, so the same build gives the same numbers.
 */

const seeded = vi.hoisted(() => ({ count: 0, roll: 0 }));
const nextUuid = vi.hoisted(() => () => {
  seeded.count += 1;
  // Spread the bits: temperament, coats and away rolls all hash the id.
  let h = seeded.count * 2654435761;
  const part = (salt: number) => {
    h = Math.imul(h ^ (h >>> 15), 2246822519 + salt) >>> 0;
    return h.toString(16).padStart(8, "0");
  };
  const hex = part(1) + part(2) + part(3) + part(4);
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-8${hex.slice(17, 20)}-${hex.slice(20, 32)}` as const;
});
// Young animals are rolled with `randomInt`, so it is seeded as well.
const nextInt = vi.hoisted(() => (min: number, max: number) => {
  seeded.roll = (Math.imul(seeded.roll ^ 0x5bd1e995, 1540483477) + 12345) >>> 0;
  return min + Math.floor((seeded.roll / 4294967296) * (max - min));
});
const fixed = vi.hoisted(() => async (original: () => Promise<typeof import("node:crypto")>) => ({ ...(await original()), randomUUID: nextUuid, randomInt: nextInt }));
vi.mock("node:crypto", fixed);
vi.mock("crypto", fixed);

import { FARM_YEAR, isKeptAnimal, matchProblem, type HerdRecord } from "@/lib/stackacres/bloodlines";
import { STACKACRES_DAY_MS, growDayAt } from "@/lib/stackacres/clock";
import { STACKACRES_CATALOGUE, type StackAcresCrop, type StackAcresStock } from "@/lib/stackacres/catalogue";
import { __setTrowelCritChanceForTest } from "@/lib/stackacres/equipment";
import { isHoeableMapTile, mapToSoilTile } from "@/lib/stackacres/hoeable";
import { HOMESTEAD_MAP_HEIGHT, HOMESTEAD_MAP_WIDTH } from "@/lib/stackacres/homestead-ground";
import { machineItemSellPrice } from "@/lib/stackacres/machine-items";
import { SECTOR_LADDER } from "@/lib/stackacres/sectors";
import { townBuyerFor } from "@/lib/stackacres/town-buyers";
import { adjustGold, ensureProfile } from "./profile-store";
import {
  buyStackAcresFeed, buyStackAcresSeed, buyStackAcresStock, careForStackAcresAnimal, beginStackAcresDay, runStackAcresSiloFor, drawStackAcresWater,
  feedStackAcres, harvestStackAcres, nameStackAcresAnimalFor, pairStackAcresAnimalsFor, placeStackAcresMachine,
  placeStackAcresSoilTile, processStackAcresRecipeAction, readStackAcres, retireStackAcresStock, runStackAcresAction, sellStackAcresItem, stockStackAcresGroup,
  waterStackAcresGroup, welcomeStackAcresYoungFor, workStackAcres, type StackAcresView,
} from "./stackacres-service";
import {
  adjustStackAcresInventory, createStackAcresUnit, recordStackAcresCropFieldsUnlocked, recordStackAcresSectorCleared,
} from "./stackacres-store";

interface Plan {
  name: string;
  beds: number;
  /** What goes in the beds, shared out in turn. */
  crops: readonly StackAcresCrop[];
  herd: Partial<Record<StackAcresStock, number>>;
  machines: readonly string[];
  breed: boolean;
  /** Buys an unrelated animal of each kind at the start of each farm year, letting the oldest go to make room. */
  newBlood?: boolean;
  /** Days played on a full run, where it is not the usual 100. */
  days?: number;
}

const PLANS: readonly Plan[] = [
  { name: "starter beds", beds: 6, crops: ["carrot", "wheat"], herd: {}, machines: [], breed: false },
  { name: "crop farm", beds: 16, crops: ["carrot", "wheat", "potato", "onion", "corn"], herd: {}, machines: ["stew_pot", "mill"], breed: false },
  { name: "mixed farm", beds: 12, crops: ["wheat", "carrot"], herd: { hen: 2, pig: 2, cattle: 2 }, machines: [], breed: true },
  { name: "mixed farm with silo and barn", beds: 12, crops: ["wheat", "carrot"], herd: { hen: 2, pig: 2, cattle: 2 }, machines: ["feed_silo", "barn"], breed: true },
  { name: "five farm years of breeding", beds: 12, crops: ["wheat", "carrot"], herd: { hen: 2, pig: 2, cattle: 2 }, machines: ["feed_silo", "barn"], breed: true, newBlood: true, days: 5 * FARM_YEAR },
];

const MARKS = [7, 14, 30, 60, 100, 2 * FARM_YEAR, 3 * FARM_YEAR, 4 * FARM_YEAR, 5 * FARM_YEAR];
/** Thirty minutes of play a real day, looked over every five minutes: two farm days, three looks each. */
const FARM_DAYS_PER_SESSION = 2;
const LOOKS_PER_FARM_DAY = 3;
const START = Date.UTC(2026, 11, 28, 0, 0, 0);

interface Tally {
  day: number;
  goldNet: number;
  goldIn: Record<string, number>;
  goldOut: Record<string, number>;
  actions: Record<string, number>;
  refusals: Record<string, number>;
  produced: Record<string, number>;
  animals: number;
  youngBorn: number;
  topGeneration: number;
  /** Looks at which some animal was hungry. */
  hungryLooks: number;
  looks: number;
  inventory: Record<string, number>;
}

const results: Record<string, Tally[]> = {};

function mulberry(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

async function play(plan: Plan, farmDays: number): Promise<Tally[]> {
  seeded.count = Number.parseInt(createHash("sha1").update(plan.name).digest("hex").slice(0, 6), 16);
  seeded.roll = seeded.count;
  vi.spyOn(Math, "random").mockImplementation(mulberry(seeded.count));
  let now = new Date(START);
  vi.setSystemTime(now);

  const token = nextUuid();
  const profile = await ensureProfile(token);
  await adjustGold(profile.id, 500_000 - profile.goldBalance);
  const id = profile.id;
  for (const sector of SECTOR_LADDER) await recordStackAcresSectorCleared(id, sector, now);
  await recordStackAcresCropFieldsUnlocked(id, now);

  const total: Omit<Tally, "day" | "animals" | "youngBorn" | "topGeneration" | "inventory"> = {
    goldNet: 0, goldIn: {}, goldOut: {}, actions: {}, refusals: {}, produced: {}, hungryLooks: 0, looks: 0,
  };
  const gold = async () => (await ensureProfile(token)).goldBalance;
  const bump = (into: Record<string, number>, key: string, by = 1) => { into[key] = (into[key] ?? 0) + by; };

  /** One thing the player does: counted, its Gold booked to `kind`, a refusal noted and lived with. */
  async function act<T>(kind: string, run: () => Promise<T>, taps = 1): Promise<T | null> {
    const before = await gold();
    try {
      // Through the same door the route uses, which is also what moves the herd book on a day.
      let out = null as T | null;
      await runStackAcresAction(token, null, kind, async () => (out = await run()) as never, now);
      bump(total.actions, kind, taps);
      const moved = (await gold()) - before;
      if (moved > 0) bump(total.goldIn, kind, moved);
      if (moved < 0) bump(total.goldOut, kind, -moved);
      total.goldNet += moved;
      return out;
    } catch (error) {
      bump(total.refusals, `${kind}: ${(error as Error).message}`);
      return null;
    }
  }

  // Materials for building are given, so the run measures farming and not chopping.
  await adjustStackAcresInventory(id, "wood", 200);
  await adjustStackAcresInventory(id, "stone", 200);
  // A little straw to start; after this it comes off the player's own wheat, or the sheep go without.
  await adjustStackAcresInventory(id, "straw", 6);
  for (const kind of plan.machines) await act("build", () => placeStackAcresMachine(token, kind, now));

  // Real beds, on the first ground that will take them.
  let dug = 0;
  for (let ty = 0; ty < HOMESTEAD_MAP_HEIGHT && dug < plan.beds; ty += 1) {
    for (let tx = 0; tx < HOMESTEAD_MAP_WIDTH && dug < plan.beds; tx += 1) {
      if (!isHoeableMapTile(tx, ty)) continue;
      try {
        await placeStackAcresSoilTile(token, mapToSoilTile(tx, ty), now);
        dug += 1;
      } catch { /* A weed or a stump is in the way. */ }
    }
  }
  expect(dug, "beds dug").toBe(plan.beds);

  for (const [stock, count] of Object.entries(plan.herd) as [StackAcresStock, number][]) {
    for (let i = 0; i < count; i += 1) {
      if (stock === "hen") {
        // Hens need a coop and four fences, which are placed by hand; here they just arrive.
        const def = STACKACRES_CATALOGUE.hen;
        await createStackAcresUnit(id, { stock, stake: def.seedCost, yieldQuantity: 1, startedAt: now, readyAt: new Date(now.getTime() + def.durationMs), lastFedAt: now, lastWateredAt: null, permanent: true });
      } else {
        await act("buy animal", () => buyStackAcresStock(token, { stock }, now));
      }
    }
  }

  const tallies: Tally[] = [];
  let youngBorn = 0;
  let cropTurn = 0;
  let view: StackAcresView = await readStackAcres(token, now);

  for (let day = 0; day < farmDays; day += 1) {
    // A new session starts the next real morning.
    const session = Math.floor(day / FARM_DAYS_PER_SESSION);
    for (let look = 0; look < LOOKS_PER_FARM_DAY; look += 1) {
      now = new Date(START + session * 24 * 60 * 60 * 1000 + ((day % FARM_DAYS_PER_SESSION) + look / LOOKS_PER_FARM_DAY) * STACKACRES_DAY_MS + 1000);
      vi.setSystemTime(now);
      view = await beginStackAcresDay(token, now);
      // The browser asks the Silo for what it owes once, as a session opens.
      if (look === 0 && day % FARM_DAYS_PER_SESSION === 0) view = await runStackAcresSiloFor(token, now);
      total.looks += 1;
      if (view.units.some((unit) => unit.hungryAt && !unit.life?.idle && Date.parse(unit.hungryAt) <= now.getTime())) total.hungryLooks += 1;

      // Bring in what is ready.
      const ready = view.units.filter((unit) => unit.state === "ready");
      if (ready.length > 0) {
        const done = await act("harvest", () => harvestStackAcres(token, {}, now), ready.length);
        if (done) {
          view = done;
          for (const { item, quantity } of done.harvest.tally) bump(total.produced, item, quantity);
        }
      }

      // Fill empty beds, one crop at a time in turn.
      const planted = view.units.filter((unit) => !isKeptAnimal(unit.stock)).length;
      if (planted < plan.beds) {
        const crop = plan.crops[cropTurn % plan.crops.length];
        cropTurn += 1;
        const want = plan.beds - planted;
        const held = view.seedStock[crop] ?? 0;
        if (held < want) await act("buy seed", () => buyStackAcresSeed(token, { crop, quantity: Math.min(want - held, 9) }, now));
        const sown = await act("sow", () => stockStackAcresGroup(token, { stock: crop, tiles: view.soilTiles }, now), Math.min(want, 9));
        if (sown) view = sown;
      }

      // Water, filling the can at the well when it runs low.
      const thirsty = view.units.filter((unit) => !isKeptAnimal(unit.stock) && STACKACRES_CATALOGUE[unit.stock].needsWater && unit.state !== "ready");
      if (thirsty.length > 0 && look === 0) {
        if (view.water < thirsty.length) await act("draw water", () => drawStackAcresWater(token, now));
        await act("water", () => waterStackAcresGroup(token, thirsty.map((unit) => unit.id), now), thirsty.length);
        view = await readStackAcres(token, now);
      }

      // The animals: fed when hungry, tended once a day.
      const animals = view.units.filter((unit) => isKeptAnimal(unit.stock));
      const hungry = animals.filter((unit) => !unit.life?.idle && unit.hungryAt && Date.parse(unit.hungryAt) <= now.getTime());
      if (view.feed < animals.length) await act("buy feed", () => buyStackAcresFeed(token, { itemId: "feed_sack", quantity: 1 }, now));
      for (const unit of hungry) {
        const stillHungry = view.units.find((u) => u.id === unit.id)?.hungryAt;
        if (!stillHungry || Date.parse(stillHungry) > now.getTime()) continue;
        // Look again after each meal, so nothing is fed twice.
        await act("feed", () => feedStackAcres(token, unit.id, now));
        view = await readStackAcres(token, now);
      }
      if (look === 0 && day % FARM_DAYS_PER_SESSION === 0) {
        for (const unit of animals) await act("tend", () => careForStackAcresAnimal(token, unit.id, now));
      }

      // Machines: collect, and cook what the pantry allows.
      if (plan.machines.includes("mill") || plan.machines.includes("stew_pot")) {
        await act("collect machines", () => workStackAcres(token, now));
        view = await readStackAcres(token, now);
        if ((view.inventory.potato ?? 0) >= 3) await act("cook", () => processStackAcresRecipeAction(token, "stew", now));
      }

      // Sell what is not kept for the farm itself, once a farm day.
      if (look === LOOKS_PER_FARM_DAY - 1) {
        view = await readStackAcres(token, now);
        for (const [item, held] of Object.entries(view.inventory)) {
          const forStew = plan.machines.includes("stew_pot") && ["potato", "carrot", "onion"].includes(item);
          const keep = forStew ? 2 : item === "wheat" ? 4 : item === "straw" || item === "wood" || item === "stone" ? Infinity : 0;
          const spare = Math.floor((held ?? 0) - keep);
          const buyer = townBuyerFor(item as never);
          if (spare > 0 && buyer && machineItemSellPrice(item as never) > 0) {
            await act("sell", () => sellStackAcresItem(token, { item, quantity: spare, buyer, key: nextUuid() }, now));
          }
        }
      }

      if (plan.newBlood && look === 0 && day > 0 && day % FARM_YEAR === 0) {
        view = await readStackAcres(token, now);
        for (const stock of ["hen", "pig", "cattle"] as const) {
          const here = view.herd!.animals.filter((a) => a.stock === stock);
          // Keeps a place free for the newcomer and one for a young one: the eldest go first.
          const spare = Math.max(0, here.length - 3);
          for (const old of [...here].sort((a, b) => a.bornOn - b.bornOn).slice(0, spare)) {
            await act("let go", () => retireStackAcresStock(token, old.unitId, now));
          }
          if (stock === "hen") {
            const def = STACKACRES_CATALOGUE.hen;
            await createStackAcresUnit(id, { stock, stake: def.seedCost, yieldQuantity: 1, startedAt: now, readyAt: new Date(now.getTime() + def.durationMs), lastFedAt: now, lastWateredAt: null, permanent: true });
          } else {
            await act("buy animal", () => buyStackAcresStock(token, { stock }, now));
          }
        }
      }

      // Breeding, at the first look of the day, once everyone has been tended.
      if (plan.breed && look === 0) {
        view = await readStackAcres(token, now);
        const book = view.herd;
        if (book) {
          for (const parent of book.animals.filter((animal) => animal.expecting && animal.expecting.dueOn <= book.days)) {
            const home = await act("welcome", () => welcomeStackAcresYoungFor(token, { unitId: parent.unitId }, now));
            if (home) {
              youngBorn += 1;
              view = home;
            }
          }
          const growDay = growDayAt(now.getTime(), view.clock.offsetMs);
          const when = {
            days: view.herd!.days,
            growDay,
            tended: () => true,
            rented: () => false,
            nameOf: (record: HerdRecord) => record.name ?? record.unitId.slice(0, 4),
          };
          const paired = new Set<string>();
          for (const a of view.herd!.animals) {
            if (paired.has(a.unitId) || !isKeptAnimal(a.stock)) continue;
            const room = view.units.filter((unit) => unit.stock === a.stock).length < (plan.machines.includes("barn") ? 5 : 3);
            if (!room) continue;
            const b = view.herd!.animals.find((other) => !paired.has(other.unitId) && !matchProblem(a, other, when));
            if (!b) continue;
            const made = await act("pair", () => pairStackAcresAnimalsFor(token, { unitId: a.unitId, withId: b.unitId }, now));
            if (made) paired.add(a.unitId).add(b.unitId);
          }
        }
      }
    }

    if (day === 0) {
      for (const [index, unit] of view.units.filter((u) => isKeptAnimal(u.stock)).entries()) {
        await act("name", () => nameStackAcresAnimalFor(token, { unitId: unit.id, name: `Animal ${index + 1}` }, now));
      }
    }

    if (MARKS.includes(day + 1) || day === farmDays - 1) {
      view = await readStackAcres(token, now);
      const book = view.herd;
      tallies.push({
        day: day + 1,
        ...structuredClone(total),
        animals: view.units.filter((unit) => isKeptAnimal(unit.stock)).length,
        youngBorn,
        topGeneration: book ? Math.max(0, ...book.animals.map((animal) => animal.generation)) : 0,
        inventory: view.inventory as Record<string, number>,
      });
    }
  }
  return tallies;
}

const FULL = process.env.STACKACRES_SIM === "1";

beforeAll(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  // A harvest is now and then lucky; off, so runs compare.
  __setTrowelCritChanceForTest(0);
});
afterAll(() => {
  vi.useRealTimers();
  if (FULL) {
    writeFileSync("docs/stackacres-agricultural-simulation-data.json", `${JSON.stringify(results, null, 1)}\n`);
  }
});

describe("a farm played for many days", () => {
  for (const plan of PLANS) {
    it(`runs: ${plan.name}`, { timeout: 600_000 }, async () => {
      const tallies = await play(plan, FULL ? (plan.days ?? 100) : 14);
      results[plan.name] = tallies;
      const last = tallies[tallies.length - 1];
      // With an unrelated animal bought each farm year, the line reaches great-grandchildren.
      if (FULL && plan.newBlood) expect(last.topGeneration).toBeGreaterThanOrEqual(4);
      expect(last.actions.harvest).toBeGreaterThan(0);
      if (Object.keys(plan.herd).length > 0) {
        // The Silo does the feeding where there is one.
        if (!plan.machines.includes("feed_silo")) expect(last.actions.feed).toBeGreaterThan(0);
        expect(last.animals).toBeGreaterThanOrEqual(6);
      }
    });
  }
});
