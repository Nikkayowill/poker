import { randomUUID } from "crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { STACKACRES_DAY_MS } from "@/lib/stackacres/clock";
import { HIRED_HAND_BEDS_TO_HIRE, HIRED_HAND_DAILY_WAGE } from "@/lib/stackacres/hired-hand";
import { HOMESTEAD_CAT_GOLD } from "@/lib/stackacres/pets";
import { SECTOR_LADDER } from "@/lib/stackacres/sectors";
import { SOIL_TILE, soilTileAt } from "@/lib/stackacres/soil";
import { CROP_FIELD_BEDS } from "@/lib/stackacres/world";
import { adjustGold, ensureProfile } from "./profile-store";
import { __resetStackAcresHiredHandForTest } from "./stackacres-hired-hand-store";
import { __resetStackAcresIntentsForTest } from "./stackacres-intent-store";
import { __resetStackAcresRevisionsForTest } from "./stackacres-revision-store";
import { __resetStackAcresSeedStockForTest, adjustStackAcresSeedStock } from "./stackacres-seed-store";
import {
  buyStackAcresCat,
  buyStackAcresFeed,
  buyStackAcresSeed,
  dismissStackAcresHand,
  hireStackAcresHand,
  payStackAcresUpkeep,
  readStackAcres,
  runStackAcresHiredHand,
  upgradeStackAcresTool,
} from "./stackacres-service";
import { __resetStackAcresSoilTilesForTest, placeStackAcresSoilTile } from "./stackacres-soil-store";
import {
  __resetStackAcresForTest,
  adjustStackAcresFeed,
  createStackAcresUnit,
  readStackAcresFeed,
  readStackAcresToolTier,
  recordStackAcresCat,
  recordStackAcresCropFieldsUnlocked,
  takeStackAcresUpkeep,
  recordStackAcresSectorCleared,
  upgradeStackAcresToolTier,
} from "./stackacres-store";

/**
 * The nightly reconcile cron refunds every ledgered debit that has no credit
 * or confirm row under its own correlation id (find_orphaned_gold_debits).
 * Memory mode has no sweep, so this records what the farm writes to the
 * ledger and runs the same rule over it.
 */
const ledger = vi.hoisted(() => ({
  debits: new Map<string, number>(),
  settled: new Set<string>(),
}));

vi.mock("./profile-store", async (importOriginal) => {
  const actual = await importOriginal<typeof import("./profile-store")>();
  return {
    ...actual,
    spendConfirmedGoldByProfile: async (profileId: string, amount: number, correlationId: string, reason: string) => {
      const result = await actual.spendConfirmedGoldByProfile(profileId, amount, correlationId, reason);
      if (result) {
        ledger.debits.set(correlationId, amount);
        ledger.settled.add(correlationId);
      }
      return result;
    },
    spendGoldByProfileLedgered: async (profileId: string, amount: number, correlationId: string, reason: string) => {
      const result = await actual.spendGoldByProfileLedgered(profileId, amount, correlationId, reason);
      if (result.success && !result.alreadyApplied) ledger.debits.set(correlationId, amount);
      return result;
    },
    creditGoldByProfileLedgered: async (profileId: string, amount: number, correlationId: string, reason: string) => {
      const result = await actual.creditGoldByProfileLedgered(profileId, amount, correlationId, reason);
      if (result.success) ledger.settled.add(correlationId);
      return result;
    },
    confirmGoldDebitLedgered: async (correlationId: string) => {
      await actual.confirmGoldDebitLedgered(correlationId);
      if (ledger.debits.has(correlationId)) ledger.settled.add(correlationId);
    },
  };
});

vi.mock("./stackacres-store", async (importOriginal) => {
  const actual = await importOriginal<typeof import("./stackacres-store")>();
  return {
    ...actual,
    adjustStackAcresFeed: vi.fn(actual.adjustStackAcresFeed),
    recordStackAcresCat: vi.fn(actual.recordStackAcresCat),
    takeStackAcresUpkeep: vi.fn(actual.takeStackAcresUpkeep),
    upgradeStackAcresToolTier: vi.fn(actual.upgradeStackAcresToolTier),
  };
});

function sweepRefund(): number {
  let total = 0;
  for (const [correlation, amount] of ledger.debits) if (!ledger.settled.has(correlation)) total += amount;
  return total;
}

const TOOL = "stackacres_tool";
const LOST = new Error("the answer was lost");

const T0 = new Date(Math.floor(Date.parse("2026-10-04T12:00:00.000Z") / STACKACRES_DAY_MS) * STACKACRES_DAY_MS + 60_000);

async function farm(gold: number) {
  const token = randomUUID();
  const profile = await ensureProfile(token);
  const delta = gold - profile.goldBalance;
  if (delta !== 0) await adjustGold(profile.id, delta);
  await recordStackAcresCropFieldsUnlocked(profile.id, T0);
  await adjustStackAcresSeedStock(profile.id, "wheat", 100);
  const origin = soilTileAt(CROP_FIELD_BEDS.x + SOIL_TILE, CROP_FIELD_BEDS.y + SOIL_TILE);
  for (let i = 0; i < HIRED_HAND_BEDS_TO_HIRE; i += 1) {
    await placeStackAcresSoilTile(profile.id, origin.tx + (i % 3), origin.ty + Math.floor(i / 3));
  }
  return token;
}

async function gold(token: string): Promise<number> {
  return (await ensureProfile(token)).goldBalance;
}

beforeEach(() => {
  ledger.debits.clear();
  ledger.settled.clear();
  __resetStackAcresForTest();
  __resetStackAcresSoilTilesForTest();
  __resetStackAcresHiredHandForTest();
  __resetStackAcresSeedStockForTest();
  __resetStackAcresIntentsForTest();
  __resetStackAcresRevisionsForTest();
});

describe("farm Gold spends and the nightly orphan sweep", () => {
  it("charges for the cat once and remembers the purchase across concurrent retries", async () => {
    const token = await farm(HOMESTEAD_CAT_GOLD);
    expect((await readStackAcres(token, T0)).ownsCat).toBe(false);
    const bought = await Promise.all([buyStackAcresCat(token, T0), buyStackAcresCat(token, T0)]);
    expect(bought.every(({ ownsCat }) => ownsCat)).toBe(true);
    expect((await readStackAcres(token, T0)).ownsCat).toBe(true);
    expect(await gold(token)).toBe(0);
    expect(ledger.debits.size).toBe(1);
    expect(sweepRefund()).toBe(0);
  });

  it("never charges again for a cat the farm already owns", async () => {
    const token = await farm(HOMESTEAD_CAT_GOLD * 2);
    await buyStackAcresCat(token, T0);
    ledger.debits.clear();

    expect((await buyStackAcresCat(token, T0)).ownsCat).toBe(true);
    expect(await gold(token)).toBe(HOMESTEAD_CAT_GOLD);
    expect(ledger.debits.size).toBe(0);
  });

  it("can grant an already-paid cat after a temporary farm write failure", async () => {
    const token = await farm(HOMESTEAD_CAT_GOLD);
    vi.mocked(recordStackAcresCat).mockRejectedValueOnce(new Error("store unavailable"));

    await expect(buyStackAcresCat(token, T0)).rejects.toThrow("Your cat is paid for");
    expect((await readStackAcres(token, T0)).ownsCat).toBe(false);
    expect(await gold(token)).toBe(0);
    expect(sweepRefund()).toBe(0);

    expect((await buyStackAcresCat(token, T0)).ownsCat).toBe(true);
    expect(await gold(token)).toBe(0);
    expect(ledger.debits.size).toBe(1);
  });

  it("does not place a cat when the purchase is unaffordable", async () => {
    const token = await farm(HOMESTEAD_CAT_GOLD - 1);
    await expect(buyStackAcresCat(token, T0)).rejects.toThrow(/A cat costs/);
    expect((await readStackAcres(token, T0)).ownsCat).toBe(false);
    expect(ledger.debits.size).toBe(0);
  });

  it("leaves nothing to refund after Earl is hired and paid his next day", async () => {
    const token = await farm(1_000);
    await hireStackAcresHand(token, T0);
    await runStackAcresHiredHand(token, new Date(T0.getTime() + STACKACRES_DAY_MS));
    expect(ledger.debits.size).toBe(2);
    expect(sweepRefund()).toBe(0);
  });

  it("pays nothing extra for a burst of hires, then or overnight", async () => {
    const token = await farm(1_000);
    for (let round = 0; round < 3; round += 1) {
      await Promise.allSettled(Array.from({ length: 5 }, () => hireStackAcresHand(token, T0)));
      await dismissStackAcresHand(token, T0);
    }
    const spent = 1_000 - (await gold(token));
    expect(spent).toBe(3 * HIRED_HAND_DAILY_WAGE);
    expect(sweepRefund()).toBe(0);
  });

  it("leaves nothing to refund after the farm's upkeep is paid on open", async () => {
    const token = await farm(500_000);
    const profile = await ensureProfile(token);
    for (const sector of SECTOR_LADDER) await recordStackAcresSectorCleared(profile.id, sector, T0);
    await createStackAcresUnit(profile.id, { stock: "hen", stake: 0, yieldQuantity: 4, startedAt: T0, readyAt: T0, lastFedAt: T0, lastWateredAt: null, permanent: true });
    const paid = await payStackAcresUpkeep(token, T0);
    expect(paid.upkeepCharged).toBeGreaterThan(0);
    expect(sweepRefund()).toBe(0);
  });

  it("refunds a lost upkeep charge once, not again overnight", async () => {
    const token = await farm(500_000);
    const profile = await ensureProfile(token);
    for (const sector of SECTOR_LADDER) await recordStackAcresSectorCleared(profile.id, sector, T0);
    await createStackAcresUnit(profile.id, { stock: "hen", stake: 0, yieldQuantity: 4, startedAt: T0, readyAt: T0, lastFedAt: T0, lastWateredAt: null, permanent: true });
    const before = await gold(token);
    vi.mocked(takeStackAcresUpkeep).mockResolvedValueOnce(0);
    expect((await payStackAcresUpkeep(token, T0)).upkeepCharged).toBe(0);
    expect(await gold(token)).toBe(before);
    expect(ledger.debits.size).toBe(1);
    expect(sweepRefund()).toBe(0);
  });

  it("marks every ordinary purchase as paid for", async () => {
    const token = await farm(500_000);
    const before = await gold(token);
    await buyStackAcresFeed(token, { itemId: "feed_sack", quantity: 2 }, T0);
    await buyStackAcresSeed(token, { crop: "wheat", quantity: 3 }, T0);
    await upgradeStackAcresTool(token, T0);
    const spent = [...ledger.debits.values()].reduce((sum, amount) => sum + amount, 0);
    expect(ledger.debits.size).toBe(3);
    expect(await gold(token)).toBe(before - spent);
    expect(sweepRefund()).toBe(0);
  });

  it("refunds a purchase whose write failed once, not again overnight", async () => {
    const token = await farm(500_000);
    const { id } = await ensureProfile(token);
    const [before, feed] = [await gold(token), await readStackAcresFeed(id)];
    vi.mocked(adjustStackAcresFeed).mockRejectedValueOnce(LOST);
    await expect(buyStackAcresFeed(token, { itemId: "feed_sack" }, T0)).rejects.toThrow(LOST);
    expect(await readStackAcresFeed(id)).toBe(feed);
    expect(await gold(token)).toBe(before);
    expect(ledger.debits.size).toBe(1);
    expect(sweepRefund()).toBe(0);
  });

  it("keeps the tool and its price when the write landed but its answer was lost", async () => {
    const token = await farm(500_000);
    const { id } = await ensureProfile(token);
    const before = await gold(token);
    const real = vi.mocked(upgradeStackAcresToolTier).getMockImplementation()!;
    vi.mocked(upgradeStackAcresToolTier).mockImplementationOnce(async (...args) => {
      await real(...args);
      throw LOST;
    });
    const { upgraded } = await upgradeStackAcresTool(token, T0);
    expect(await readStackAcresToolTier(id)).toBe(upgraded.to);
    const price = [...ledger.debits].find(([spent]) => spent.startsWith(TOOL))![1];
    expect(await gold(token)).toBe(before - price);
    expect(sweepRefund()).toBe(0);
  });

  it("leaves a purchase cut off part way for the sweep to refund", async () => {
    const token = await farm(500_000);
    const before = await gold(token);
    // The server stops mid-write: the request never gets as far as a refund or a confirm.
    vi.mocked(adjustStackAcresFeed).mockReturnValueOnce(new Promise(() => undefined));
    void buyStackAcresFeed(token, { itemId: "feed_sack" }, T0);
    await vi.waitFor(() => expect(ledger.debits.size).toBe(1));
    expect(sweepRefund()).toBe(before - (await gold(token)));
    expect(sweepRefund()).toBeGreaterThan(0);
  });
});
