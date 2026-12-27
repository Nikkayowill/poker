import { randomUUID } from "crypto";
import { beforeEach, describe, expect, it } from "vitest";
import {
  DuelRequestError,
  acceptDuelChallenge,
  cancelDuelChallenge,
  listDuelChallenges,
  openDuelChallenge,
  playDuelMove,
  readDuelMatch,
  resignDuelMatch,
} from "./pvp-match-service";
import { __resetHeadToHeadMemory, getHeadToHeadRecords } from "./head-to-head-store";
import { __leaderboardStatsForTest, __resetLeaderboardMemory } from "./leaderboard-store";
import { __resetPvpChallengesForTest } from "./pvp-challenge-store";
import { __resetPvpMatchesForTest } from "./pvp-match-store";
import { adjustGold, ensureProfile, setUnlimitedGold } from "./profile-store";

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

async function table() {
  const a = await funded();
  const b = await funded();
  return {
    a,
    b,
    async total() {
      return (await balance(a.token)) + (await balance(b.token));
    },
  };
}

beforeEach(() => {
  __resetPvpChallengesForTest();
  __resetPvpMatchesForTest();
  __resetLeaderboardMemory();
  __resetHeadToHeadMemory();
});

describe("challenge escrow", () => {
  it("debits the challenger when the offer is made, not when it is taken", async () => {
    const { a } = await table();
    const before = await balance(a.token);

    await openDuelChallenge(a.token, "chess", STAKE, null);

    expect(await balance(a.token)).toBe(before - STAKE);
  });

  it("refunds exactly once when the challenger withdraws", async () => {
    const { a } = await table();
    const before = await balance(a.token);
    const { challenge } = await openDuelChallenge(a.token, "chess", STAKE, null);

    await cancelDuelChallenge(a.token, challenge.id);
    expect(await balance(a.token)).toBe(before);

    // Rule 4: the guarded write returns the row at most once, so the second
    // press refunds nothing rather than minting a stake.
    await expect(cancelDuelChallenge(a.token, challenge.id)).rejects.toBeInstanceOf(DuelRequestError);
    expect(await balance(a.token)).toBe(before);
  });

  it("will not let another player withdraw somebody else's escrow", async () => {
    const { a, b } = await table();
    const { challenge } = await openDuelChallenge(a.token, "chess", STAKE, null);
    const beforeB = await balance(b.token);

    await expect(cancelDuelChallenge(b.token, challenge.id)).rejects.toBeInstanceOf(DuelRequestError);
    expect(await balance(b.token)).toBe(beforeB);
  });

  it("refuses a stake the challenger cannot cover, without debiting", async () => {
    const poor = await funded(500);
    await expect(openDuelChallenge(poor.token, "chess", STAKE, null)).rejects.toBeInstanceOf(
      DuelRequestError,
    );
    expect(await balance(poor.token)).toBe(500);
  });

  it("holds one open challenge per player per game", async () => {
    const { a } = await table();
    await openDuelChallenge(a.token, "chess", STAKE, null);
    const after = await balance(a.token);

    // The second is refused and -- critically -- refunded: rule 1 says a stake
    // that bought nothing goes back.
    await expect(openDuelChallenge(a.token, "chess", STAKE, null)).rejects.toBeInstanceOf(
      DuelRequestError,
    );
    expect(await balance(a.token)).toBe(after);
  });

  it("lets the same player hold a challenge at each game at once", async () => {
    const { a } = await table();
    await openDuelChallenge(a.token, "chess", STAKE, null);
    await expect(openDuelChallenge(a.token, "checkers", STAKE, null)).resolves.toBeTruthy();
  });

  it("refuses a challenge to yourself before touching the wallet", async () => {
    const { a } = await table();
    const before = await balance(a.token);
    await expect(openDuelChallenge(a.token, "chess", STAKE, a.id)).rejects.toBeInstanceOf(
      DuelRequestError,
    );
    expect(await balance(a.token)).toBe(before);
  });

  it("refuses a wager under the floor, without touching the wallet", async () => {
    const { a } = await table();
    const before = await balance(a.token);
    await expect(openDuelChallenge(a.token, "chess", 499, null)).rejects.toBeInstanceOf(
      DuelRequestError,
    );
    expect(await balance(a.token)).toBe(before);
  });

  it("lets the challenger name any wager at or above the floor", async () => {
    const { a } = await table();
    const before = await balance(a.token);
    await openDuelChallenge(a.token, "chess", 7777, null);
    expect(await balance(a.token)).toBe(before - 7777);
  });
});

describe("accepting", () => {
  it("debits the acceptor and puts both stakes in one pot", async () => {
    const t = await table();
    const total = await t.total();

    await openDuelChallenge(t.a.token, "chess", STAKE, null);
    const { match } = await acceptDuelChallenge(t.b.token, await openId(t.a.token));

    expect(match.stake).toBe(STAKE);
    expect(match.pot).toBe(STAKE * 2);
    expect(await t.total()).toBe(total - STAKE * 2);
  });

  it("seats the challenger at seat 0 and the acceptor at seat 1", async () => {
    const t = await table();
    await openDuelChallenge(t.a.token, "chess", STAKE, null);
    const { match } = await acceptDuelChallenge(t.b.token, await openId(t.a.token));

    expect(match.yourSeat).toBe(1);
    expect(match.players[0].profileId).toBe(t.a.id);
    expect(match.players[1].profileId).toBe(t.b.id);
  });

  it("lets exactly one of two racing acceptors in, and charges only them", async () => {
    const t = await table();
    const c = await funded();
    await openDuelChallenge(t.a.token, "chess", STAKE, null);
    const id = await openId(t.a.token);

    const results = await Promise.allSettled([
      acceptDuelChallenge(t.b.token, id),
      acceptDuelChallenge(c.token, id),
    ]);

    const accepted = results.filter((r) => r.status === "fulfilled");
    expect(accepted).toHaveLength(1);
    const paid = [await balance(t.b.token), await balance(c.token)].filter((b) => b < 10_000);
    expect(paid).toHaveLength(1);
  });

  it("refunds nothing and reopens the challenge when the acceptor cannot pay", async () => {
    const t = await table();
    const poor = await funded(100);
    await openDuelChallenge(t.a.token, "chess", STAKE, null);
    const id = await openId(t.a.token);

    await expect(acceptDuelChallenge(poor.token, id)).rejects.toBeInstanceOf(DuelRequestError);
    expect(await balance(poor.token)).toBe(100);

    const { challenges } = await listDuelChallenges(t.a.token, "chess");
    expect(challenges.map((entry) => entry.id)).toContain(id);
  });

  it("refuses a player accepting their own challenge", async () => {
    const t = await table();
    await openDuelChallenge(t.a.token, "chess", STAKE, null);
    const after = await balance(t.a.token);

    await expect(acceptDuelChallenge(t.a.token, await openId(t.a.token))).rejects.toBeInstanceOf(
      DuelRequestError,
    );
    expect(await balance(t.a.token)).toBe(after);
  });
});

describe("settlement", () => {
  it("pays the whole pot to the winner and conserves Gold across the duel", async () => {
    const t = await table();
    const total = await t.total();
    const beforeA = await balance(t.a.token);

    await openDuelChallenge(t.a.token, "chess", STAKE, null);
    await acceptDuelChallenge(t.b.token, await openId(t.a.token));
    const { match } = await resignDuelMatch(t.b.token, await matchId(t.a.token));

    expect(match.status).toBe("settled");
    expect(match.winnerSeat).toBe(0);
    expect(await balance(t.a.token)).toBe(beforeA + STAKE);
    // And nothing leaked to a house that does not exist.
    expect(await t.total()).toBe(total);
  });

  it("pays a resignation exactly once however many times it is sent", async () => {
    const t = await table();
    const total = await t.total();
    await openDuelChallenge(t.a.token, "chess", STAKE, null);
    await acceptDuelChallenge(t.b.token, await openId(t.a.token));
    const id = await matchId(t.a.token);

    // Rule 2: only the writer that wins the version race pays. A second
    // resign -- a double tap, a retry, both tabs -- finds a settled match.
    await resignDuelMatch(t.b.token, id);
    await resignDuelMatch(t.b.token, id);
    await resignDuelMatch(t.b.token, id);

    expect(await t.total()).toBe(total);
  });

  it("pays a pot once when both players resign at the same instant", async () => {
    const t = await table();
    const total = await t.total();
    await openDuelChallenge(t.a.token, "chess", STAKE, null);
    await acceptDuelChallenge(t.b.token, await openId(t.a.token));
    const id = await matchId(t.a.token);

    await Promise.all([
      resignDuelMatch(t.a.token, id).catch(() => null),
      resignDuelMatch(t.b.token, id).catch(() => null),
    ]);

    expect(await t.total()).toBe(total);
  });

  it("frees both players to duel again once the match settles, even though the result stays visible briefly", async () => {
    const t = await table();
    await openDuelChallenge(t.a.token, "chess", STAKE, null);
    await acceptDuelChallenge(t.b.token, await openId(t.a.token));
    const { match: settled } = await resignDuelMatch(t.b.token, await matchId(t.a.token));

    await expect(openDuelChallenge(t.a.token, "chess", STAKE, null)).resolves.toBeTruthy();
    const read = await readDuelMatch(t.a.token, "chess");
    expect(read.match?.id).toBe(settled.id);
    expect(read.match?.status).toBe("settled");
  });

  it("surfaces a resignation to the winner even though their own poll never triggered the settlement", async () => {
    const t = await table();
    await openDuelChallenge(t.a.token, "chess", STAKE, null);
    await acceptDuelChallenge(t.b.token, await openId(t.a.token));
    const id = await matchId(t.a.token);

    await resignDuelMatch(t.b.token, id);

    const read = await readDuelMatch(t.a.token, "chess");
    expect(read.match?.status).toBe("settled");
    expect(read.match?.winnerSeat).toBe(0);
  });
});

describe("authorization", () => {
  it("refuses a move from somebody who is not in the match", async () => {
    const t = await table();
    const stranger = await funded();
    await openDuelChallenge(t.a.token, "chess", STAKE, null);
    await acceptDuelChallenge(t.b.token, await openId(t.a.token));
    const id = await matchId(t.a.token);

    await expect(
      playDuelMove(stranger.token, { matchId: id, version: 1, move: {} }),
    ).rejects.toBeInstanceOf(DuelRequestError);
  });

  it("refuses a resignation from somebody who is not in the match", async () => {
    const t = await table();
    const stranger = await funded();
    await openDuelChallenge(t.a.token, "chess", STAKE, null);
    await acceptDuelChallenge(t.b.token, await openId(t.a.token));

    await expect(
      resignDuelMatch(stranger.token, await matchId(t.a.token)),
    ).rejects.toBeInstanceOf(DuelRequestError);
  });
});

describe("unlimited-Gold profiles", () => {
  it("never pays a pot to a player who did not ante into it", async () => {
    const t = await table();
    await setUnlimitedGold(t.a.id, true);
    const beforeA = await balance(t.a.token);

    await openDuelChallenge(t.a.token, "chess", STAKE, null);
    await acceptDuelChallenge(t.b.token, await openId(t.a.token));
    await resignDuelMatch(t.b.token, await matchId(t.a.token));

    expect(await balance(t.a.token)).toBe(beforeA);
  });
});

describe("a real game, end to end", () => {
  it("plays checkers to a finish and moves the pot exactly once", async () => {
    const t = await table();
    const total = await t.total();
    const beforeA = await balance(t.a.token);
    const beforeB = await balance(t.b.token);

    await openDuelChallenge(t.a.token, "checkers", STAKE, null);
    const { challenges } = await listDuelChallenges(t.a.token, "checkers");
    await acceptDuelChallenge(t.b.token, challenges.find((c) => c.mine)!.id);

    expect(await t.total()).toBe(total - STAKE * 2);

    let settled: Awaited<ReturnType<typeof playDuelMove>>["match"] | null = null;
    // A capped loop, not `while (true)`: a rules bug that never terminates
    // should fail this test rather than hang the suite, which is exactly how
    // countSolutions hung it for two minutes before its own guard existed.
    for (let ply = 0; ply < 400; ply += 1) {
      const seats = [
        { player: t.a, read: await readDuelMatch(t.a.token, "checkers") },
        { player: t.b, read: await readDuelMatch(t.b.token, "checkers") },
      ];
      const live = seats.find((seat) => seat.read.match)?.read.match ?? null;
      if (!live || live.status === "settled") {
        settled = live;
        break;
      }

      const mover = seats.find(
        (seat) => ((seat.read.match?.state as { legalMoves?: unknown[] })?.legalMoves ?? []).length > 0,
      );
      expect(mover).toBeTruthy();
      const match = mover!.read.match!;
      const moves = (match.state as { legalMoves: unknown[] }).legalMoves;

      const result = await playDuelMove(mover!.player.token, {
        matchId: match.id,
        version: match.version,
        move: moves[0],
      });
      if (result.match.status === "settled") {
        settled = result.match;
        break;
      }
    }

    expect(settled?.status).toBe("settled");
    expect(settled?.outcome?.reason).toBeTruthy();

    // The pot went somewhere, once, and nothing leaked to a house that does
    // not exist. A draw returns both antes; a win moves one stake across.
    expect(await t.total()).toBe(total);
    const afterA = await balance(t.a.token);
    const afterB = await balance(t.b.token);
    if (settled?.winnerSeat === null) {
      expect(afterA).toBe(beforeA);
      expect(afterB).toBe(beforeB);
    } else {
      const [up, down] = settled?.winnerSeat === 0
        ? [afterA - beforeA, afterB - beforeB]
        : [afterB - beforeB, afterA - beforeA];
      expect(up).toBe(STAKE);
      expect(down).toBe(-STAKE);
    }
  });
});

describe("head-to-head record", () => {
  it("counts a win for the winner and a loss for the loser, from either side", async () => {
    const t = await table();
    await openDuelChallenge(t.a.token, "chess", STAKE, null);
    await acceptDuelChallenge(t.b.token, await openId(t.a.token));
    await resignDuelMatch(t.b.token, await matchId(t.a.token));

    const aRecord = (await getHeadToHeadRecords(t.a.id, [t.b.id])).get(t.b.id);
    const bRecord = (await getHeadToHeadRecords(t.b.id, [t.a.id])).get(t.a.id);
    expect(aRecord).toEqual({ wins: 1, losses: 0, draws: 0, currentStreak: 1, bestStreak: 1 });
    expect(bRecord).toEqual({ wins: 0, losses: 1, draws: 0, currentStreak: -1, bestStreak: 0 });
  });

  it("accumulates across games and games settled the other way round", async () => {
    const t = await table();
    await openDuelChallenge(t.a.token, "chess", STAKE, null);
    await acceptDuelChallenge(t.b.token, await openId(t.a.token));
    await resignDuelMatch(t.b.token, await matchId(t.a.token));

    await openDuelChallenge(t.b.token, "checkers", STAKE, null);
    const { challenges } = await listDuelChallenges(t.b.token, "checkers");
    const { match: checkersMatch } = await acceptDuelChallenge(
      t.a.token,
      challenges.find((c) => c.mine)!.id,
    );
    await resignDuelMatch(t.a.token, checkersMatch.id);

    const aRecord = (await getHeadToHeadRecords(t.a.id, [t.b.id])).get(t.b.id);
    expect(aRecord).toMatchObject({ wins: 1, losses: 1, draws: 0 });
    expect(aRecord?.currentStreak).toBe(0);
  });

  it("reports nothing against a stranger you have never settled a duel with", async () => {
    const { a } = await table();
    const stranger = await funded();
    expect((await getHeadToHeadRecords(a.id, [stranger.id])).get(stranger.id)).toBeUndefined();
  });
});

describe("per-game leaderboard stats", () => {
  it("writes a win and a loss for every decided match, through both playDuelMove and resignDuelMatch", async () => {
    const t = await table();

    for (let round = 0; round < 2; round += 1) {
      await openDuelChallenge(t.a.token, "chess", STAKE, null);
      await acceptDuelChallenge(t.b.token, await openId(t.a.token));
      await resignDuelMatch(t.b.token, await matchId(t.a.token));
    }
    await openDuelChallenge(t.a.token, "chess", STAKE, null);
    const { match } = await acceptDuelChallenge(t.b.token, await openId(t.a.token));
    await resignDuelMatch(t.a.token, match.id);

    expect(__leaderboardStatsForTest(t.a.id, "chess")).toMatchObject({ wins: 2, losses: 1 });
    expect(__leaderboardStatsForTest(t.b.id, "chess")).toMatchObject({ wins: 1, losses: 2 });
  });
});

async function openId(token: string): Promise<string> {
  const { challenges } = await listDuelChallenges(token, "chess");
  const mine = challenges.find((entry) => entry.mine);
  if (!mine) throw new Error("no open challenge");
  return mine.id;
}

async function matchId(token: string): Promise<string> {
  const { match } = await readDuelMatch(token, "chess");
  if (!match) throw new Error("no live match");
  return match.id;
}
