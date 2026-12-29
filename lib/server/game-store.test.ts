import { randomUUID } from "crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { applyPlayerAction, createGame, createHeadsUpGame } from "@/lib/game/engine";
import type { Card } from "@/lib/game/types";
import { TIER_CONFIG, type StakesTier } from "@/lib/game/tiers";
import { getLifetimeStats } from "./stats-store";
import { ensureProfile } from "./profile-store";
import { joinSitAndGoTable, openSitAndGoTable, readSitAndGoTableById } from "./sit-and-go-service";
import { openHeadsUpQuickPlay, readHeadsUpTableById } from "./heads-up-service";
import { __backdateHeadsUpTableStartForTest } from "./heads-up-store";
import {
  advanceStoredGameWithTimeouts,
  archiveStaleGames,
  countActiveGames,
  createStoredGame,
  findOpenPublicGame,
  getStoredGame,
  loadGameWithTimeouts,
  updateStoredGame,
} from "./game-store";

function dueGame() {
  const token = randomUUID();
  const game = createGame(token);
  game.turnDeadlineAt = new Date(0).toISOString();
  return game;
}

describe("game deadline persistence (memory mode)", () => {
  it("keeps ordinary snapshot reads strictly read-only", async () => {
    const game = dueGame();
    await createStoredGame(game);

    const snapshot = await getStoredGame(game.id);

    expect(snapshot?.version).toBe(game.version);
    expect(snapshot?.turnDeadlineAt).toBe(game.turnDeadlineAt);

    const advanced = await loadGameWithTimeouts(game.id);
    expect(advanced?.version).toBe(game.version + 1);
  });

  it("treats simultaneous deadline attempts as one commit and one normal no-op", async () => {
    const game = dueGame();
    await createStoredGame(game);
    const firstReader = await getStoredGame(game.id);
    const secondReader = await getStoredGame(game.id);
    expect(firstReader).not.toBeNull();
    expect(secondReader).not.toBeNull();

    const [firstResult, secondResult] = await Promise.all([
      advanceStoredGameWithTimeouts(firstReader!),
      advanceStoredGameWithTimeouts(secondReader!),
    ]);

    expect(firstResult.version).toBe(game.version + 1);
    expect(secondResult.version).toBe(game.version + 1);
    expect(firstResult).toBe(secondResult);
    expect((await getStoredGame(game.id))?.version).toBe(game.version + 1);
  });

  it("coalesces a 100-request deadline burst into one version transition", async () => {
    const game = dueGame();
    await createStoredGame(game);
    const readers = await Promise.all(
      Array.from({ length: 100 }, () => getStoredGame(game.id)),
    );

    const results = await Promise.all(
      readers.map((state) => advanceStoredGameWithTimeouts(state!)),
    );

    expect(new Set(results).size).toBe(1);
    expect(results.every((state) => state.version === game.version + 1)).toBe(true);
    expect((await getStoredGame(game.id))?.version).toBe(game.version + 1);
  });

  it("leaves no due turn behind, so the browser has nothing to poll for", async () => {
    const game = dueGame();
    await createStoredGame(game);

    const advanced = await advanceStoredGameWithTimeouts((await getStoredGame(game.id))!);

    expect(advanced.version).toBeGreaterThan(game.version);
    const deadline = Date.parse(advanced.turnDeadlineAt ?? "");
    const stillDue = advanced.currentPlayer !== null
      && Number.isFinite(deadline)
      && deadline <= Date.now();
    expect(stillDue).toBe(false);
  });

  it("does not act for a human whose clock is still running", async () => {
    const token = randomUUID();
    const game = createGame(token);
    const human = game.seats.findIndex((seat) => seat.isHuman);
    expect(human).toBeGreaterThanOrEqual(0);
    game.currentPlayer = human;
    game.turnStartedAt = new Date().toISOString();
    game.turnDeadlineAt = new Date(Date.now() + 15_000).toISOString();
    await createStoredGame(game);

    const advanced = await advanceStoredGameWithTimeouts((await getStoredGame(game.id))!);

    expect(advanced.version).toBe(game.version);
    expect(advanced.currentPlayer).toBe(human);
  });

  it("does not advance a table whose deadline has not arrived", async () => {
    const token = randomUUID();
    const game = createGame(token);
    game.turnDeadlineAt = new Date(Date.now() + 60_000).toISOString();
    await createStoredGame(game);

    const advanced = await advanceStoredGameWithTimeouts((await getStoredGame(game.id))!);

    expect(advanced.version).toBe(game.version);
  });

  it("is idempotent: a repeated advance does not take a second turn", async () => {
    const game = dueGame();
    await createStoredGame(game);

    const first = await advanceStoredGameWithTimeouts((await getStoredGame(game.id))!);
    // A duplicate request, arriving after the first has fully settled -- the
    // retry case, not the race case the tests above cover.
    const second = await advanceStoredGameWithTimeouts((await getStoredGame(game.id))!);

    expect(second.version).toBe(first.version);
    expect((await getStoredGame(game.id))?.version).toBe(first.version);
  });
});

describe("stats recording through the real advance path (memory mode)", () => {
  it("records a stat when a bot's action closes the hand, not just a human's", async () => {
    const token = randomUUID();
    const game = createGame(token, "Hero");
    await createStoredGame(game);

    let current = (await getStoredGame(game.id))!;
    let guard = 0;
    while (current.status === "playing" && guard < 200) {
      current.turnDeadlineAt = new Date(0).toISOString();
      await createStoredGame(current);
      current = await advanceStoredGameWithTimeouts((await getStoredGame(game.id))!);
      guard += 1;
    }
    expect(current.status).toBe("complete");

    const { ensureProfile } = await import("./profile-store");
    const profile = await ensureProfile(token);
    const stats = await getLifetimeStats(profile.id);
    expect(stats?.handsPlayed).toBe(1);
  });
});

describe("countActiveGames (memory mode)", () => {
  it("counts only tables still playing, not every table the store has ever seen", async () => {
    const before = await countActiveGames();

    const finished = createGame(randomUUID());
    finished.status = "complete";
    await createStoredGame(finished);
    expect((await countActiveGames()).publicTables).toBe(before.publicTables);

    const live = createGame(randomUUID());
    await createStoredGame(live);
    expect((await countActiveGames()).publicTables).toBe(before.publicTables + 1);
  });
});

describe("stale-table matchmaking and archival (memory mode)", () => {
  let originalStaleMs: string | undefined;
  beforeAll(() => {
    originalStaleMs = process.env.RIVER_STALE_TABLE_MS;
    process.env.RIVER_STALE_TABLE_MS = "1000";
  });
  afterAll(() => {
    if (originalStaleMs === undefined) delete process.env.RIVER_STALE_TABLE_MS;
    else process.env.RIVER_STALE_TABLE_MS = originalStaleMs;
  });

  const tierGame = (tier: StakesTier) =>
    createGame(randomUUID(), "You", undefined, { tier, buyIn: TIER_CONFIG[tier].minBuyIn });

  function backdatedGame(msAgo: number, tier: StakesTier) {
    const game = tierGame(tier);
    const stamp = new Date(Date.now() - msAgo).toISOString();
    game.createdAt = stamp;
    game.updatedAt = stamp;
    return game;
  }

  it("does not prefer a populated table whose only human seat has gone quiet", async () => {
    const stale = backdatedGame(31 * 60_000, "500k");
    await createStoredGame(stale);

    const fresh = tierGame("500k");
    await createStoredGame(fresh);

    expect(await findOpenPublicGame(fresh.tier)).toBe(fresh.id);
  });

  it("still falls back to the oldest table when nothing populated is fresh", async () => {
    const older = backdatedGame(120_000, "250k");
    await createStoredGame(older);
    const newer = backdatedGame(60_000, "250k");
    await createStoredGame(newer);

    expect(await findOpenPublicGame(older.tier)).toBe(older.id);
  });

  it("archives a table nothing can ever unstick again, and refunds its human seat", async () => {
    const token = randomUUID();
    const before = await ensureProfile(token, "Ghost");
    const game = createGame(token, "Ghost");
    game.updatedAt = new Date(Date.now() - 60_000).toISOString();
    await createStoredGame(game);

    const archivedCount = await archiveStaleGames();
    expect(archivedCount).toBeGreaterThanOrEqual(1);
    const stored = (await getStoredGame(game.id))!;
    expect(stored.status).toBe("archived");
    const seat = stored.seats.find((candidate) => candidate.ownerToken === token)!;
    expect(seat.stack).toBe(0);

    const after = await ensureProfile(token);
    expect(after.goldBalance).toBeGreaterThan(before.goldBalance);
  });

  function abandonedRiver(token: string) {
    const toCards = (values: string): Card[] => values.split(" ").map((value) => ({
      rank: value.slice(0, -1) as Card["rank"],
      suit: ({ c: "clubs", d: "diamonds", h: "hearts", s: "spades" } as const)[value.at(-1) as "c" | "d" | "h" | "s"],
    }));
    const game = createGame(token, "Ghost");
    const human = game.seats.findIndex((seat) => seat.ownerToken === token);
    const bot = (human + 1) % game.seats.length;
    game.street = "river";
    game.community = toCards("2c 3d 7h 8s 9c");
    game.currentBet = 0;
    game.seats.forEach((seat) => {
      Object.assign(seat, { acted: true, streetBet: 0, committed: 0, status: "folded" });
    });
    Object.assign(game.seats[human], {
      status: "active", stack: 500, committed: 200, acted: false, holeCards: toCards("As Ad"),
    });
    Object.assign(game.seats[bot], { status: "all-in", stack: 0, committed: 200, holeCards: toCards("Ks Kd") });
    game.pot = 400;
    game.currentPlayer = human;
    game.turnStartedAt = new Date(Date.now() - 60_000).toISOString();
    game.turnDeadlineAt = new Date(Date.now() - 45_000).toISOString();
    game.updatedAt = new Date(Date.now() - 60_000).toISOString();
    return game;
  }

  it("plays out a hand abandoned mid-pot instead of losing the chips in it", async () => {
    const token = randomUUID();
    const before = await ensureProfile(token, "Ghost");
    await createStoredGame(abandonedRiver(token));

    await archiveStaleGames();

    expect((await ensureProfile(token)).goldBalance).toBe(before.goldBalance + 900);
  });

  it("never pays an archived table out twice", async () => {
    const token = randomUUID();
    const before = await ensureProfile(token, "Ghost");
    const game = abandonedRiver(token);
    await createStoredGame(game);
    const staleCopy = (await getStoredGame(game.id))!;

    await archiveStaleGames();
    const paid = (await ensureProfile(token)).goldBalance;
    expect(paid).toBe(before.goldBalance + 900);

    const archived = (await getStoredGame(game.id))!;
    expect(() => applyPlayerAction(archived, { type: "leave-seat" }, token)).toThrow(/closed/i);

    // The in-flight copy still says "playing", but its write loses the
    // version race, so the actions route never reaches its credit.
    const left = applyPlayerAction(staleCopy, { type: "leave-seat" }, token);
    await expect(updateStoredGame(left, { type: "leave-seat" }, token)).rejects.toThrow(/changed/i);

    await archiveStaleGames();
    expect((await ensureProfile(token)).goldBalance).toBe(paid);
    expect((await getStoredGame(game.id))?.status).toBe("archived");
  });

  it("refunds an abandoned Sit & Go's ORIGINAL entry fee, not a live stack, and cancels rather than completes it", async () => {
    const tokens = Array.from({ length: 6 }, () => randomUUID());
    const before = await Promise.all(tokens.map((token) => ensureProfile(token)));

    const { table: opened } = await openSitAndGoTable(tokens[0], "1k");
    let dealt = opened;
    for (let i = 1; i < 6; i += 1) {
      dealt = (await joinSitAndGoTable(tokens[i], opened.id)).table;
    }
    expect(dealt.status).toBe("active");
    const gameId = dealt.gameId!;

    const game = (await getStoredGame(gameId))!;
    game.seats[0].stack = 6000;
    game.seats[1].stack = 0;
    game.updatedAt = new Date(Date.now() - 60_000).toISOString();
    await createStoredGame(game);

    await archiveStaleGames();

    expect((await getStoredGame(gameId))?.status).toBe("archived");
    const { table: cancelled } = await readSitAndGoTableById(tokens[0], opened.id);
    expect(cancelled.status).toBe("cancelled");
    expect(cancelled.winnerId).toBeNull();

    for (let i = 0; i < 6; i += 1) {
      // Debited the entry fee at registration, refunded the same entry fee
      // here: net zero. Seat 0's inflated 6000 stack must never have been
      // credited.
      expect(await ensureProfile(tokens[i]).then((p) => p.goldBalance)).toBe(before[i].goldBalance);
    }
  });

  it("refunds an abandoned heads-up match's ORIGINAL stake, not a live stack, and cancels rather than completes it", async () => {
    const tokens = [randomUUID(), randomUUID()];
    const before = await Promise.all(tokens.map((token) => ensureProfile(token)));

    const { table: opened } = await openHeadsUpQuickPlay(tokens[0], "1k");
    const { table: matched } = await openHeadsUpQuickPlay(tokens[1], "1k");
    expect(matched.id).toBe(opened.id);
    const gameId = matched.gameId!;

    // Same soft-play-then-go-idle shape the Sit & Go test above simulates:
    // a live stack pushed to one seat must never be what gets refunded.
    const game = (await getStoredGame(gameId))!;
    game.seats[0].stack = 2000;
    game.seats[1].stack = 0;
    game.updatedAt = new Date(Date.now() - 60_000).toISOString();
    await createStoredGame(game);

    await archiveStaleGames();

    expect((await getStoredGame(gameId))?.status).toBe("archived");
    const { table: cancelled } = await readHeadsUpTableById(tokens[0], opened.id);
    expect(cancelled.status).toBe("cancelled");
    expect(cancelled.winnerId).toBeNull();

    for (let i = 0; i < 2; i += 1) {
      // Debited the stake at match creation, refunded the same stake here:
      // net zero. Seat 0's inflated 2000 stack must never have been credited.
      expect(await ensureProfile(tokens[i]).then((p) => p.goldBalance)).toBe(before[i].goldBalance);
    }
  });

  it("refunds a heads-up match stuck 'complete' with no winner ever named, even though games.status already left 'playing'", async () => {
    const tokens = [randomUUID(), randomUUID()];
    const before = await Promise.all(tokens.map((token) => ensureProfile(token)));

    const { table: opened } = await openHeadsUpQuickPlay(tokens[0], "1k");
    const { table: matched } = await openHeadsUpQuickPlay(tokens[1], "1k");
    const gameId = matched.gameId!;

    const game = (await getStoredGame(gameId))!;
    game.status = "complete";
    game.seats[0].stack = 0;
    game.seats[0].status = "out";
    game.seats[1].stack = 0;
    game.seats[1].status = "out";
    game.tournament!.winnerProfileId = null;
    await createStoredGame(game);
    __backdateHeadsUpTableStartForTest(opened.id, new Date(Date.now() - 60_000).toISOString());

    await archiveStaleGames();

    // Archived before the refund, so a match whose escrow is gone can never
    // go on to name a winner.
    expect((await getStoredGame(gameId))?.status).toBe("archived");
    const { table: cancelled } = await readHeadsUpTableById(tokens[0], opened.id);
    expect(cancelled.status).toBe("cancelled");
    expect(cancelled.winnerId).toBeNull();

    for (let i = 0; i < 2; i += 1) {
      expect(await ensureProfile(tokens[i]).then((p) => p.goldBalance)).toBe(before[i].goldBalance);
    }
  });

  it("leaves a long-running heads-up match alone while its players are still at it", async () => {
    const tokens = [randomUUID(), randomUUID()];
    const before = await Promise.all(tokens.map((token) => ensureProfile(token)));
    const { table: opened } = await openHeadsUpQuickPlay(tokens[0], "1k");
    await openHeadsUpQuickPlay(tokens[1], "1k");
    __backdateHeadsUpTableStartForTest(opened.id, new Date(Date.now() - 60_000).toISOString());

    await archiveStaleGames();

    const { table } = await readHeadsUpTableById(tokens[0], opened.id);
    expect(table.status).toBe("active");
    expect((await getStoredGame(table.gameId!))?.status).not.toBe("archived");
    for (let i = 0; i < 2; i += 1) {
      // Still down the stake: nothing was refunded out from under the match.
      expect(await ensureProfile(tokens[i]).then((p) => p.goldBalance)).toBe(before[i].goldBalance - table.stake);
    }
  });

  it("pays the winner of a decided heads-up match the sweep finds, instead of refunding both", async () => {
    const tokens = [randomUUID(), randomUUID()];
    const before = await Promise.all(tokens.map((token) => ensureProfile(token)));
    const { table: opened } = await openHeadsUpQuickPlay(tokens[0], "1k");
    const { table: matched } = await openHeadsUpQuickPlay(tokens[1], "1k");
    const gameId = matched.gameId!;

    const game = (await getStoredGame(gameId))!;
    const winner = game.seats.find((seat) => seat.ownerToken === tokens[0])!;
    const loser = game.seats.find((seat) => seat.ownerToken === tokens[1])!;
    winner.stack += loser.stack;
    loser.stack = 0;
    loser.status = "out";
    game.status = "complete";
    game.tournament!.winnerProfileId = winner.profileId;
    game.updatedAt = new Date(Date.now() - 60_000).toISOString();
    await createStoredGame(game);
    __backdateHeadsUpTableStartForTest(opened.id, new Date(Date.now() - 60_000).toISOString());

    await archiveStaleGames();

    const { table } = await readHeadsUpTableById(tokens[0], opened.id);
    expect(table.status).toBe("completed");
    expect(table.winnerId).toBe(winner.profileId);
    expect(await ensureProfile(tokens[0]).then((p) => p.goldBalance)).toBe(before[0].goldBalance + table.stake);
    expect(await ensureProfile(tokens[1]).then((p) => p.goldBalance)).toBe(before[1].goldBalance - table.stake);
  });

  it("archives a tournament game never linked to its table without paying its stacks out", async () => {
    const tokens = [randomUUID(), randomUUID()];
    const profiles = await Promise.all(tokens.map((token) => ensureProfile(token)));
    const game = createHeadsUpGame(tokens.map((token, i) => ({ token, profile: profiles[i] })), "1k");
    game.updatedAt = new Date(Date.now() - 60_000).toISOString();
    await createStoredGame(game);

    await archiveStaleGames();

    expect((await getStoredGame(game.id))?.status).toBe("archived");
    for (let i = 0; i < 2; i += 1) {
      expect(await ensureProfile(tokens[i]).then((p) => p.goldBalance)).toBe(profiles[i].goldBalance);
    }
  });

  it("leaves a fresh table alone", async () => {
    const game = createGame(randomUUID());
    await createStoredGame(game);

    await archiveStaleGames();

    expect((await getStoredGame(game.id))?.status).toBe("playing");
  });

  it("never writes 'complete' -- archiving must not relaunch a dead table into another hand", async () => {
    const game = backdatedGame(60_000, "100k");
    await createStoredGame(game);

    await archiveStaleGames();

    expect((await getStoredGame(game.id))?.status).toBe("archived");
    expect((await getStoredGame(game.id))?.status).not.toBe("complete");
  });
});
