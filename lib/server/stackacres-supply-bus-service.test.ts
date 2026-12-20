import { randomUUID } from "crypto";
import { beforeEach, describe, expect, it } from "vitest";
import { STACKACRES_DAY_MS, STACKACRES_HOUR_MS } from "@/lib/stackacres/clock";
import { ensureProfile } from "./profile-store";
import { __resetStackAcresForTest, adjustStackAcresInventory, readStackAcresInventory, readStackAcresInfluence } from "./stackacres-store";
import { __resetStackAcresSupplyBusMemory, readRecentBuses } from "./stackacres-supply-bus-store";
import { loadSupplyBus, settleSupplyBuses, storeSupplyBusBeforeAction, supplyBusView, type BusFarm } from "./stackacres-supply-bus-service";

/** Memory mode, like the Farm Board's tests: no Supabase here, so the store's mirror stands in for the table. */

const FARM: BusFarm = { facts: { stocks: [], machines: [] }, plots: 4 };
const NOW = new Date("2026-12-06T12:00:00.000Z");

/** The farm clock offset that makes it `day`, `hour` on the farm at NOW. */
const at = (day: number, hour: number) => day * STACKACRES_DAY_MS + hour * STACKACRES_HOUR_MS - NOW.getTime();

async function newFarm() {
  const token = randomUUID();
  const profile = await ensureProfile(token);
  return { token, profileId: profile.id };
}

beforeEach(() => {
  __resetStackAcresForTest();
  __resetStackAcresSupplyBusMemory();
});

describe("loading the supply bus", () => {
  it("refuses until the bus is at the market square", async () => {
    const { profileId } = await newFarm();
    await adjustStackAcresInventory(profileId, "radish", 50);
    expect(await loadSupplyBus(profileId, FARM, "radish", 10, at(3, 5), NOW)).toEqual({ ok: false, reason: "not-here" });
    expect(await loadSupplyBus(profileId, FARM, "radish", 10, at(4, 10), NOW)).toEqual({ ok: false, reason: "not-here" });
    expect((await readStackAcresInventory(profileId)).radish).toBe(50);
  });

  it("takes goods from the barn and pays nothing yet", async () => {
    const { token, profileId } = await newFarm();
    await adjustStackAcresInventory(profileId, "radish", 50);
    const before = (await ensureProfile(token)).goldBalance;
    expect(await loadSupplyBus(profileId, FARM, "radish", 10, at(3, 10), NOW)).toEqual({ ok: true, loaded: 3 });
    expect((await readStackAcresInventory(profileId)).radish).toBe(47);
    expect((await ensureProfile(token)).goldBalance).toBe(before);
  });

  it("only takes what the bus still asks for, and what the barn has", async () => {
    const { profileId } = await newFarm();
    await adjustStackAcresInventory(profileId, "radish", 100);
    // A fresh farm's opening order is three radishes, regardless of plot tier.
    expect(await loadSupplyBus(profileId, FARM, "radish", 100, at(3, 10), NOW)).toEqual({ ok: true, loaded: 3 });
    expect(await loadSupplyBus(profileId, FARM, "radish", 1, at(3, 11), NOW)).toEqual({ ok: false, reason: "not-wanted" });
    expect((await readStackAcresInventory(profileId)).radish).toBe(97);
    expect(await loadSupplyBus(profileId, FARM, "eggs", 1, at(3, 11), NOW)).toEqual({ ok: false, reason: "not-wanted" });
  });

  it("will not load what the barn does not hold", async () => {
    const { profileId } = await newFarm();
    expect(await loadSupplyBus(profileId, FARM, "radish", 5, at(3, 10), NOW)).toEqual({ ok: false, reason: "none-to-load" });
  });
});

describe("sending the bus off", () => {
  it("pays a full bus its goods plus a quarter, and the Influence, exactly once", async () => {
    const { token, profileId } = await newFarm();
    const gold = (await ensureProfile(token)).goldBalance;
    await adjustStackAcresInventory(profileId, "radish", 3);
    await loadSupplyBus(profileId, FARM, "radish", 3, at(3, 10), NOW);

    // Still here: nothing to send off.
    expect(await settleSupplyBuses(profileId, at(3, 17), NOW)).toEqual({ settled: 0, gold: 0 });
    const influence = await readStackAcresInfluence(profileId);

    const first = await settleSupplyBuses(profileId, at(3, 19), NOW);
    expect(first).toEqual({ settled: 1, gold: 3 * 2 + Math.floor(3 * 2 * 0.25) });
    expect((await ensureProfile(token)).goldBalance).toBe(gold + first.gold);
    expect((await readStackAcresInfluence(profileId)) - influence).toBe(15);

    expect(await settleSupplyBuses(profileId, at(3, 20), NOW)).toEqual({ settled: 0, gold: 0 });
    expect((await ensureProfile(token)).goldBalance).toBe(gold + first.gold);
  });

  it("pays a short bus just what was loaded, and leaves the shelves bare", async () => {
    const { token, profileId } = await newFarm();
    const gold = (await ensureProfile(token)).goldBalance;
    await adjustStackAcresInventory(profileId, "radish", 2);
    await loadSupplyBus(profileId, FARM, "radish", 2, at(3, 10), NOW);

    const sent = await settleSupplyBuses(profileId, at(4, 7), NOW);
    expect(sent).toEqual({ settled: 1, gold: 4 });
    expect((await ensureProfile(token)).goldBalance).toBe(gold + 4);
    expect((await readRecentBuses(profileId))[0].bus.status).toBe("short");

    const view = (await supplyBusView(profileId, FARM, {}, at(4, 7), NOW, true))!;
    expect(view.bareShelves).toBe(true);
    expect(view.last).toEqual({ status: "short", paid: 4 });
  });

  it("a full bus keeps the shelves stocked", async () => {
    const { profileId } = await newFarm();
    await adjustStackAcresInventory(profileId, "radish", 3);
    await loadSupplyBus(profileId, FARM, "radish", 3, at(3, 10), NOW);
    await settleSupplyBuses(profileId, at(4, 7), NOW);
    expect((await supplyBusView(profileId, FARM, {}, at(4, 7), NOW, true))!.bareShelves).toBe(false);
  });
});

describe("the view and the draw", () => {
  const owns = async () => true;
  it("shows the next bus's order a day ahead without writing, and stores it on the first action", async () => {
    const { profileId } = await newFarm();
    const view = (await supplyBusView(profileId, FARM, { radish: 5 }, at(2, 10), NOW, true))!;
    expect(view.lines).toEqual([{ item: "radish", need: 3, loaded: 0, held: 5 }]);
    expect(await readRecentBuses(profileId)).toHaveLength(0);

    await storeSupplyBusBeforeAction(profileId, FARM, at(2, 10), NOW, owns);
    expect(await readRecentBuses(profileId)).toHaveLength(1);
  });

  it("does not store anything while the bus is still two or more days off", async () => {
    const { profileId } = await newFarm();
    await storeSupplyBusBeforeAction(profileId, FARM, at(1, 10), NOW, owns);
    expect(await readRecentBuses(profileId)).toHaveLength(0);
  });

  it("flags a bus that has left and is waiting to be sent off", async () => {
    const { profileId } = await newFarm();
    await loadSupplyBus(profileId, FARM, "radish", 1, at(3, 10), NOW);
    expect((await supplyBusView(profileId, FARM, {}, at(3, 10), NOW, true))!.unsettled).toBe(false);
    expect((await supplyBusView(profileId, FARM, {}, at(3, 19), NOW, true))!.unsettled).toBe(true);
  });
});

describe("before the Market is theirs", () => {
  it("shows no bus and stores no order, so the town's orders stay local ones", async () => {
    const { profileId } = await newFarm();
    expect(await supplyBusView(profileId, FARM, { radish: 5 }, at(2, 10), NOW, false)).toBeNull();
    await storeSupplyBusBeforeAction(profileId, FARM, at(2, 10), NOW, async () => false);
    expect(await readRecentBuses(profileId)).toHaveLength(0);
  });

  it("still shows a bus loaded earlier so it gets sent off and paid, but never leaves shelves bare", async () => {
    const { profileId } = await newFarm();
    await loadSupplyBus(profileId, FARM, "radish", 1, at(3, 10), NOW);
    const view = await supplyBusView(profileId, FARM, {}, at(3, 19), NOW, false);
    expect(view?.unsettled).toBe(true);
    expect(view?.bareShelves).toBe(false);
  });
});
