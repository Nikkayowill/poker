import { randomUUID } from "crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CRIBBAGE_TURN_MS } from "@/lib/cribbage/engine";
import * as profileStore from "./profile-store";
import {
  CribbageRequestError,
  joinCribbageTable,
  leaveCribbageTable,
  listOpenCribbageTables,
  openCribbageTable,
  playCribbageMove,
  readCribbageTableById,
  readMyCribbageTable,
  resignCribbageTable,
  startCribbageTableAsHost,
} from "./cribbage-service";
import { __resetCribbageTablesForTest, claimCribbageSeat, leaveCribbageTable as leaveSeat } from "./cribbage-table-store";
import { __leaderboardStatsForTest, __resetLeaderboardMemory } from "./leaderboard-store";
import { adjustGold, creditGoldByProfileLedgered, ensureProfile } from "./profile-store";

const STAKE = 1000;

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

async function group(n: number) {
  const players = await Promise.all(Array.from({ length: n }, () => funded()));
  return {
    players,
    async total() {
      return (await Promise.all(players.map((p) => balance(p.token)))).reduce((a, b) => a + b, 0);
    },
  };
}

beforeEach(() => {
  __resetCribbageTablesForTest();
  __resetLeaderboardMemory();
});

describe("opening and joining", () => {
  it("debits the host when the table opens, and seats them at seat 0", async () => {
    const { players: [host] } = await group(1);
    const before = await balance(host.token);

    const { table } = await openCribbageTable(host.token, STAKE);
    expect(await balance(host.token)).toBe(before - STAKE);
    expect(table.yourSeat).toBe(0);
    expect(table.status).toBe("waiting");
    expect(table.isHost).toBe(true);
  });

  it("debits a joiner and seats them at the next open seat", async () => {
    const { players: [host, joiner] } = await group(2);
    const { table: opened } = await openCribbageTable(host.token, STAKE);
    const before = await balance(joiner.token);

    const { table: joined } = await joinCribbageTable(joiner.token, opened.id);
    expect(await balance(joiner.token)).toBe(before - STAKE);
    expect(joined.yourSeat).toBe(1);
    expect(joined.status).toBe("waiting");
  });

  it("rejects a player already seated somewhere else", async () => {
    const { players: [host, other] } = await group(2);
    const { table: mine } = await openCribbageTable(host.token, STAKE);
    await openCribbageTable(other.token, STAKE);

    await expect(joinCribbageTable(other.token, mine.id)).rejects.toBeInstanceOf(CribbageRequestError);
  });

  it("rejects joining a table that cannot afford it, without seating them", async () => {
    const { players: [host] } = await group(1);
    const { table } = await openCribbageTable(host.token, STAKE);
    const poor = await funded(500);

    await expect(joinCribbageTable(poor.token, table.id)).rejects.toThrow(/need/i);
    const { table: reread } = await readCribbageTableById(host.token, table.id);
    expect(reread.players).toHaveLength(1);
  });

  it("auto-starts the instant the 4th seat fills, with no host action needed", async () => {
    const { players } = await group(4);
    const { table: opened } = await openCribbageTable(players[0].token, STAKE);
    await joinCribbageTable(players[1].token, opened.id);
    await joinCribbageTable(players[2].token, opened.id);
    const { table: full } = await joinCribbageTable(players[3].token, opened.id);

    expect(full.status).toBe("active");
    expect(full.players).toHaveLength(4);
    expect(full.state).not.toBeNull();
  });

  it("a vacated middle seat can be refilled, and the table still fills to a real 4", async () => {
    const { players } = await group(4);
    const { table: opened } = await openCribbageTable(players[0].token, STAKE);
    await joinCribbageTable(players[1].token, opened.id);
    await joinCribbageTable(players[2].token, opened.id);
    await leaveCribbageTable(players[1].token, opened.id);

    const { table: rejoined } = await joinCribbageTable(players[1].token, opened.id);
    expect(rejoined.yourSeat).toBe(1);

    const { table: full } = await joinCribbageTable(players[3].token, opened.id);
    expect(full.status).toBe("active");
    expect(full.players.map((p) => p.seat).sort()).toEqual([0, 1, 2, 3]);
    expect(new Set(full.players.map((p) => p.profileId)).size).toBe(4);
  });
});

describe("the host-start-at-3 escape hatch", () => {
  it("closes the gap when a player left while another was joining, so nobody pays for a seat not in the hand", async () => {
    const { players } = await group(4);
    const { table: opened } = await openCribbageTable(players[0].token, STAKE);
    await joinCribbageTable(players[1].token, opened.id);
    await joinCribbageTable(players[2].token, opened.id);
    const [third, fourth] = await Promise.all(players.slice(2).map(({ token }) => ensureProfile(token)));
    await claimCribbageSeat(opened.id, fourth.id);
    await leaveSeat(opened.id, third.id);

    const { table } = await startCribbageTableAsHost(players[0].token, opened.id);
    expect(table.players.map((player) => player.seat)).toEqual([0, 1, 2]);
    expect(table.players.map((player) => player.profileId)).toContain(fourth.id);
  });

  it("lets the host start early once 3 are seated, and refuses anyone else", async () => {
    const { players } = await group(3);
    const { table: opened } = await openCribbageTable(players[0].token, STAKE);
    await joinCribbageTable(players[1].token, opened.id);
    const { table: threeSeated } = await joinCribbageTable(players[2].token, opened.id);
    expect(threeSeated.canStart).toBe(false);

    const asNonHost = await readCribbageTableById(players[1].token, opened.id);
    expect(asNonHost.table.canStart).toBe(false);
    await expect(startCribbageTableAsHost(players[1].token, opened.id)).rejects.toBeInstanceOf(CribbageRequestError);

    const asHost = await readCribbageTableById(players[0].token, opened.id);
    expect(asHost.table.canStart).toBe(true);
    const { table: started } = await startCribbageTableAsHost(players[0].token, opened.id);
    expect(started.status).toBe("active");
    expect(started.players).toHaveLength(3);
  });

  it("refuses to start with fewer than 3 seated", async () => {
    const { players } = await group(2);
    const { table } = await openCribbageTable(players[0].token, STAKE);
    await joinCribbageTable(players[1].token, table.id);
    await expect(startCribbageTableAsHost(players[0].token, table.id)).rejects.toBeInstanceOf(CribbageRequestError);
  });
});

describe("money safety at the deal", () => {
  // A stake left unconfirmed is refunded by the reconcile cron, even while it sits in a live pot.
  it("confirms every seat's stake again when the table deals", async () => {
    const { players } = await group(3);
    const [host, ...joiners] = players;
    const { table } = await openCribbageTable(host.token, STAKE);
    for (const joiner of joiners) await joinCribbageTable(joiner.token, table.id);

    const confirm = vi.spyOn(profileStore, "confirmGoldDebitLedgered");
    await startCribbageTableAsHost(host.token, table.id);

    const confirmed = confirm.mock.calls.map(([id]) => id);
    expect(new Set(confirmed).size).toBe(3);
    for (const id of confirmed) expect(id.startsWith(`cribbage_stake:${table.id}:`)).toBe(true);
    confirm.mockRestore();
  });

  it("pays a settled table under one ledger id per seat", async () => {
    const { players } = await group(3);
    const [host, ...joiners] = players;
    const { table } = await openCribbageTable(host.token, STAKE);
    for (const joiner of joiners) await joinCribbageTable(joiner.token, table.id);
    await startCribbageTableAsHost(host.token, table.id);

    await resignCribbageTable(host.token, table.id);
    await resignCribbageTable(joiners[0].token, table.id);

    const credits = [...(globalThis.__riverGoldLedger?.keys() ?? [])]
      .filter((key) => key.startsWith(`cribbage_payout:${table.id}:`));
    expect(credits.sort()).toEqual([2].map((seat) => `cribbage_payout:${table.id}:${seat}:credit`));
  });
});

describe("leaving before the deal", () => {
  it("refunds exactly once, and rejects a second leave", async () => {
    const { players: [host, joiner] } = await group(2);
    const { table } = await openCribbageTable(host.token, STAKE);
    const before = await balance(joiner.token);
    await joinCribbageTable(joiner.token, table.id);

    const left = await leaveCribbageTable(joiner.token, table.id);
    expect(left.table).toBeNull();
    expect(await balance(joiner.token)).toBe(before);

    await expect(leaveCribbageTable(joiner.token, table.id)).rejects.toBeInstanceOf(CribbageRequestError);
    expect(await balance(joiner.token)).toBe(before);
  });

  it("credits the refund under the stake's own correlation id, so the reconcile cron can't refund it again", async () => {
    const { players: [host] } = await group(1);
    const before = await balance(host.token);
    const { table } = await openCribbageTable(host.token, STAKE);
    await leaveCribbageTable(host.token, table.id);
    expect(await balance(host.token)).toBe(before);

    const keys = [...(globalThis.__riverGoldLedger ?? new Map()).entries()]
      .filter(([, row]) => row.profileId === host.id)
      .map(([key]) => key);
    const stakeId = keys.find((key) => key.endsWith(":debit"))!.replace(/:debit$/, "");
    expect(keys.sort()).toEqual([`${stakeId}:credit`, `${stakeId}:debit`]);

    const cron = await creditGoldByProfileLedgered(host.id, STAKE, stakeId, "reconciliation_refund:test");
    expect(cron).toMatchObject({ success: true, alreadyApplied: true });
    expect(await balance(host.token)).toBe(before);
  });

  it("hands the host role to the next-seated player rather than cancelling a table others already staked into", async () => {
    const { players: [host, second, third] } = await group(3);
    const { table } = await openCribbageTable(host.token, STAKE);
    await joinCribbageTable(second.token, table.id);
    await joinCribbageTable(third.token, table.id);

    await leaveCribbageTable(host.token, table.id);
    const { table: after } = await readCribbageTableById(second.token, table.id);
    expect(after.hostId).toBe((await ensureProfile(second.token)).id);
    expect(after.players).toHaveLength(2);
  });

  it("cancels an empty table when its last seat leaves", async () => {
    const { players: [host] } = await group(1);
    const { table } = await openCribbageTable(host.token, STAKE);
    await leaveCribbageTable(host.token, table.id);
    const { table: mine } = await readMyCribbageTable(host.token);
    expect(mine).toBeNull();
  });
});

async function discardAll(tokens: string[], tableId: string) {
  for (const token of tokens) {
    const { table } = await readCribbageTableById(token, tableId);
    const card = table.state?.yourHand[0];
    if (!card) continue;
    await playCribbageMove(token, { tableId, version: table.version, move: { type: "discard", card } });
  }
}

async function playOutPegging(tokens: string[], tableId: string) {
  let guard = 0;
  for (;;) {
    guard += 1;
    if (guard > 500) throw new Error("Pegging did not conclude.");
    const { table } = await readCribbageTableById(tokens[0], tableId);
    if (table.status !== "active" || table.state?.phase !== "pegging") return;
    const turnSeat = table.state.pegging?.turn;
    const mover = tokens[turnSeat as number];
    const { table: view } = await readCribbageTableById(mover, tableId);
    const hand = [...(view.state?.yourHand ?? [])].sort((a, b) => a.rank - b.rank);
    const count = view.state?.pegging?.count ?? 0;
    const playable = hand.find((card) => Math.min(card.rank, 10) + count <= 31);
    const move = playable ? { type: "peg", card: playable } : { type: "go" };
    await playCribbageMove(mover, { tableId, version: view.version, move });
  }
}

async function playFullTable(tokens: string[], tableId: string) {
  let hands = 0;
  for (;;) {
    hands += 1;
    if (hands > 300) throw new Error("Match did not conclude.");
    const { table } = await readCribbageTableById(tokens[0], tableId);
    if (table.status !== "active") return;
    await discardAll(tokens, tableId);
    await playOutPegging(tokens, tableId);
  }
}

async function startedTable(tokens: string[]) {
  const { table: opened } = await openCribbageTable(tokens[0], STAKE);
  await joinCribbageTable(tokens[1], opened.id);
  await joinCribbageTable(tokens[2], opened.id);
  const { table } = await startCribbageTableAsHost(tokens[0], opened.id);
  return table;
}

afterEach(() => {
  vi.useRealTimers();
});

describe("playing a table to completion", () => {
  it("conserves Gold across a full 3-player game -- the group's total never moves", async () => {
    const { players, total } = await group(3);
    const before = await total();

    const { table: opened } = await openCribbageTable(players[0].token, STAKE);
    await joinCribbageTable(players[1].token, opened.id);
    const { table: started } = await joinCribbageTable(players[2].token, opened.id);
    expect(started.status).toBe("waiting");
    await startCribbageTableAsHost(players[0].token, opened.id);

    const tokens = players.map((p) => p.token);
    await playFullTable(tokens, opened.id);

    const { table: finished } = await readCribbageTableById(players[0].token, opened.id);
    expect(finished.status).toBe("completed");
    expect(finished.winnerId).not.toBeNull();
    expect(await total()).toBe(before);
  });

  it("rejects a move sent against a stale version, without applying it", async () => {
    const { players } = await group(3);
    const { table: opened } = await openCribbageTable(players[0].token, STAKE);
    await joinCribbageTable(players[1].token, opened.id);
    await joinCribbageTable(players[2].token, opened.id);
    const { table: started } = await startCribbageTableAsHost(players[0].token, opened.id);

    await expect(
      playCribbageMove(players[0].token, {
        tableId: opened.id,
        version: started.version - 1,
        move: { type: "discard", card: { rank: 1, suit: "S" } },
      }),
    ).rejects.toBeInstanceOf(CribbageRequestError);
  });
});

describe("resigning", () => {
  it("takes only the resigner's stake, plays on, and pays the whole pot to the last one in, exactly once", async () => {
    const { players, total } = await group(3);
    const before = await total();
    const balances = await Promise.all(players.map((p) => balance(p.token)));
    const table = await startedTable(players.map((p) => p.token));

    const { table: resigned } = await resignCribbageTable(players[0].token, table.id);
    expect(resigned.status).toBe("completed");
    expect(resigned.winnerId).toBeNull();
    expect(resigned.forfeitedIds).toEqual([players[0].id]);
    expect(resigned.yourPayout).toBe(0);
    const { table: others } = await readMyCribbageTable(players[1].token);
    expect(others?.status).toBe("active");
    expect(others?.forfeitedIds).toEqual([players[0].id]);
    expect(others?.yourPayout).toBeNull();
    expect(await total()).toBe(before - STAKE * 3);

    await resignCribbageTable(players[0].token, table.id);
    expect((await readMyCribbageTable(players[1].token)).table?.version).toBe(others?.version);

    await resignCribbageTable(players[1].token, table.id);
    await resignCribbageTable(players[2].token, table.id);
    expect(await balance(players[0].token)).toBe(balances[0] - STAKE);
    expect(await balance(players[1].token)).toBe(balances[1] - STAKE);
    expect(await balance(players[2].token)).toBe(balances[2] + STAKE * 2);
    expect(await total()).toBe(before);
  });

  it("refuses a move from a player who has left", async () => {
    const { players } = await group(3);
    const table = await startedTable(players.map((p) => p.token));
    const { table: left } = await resignCribbageTable(players[0].token, table.id);
    await expect(
      playCribbageMove(players[0].token, { tableId: table.id, version: left.version, move: { type: "go" } }),
    ).rejects.toMatchObject({ status: 409 });
  });

  it("lets a player who left join another table while the first plays on", async () => {
    const { players } = await group(3);
    const table = await startedTable(players.map((p) => p.token));
    await expect(openCribbageTable(players[0].token, STAKE)).rejects.toMatchObject({ status: 409 });

    await resignCribbageTable(players[0].token, table.id);
    const { table: next } = await openCribbageTable(players[0].token, STAKE);
    expect((await readMyCribbageTable(players[0].token)).table?.id).toBe(next.id);
    expect((await readMyCribbageTable(players[1].token)).table?.id).toBe(table.id);
  });

  it("gives two colluders no way to end the table on a stranger", async () => {
    const { players } = await group(3);
    const [friendA, friendB, stranger] = players;
    const strangerBefore = await balance(stranger.token);
    const table = await startedTable(players.map((p) => p.token));

    await resignCribbageTable(friendA.token, table.id);
    expect((await readMyCribbageTable(stranger.token)).table?.status).toBe("active");
    await resignCribbageTable(friendB.token, table.id);
    expect(await balance(stranger.token)).toBe(strangerBefore + STAKE * 2);
  });

  it("surfaces the result to a seated player whose own poll never triggered the settlement", async () => {
    const { players } = await group(3);
    const table = await startedTable(players.map((p) => p.token));

    await resignCribbageTable(players[0].token, table.id);
    await resignCribbageTable(players[2].token, table.id);

    const { table: seenByOther } = await readMyCribbageTable(players[1].token);
    expect(seenByOther?.status).toBe("completed");
    expect(seenByOther?.winnerId).toBe(players[1].id);
    expect(seenByOther?.forfeitedIds).toEqual([players[0].id, players[2].id]);
    expect(seenByOther?.yourPayout).toBe(STAKE * 3);
  });
});

describe("the turn clock", () => {
  it("forfeits a seat that never discards, settled by another player's poll", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-09-25T12:00:00Z"));
    const { players, total } = await group(3);
    const before = await total();
    const balances = await Promise.all(players.map((p) => balance(p.token)));
    const tokens = players.map((p) => p.token);
    const table = await startedTable(tokens);

    for (const token of tokens.slice(1)) {
      const { table: view } = await readCribbageTableById(token, table.id);
      const card = view.state?.yourHand[0];
      if (!card) throw new Error("No hand dealt.");
      await playCribbageMove(token, { tableId: table.id, version: view.version, move: { type: "discard", card } });
    }

    vi.setSystemTime(Date.now() + CRIBBAGE_TURN_MS - 1_000);
    expect((await readMyCribbageTable(tokens[1])).table?.status).toBe("active");

    vi.setSystemTime(Date.now() + 2_000);
    const { table: seen } = await readMyCribbageTable(tokens[1]);
    expect(seen?.status).toBe("active");
    expect(seen?.forfeitedIds).toEqual([players[0].id]);
    const { table: late } = await readMyCribbageTable(tokens[0]);
    expect(late?.status).toBe("completed");
    expect(late?.state?.winReason).toBe("Timeout");
    expect(late?.yourPayout).toBe(0);
    expect(await total()).toBe(before - STAKE * 3);

    await resignCribbageTable(tokens[2], table.id);
    expect(await balance(tokens[0])).toBe(balances[0] - STAKE);
    expect(await balance(tokens[1])).toBe(balances[1] + STAKE * 2);
    expect(await total()).toBe(before);
  });

  it("settles the forfeit when the staller finally sends a move", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-09-25T12:00:00Z"));
    const { players, total } = await group(3);
    const before = await total();
    const table = await startedTable(players.map((p) => p.token));
    const { table: view } = await readCribbageTableById(players[0].token, table.id);
    const card = view.state?.yourHand[0];
    if (!card) throw new Error("No hand dealt.");

    vi.setSystemTime(Date.now() + CRIBBAGE_TURN_MS + 1);
    const { table: late } = await playCribbageMove(players[0].token, {
      tableId: table.id,
      version: view.version,
      move: { type: "discard", card },
    });
    expect(late.status).toBe("completed");
    // Nobody had discarded, so the whole table forfeited and everyone is refunded.
    expect(late.forfeitedIds).toHaveLength(3);
    expect(late.yourPayout).toBe(STAKE);
    expect(await total()).toBe(before);
  });
});

describe("per-game leaderboard stats", () => {
  it("credits a win to whoever the table pays and a loss to every other seated player", async () => {
    const { players } = await group(3);
    const tokens = players.map((p) => p.token);

    for (let round = 0; round < 3; round += 1) {
      const table = await startedTable(tokens);
      await playFullTable(tokens, table.id);
    }

    const board = players.map((p) => __leaderboardStatsForTest(p.id, "cribbage")!);
    const total = board.reduce((sum, row) => sum + row.wins + row.losses, 0);
    expect(total).toBe(3 * 3);
    expect(board.reduce((sum, row) => sum + row.wins, 0)).toBe(3);
  });

  it("records a loss for the players who quit and a win for the one who stayed", async () => {
    const { players } = await group(3);
    const tokens = players.map((p) => p.token);
    for (let round = 0; round < 3; round += 1) {
      const table = await startedTable(tokens);
      await resignCribbageTable(tokens[0], table.id);
      await resignCribbageTable(tokens[1], table.id);
    }
    expect(__leaderboardStatsForTest(players[0].id, "cribbage")).toMatchObject({ wins: 0, losses: 3 });
    expect(__leaderboardStatsForTest(players[2].id, "cribbage")).toMatchObject({ wins: 3, losses: 0 });
  });

  it("records nothing when everyone ran out of time and was refunded", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const { players } = await group(3);
    const tokens = players.map((p) => p.token);
    await startedTable(tokens);
    vi.setSystemTime(Date.now() + CRIBBAGE_TURN_MS + 1);
    expect((await readMyCribbageTable(tokens[0])).table?.yourPayout).toBe(STAKE);
    for (const p of players) expect(__leaderboardStatsForTest(p.id, "cribbage")).toBeNull();
  });
});

describe("the lobby list", () => {
  it("lists open tables with a live seated count", async () => {
    const { players } = await group(2);
    const { table } = await openCribbageTable(players[0].token, STAKE);
    await joinCribbageTable(players[1].token, table.id);

    const { tables } = await listOpenCribbageTables(players[0].token);
    const mine = tables.find((t) => t.id === table.id);
    expect(mine?.seatedCount).toBe(2);
    expect(mine?.mine).toBe(true);
  });
});
