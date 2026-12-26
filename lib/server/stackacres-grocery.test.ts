import { randomUUID } from "crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { applicantsFor, hiringFee } from "@/lib/stackacres/grocery-crew";
import { groceryRates, readTill, settleTill } from "@/lib/stackacres/grocery-economy";
import { GROCERY_ITEMS, isPlacedItem, layoutCapacity } from "@/lib/stackacres/grocery-layout";
import { LOAN_TILL_SHARE, MARKET_PRICE, loanTerms } from "@/lib/stackacres/market-deal";
import { STARTING_CREW, storePerson } from "@/lib/stackacres-td/store-cast";
import type { Job } from "@/lib/stackacres-td/work-board";
import { adjustGold, ensureProfile } from "./profile-store";
import * as groceryStore from "./stackacres-grocery-store";
import { __resetStackAcresGroceryForTest } from "./stackacres-grocery-store";
import {
  StackAcresRequestError,
  buyStackAcresGroceryItem,
  buyStackAcresMarket,
  collectStackAcresGroceryTill,
  orderStackAcresGrocery,
  payStackAcresMarketLoan,
  fireStackAcresGroceryWorker,
  hireStackAcresGroceryWorker,
  placeStackAcresGroceryItem,
  readStackAcres,
  storeStackAcresGroceryItem,
  takeOverStackAcresGrocery,
} from "./stackacres-service";
import { __resetStackAcresForTest } from "./stackacres-store";
import { __setTrowelCritChanceForTest } from "@/lib/stackacres/equipment";

// These tests assert exact harvest payouts, so the Trowel's luck is switched off here.
// The luck is tested in stackacres-service.test.ts.
__setTrowelCritChanceForTest(0);


const T0 = new Date("2026-09-30T12:00:00Z");
const HOUR = 3_600_000;
const at = (hours: number) => new Date(T0.getTime() + hours * HOUR);

vi.mock("./stackacres-grocery-store", async (importOriginal) => {
  const real = await importOriginal<typeof import("./stackacres-grocery-store")>();
  return { ...real, writeGrocery: vi.fn(real.writeGrocery) };
});
const REAL_STORE = await vi.importActual<typeof import("./stackacres-grocery-store")>("./stackacres-grocery-store");

beforeEach(() => {
  vi.mocked(groceryStore.writeGrocery).mockImplementation(REAL_STORE.writeGrocery);
  __resetStackAcresForTest();
  __resetStackAcresGroceryForTest();
});

async function owner(gold = 50_000) {
  const token = randomUUID();
  const profile = await ensureProfile(token);
  await adjustGold(profile.id, gold - profile.goldBalance);
  await takeOverStackAcresGrocery(token, T0);
  return { token, id: profile.id };
}

const goldOf = async (token: string) => (await ensureProfile(token)).goldBalance;

/** Someone doing `job` on this player's board on some day from T0 on, and that day. */
function applicant(id: string, job: Job, staff: readonly string[]): { name: string; now: Date } {
  for (let day = 0; day < 60; day++) {
    const now = at(day * 24);
    const hit = applicantsFor(id, now.toISOString().slice(0, 10), staff).find((p) => p.job === job);
    if (hit) return { name: hit.name, now };
  }
  throw new Error(`no ${job} applied in 60 days`);
}

async function refusal(promise: Promise<unknown>): Promise<StackAcresRequestError> {
  const error = await promise.then(
    () => null,
    (e: unknown) => e,
  );
  expect(error).toBeInstanceOf(StackAcresRequestError);
  return error as StackAcresRequestError;
}

describe("the city grocery", () => {
  it("isn't anyone's until it's taken over, and then comes with its crew and floor plan", async () => {
    const token = randomUUID();
    await ensureProfile(token);
    const before = await readStackAcres(token, T0);
    expect(before.grocery?.owned).toBe(false);
    await refusal(hireStackAcresGroceryWorker(token, { name: "nell" }, T0));

    const after = await takeOverStackAcresGrocery(token, T0);
    expect(after.grocery?.owned).toBe(true);
    expect(after.grocery?.staff).toEqual([...STARTING_CREW]);
    expect(after.grocery?.layout.filter(isPlacedItem).length).toBeGreaterThan(10);
    expect(after.grocery?.applicants).toHaveLength(4);
    expect(after.empire.workers).toBe(STARTING_CREW.length);
  });

  it("hiring someone off today's board takes their fee and puts them on the staff", async () => {
    const { token, id } = await owner();
    const { name, now } = applicant(id, "produce", STARTING_CREW);
    const before = await goldOf(token);
    const view = await hireStackAcresGroceryWorker(token, { name }, now);
    expect(view.grocery?.staff).toContain(name);
    expect(await goldOf(token)).toBe(before - hiringFee(storePerson(name)!));
  });

  it("won't hire someone who isn't on today's board, and takes nothing for it", async () => {
    const { token, id } = await owner();
    const board = applicantsFor(id, T0.toISOString().slice(0, 10), STARTING_CREW).map((p) => p.name);
    const stranger = ["nell", "theo", "ravi", "noor", "lucia", "ines", "kofi", "sade", "otto", "cole", "wren", "zeke"].find((n) => !board.includes(n))!;
    const before = await goldOf(token);
    const error = await refusal(hireStackAcresGroceryWorker(token, { name: stranger }, T0));
    expect(error.message).toMatch(/isn't looking for work today/);
    expect(await goldOf(token)).toBe(before);
  });

  it("won't hire a cashier with no till to put them on", async () => {
    const { token, id } = await owner();
    // Down to the two lanes the two cashiers already work.
    const lanes = (await readStackAcres(token, T0)).grocery!.layout.filter((i) => i.kind === "lane");
    await storeStackAcresGroceryItem(token, { id: lanes[2].id }, T0);
    await storeStackAcresGroceryItem(token, { id: lanes[3].id }, T0);
    const { name, now } = applicant(id, "cashier", STARTING_CREW);
    const before = await goldOf(token);
    const error = await refusal(hireStackAcresGroceryWorker(token, { name }, now));
    expect(error.message).toMatch(/checkout lane/);
    expect(await goldOf(token)).toBe(before);
  });

  it("gives the fee back once if the hire can't be written", async () => {
    const { token, id } = await owner();
    const { name, now } = applicant(id, "stocker", STARTING_CREW);
    const before = await goldOf(token);
    vi.mocked(groceryStore.writeGrocery).mockResolvedValue(false);
    await refusal(hireStackAcresGroceryWorker(token, { name }, now));
    expect(await goldOf(token)).toBe(before);
  });

  it("lets someone go for nothing, and the wages drop", async () => {
    const { token } = await owner();
    const before = (await readStackAcres(token, T0)).grocery!.rates.wagesPerHour;
    const view = await fireStackAcresGroceryWorker(token, { name: "dale" }, T0);
    expect(view.grocery?.staff).not.toContain("dale");
    expect(view.grocery!.rates.wagesPerHour).toBeLessThan(before);
    await refusal(fireStackAcresGroceryWorker(token, { name: "dale" }, T0));
  });

  it("empties the till into the wallet: takings less wages, once", async () => {
    const { token } = await owner();
    const view = await readStackAcres(token, T0);
    const rates = view.grocery!.rates;
    const state = (await readStackAcres(token, T0)).grocery!;
    const expected = Math.floor(settleTill(state.till, state.stock, rates, at(3)).till.takings - settleTill(state.till, state.stock, rates, at(3)).till.wages);
    expect(expected).toBeGreaterThan(0);
    const before = await goldOf(token);
    const result = await collectStackAcresGroceryTill(token, at(3));
    expect(result.groceryPaid).toBe(expected);
    expect(await goldOf(token)).toBe(before + expected);
    expect(result.grocery?.collected).toBe(expected);
    const again = await refusal(collectStackAcresGroceryTill(token, at(3)));
    expect(again.message).toMatch(/Nothing in the till/);
  });

  it("holds a day's takings, and staff aren't paid for the wait after", async () => {
    const { token } = await owner();
    const state = (await readStackAcres(token, T0)).grocery!;
    const rates = state.rates;
    const result = await collectStackAcresGroceryTill(token, at(40));
    const settled = settleTill(state.till, state.stock, rates, at(40)).till;
    expect(result.groceryPaid).toBe(Math.floor(settled.takings - settled.wages));
  });

  it("banks what the till earned at the old rate before a hire changes it", async () => {
    const { token, id } = await owner();
    const { name, now } = applicant(id, "produce", STARTING_CREW);
    const start = (await readStackAcres(token, now)).grocery!;
    const hired = await hireStackAcresGroceryWorker(token, { name }, new Date(now.getTime() + 2 * HOUR));
    const till = hired.grocery!.till;
    const earned = settleTill(start.till, start.stock, start.rates, new Date(now.getTime() + 2 * HOUR)).till;
    expect(till.takings).toBeCloseTo(earned.takings, 6);
    expect(till.wages).toBeCloseTo(earned.wages, 6);
    expect(hired.grocery!.rates.takingsPerHour).toBeGreaterThan(start.rates.takingsPerHour);
  });

  it("buying a rug takes its price and lays it down; a spot that won't do takes nothing", async () => {
    const { token } = await owner();
    const before = await goldOf(token);
    const view = await buyStackAcresGroceryItem(token, { kind: "rug-small", tx: 21, ty: 12 }, T0);
    expect(view.grocery?.layout.some((i) => i.kind === "rug-small" && i.tx === 21 && i.ty === 12)).toBe(true);
    expect(await goldOf(token)).toBe(before - GROCERY_ITEMS["rug-small"].gold);

    const mid = await goldOf(token);
    // On top of the first lane's belt.
    await refusal(buyStackAcresGroceryItem(token, { kind: "fern", tx: 2, ty: 13 }, T0));
    expect(await goldOf(token)).toBe(mid);
  });

  it("moves and stores what it owns for free, but never its last till", async () => {
    const { token } = await owner();
    const before = await goldOf(token);
    let layout = (await readStackAcres(token, T0)).grocery!.layout;
    const fig = layout.find((i) => i.kind === "fig")!;
    layout = (await placeStackAcresGroceryItem(token, { id: fig.id, tx: 21, ty: 12 }, T0)).grocery!.layout;
    expect(layout.find((i) => i.id === fig.id)).toMatchObject({ tx: 21, ty: 12 });
    const lanes = layout.filter((i) => i.kind === "lane");
    for (const lane of lanes.slice(1)) await storeStackAcresGroceryItem(token, { id: lane.id }, T0);
    const error = await refusal(storeStackAcresGroceryItem(token, { id: lanes[0].id }, T0));
    expect(error.message).toMatch(/at least one till/);
    expect(await goldOf(token)).toBe(before);
    const view = await readStackAcres(token, T0);
    expect(layoutCapacity(view.grocery!.layout).tills).toBe(1);
    expect(groceryRates(view.grocery!.staff, layoutCapacity(view.grocery!.layout)).idle).toEqual(["omar"]);
  });
});


describe("buying the Market from its owner", () => {
  const richFarmer = async (gold: number) => {
    const token = randomUUID();
    const profile = await ensureProfile(token);
    await adjustGold(profile.id, gold - profile.goldBalance);
    return { token, id: profile.id };
  };

  it("takes the whole price for cash and hands over a store that owes nothing", async () => {
    const { token } = await richFarmer(MARKET_PRICE + 500);
    const view = await buyStackAcresMarket(token, { payment: "cash" }, T0);
    expect(view.grocery?.owned).toBe(true);
    expect(view.grocery?.loanOwed).toBe(0);
    expect(await goldOf(token)).toBe(500);
  });

  it("refuses cash it cannot cover, and takes nothing", async () => {
    const { token } = await richFarmer(MARKET_PRICE - 1);
    const error = await refusal(buyStackAcresMarket(token, { payment: "cash" }, T0));
    expect(error.status).toBe(400);
    expect(await goldOf(token)).toBe(MARKET_PRICE - 1);
    expect((await readStackAcres(token, T0)).grocery?.owned).toBe(false);
  });

  it("takes only the down payment on a loan, and records exactly what the dialog said is owed", async () => {
    const { token } = await richFarmer(60_000);
    const view = await buyStackAcresMarket(token, { payment: "loan", down: 50_000 }, T0);
    expect(view.grocery?.owned).toBe(true);
    expect(view.grocery?.loanOwed).toBe(loanTerms(50_000).owed);
    expect(await goldOf(token)).toBe(10_000);
  });

  it("lends on nothing down, and moves no Gold to do it", async () => {
    const { token } = await richFarmer(40);
    const view = await buyStackAcresMarket(token, { payment: "loan", down: 0 }, T0);
    expect(view.grocery?.loanOwed).toBe(125_000);
    expect(await goldOf(token)).toBe(40);
  });

  it("refuses a down payment it cannot lend on", async () => {
    const { token } = await richFarmer(500_000);
    for (const down of [-1, 100_000, 250_000, 1.5]) {
      const error = await refusal(buyStackAcresMarket(token, { payment: "loan", down }, T0));
      expect(error.status).toBe(400);
    }
    expect(await goldOf(token)).toBe(500_000);
  });

  it("is bought once: a second try takes no Gold", async () => {
    const { token } = await richFarmer(MARKET_PRICE * 3);
    await buyStackAcresMarket(token, { payment: "cash" }, T0);
    const left = await goldOf(token);
    const error = await refusal(buyStackAcresMarket(token, { payment: "cash" }, T0));
    expect(error.status).toBe(409);
    expect(await goldOf(token)).toBe(left);
  });

  it("gives the Gold back, once, when two buys race and one loses", async () => {
    const { token } = await richFarmer(MARKET_PRICE * 3);
    const results = await Promise.allSettled([
      buyStackAcresMarket(token, { payment: "cash" }, T0),
      buyStackAcresMarket(token, { payment: "cash" }, T0),
    ]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(await goldOf(token)).toBe(MARKET_PRICE * 2);
  });

  it("cannot be taken for free in production, where only buying is open", async () => {
    vi.stubEnv("NODE_ENV", "production");
    try {
      const token = randomUUID();
      await ensureProfile(token);
      const error = await refusal(takeOverStackAcresGrocery(token, T0));
      expect(error.status).toBe(404);
      expect((await readStackAcres(token, T0)).grocery?.freeTakeOver).toBe(false);
    } finally {
      vi.unstubAllEnvs();
    }
  });
});

describe("paying the Market's loan", () => {
  async function onLoan(down = 0, gold = 5_000) {
    const token = randomUUID();
    const profile = await ensureProfile(token);
    await adjustGold(profile.id, down + gold - profile.goldBalance);
    await buyStackAcresMarket(token, { payment: "loan", down }, T0);
    return { token, id: profile.id };
  }

  it("keeps its share of the takings for the loan and pays the player the rest", async () => {
    const { token } = await onLoan(0);
    const rates = (await readStackAcres(token, T0)).grocery!.rates;
    const state = (await readStackAcres(token, T0)).grocery!;
    const settled = settleTill(state.till, state.stock, rates, at(3)).till;
    const takings = Math.floor(settled.takings - settled.wages);
    const before = await goldOf(token);
    const result = await collectStackAcresGroceryTill(token, at(3));
    expect(result.groceryToLoan).toBe(Math.floor(takings * LOAN_TILL_SHARE));
    expect(result.groceryPaid).toBe(takings - Math.floor(takings * LOAN_TILL_SHARE));
    expect(await goldOf(token)).toBe(before + (result.groceryPaid ?? 0));
    expect(result.grocery?.loanOwed).toBe(125_000 - (result.groceryToLoan ?? 0));
  });

  it("never touches the wallet when the till is collected", async () => {
    const { token } = await onLoan(0, 777);
    const before = await goldOf(token);
    const result = await collectStackAcresGroceryTill(token, at(3));
    expect(await goldOf(token)).toBe(before + (result.groceryPaid ?? 0));
    expect(await goldOf(token)).toBeGreaterThanOrEqual(before);
  });

  it("takes a payment from the wallet, no more than is owed, and writes the balance down", async () => {
    const { token } = await onLoan(0, 5_000);
    const view = await payStackAcresMarketLoan(token, { amount: 2_000 }, at(1));
    expect(view.grocery?.loanOwed).toBe(123_000);
    expect(await goldOf(token)).toBe(3_000);
  });

  it("takes only what is left when more is offered than is owed", async () => {
    const { token } = await onLoan(99_999, 1_000);
    const owed = (await readStackAcres(token, T0)).grocery!.loanOwed;
    expect(owed).toBeGreaterThan(0);
    const before = await goldOf(token);
    const view = await payStackAcresMarketLoan(token, { amount: 100_000 }, at(1));
    expect(view.grocery?.loanOwed).toBe(0);
    expect(await goldOf(token)).toBe(before - owed);
  });

  it("refuses a payment the wallet cannot cover, and a payment on a loan that is not owed", async () => {
    const { token } = await onLoan(0, 100);
    expect((await refusal(payStackAcresMarketLoan(token, { amount: 5_000 }, at(1)))).status).toBe(400);
    expect(await goldOf(token)).toBe(100);

    const paidFor = randomUUID();
    const profile = await ensureProfile(paidFor);
    await adjustGold(profile.id, MARKET_PRICE * 2 - profile.goldBalance);
    await buyStackAcresMarket(paidFor, { payment: "cash" }, T0);
    const nothing = await refusal(payStackAcresMarketLoan(paidFor, { amount: 10 }, at(1)));
    expect(nothing.message).toMatch(/Nothing is owed/);
  });

  it("keeps paying the loan down to nothing from the till alone, then pays the player in full", async () => {
    const { token } = await onLoan(99_999, 0);
    const first = await collectStackAcresGroceryTill(token, at(24));
    expect(first.grocery?.loanOwed).toBe(0);
    const owedBefore = loanTerms(99_999).owed;
    expect(first.groceryToLoan).toBe(owedBefore);
    const state = (await readStackAcres(token, at(24))).grocery!;
    const second = await collectStackAcresGroceryTill(token, at(48));
    const settled = settleTill(state.till, state.stock, state.rates, at(48)).till;
    expect(second.groceryToLoan).toBe(0);
    expect(second.groceryPaid).toBe(Math.floor(settled.takings - settled.wages));
  });
});

describe("regional orders", () => {
  const order = { crop: "corn", region: "valley", quantity: 1, mode: "auto", version: 0 } as const;

  it("keeps NPC decisions private and refuses unfunded and oversized orders", async () => {
    const token = randomUUID();
    const day = (await readStackAcres(token, T0)).grocery!.day;
    await expect(orderStackAcresGrocery(token, { ...order, day }, T0)).rejects.toThrow("yours");
    const farm = await owner();
    await expect(orderStackAcresGrocery(farm.token, { ...order, day }, T0)).rejects.toThrow("earnings");
    await expect(orderStackAcresGrocery(farm.token, { ...order, day: day + 4, quantity: 18 }, at(1))).rejects.toThrow("quantity");
  });

  it("charges the till once, preserves terms in the database shape, delivers and reorders", async () => {
    const { token, id } = await owner();
    const before = (await readStackAcres(token, at(1))).grocery!;
    const request = { ...order, day: before.day };
    const results = await Promise.allSettled([1, 2].map(() => orderStackAcresGrocery(token, request, at(1))));
    expect(results.filter(r => r.status === "fulfilled")).toHaveLength(1);
    const state = (await groceryStore.readGrocery(id))!;
    const delivery = state.supply!.pending[0];
    expect(state.supply!.spent).toBe(delivery.cost);
    expect(state.till.takings).toBeCloseTo(settleTill(before.till, before.stock, before.rates, at(1)).till.takings - delivery.cost);
    const row = groceryStore.groceryRow(state, state.version);
    expect(groceryStore.stackAcresGroceryFromBatchRow(row)).toEqual(state);
    const paid = await collectStackAcresGroceryTill(token, at(1));
    expect(paid.grocery?.supply?.pending).toEqual([delivery]);
    const arrival = at(1 + (delivery.arrival - before.day - 0.75) / 4);
    const arrived = (await readStackAcres(token, arrival)).grocery!;
    expect(arrived.stock.corn).toBe(1);
    expect(arrived.supply?.pending).toHaveLength(0);
    const later = (await readStackAcres(token, at(4))).grocery!;
    expect(later.supply!.spent).toBeGreaterThan(delivery.cost);
    const stopped = await orderStackAcresGrocery(token, { ...request, version: later.version, day: later.day, mode: "stop" }, at(4));
    expect(stopped.grocery?.supply?.automatic).toEqual([]);
  });
});
