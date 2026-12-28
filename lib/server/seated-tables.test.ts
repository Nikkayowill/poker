import { randomUUID } from "crypto";
import { beforeEach, describe, expect, it } from "vitest";
import { createCribbageState } from "@/lib/cribbage/engine";
import { createGame } from "@/lib/game/engine";
import * as cribbage from "./cribbage-table-store";
import { createStoredGame } from "./game-store";
import * as headsUp from "./heads-up-store";
import { ensureProfile } from "./profile-store";
import { TableNotJoinable } from "./seated-tables";
import * as sitAndGo from "./sit-and-go-store";

/**
 * Every function of the three seated-table stores. The in-memory and Postgres branches must agree, so run this both
 * ways after changing either: as it is, and against a local database with `npm run test:db`.
 */

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
if (url && !/^http:\/\/(127\.0\.0\.1|localhost)[:/]/.test(url)) {
  throw new Error("These tests write to the database, so they only run against one on this machine.");
}

const FAR_FUTURE = "2999-01-01T00:00:00.000Z";
const LONG_AGO = "2000-01-01T00:00:00.000Z";

async function player() {
  const token = randomUUID();
  return { token, id: (await ensureProfile(token)).id };
}
type Player = Awaited<ReturnType<typeof player>>;

const players = (count: number) => Promise.all(Array.from({ length: count }, player));

async function game(host: Player) {
  const state = createGame(host.token, "Host");
  await createStoredGame(state);
  return state.id;
}

const ids = (tables: { id: string }[]) => tables.map((table) => table.id);

/** What all three stores share: who may sit, who may leave, and who may cancel. */
const STORES = [
  {
    name: "heads-up",
    capacity: 2,
    create: (host: Player) => headsUp.createHeadsUpTableRow(host.id, "1k", 1_000, null),
    claim: (id: string, who: Player) => headsUp.claimHeadsUpSeat(id, who.id, who.token, `stake:${who.id}`),
    get: headsUp.getHeadsUpTableById,
    seats: headsUp.getHeadsUpSeats,
    leave: headsUp.leaveHeadsUpTable,
    cancelEmpty: headsUp.cancelEmptyHeadsUpTable,
    activeFor: async (id: string) => [await headsUp.getActiveHeadsUpTableFor(id)].flatMap((table) => table ?? []),
    open: headsUp.getOpenHeadsUpTables,
  },
  {
    name: "sit and go",
    capacity: 6,
    create: (host: Player) => sitAndGo.createSitAndGoTableRow(host.id, "1k", 1_000),
    claim: (id: string, who: Player) => sitAndGo.claimSitAndGoSeat(id, who.id, who.token, `stake:${who.id}`),
    get: sitAndGo.getSitAndGoTableById,
    seats: sitAndGo.getSitAndGoSeats,
    leave: sitAndGo.leaveSitAndGoTable,
    cancelEmpty: sitAndGo.cancelEmptySitAndGoTable,
    activeFor: sitAndGo.getActiveSitAndGoTablesFor,
    open: sitAndGo.getOpenSitAndGoTables,
  },
  {
    name: "cribbage",
    capacity: 4,
    create: (host: Player) => cribbage.createCribbageTableRow(host.id, 1_000),
    claim: (id: string, who: Player) => cribbage.claimCribbageSeat(id, who.id),
    get: cribbage.getCribbageTableById,
    seats: cribbage.getCribbageSeats,
    leave: cribbage.leaveCribbageTable,
    cancelEmpty: cribbage.cancelEmptyCribbageTable,
    activeFor: async (id: string) => [await cribbage.getActiveCribbageTableFor(id)].flatMap((table) => table ?? []),
    open: cribbage.getOpenCribbageTables,
  },
];

beforeEach(() => {
  headsUp.__resetHeadsUpTablesForTest();
  sitAndGo.__resetSitAndGoTablesForTest();
  cribbage.__resetCribbageTablesForTest();
});

describe.each(STORES)("$name tables", (store) => {
  it("opens a waiting table that is listed until it is gone", async () => {
    const [host] = await players(1);
    const table = await store.create(host);
    expect(table).toMatchObject({ hostId: host.id, status: "waiting", version: 1, winnerId: null, startedAt: null });
    expect(await store.get(table.id)).toEqual(table);
    expect(ids(await store.open())).toContain(table.id);
    expect(await store.get(randomUUID())).toBeNull();
  });

  it("fills the lowest open seat, and refuses a duplicate, a full table and an unknown one", async () => {
    const everyone = await players(store.capacity + 1);
    const seated = everyone.slice(0, store.capacity);
    const table = await store.create(everyone[0]);
    for (const [index, who] of seated.entries()) {
      expect(await store.claim(table.id, who)).toEqual({ seat: index, seatedCount: index + 1, hostId: everyone[0].id });
    }
    await expect(store.claim(table.id, everyone[store.capacity])).rejects.toThrow(TableNotJoinable);
    await expect(store.claim(randomUUID(), everyone[0])).rejects.toThrow(TableNotJoinable);

    await store.leave(table.id, everyone[1].id);
    await expect(store.claim(table.id, everyone[0])).rejects.toThrow("already");
    expect((await store.claim(table.id, everyone[store.capacity])).seat).toBe(1);
    const seats = await store.seats(table.id);
    expect(seats.map((seat) => seat.seat)).toEqual(seated.map((_, index) => index));
    expect(seats[1].playerId).toBe(everyone[store.capacity].id);
  });

  it("hands the table on when the host leaves, and cancels it when the last player does", async () => {
    const [host, guest, stranger] = await players(3);
    const table = await store.create(host);
    await store.claim(table.id, host);
    await store.claim(table.id, guest);

    expect(await store.leave(table.id, stranger.id)).toBeNull();
    expect(await store.leave(table.id, host.id)).toMatchObject({ seat: 0, playerId: host.id });
    expect(await store.leave(table.id, host.id)).toBeNull();
    expect((await store.get(table.id))?.hostId).toBe(guest.id);
    expect(ids(await store.activeFor(guest.id))).toEqual([table.id]);
    expect(await store.activeFor(host.id)).toEqual([]);

    await store.leave(table.id, guest.id);
    expect((await store.get(table.id))?.status).toBe("cancelled");
    expect(await store.activeFor(guest.id)).toEqual([]);
    expect(ids(await store.open())).not.toContain(table.id);
    await expect(store.claim(table.id, guest)).rejects.toThrow(TableNotJoinable);
  });

  it("lets only the host cancel, and only an empty table", async () => {
    const [host, guest] = await players(2);
    const table = await store.create(host);
    expect(await store.cancelEmpty(table.id, guest.id)).toBe(false);
    await store.claim(table.id, guest);
    expect(await store.cancelEmpty(table.id, host.id)).toBe(false);

    const empty = await store.create(host);
    expect(await store.cancelEmpty(empty.id, host.id)).toBe(true);
    expect(ids(await store.open())).not.toContain(empty.id);
  });
});

describe("heads-up matches", () => {
  async function dealt() {
    const [a, b] = await players(2);
    const table = await headsUp.createHeadsUpTableRow(a.id, "1k", 1_000, null);
    await headsUp.claimHeadsUpSeat(table.id, a.id, a.token, `stake:${a.id}`);
    await headsUp.claimHeadsUpSeat(table.id, b.id, b.token, `stake:${b.id}`);
    const seats = await headsUp.getHeadsUpSeats(table.id);
    const gameId = await game(a);
    return { a, b, table, seats, gameId };
  }

  it("keeps an invited table for its two players", async () => {
    const [host, invitee, stranger] = await players(3);
    const table = await headsUp.createHeadsUpTableRow(host.id, "1k", 1_000, invitee.id);
    expect(ids(await headsUp.getHeadsUpTablesInvitingPlayer(invitee.id))).toEqual([table.id]);
    expect(await headsUp.getHeadsUpTablesInvitingPlayer(stranger.id)).toEqual([]);
    expect((await headsUp.findOpenHeadsUpTable("1k", stranger.id))?.id).not.toBe(table.id);
    await expect(headsUp.claimHeadsUpSeat(table.id, stranger.id, stranger.token, "x")).rejects.toThrow("reserved");
    expect((await headsUp.claimHeadsUpSeat(table.id, invitee.id, invitee.token, "y")).seat).toBe(0);
    expect((await headsUp.getHeadsUpSeats(table.id))[0]).toMatchObject({ token: invitee.token, stakeCorrelationId: "y" });
    await headsUp.claimHeadsUpSeat(table.id, host.id, host.token, "z");
  });

  it("finds an open table of the same stakes, never the caller's own", async () => {
    const [host, caller] = await players(2);
    const table = await headsUp.createHeadsUpTableRow(host.id, "500k", 500_000, null);
    expect((await headsUp.findOpenHeadsUpTable("500k", caller.id))?.id).toBe(table.id);
    expect((await headsUp.findOpenHeadsUpTable("500k", host.id))?.id).not.toBe(table.id);
    await headsUp.cancelEmptyHeadsUpTable(table.id, host.id);
  });

  it("deals once, to exactly the players it was built for", async () => {
    const { table, seats, gameId } = await dealt();
    const swapped = [seats[1], seats[0]];
    expect(await headsUp.dealHeadsUpTable({ tableId: table.id, seats: swapped, gameId })).toBeNull();
    const active = await headsUp.dealHeadsUpTable({ tableId: table.id, seats, gameId });
    expect(active).toMatchObject({ status: "active", gameId, version: 2 });
    expect(await headsUp.dealHeadsUpTable({ tableId: table.id, seats, gameId })).toBeNull();
    expect((await headsUp.getHeadsUpTableByGameId(gameId))?.id).toBe(table.id);
    expect(await headsUp.leaveHeadsUpTable(table.id, seats[0].playerId)).toBeNull();
    expect(ids(await headsUp.getStaleActiveHeadsUpTables(FAR_FUTURE, 1_000))).toContain(table.id);
    expect(ids(await headsUp.getStaleActiveHeadsUpTables(LONG_AGO, 1_000))).toEqual([]);
  });

  it("settles or cancels an active match once", async () => {
    const first = await dealt();
    const active = (await headsUp.dealHeadsUpTable({ tableId: first.table.id, seats: first.seats, gameId: first.gameId }))!;
    expect(await headsUp.settleHeadsUpTable({ ...active, version: 1 }, first.b.id)).toBeNull();
    expect(await headsUp.settleHeadsUpTable(active, first.b.id)).toMatchObject({ status: "completed", winnerId: first.b.id });
    expect(await headsUp.settleHeadsUpTable(active, first.b.id)).toBeNull();
    expect(await headsUp.cancelStaleHeadsUpTable(active)).toBeNull();

    const second = await dealt();
    const stale = (await headsUp.dealHeadsUpTable({ tableId: second.table.id, seats: second.seats, gameId: second.gameId }))!;
    expect(await headsUp.cancelStaleHeadsUpTable(stale)).toMatchObject({ status: "cancelled", version: 3 });
    expect(await headsUp.cancelStaleHeadsUpTable(stale)).toBeNull();
  });
});

describe("sit and go tournaments", () => {
  async function full() {
    const everyone = await players(6);
    const table = await sitAndGo.createSitAndGoTableRow(everyone[0].id, "1k", 1_000);
    for (const who of everyone) await sitAndGo.claimSitAndGoSeat(table.id, who.id, who.token, `stake:${who.id}`);
    return { everyone, table };
  }

  it("deals a full table once, then links its game once", async () => {
    const { everyone, table } = await full();
    expect(await sitAndGo.dealSitAndGoTable(table.id, 5)).toBeNull();
    const active = await sitAndGo.dealSitAndGoTable(table.id, 6);
    expect(active).toMatchObject({ status: "active", prizePool: 6_000, gameId: null, version: 2 });
    expect(await sitAndGo.dealSitAndGoTable(table.id, 6)).toBeNull();
    expect(ids(await sitAndGo.getUndealtActiveSitAndGoTables(FAR_FUTURE, 1_000))).toContain(table.id);

    const gameId = await game(everyone[0]);
    const linked = await sitAndGo.setSitAndGoGameId(table.id, gameId);
    expect(linked).toMatchObject({ gameId, version: 3 });
    expect(await sitAndGo.setSitAndGoGameId(table.id, gameId)).toBeNull();
    expect(ids(await sitAndGo.getUndealtActiveSitAndGoTables(FAR_FUTURE, 1_000))).not.toContain(table.id);
    expect(ids(await sitAndGo.getStaleActiveSitAndGoTables(FAR_FUTURE, 1_000))).toContain(table.id);
    expect((await sitAndGo.getSitAndGoTableByGameId(gameId))?.id).toBe(table.id);
    expect((await sitAndGo.getSitAndGoTablesByGameIds([gameId, randomUUID()])).get(gameId)?.id).toBe(table.id);
    expect((await sitAndGo.getSeatCountsForSitAndGoTables([table.id])).get(table.id)).toBe(6);

    expect(await sitAndGo.settleSitAndGoTable({ ...linked!, version: 2 }, everyone[3].id)).toBeNull();
    expect(await sitAndGo.settleSitAndGoTable(linked!, everyone[3].id)).toMatchObject({
      status: "completed",
      winnerId: everyone[3].id,
      version: 4,
    });
    expect(await sitAndGo.settleSitAndGoTable(linked!, everyone[3].id)).toBeNull();
  });

  it("cancels an active table once, at the version it was read", async () => {
    const { table } = await full();
    await sitAndGo.dealSitAndGoTable(table.id, 6);
    expect(await sitAndGo.cancelStaleSitAndGoTable(table.id, 1)).toBeNull();
    expect(await sitAndGo.cancelStaleSitAndGoTable(table.id, 2)).toMatchObject({ status: "cancelled", version: 3 });
    expect(await sitAndGo.cancelStaleSitAndGoTable(table.id, 2)).toBeNull();
  });
});

describe("cribbage games", () => {
  it("deals once, advances only from the version it read, and settles", async () => {
    const [host, guest, third] = await players(3);
    const id = randomUUID();
    const table = await cribbage.createCribbageTableRow(host.id, 1_000, id);
    expect(table.id).toBe(id);
    await cribbage.claimCribbageSeat(id, host.id);
    await cribbage.claimCribbageSeat(id, guest.id);
    await cribbage.claimCribbageSeat(id, third.id);
    expect((await cribbage.getSeatCountsForTables([id])).get(id)).toBe(3);

    const state = createCribbageState(0, Date.now(), 3);
    const deal = { tableId: id, actorId: host.id, requireHost: true, expectedSeats: 3, state };
    expect(await cribbage.dealCribbageTable({ ...deal, actorId: guest.id })).toBeNull();
    expect(await cribbage.dealCribbageTable({ ...deal, expectedSeats: 2 })).toBeNull();
    const active = (await cribbage.dealCribbageTable(deal))!;
    expect(active).toMatchObject({ status: "active", version: 2, state });
    expect(await cribbage.dealCribbageTable(deal)).toBeNull();

    const next = (await cribbage.advanceCribbageTable(active, state, null))!;
    expect(next).toMatchObject({ status: "active", version: 3 });
    expect(await cribbage.advanceCribbageTable(active, state, null)).toBeNull();
    expect(await cribbage.getRecentlyCompletedCribbageTableFor(guest.id)).toBeNull();
    expect(await cribbage.advanceCribbageTable(next, state, { winnerId: guest.id })).toMatchObject({
      status: "completed",
      winnerId: guest.id,
    });
    expect((await cribbage.getRecentlyCompletedCribbageTableFor(guest.id))?.id).toBe(id);
    expect(await cribbage.getActiveCribbageTableFor(guest.id)).toBeNull();
  });
});
