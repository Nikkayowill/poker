import { describe, expect, it } from "vitest";
import type { StackAcresStock } from "./catalogue";
import { baseYieldQuantity } from "./items";
import { tapActionFor, timeLeftLabel } from "./tap-action";
import type { StackAcresUnitSnapshot, StackAcresUnitState } from "./units";

const NOW = Date.parse("2026-09-04T12:00:00.000Z");

function unit(
  state: StackAcresUnitState,
  overrides: Partial<StackAcresUnitSnapshot> = {},
): StackAcresUnitSnapshot {
  const stock: StackAcresStock = overrides.stock ?? "hen";
  return {
    id: "u1",
    state,
    stock,
    stake: 25,
    yieldQuantity: 4,
    startedAt: new Date(NOW - 60_000).toISOString(),
    readyAt: new Date(NOW + 15 * 60_000).toISOString(),
    progress: state === "mucked" ? null : 0.5,
    hungryAt: null,
    thirstyAt: null,
    isWatered: true,
    seed: false,
    muckFee: state === "mucked" ? 22 : null,
    permanent: false,
    housedIn: null,
    soilSlot: null,
    ...overrides,
  };
}

describe("tapActionFor", () => {
  it("says when bad weather has taken one from a bed, until care wins it back", () => {
    const crop = { stock: "carrot" as const, growDays: 5, daysGrown: 2 };
    const full = baseYieldQuantity("carrot");
    const reason = (over: Partial<StackAcresUnitSnapshot>) => {
      const action = tapActionFor(unit("working", { ...crop, ...over }), { feed: 0, gold: 0, nowMs: NOW });
      return action.kind === "refused" ? action.reason : null;
    };
    expect(reason({ yieldQuantity: full })).toBe("No water needed today. Ready in 3 days");
    expect(reason({ yieldQuantity: full - 1 })).toBe("No water needed today. Ready in 3 days. Bad weather took one from this bed");
    expect(reason({ yieldQuantity: full - 1, careBonus: 1 })).toBe("No water needed today. Ready in 3 days");
  });

  it("collects a ready unit", () => {
    expect(tapActionFor(unit("ready"), { feed: 0, gold: 0, nowMs: NOW })).toEqual({
      kind: "collect",
      unitId: "u1",
    });
  });

  it("feeds a hungry unit when there is feed in the barn", () => {
    expect(tapActionFor(unit("hungry"), { feed: 2, gold: 0, nowMs: NOW })).toEqual({
      kind: "feed",
      unitId: "u1",
    });
  });

  it("refuses to feed with an empty barn, and says why", () => {
    const action = tapActionFor(unit("hungry"), { feed: 0, gold: 0, nowMs: NOW });
    expect(action.kind).toBe("refused");
    expect(action.kind === "refused" && action.reason).toMatch(/feed/i);
  });

  it("clears a mucked unit when the fee is affordable", () => {
    expect(tapActionFor(unit("mucked"), { feed: 0, gold: 100, nowMs: NOW })).toEqual({
      kind: "clear",
      unitId: "u1",
    });
  });

  it("refuses to clear when the fee is not affordable", () => {
    const action = tapActionFor(unit("mucked"), { feed: 0, gold: 5, nowMs: NOW });
    expect(action.kind).toBe("refused");
    expect(action.kind === "refused" && action.reason).toContain("22");
  });

  it("marks an unaffordable action blocked and a growing one waiting", () => {
    const empty = tapActionFor(unit("hungry"), { feed: 0, gold: 0, nowMs: NOW });
    expect(empty.kind === "refused" && empty.why).toBe("blocked");

    const poor = tapActionFor(unit("mucked"), { feed: 0, gold: 5, nowMs: NOW });
    expect(poor.kind === "refused" && poor.why).toBe("blocked");

    const growing = tapActionFor(unit("working"), { feed: 9, gold: 9_999, nowMs: NOW });
    expect(growing.kind === "refused" && growing.why).toBe("waiting");
  });

  it("never retires from a tap, even on a permanent unit", () => {
    const action = tapActionFor(unit("working", { permanent: true }), {
      feed: 9,
      gold: 9_999,
      nowMs: NOW,
    });
    expect(action.kind).toBe("refused");
  });
});

describe("timeLeftLabel", () => {
  it("says 'any moment' once due, and for an unparseable date", () => {
    expect(timeLeftLabel(new Date(NOW - 1).toISOString(), NOW)).toBe("any moment");
    expect(timeLeftLabel("not a date", NOW)).toBe("any moment");
  });
});
