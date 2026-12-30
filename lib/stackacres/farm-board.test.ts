import { describe, expect, it } from "vitest";
import {
  FARM_BOARD_POOL,
  FARM_BOARD_SLOTS,
  advanceFarmBoard,
  boardChangesLine,
  claimFarmBoard,
  drawFarmBoardCodes,
  drawFarmBoardSlot,
  eligibleFarmBoardEntries,
  farmBoardLines,
  freshFarmBoard,
  type FarmBoardFacts,
} from "./farm-board";
import type { FarmEvent } from "./farm-events";

const EMPTY: FarmBoardFacts = { machines: [], hasCrops: false, collects: false, feedsByHand: false };
const WORKING: FarmBoardFacts = { machines: ["mill", "oven"], hasCrops: true, collects: true, feedsByHand: true };

const DAY = "2026-09-30";
const WEEK = "2026-09-28";

describe("the farm board pool", () => {
  it("uses a unique code per entry, because the reward ledger is keyed on it", () => {
    const codes = FARM_BOARD_POOL.map((entry) => entry.code);
    expect(new Set(codes).size).toBe(codes.length);
  });

  it("pays the same Gold for every candidate in a slot, so no draw is a bad draw", () => {
    for (const slot of FARM_BOARD_SLOTS) {
      const rewards = new Set(FARM_BOARD_POOL.filter((e) => e.slot === slot).map((e) => e.goldReward));
      expect(rewards.size, slot).toBe(1);
    }
  });
});

describe("drawing a board", () => {
  it("never asks a farm for something it cannot do", () => {
    for (const entry of eligibleFarmBoardEntries(EMPTY)) {
      expect(entry.needs.kind, entry.code).toBe("none");
    }
    const working = eligibleFarmBoardEntries(WORKING).map((e) => e.code);
    expect(working).not.toContain("steady_stew_1");
    expect(working).toContain("steady_flour_2");
    expect(working).toContain("steady_bread_1");
  });

  it("asks for Bread only where the Flour for it can be made too", () => {
    const oven = { ...EMPTY, machines: ["oven"] as const };
    expect(eligibleFarmBoardEntries(oven).map((e) => e.code)).not.toContain("steady_bread_1");
  });

  it("asks to collect and to feed separately, since not every animal needs both", () => {
    const asks = (facts: Partial<FarmBoardFacts>) => eligibleFarmBoardEntries({ ...EMPTY, ...facts }).map((e) => e.code);
    expect(asks({ feedsByHand: true })).toContain("steady_feed_4");
    expect(asks({ feedsByHand: true })).not.toContain("easy_collect_2");
    expect(asks({ collects: true })).toContain("easy_collect_2");
    expect(asks({ collects: true })).not.toContain("steady_feed_4");
  });

  it("still fills all three slots on a farm with nothing built", () => {
    for (const slot of FARM_BOARD_SLOTS) {
      expect(drawFarmBoardSlot(slot, "profile-a", DAY, EMPTY), slot).not.toBeNull();
    }
    expect(drawFarmBoardCodes("daily", "profile-a", DAY, EMPTY)).toHaveLength(2);
    expect(drawFarmBoardCodes("weekly", "profile-a", WEEK, EMPTY)).toHaveLength(1);
  });

  it("is the same answer every time for one profile and one day", () => {
    const first = drawFarmBoardCodes("daily", "profile-a", DAY, WORKING);
    for (let i = 0; i < 20; i += 1) {
      expect(drawFarmBoardCodes("daily", "profile-a", DAY, WORKING)).toEqual(first);
    }
  });
});

describe("advancing a board", () => {
  const board = () => freshFarmBoard(["easy_chop_3", "steady_fish_3"]);
  const chopped = (count: number): FarmEvent => ({ kind: "wood-chopped", count });

  it("counts an event the instant it lands", () => {
    expect(advanceFarmBoard(board(), [chopped(2)]).counts).toEqual([2, 0]);
  });

  it("returns the same object when no line listened, so nothing is written", () => {
    const before = board();
    expect(advanceFarmBoard(before, [{ kind: "watered", count: 4 }])).toBe(before);
  });

  it("never counts past the target", () => {
    expect(advanceFarmBoard(board(), [chopped(99)]).counts).toEqual([3, 0]);
  });

  it("stops moving a line that is already finished", () => {
    const finished = advanceFarmBoard(board(), [chopped(3)]);
    expect(advanceFarmBoard(finished, [chopped(3)])).toBe(finished);
  });

  it("applies a whole batch at once, the way one harvest reports several stocks", () => {
    const next = advanceFarmBoard(freshFarmBoard(["easy_harvest_3"]), [
      { kind: "harvested", stock: "carrot", count: 1 },
      { kind: "harvested", stock: "potato", count: 1 },
    ]);
    expect(next.counts).toEqual([2]);
  });

  it("leaves a code the pool no longer has alone instead of throwing", () => {
    const stale = freshFarmBoard(["retired_last_deploy"]);
    expect(advanceFarmBoard(stale, [chopped(5)])).toBe(stale);
    expect(farmBoardLines(stale, "2026-10-01T00:00:00.000Z")).toEqual([]);
  });
});

describe("claiming a finished line", () => {
  const finished = () => advanceFarmBoard(freshFarmBoard(["easy_chop_3"]), [{ kind: "wood-chopped", count: 3 }]);

  it("refuses a line that is not finished, and touches nothing", () => {
    const fresh = freshFarmBoard(["easy_chop_3"]);
    const claim = claimFarmBoard(fresh, "easy_chop_3");
    expect(claim).toEqual({ ok: false, refusal: "unfinished" });
  });

  it("refuses a code this board does not hold", () => {
    expect(claimFarmBoard(finished(), "steady_fish_3")).toEqual({ ok: false, refusal: "unknown" });
    expect(claimFarmBoard(finished(), "not_a_code")).toEqual({ ok: false, refusal: "unknown" });
  });

  it("hands back the row to write, and the entry to pay", () => {
    const claim = claimFarmBoard(finished(), "easy_chop_3");
    expect(claim.ok).toBe(true);
    if (!claim.ok) return;
    expect(claim.board.claimed).toEqual(["easy_chop_3"]);
    expect(claim.entry.goldReward).toBeGreaterThan(0);
  });

  it("refuses a second claim of the same line", () => {
    const claim = claimFarmBoard(finished(), "easy_chop_3");
    expect(claim.ok).toBe(true);
    if (!claim.ok) return;
    expect(claimFarmBoard(claim.board, "easy_chop_3")).toEqual({ ok: false, refusal: "already-claimed" });
  });
});

describe("the board a player sees", () => {
  it("says when unclaimed Gold goes", () => {
    const now = new Date("2026-09-30T19:30:00.000Z");
    const lines = [{ slot: "easy", periodEnd: "2026-10-01T00:00:00.000Z" }, { slot: "long", periodEnd: "2026-10-05T00:00:00.000Z" }] as const;
    expect(boardChangesLine(lines, now)).toBe("Today's jobs change in about 5 real hours, and this week's in 5 real days. Take your Gold before then, or it's gone.");
    expect(boardChangesLine(lines, new Date("2026-10-04T19:30:00.000Z"))).toMatch(/^Every job changes in about 5 real hours\./);
    expect(boardChangesLine([], now)).toBeNull();
  });


  it("clamps a count stored before a target was retuned downward", () => {
    const board = { codes: ["easy_chop_3"], counts: [99], claimed: [] };
    expect(farmBoardLines(board, "x")[0].progress).toBe(3);
  });
});
