import { afterEach, describe, expect, it, vi } from "vitest";
import {
  advanceTimedTurn,
  applyPlayerAction,
  dealNextHandIfDue,
  claimSeat,
  createGame,
  NEXT_HAND_DELAY_MS,
  scheduleNextHand,
  vacateSeat,
} from "./engine";
import { DEADLINE_GRACE_MS, planTurnClock, type TurnClockInput } from "./turn-clock";
import type { GameState } from "./types";
import { defaultEquipped } from "@/lib/cosmetics/catalog";

// These fixtures seat several guests together; the rule that forbids it has its own tests.
process.env.RIVER_GUESTS_SHARE_TABLES = "1";

const profile = (name: string) => ({
  id: crypto.randomUUID(),
  isRegistered: true,
  displayName: name,
  initials: name.slice(0, 2).toUpperCase(),
  accent: "#79c9ff",
  avatarUrl: null,
  avatarPreset: "ace" as const,
  equipped: defaultEquipped,
});

function tableWithTwoHumans() {
  const tokens = [crypto.randomUUID(), crypto.randomUUID()];
  let game = createGame(tokens[0], "Player 1");
  game = claimSeat(game, tokens[1], profile("Player 2")).state;
  return { game, tokens };
}

function foldToOneWinner(start: GameState): GameState {
  let game = start;
  for (let guard = 0; guard < 40 && game.status === "playing"; guard += 1) {
    const index = game.currentPlayer;
    if (index === null) break;
    const seat = game.seats[index];
    if (!seat.isHuman || !seat.ownerToken) {
      game = advanceTimedTurn(game, Date.parse(game.turnDeadlineAt ?? "") + 1).state;
      continue;
    }
    game = applyPlayerAction(game, { type: "fold" }, seat.ownerToken);
  }
  return game;
}

describe("a finished hand schedules the next one", () => {
  it("writes a deadline the moment the hand completes", () => {
    const before = Date.now();
    const game = foldToOneWinner(tableWithTwoHumans().game);
    expect(game.status).toBe("complete");

    const due = Date.parse(game.nextHandAt ?? "");
    expect(Number.isFinite(due)).toBe(true);
    expect(due).toBeGreaterThanOrEqual(before + NEXT_HAND_DELAY_MS);
    expect(due).toBeLessThanOrEqual(Date.now() + NEXT_HAND_DELAY_MS + 50);
  });

  it("does nothing at all before the deadline", () => {
    const game = foldToOneWinner(tableWithTwoHumans().game);
    const due = Date.parse(game.nextHandAt ?? "");
    const handNumber = game.handNumber;
    const version = game.version;

    const early = dealNextHandIfDue(game, due - 1).state;
    expect(early.status).toBe("complete");
    expect(early.handNumber).toBe(handNumber);
    expect(early.version).toBe(version);
  });

  it("deals the next hand once the deadline passes", () => {
    const game = foldToOneWinner(tableWithTwoHumans().game);
    const due = Date.parse(game.nextHandAt ?? "");
    const handNumber = game.handNumber;
    const version = game.version;

    const dealt = dealNextHandIfDue(game, due).state;
    expect(dealt.status).toBe("playing");
    expect(dealt.handNumber).toBe(handNumber + 1);
    expect(dealt.version).toBeGreaterThan(version);
    expect(dealt.nextHandAt).toBeNull();
    expect(dealt.turnDeadlineAt).not.toBeNull();
  });

  it("keeps dealing, hand after hand, with no player input", () => {
    let game = tableWithTwoHumans().game;
    const first = game.handNumber;
    for (let hand = 0; hand < 3; hand += 1) {
      game = foldToOneWinner(game);
      expect(game.status).toBe("complete");
      game = dealNextHandIfDue(game, Date.parse(game.nextHandAt ?? "")).state;
    }
    expect(game.handNumber).toBe(first + 3);
    expect(game.status).toBe("playing");
  });
});

describe("the table that must not deal itself", () => {
  it("refills busted bots and keeps dealing rather than stalling the table", () => {
    const { game: started, tokens } = tableWithTwoHumans();
    const game = foldToOneWinner(started);
    const afterLeave = vacateSeat({ ...game, status: "complete" }, tokens[1]).state;
    const finished: GameState = {
      ...afterLeave,
      seats: afterLeave.seats.map((seat, index) => (index === 0 ? seat : { ...seat, stack: 0 })),
    };

    scheduleNextHand(finished);
    expect(finished.nextHandAt).not.toBeNull();

    const settled = dealNextHandIfDue(
      { ...finished, nextHandAt: new Date(Date.now() - 1).toISOString() },
      Date.now(),
    ).state;
    expect(settled.status).toBe("playing");
    expect(settled.seats.filter((seat) => seat.stack > 0).length).toBeGreaterThanOrEqual(2);
  });

  describe("the delay itself", () => {
    const NOW = Date.parse("2026-07-31T12:00:00.000Z");
    const withStacks = (stacks: Array<{ stack: number; isHuman: boolean }>): GameState => {
      const base = tableWithTwoHumans().game;
      return {
        ...base,
        seats: stacks.map((entry, index) => ({
          ...base.seats[index % base.seats.length],
          id: `seat-${index}`,
          stack: entry.stack,
          isHuman: entry.isHuman,
          ownerToken: entry.isHuman ? `token-${index}` : null,
        })),
      };
    };

    it("waits the normal beat when everyone still has chips", () => {
      const state = withStacks([
        { stack: 900, isHuman: true },
        { stack: 1_100, isHuman: false },
      ]);
      scheduleNextHand(state, NOW);
      expect(state.nextHandAt).toBe(new Date(NOW + NEXT_HAND_DELAY_MS).toISOString());
    });

    it("does not extend the wait when a human has just lost their last chip", () => {
      const state = withStacks([
        { stack: 0, isHuman: true },
        { stack: 1_000, isHuman: false },
        { stack: 1_000, isHuman: false },
      ]);
      scheduleNextHand(state, NOW);
      expect(state.nextHandAt).toBe(new Date(NOW + NEXT_HAND_DELAY_MS).toISOString());
    });

    it("does not extend the wait for a busted bot", () => {
      const state = withStacks([
        { stack: 900, isHuman: true },
        { stack: 1_100, isHuman: false },
        { stack: 0, isHuman: false },
      ]);
      scheduleNextHand(state, NOW);
      expect(state.nextHandAt).toBe(new Date(NOW + NEXT_HAND_DELAY_MS).toISOString());
    });

    afterEach(() => {
      vi.unstubAllEnvs();
    });

    it("schedules nothing when only one seat still has chips and none can refill", () => {
      vi.stubEnv("RIVER_TABLE_FUNDED_FLOOR", "1");
      const state = withStacks([
        { stack: 2_000, isHuman: true },
        { stack: 0, isHuman: false },
      ]);
      state.nextHandAt = new Date(NOW).toISOString();
      scheduleNextHand(state, NOW);
      expect(state.nextHandAt).toBeNull();
    });
  });
});

describe("the browser clock between hands", () => {
  const NOW = Date.parse("2026-07-31T12:00:00.000Z");
  const at = (offset: number) => new Date(NOW + offset).toISOString();
  const input = (over: Partial<TurnClockInput> = {}): TurnClockInput => ({
    isSeated: true,
    turnDeadlineAt: null,
    nextHandAt: null,
    currentIsHuman: false,
    currentIsMine: false,
    myHumanRank: 0,
    ...over,
  });

  it("waits for the next hand when no turn is running", () => {
    const plan = planTurnClock(input({ nextHandAt: at(4_000) }), NOW);
    expect(plan).toEqual({ kind: "advance-at", delayMs: 4_000 + DEADLINE_GRACE_MS, rank: 0 });
  });

  it("still rests when there is nothing to wait for", () => {
    expect(planTurnClock(input(), NOW).kind).toBe("idle");
  });

  it("keeps the backup queue between hands, so a closed tab is covered", () => {
    const plan = planTurnClock(input({ nextHandAt: at(4_000), myHumanRank: 2 }), NOW);
    expect(plan.kind).toBe("advance-at");
    if (plan.kind === "advance-at") expect(plan.delayMs).toBeGreaterThan(4_000);
  });

  it("prefers a live turn deadline over a stale next-hand one", () => {
    const plan = planTurnClock(
      input({ turnDeadlineAt: at(1_000), nextHandAt: at(9_000) }),
      NOW,
    );
    expect(plan).toEqual({ kind: "advance-at", delayMs: 1_000 + DEADLINE_GRACE_MS, rank: 0 });
  });
});
