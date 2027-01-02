import { randomUUID } from "crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * The harvest through `harvest_homestead_units`, which only a database has. Here the function is stood in for by
 * the same writes done in memory, so the harvest's own code runs both ways and must answer the same.
 */
const together = vi.hoisted(() => ({ on: false, failures: 0, calls: 0, landsFirst: false, seen: new Map<string, unknown>() }));
const machineTogether = vi.hoisted(() => ({ on: false, failures: 0, calls: 0, landsFirst: false, seen: new Map<string, unknown>() }));
const dice = vi.hoisted(() => ({ value: 0.99 }));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/secure-random", () => ({ secureRandom: () => dice.value }));
vi.mock("@/lib/stackacres/weather", async (original) => ({
  ...(await original<typeof import("@/lib/stackacres/weather")>()),
  isRainyDay: () => false,
}));
vi.mock("./stackacres-store", async (original) => {
  const actual = await original<typeof import("./stackacres-store")>();
  const { bumpStackAcresRevision } = await import("./stackacres-revision-store");
  return {
    ...actual,
    collectStackAcresMachineAtOnce: async (machine: import("./stackacres-store").StoredMachine, now: Date, item: string, key: string) => {
      if (!machineTogether.on) return null;
      machineTogether.calls += 1;
      const run = async () => {
        if (machineTogether.seen.has(key)) return machineTogether.seen.get(key);
        const answer = (await actual.collectStackAcresMachine(machine, now)) ? { quantity: machine.unitsProcessing } : "moved";
        if (answer !== "moved") await actual.adjustStackAcresInventory(machine.profileId, item as "flour", machine.unitsProcessing);
        machineTogether.seen.set(key, answer);
        return answer;
      };
      if (machineTogether.failures > 0) {
        machineTogether.failures -= 1;
        if (machineTogether.landsFirst) await run();
        throw new Error("no answer");
      }
      return run();
    },
    harvestStackAcresUnitsAtOnce: async (profileId: string, now: Date, plan: () => readonly import("./stackacres-store").HarvestUnitPlan[], key: string) => {
      if (!together.on) return null;
      together.calls += 1;
      const run = async () => {
        if (together.seen.has(key)) return together.seen.get(key);
        const settled = new Set<string>();
        for (const { unit, muckFee, restart, credits } of plan()) {
          if (!(await actual.collectStackAcresUnit(unit, now, muckFee, restart))) continue;
          settled.add(unit.id);
          for (const { item, quantity } of credits) await actual.adjustStackAcresInventory(profileId, item, quantity);
        }
        const answer = { settled, revision: await bumpStackAcresRevision(profileId) };
        together.seen.set(key, answer);
        return answer;
      };
      if (together.failures > 0) {
        together.failures -= 1;
        if (together.landsFirst) await run();
        throw new Error("no answer");
      }
      return run();
    },
  };
});

import { ensureProfile } from "./profile-store";
import * as farm from "./stackacres-service";
import { __resetStackAcresForTest, adjustStackAcresInventory, createStackAcresUnit, startStackAcresMachine, listStackAcresMachines, listStackAcresUnits, readStackAcresInventory } from "./stackacres-store";

const DAY = 24 * 60 * 60 * 1000;
const NOON = new Date(Math.floor(Date.parse("2026-12-20T12:00:00Z") / DAY) * DAY + 8 * 60 * 60 * 1000);

async function flock(size: number) {
  const token = randomUUID();
  const { id } = await ensureProfile(token);
  for (let sheep = 0; sheep < size; sheep += 1) {
    await createStackAcresUnit(id, {
      stock: "pig", stake: 170, yieldQuantity: 4, startedAt: NOON, readyAt: NOON, lastFedAt: NOON, lastWateredAt: null, permanent: true,
    });
  }
  return { token, id };
}

beforeEach(() => {
  __resetStackAcresForTest();
  Object.assign(together, { on: false, failures: 0, calls: 0, landsFirst: false });
  together.seen.clear();
  Object.assign(machineTogether, { on: false, failures: 0, calls: 0, landsFirst: false });
  machineTogether.seen.clear();
  dice.value = 0.99;
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("a harvest saved in one go", () => {
  it.each([[0.99], [0]])("answers and shelves the same as the separate writes do (dice %d)", async (value) => {
    dice.value = value;
    const apart = await flock(4);
    const { harvest: expected } = await farm.harvestStackAcres(apart.token, {}, NOON);
    expect(expected.units).toBe(4);

    together.on = true;
    const whole = await flock(4);
    const { harvest } = await farm.harvestStackAcres(whole.token, {}, NOON);
    expect(together.calls).toBe(1);
    expect(harvest).toEqual(expected);
    expect(await readStackAcresInventory(whole.id)).toEqual(await readStackAcresInventory(apart.id));
    const state = (units: Awaited<ReturnType<typeof listStackAcresUnits>>) => units.map(({ status, readyAt, version, careBonus }) => ({ status, readyAt, version, careBonus }));
    expect(state(await listStackAcresUnits(whole.id))).toEqual(state(await listStackAcresUnits(apart.id)));
  });

  it("shelves once when the first try landed without an answer", async () => {
    Object.assign(together, { on: true, failures: 1, landsFirst: true });
    const { token, id } = await flock(3);
    const { harvest } = await farm.harvestStackAcres(token, {}, NOON);
    expect(together.calls).toBe(2);
    expect(harvest.units).toBe(3);
    expect((await readStackAcresInventory(id)).wool).toBe(harvest.tally.find(({ item }) => item === "wool")?.quantity);
  });

  it("picks nothing and says so when it cannot be saved, and the next harvest brings it all in", async () => {
    Object.assign(together, { on: true, failures: 3 });
    const { token, id } = await flock(3);
    await expect(farm.harvestStackAcres(token, {}, NOON)).rejects.toMatchObject({ status: 503 });
    expect((await readStackAcresInventory(id)).wool ?? 0).toBe(0);
    expect((await farm.harvestStackAcres(token, {}, NOON)).harvest.units).toBe(3);
  });
});

describe("a machine collected in one go", () => {
  const HOUR = 60 * 60 * 1000;
  /** A Mill an hour into a run of cattle feed. */
  async function milling() {
    const token = randomUUID();
    const { id } = await ensureProfile(token);
    await adjustStackAcresInventory(id, "wood", 100);
    await farm.placeStackAcresMachine(token, "mill", NOON);
    // Recreate a pre-minigame save whose corn has already been debited.
    await startStackAcresMachine((await listStackAcresMachines(id))[0], NOON, new Date(NOON.getTime() + 20_000), "cattle_feed", 4);
    return { token, id };
  }
  const later = new Date(NOON.getTime() + HOUR);
  const made = async (id: string) => (await readStackAcresInventory(id)).cattle_feed ?? 0;

  it("answers and shelves the same as the separate writes do", async () => {
    const apart = await milling();
    const { work: expected } = await farm.workStackAcres(apart.token, later);
    expect(expected.machinesCollected).toBe(1);

    machineTogether.on = true;
    const whole = await milling();
    const { work } = await farm.workStackAcres(whole.token, later);
    expect(machineTogether.calls).toBe(1);
    expect(work).toEqual(expected);
    expect(await made(whole.id)).toBe(await made(apart.id));
    expect((await listStackAcresMachines(whole.id))[0]).toMatchObject({ status: "idle", unitsProcessing: 0, recipeId: null });
  });

  it("shelves once when the first try landed without an answer", async () => {
    Object.assign(machineTogether, { on: true, failures: 1, landsFirst: true });
    const { token, id } = await milling();
    expect((await farm.workStackAcres(token, later)).work.machinesCollected).toBe(1);
    expect(machineTogether.calls).toBe(2);
    expect(await made(id)).toBe(4);
  });

  it("leaves the machine done when it cannot be saved, and the next poll collects it", async () => {
    Object.assign(machineTogether, { on: true, failures: 3 });
    const { token, id } = await milling();
    expect((await farm.workStackAcres(token, later)).work.machinesCollected).toBe(0);
    expect(await made(id)).toBe(0);
    expect((await farm.workStackAcres(token, later)).work.machinesCollected).toBe(1);
    expect(await made(id)).toBe(4);
  });
});
