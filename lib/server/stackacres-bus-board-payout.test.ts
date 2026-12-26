import { randomUUID } from "crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { STACKACRES_DAY_MS, STACKACRES_HOUR_MS } from "@/lib/stackacres/clock";

const ledger = vi.hoisted(() => ({ down: false, refuse: false }));
vi.mock("./profile-store", async (importOriginal) => {
  const real = await importOriginal<typeof import("./profile-store")>();
  return {
    ...real,
    creditGoldByProfileLedgered: vi.fn(async (...args: Parameters<typeof real.creditGoldByProfileLedgered>) => {
      if (ledger.down) throw new Error("ledger down");
      if (ledger.refuse) return { success: false };
      return real.creditGoldByProfileLedgered(...args);
    }),
  };
});

import { ensureProfile } from "./profile-store";
import { writeStackAcresClockOffset } from "./stackacres-clock-store";
import { farmBoardView, storeFarmBoardBeforeAction } from "./stackacres-farm-board-service";
import { __resetStackAcresFarmBoardMemory, readStackAcresFarmBoard, writeStackAcresFarmBoard } from "./stackacres-farm-board-store";
import { settlePendingStackAcresPayouts } from "./stackacres-payout-store";
import { claimStackAcresFarmBoard, settleStackAcresSupplyBuses } from "./stackacres-service";
import { __resetStackAcresForTest, adjustStackAcresInventory, readStackAcresInfluence } from "./stackacres-store";
import { loadSupplyBus, type BusFarm } from "./stackacres-supply-bus-service";
import { __resetStackAcresSupplyBusMemory, readRecentBuses } from "./stackacres-supply-bus-store";

/** The supply bus and the Farm Board when the Gold credit fails: what is owed is still paid, once. */

const NOW = new Date("2026-09-28T09:00:00.000Z");
const FARM: BusFarm = { facts: { stocks: [], machines: [] }, plots: 4 };
const OWED = "Your payout is saved and will be paid shortly.";
const at = (day: number, hour: number) => day * STACKACRES_DAY_MS + hour * STACKACRES_HOUR_MS - NOW.getTime();

beforeEach(() => {
  ledger.down = false;
  ledger.refuse = false;
  __resetStackAcresForTest();
  __resetStackAcresFarmBoardMemory();
  __resetStackAcresSupplyBusMemory();
});

async function newFarm() {
  const token = randomUUID();
  const { id } = await ensureProfile(token);
  const gold = async () => (await ensureProfile(token)).goldBalance;
  return { token, id, gold };
}

/** A full bus that has left and is waiting to be sent off. */
async function waitingBus() {
  const farm = await newFarm();
  await adjustStackAcresInventory(farm.id, "radish", 3);
  await loadSupplyBus(farm.id, FARM, "radish", 3, at(3, 10), NOW);
  await writeStackAcresClockOffset(farm.id, 0, at(3, 19), NOW);
  return { ...farm, pays: 7, influence: 15 };
}

/** A finished easy line waiting to be claimed. */
async function finishedLine() {
  const farm = await newFarm();
  const facts = { machines: [], hasCrops: false, hasLivestock: false };
  await storeFarmBoardBeforeAction(farm.id, NOW, async () => facts);
  const line = (await farmBoardView(farm.id, facts, NOW)).lines.find((entry) => entry.slot === "easy")!;
  // Fill the line's count, as the work itself would.
  const { board, version } = (await readStackAcresFarmBoard(farm.id, "daily", "2026-09-28"))!;
  const counts = board.counts.map((count, i) => (board.codes[i] === line.code ? line.target : count));
  await writeStackAcresFarmBoard(farm.id, "daily", "2026-09-28", { ...board, counts }, version);
  return { ...farm, code: line.code, pays: line.goldReward, influence: line.influenceReward };
}

for (const failure of ["down", "refuse"] as const) {
  describe(`when the Gold ledger is ${failure}`, () => {
    it("keeps the supply bus Gold owed and pays it once", async () => {
      const farm = await waitingBus();
      const before = await farm.gold();
      const standing = await readStackAcresInfluence(farm.id);

      ledger[failure] = true;
      await expect(settleStackAcresSupplyBuses(farm.token, NOW)).rejects.toThrow(OWED);
      expect(await farm.gold()).toBe(before);
      expect((await readRecentBuses(farm.id))[0].bus.status).toBe("full");
      expect((await readStackAcresInfluence(farm.id)) - standing).toBe(farm.influence);

      ledger[failure] = false;
      await settleStackAcresSupplyBuses(farm.token, NOW);
      await settlePendingStackAcresPayouts(farm.id);
      expect(await farm.gold()).toBe(before + farm.pays);
      expect((await readStackAcresInfluence(farm.id)) - standing).toBe(farm.influence);
    });

    it("keeps the Farm Board reward owed and pays it once", async () => {
      const farm = await finishedLine();
      const before = await farm.gold();
      const standing = await readStackAcresInfluence(farm.id);

      ledger[failure] = true;
      await expect(claimStackAcresFarmBoard(farm.token, farm.code, NOW)).rejects.toThrow(OWED);
      expect(await farm.gold()).toBe(before);
      expect((await readStackAcresInfluence(farm.id)) - standing).toBe(farm.influence);

      ledger[failure] = false;
      // Tapping again pays what is owed first, then says the line is already claimed.
      await expect(claimStackAcresFarmBoard(farm.token, farm.code, NOW)).rejects.toThrow(/already/i);
      await settlePendingStackAcresPayouts(farm.id);
      expect(await farm.gold()).toBe(before + farm.pays);
      expect((await readStackAcresInfluence(farm.id)) - standing).toBe(farm.influence);
    });
  });
}

describe("two requests at once", () => {
  it("pay a supply bus once", async () => {
    const farm = await waitingBus();
    const before = await farm.gold();
    const standing = await readStackAcresInfluence(farm.id);
    const both = await Promise.all([settleStackAcresSupplyBuses(farm.token, NOW), settleStackAcresSupplyBuses(farm.token, NOW)]);
    expect(both.map((answer) => answer.busSettled.gold).sort()).toEqual([0, farm.pays]);
    expect(await farm.gold()).toBe(before + farm.pays);
    expect((await readStackAcresInfluence(farm.id)) - standing).toBe(farm.influence);
  });

  it("pay a Farm Board line once", async () => {
    const farm = await finishedLine();
    const before = await farm.gold();
    const standing = await readStackAcresInfluence(farm.id);
    const both = await Promise.allSettled([claimStackAcresFarmBoard(farm.token, farm.code, NOW), claimStackAcresFarmBoard(farm.token, farm.code, NOW)]);
    expect(both.map((answer) => answer.status).sort()).toEqual(["fulfilled", "rejected"]);
    expect(await farm.gold()).toBe(before + farm.pays);
    expect((await readStackAcresInfluence(farm.id)) - standing).toBe(farm.influence);
  });
});
