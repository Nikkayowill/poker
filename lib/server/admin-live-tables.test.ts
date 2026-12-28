import { randomUUID } from "crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cancelWaitingPvpTable, listWaitingPvpTables } from "./admin-live-tables";
import { TIER_CONFIG } from "@/lib/game/tiers";
import { joinCribbageTable, leaveCribbageTable, openCribbageTable } from "./cribbage-service";
import { leaveHeadsUpTable, openHeadsUpQuickPlay } from "./heads-up-service";
import { joinSitAndGoTable, leaveSitAndGoTable, openSitAndGoTable } from "./sit-and-go-service";
import { claimHeadsUpSeat, createHeadsUpTableRow, __resetHeadsUpTablesForTest } from "./heads-up-store";
import { claimCribbageSeat, createCribbageTableRow, __resetCribbageTablesForTest } from "./cribbage-table-store";
import { claimSitAndGoSeat, createSitAndGoTableRow, __resetSitAndGoTablesForTest } from "./sit-and-go-store";
import * as profileStore from "./profile-store";
import {
  adjustGold,
  creditGoldByProfileLedgered,
  ensureProfile,
  spendGoldByProfile,
  spendGoldByProfileLedgered,
} from "./profile-store";

const STAKE = TIER_CONFIG["1k"].minBuyIn;

async function funded(gold = 10_000) {
  const token = randomUUID();
  const profile = await ensureProfile(token);
  const delta = gold - profile.goldBalance;
  if (delta !== 0) await adjustGold(profile.id, delta);
  return { token, id: profile.id };
}

async function balance(token: string): Promise<number> {
  return (await ensureProfile(token)).goldBalance;
}

/** What the nightly reconcile sweep does to a player whose stakes were never confirmed. */
async function sweep(profileId: string): Promise<void> {
  const ledger = globalThis.__riverGoldLedger ?? new Map();
  for (const [key, row] of [...ledger.entries()]) {
    if (row.profileId !== profileId || row.kind !== "debit") continue;
    const stakeId = key.replace(/:debit$/, "");
    if (ledger.has(`${stakeId}:credit`)) continue;
    await creditGoldByProfileLedgered(profileId, -row.amount, stakeId, "reconciliation_refund:test");
  }
}

beforeEach(() => {
  __resetHeadsUpTablesForTest();
  __resetCribbageTablesForTest();
  __resetSitAndGoTablesForTest();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("cancelWaitingPvpTable", () => {
  it("refunds and removes a normal waiting table with a seated host", async () => {
    const host = await funded();
    await spendGoldByProfile(host.id, STAKE);
    const table = await createHeadsUpTableRow(host.id, "1k", STAKE, null);
    await claimHeadsUpSeat(table.id, host.id, host.token, `test_stake:${host.id}`);

    const result = await cancelWaitingPvpTable("heads-up", table.id);
    expect(result).toEqual({ cancelledSeats: 1, refunded: STAKE, refundFailures: 0 });

    const listed = await listWaitingPvpTables();
    expect(listed.find((row) => row.id === table.id)).toBeUndefined();
    expect((await ensureProfile(host.token)).goldBalance).toBe(10_000);
  });

  it("lists and cancels a seated cribbage table normally", async () => {
    const host = await funded();
    await spendGoldByProfile(host.id, STAKE);
    const table = await createCribbageTableRow(host.id, STAKE);
    await claimCribbageSeat(table.id, host.id);

    expect((await listWaitingPvpTables()).find((row) => row.id === table.id)).toMatchObject({
      seatedCount: 1,
      capacity: 4,
      stake: STAKE,
    });

    const result = await cancelWaitingPvpTable("cribbage", table.id);
    expect(result).toEqual({ cancelledSeats: 1, refunded: STAKE, refundFailures: 0 });
    expect((await ensureProfile(host.token)).goldBalance).toBe(10_000);
  });

  it("lists and cancels a seated Sit & Go table normally", async () => {
    const host = await funded();
    await spendGoldByProfile(host.id, STAKE);
    const table = await createSitAndGoTableRow(host.id, "1k", STAKE);
    await claimSitAndGoSeat(table.id, host.id, host.token, `test_stake:${host.id}`);

    expect((await listWaitingPvpTables()).find((row) => row.id === table.id)).toMatchObject({
      seatedCount: 1,
      capacity: 6,
      stake: STAKE,
    });

    const result = await cancelWaitingPvpTable("sit-and-go", table.id);
    expect(result).toEqual({ cancelledSeats: 1, refunded: STAKE, refundFailures: 0 });
    expect((await ensureProfile(host.token)).goldBalance).toBe(10_000);
  });

  it("throws instead of reporting a quiet no-op success when the table already changed", async () => {
    const host = await funded();
    await spendGoldByProfile(host.id, STAKE);
    const table = await createHeadsUpTableRow(host.id, "1k", STAKE, null);
    await claimHeadsUpSeat(table.id, host.id, host.token, `test_stake:${host.id}`);

    await cancelWaitingPvpTable("heads-up", table.id);
    await expect(cancelWaitingPvpTable("heads-up", table.id)).rejects.toThrow();
  });
});

const KINDS = [
  {
    kind: "heads-up" as const,
    open: async (token: string) => (await openHeadsUpQuickPlay(token, "1k")).table.id,
    join: null,
    leave: leaveHeadsUpTable,
    createRow: (hostId: string) => createHeadsUpTableRow(hostId, "1k", STAKE, null),
  },
  {
    kind: "cribbage" as const,
    open: async (token: string) => (await openCribbageTable(token, STAKE)).table.id,
    join: joinCribbageTable,
    leave: leaveCribbageTable,
    createRow: (hostId: string) => createCribbageTableRow(hostId, STAKE),
  },
  {
    kind: "sit-and-go" as const,
    open: async (token: string) => (await openSitAndGoTable(token, "1k")).table.id,
    join: joinSitAndGoTable,
    leave: leaveSitAndGoTable,
    createRow: (hostId: string) => createSitAndGoTableRow(hostId, "1k", STAKE),
  },
];

describe.each(KINDS)("a cancelled $kind table gives each stake back exactly once", ({ kind, open, join, leave, createRow }) => {
  it("when the reconcile sweep runs after the cancel", async () => {
    const host = await funded();
    const tableId = await open(host.token);
    expect(await balance(host.token)).toBe(10_000 - STAKE);

    expect(await cancelWaitingPvpTable(kind, tableId)).toEqual({ cancelledSeats: 1, refunded: STAKE, refundFailures: 0 });
    expect(await balance(host.token)).toBe(10_000);

    await sweep(host.id);
    expect(await balance(host.token)).toBe(10_000);
  });

  it("when the reconcile sweep already refunded the seat", async () => {
    const host = await funded();
    const tableId = await open(host.token);
    await sweep(host.id);
    expect(await balance(host.token)).toBe(10_000);

    expect(await cancelWaitingPvpTable(kind, tableId)).toEqual({ cancelledSeats: 1, refunded: 0, refundFailures: 0 });
    expect(await balance(host.token)).toBe(10_000);
  });

  it("when the player leaves at the same moment", async () => {
    const host = await funded();
    const tableId = await open(host.token);

    await Promise.allSettled([cancelWaitingPvpTable(kind, tableId), leave(host.token, tableId)]);
    await sweep(host.id);
    expect(await balance(host.token)).toBe(10_000);
  });

  // The second heads-up player starts the match, so only the other two can wait with a joiner.
  it.skipIf(!join)("when the player left and came back first", async () => {
    if (!join) return;
    const [host, joiner] = [await funded(), await funded()];
    const tableId = await open(host.token);
    await join(joiner.token, tableId);
    await leave(joiner.token, tableId);
    await join(joiner.token, tableId);
    expect(await balance(joiner.token)).toBe(10_000 - STAKE);

    expect(await cancelWaitingPvpTable(kind, tableId)).toEqual({ cancelledSeats: 2, refunded: STAKE * 2, refundFailures: 0 });
    await Promise.all([sweep(host.id), sweep(joiner.id)]);
    expect(await balance(host.token)).toBe(10_000);
    expect(await balance(joiner.token)).toBe(10_000);
  });

  it("when the first try at the refund fails", async () => {
    const host = await funded();
    const tableId = await open(host.token);
    vi.spyOn(profileStore, "creditGoldByProfileLedgered").mockRejectedValueOnce(new Error("db hiccup"));

    expect(await cancelWaitingPvpTable(kind, tableId)).toEqual({ cancelledSeats: 1, refunded: STAKE, refundFailures: 0 });
    expect(await balance(host.token)).toBe(10_000);
  });

  it("when no seat was ever taken and the host already has the stake back", async () => {
    const host = await funded();
    const stakeId = `test_stake:${randomUUID()}`;
    await spendGoldByProfileLedgered(host.id, STAKE, stakeId, "test_open");
    const table = await createRow(host.id);
    await creditGoldByProfileLedgered(host.id, STAKE, stakeId, "test_open_refund");
    expect((await listWaitingPvpTables()).find((row) => row.id === table.id)?.seatedCount).toBe(0);

    expect(await cancelWaitingPvpTable(kind, table.id)).toEqual({ cancelledSeats: 0, refunded: 0, refundFailures: 0 });
    expect((await listWaitingPvpTables()).find((row) => row.id === table.id)).toBeUndefined();
    expect(await balance(host.token)).toBe(10_000);
  });

  it("when no seat was ever taken and the stake is still out, by leaving it to the sweep", async () => {
    const host = await funded();
    await spendGoldByProfileLedgered(host.id, STAKE, `test_stake:${randomUUID()}`, "test_open");
    const table = await createRow(host.id);

    await cancelWaitingPvpTable(kind, table.id);
    await sweep(host.id);
    expect(await balance(host.token)).toBe(10_000);
  });
});
