import { describe, expect, it } from "vitest";
import {
  ADVANCE_RETRY_BASE_MS,
  ADVANCE_RETRY_MAX_MS,
  advanceRank,
  BACKUP_STAGGER_MS,
  classifyAdvance,
  DEADLINE_GRACE_MS,
  planAdvanceRetry,
  planTurnClock,
  type TurnClockInput,
} from "./turn-clock";

const NOW = Date.parse("2026-07-28T12:00:00.000Z");
const at = (offsetMs: number) => new Date(NOW + offsetMs).toISOString();

const input = (over: Partial<TurnClockInput> = {}): TurnClockInput => ({
  isSeated: true,
  turnDeadlineAt: at(2_000),
  nextHandAt: null,
  currentIsHuman: false,
  currentIsMine: false,
  myHumanRank: 0,
  ...over,
});

describe("the queue of browsers willing to advance", () => {
  it("puts nobody in the queue who is not seated", () => {
    expect(advanceRank(input({ isSeated: false }))).toBe(-1);
    expect(advanceRank(input({ myHumanRank: -1 }))).toBe(-1);
  });

  it("puts the player on the clock first when a human is thinking", () => {
    expect(advanceRank(input({ currentIsHuman: true, currentIsMine: true, myHumanRank: 3 }))).toBe(0);
    expect(advanceRank(input({ currentIsHuman: true, currentIsMine: false, myHumanRank: 0 }))).toBe(1);
  });

  it("queues in seat order while a bot is thinking", () => {
    expect(advanceRank(input({ currentIsHuman: false, myHumanRank: 0 }))).toBe(0);
    expect(advanceRank(input({ currentIsHuman: false, myHumanRank: 2 }))).toBe(2);
  });

  it("gives every seated human a distinct place, so one absence cannot stall the table", () => {
    // The bug this replaces: a single elected leader. Three abandoned seats
    // ahead of a live player meant nobody advanced anything, ever.
    const ranks = [0, 1, 2, 3].map((r) => advanceRank(input({ currentIsHuman: false, myHumanRank: r })));
    expect(ranks).toEqual([0, 1, 2, 3]);
    expect(new Set(ranks).size).toBe(ranks.length);
  });
});

describe("when to ask the server to advance", () => {
  it("waits until just past the deadline for the browser at the front", () => {
    const plan = planTurnClock(input({ turnDeadlineAt: at(1_800) }), NOW);
    expect(plan).toEqual({ kind: "advance-at", delayMs: 1_800 + DEADLINE_GRACE_MS, rank: 0 });
    expect(DEADLINE_GRACE_MS).toBeGreaterThanOrEqual(150);
    expect(DEADLINE_GRACE_MS).toBeLessThanOrEqual(250);
  });

  it("holds each backup a beat further back", () => {
    const second = planTurnClock(input({ turnDeadlineAt: at(1_800), myHumanRank: 1 }), NOW);
    const third = planTurnClock(input({ turnDeadlineAt: at(1_800), myHumanRank: 2 }), NOW);
    expect(second).toEqual({ kind: "advance-at", delayMs: 1_800 + DEADLINE_GRACE_MS + BACKUP_STAGGER_MS, rank: 1 });
    expect(third).toEqual({ kind: "advance-at", delayMs: 1_800 + DEADLINE_GRACE_MS + 2 * BACKUP_STAGGER_MS, rank: 2 });
    expect(BACKUP_STAGGER_MS).toBeGreaterThan(500);
  });

  it("goes immediately when the deadline has already passed", () => {
    const plan = planTurnClock(input({ turnDeadlineAt: at(-9_000) }), NOW);
    expect(plan).toEqual({ kind: "advance-at", delayMs: 0, rank: 0 });
  });

  it("never schedules repeat work for one deadline", () => {
    const snapshot = input({ turnDeadlineAt: at(2_500) });
    const plans = [0, 1, 2, 3].map(() => planTurnClock(snapshot, NOW));
    expect(new Set(plans.map((p) => JSON.stringify(p))).size).toBe(1);
  });
});

describe("after an advance that did not move the table", () => {
  const planned = { turnDeadlineAt: at(0), nextHandAt: null };

  it("reads new deadlines as the table moving on", () => {
    expect(classifyAdvance(planned, { turnDeadlineAt: at(3_000), nextHandAt: null }, 3_000))
      .toEqual({ kind: "moved" });
    expect(classifyAdvance(planned, { turnDeadlineAt: null, nextHandAt: at(2_800) }, 2_800))
      .toEqual({ kind: "moved" });
  });

  it("reads the same deadlines as nothing having happened", () => {
    expect(classifyAdvance(planned, planned, 150)).toEqual({ kind: "not-due", retryAfterMs: 150 });
  });

  it("stops once the table has moved, since the new snapshot plans the next ask", () => {
    expect(planAdvanceRetry({ kind: "moved" }, 0)).toEqual({ kind: "stop" });
  });

  it("asks again when the server says the deadline is still ahead, by the server's clock", () => {
    expect(planAdvanceRetry({ kind: "not-due", retryAfterMs: 400 }, 0))
      .toEqual({ kind: "retry", delayMs: 400 + DEADLINE_GRACE_MS });
  });

  it("backs off a failed request up to a ceiling instead of giving up", () => {
    const delays = [0, 1, 2, 3, 4, 5, 6, 7].map((attempt) => {
      const plan = planAdvanceRetry({ kind: "failed", status: null }, attempt);
      return plan.kind === "retry" ? plan.delayMs : -1;
    });
    expect(delays[0]).toBe(ADVANCE_RETRY_BASE_MS);
    expect(delays).toEqual([...delays].sort((a, b) => a - b));
    expect(Math.max(...delays)).toBe(ADVANCE_RETRY_MAX_MS);
    expect(Math.min(...delays)).toBeGreaterThanOrEqual(500);
  });

  it("backs off when the deadline has passed but nothing moved", () => {
    expect(planAdvanceRetry({ kind: "not-due", retryAfterMs: 0 }, 2))
      .toEqual({ kind: "retry", delayMs: ADVANCE_RETRY_BASE_MS * 4 });
    expect(planAdvanceRetry({ kind: "not-due", retryAfterMs: null }, 0))
      .toEqual({ kind: "retry", delayMs: ADVANCE_RETRY_BASE_MS });
  });

  it("stops on answers a retry cannot change", () => {
    for (const status of [401, 403, 404]) {
      expect(planAdvanceRetry({ kind: "failed", status }, 0)).toEqual({ kind: "stop" });
    }
    expect(planAdvanceRetry({ kind: "failed", status: 409 }, 0).kind).toBe("retry");
    expect(planAdvanceRetry({ kind: "failed", status: 429 }, 0).kind).toBe("retry");
  });
});
