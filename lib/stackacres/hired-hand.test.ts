import { describe, expect, it } from "vitest";

import {
  bedsEarnPerFarmDay,
  HIRED_HAND_BEDS_PER_PASS,
  HIRED_HAND_BEDS_TO_HIRE,
  HIRED_HAND_DAILY_WAGE,
  hiredHandTerms,
  HIRED_HAND_CHORES_EVERY_MS,
  hiredHandChoresDue,
  hiredHandWageDue,
  pickHiredHandChores,
} from "./hired-hand";
import type { StackAcresStock } from "./catalogue";

const NOW = new Date("2026-10-04T12:00:00.000Z");
const ago = (ms: number) => new Date(NOW.getTime() - ms).toISOString();
const ahead = (ms: number) => new Date(NOW.getTime() + ms).toISOString();
const MIN = 60_000;
const DAY = 100;

interface RowOver {
  stock?: StackAcresStock;
  startedAt?: string;
  readyAt?: string;
  lastWateredAt?: string | null;
  lastFedAt?: string | null;
  daysGrown?: number;
  wateredDay?: number | null;
}

function row(id: string, over: RowOver = {}) {
  const lastWateredAt = over.lastWateredAt === undefined ? ago(2 * MIN) : over.lastWateredAt;
  return {
    id,
    status: "working" as const,
    stock: over.stock ?? ("carrot" as StackAcresStock),
    startedAt: over.startedAt ?? ago(2 * MIN),
    readyAt: over.readyAt ?? ahead(3 * MIN),
    lastFedAt: over.lastFedAt ?? null,
    lastWateredAt,
    growDays: 2,
    daysGrown: over.daysGrown ?? 1,
    settledDay: DAY,
    wateredDay: over.wateredDay === undefined ? (lastWateredAt === null ? null : DAY) : over.wateredDay,
  };
}

describe("hired hand wage", () => {
  it("is due once the game day moves past the last one paid", () => {
    expect(hiredHandWageDue(100, 100)).toBe(false);
    expect(hiredHandWageDue(100, 101)).toBe(true);
    expect(hiredHandWageDue(100, 140)).toBe(true);
  });
});

describe("hired hand chores timing", () => {
  it("waits the full interval between passes", () => {
    const at = NOW.getTime();
    expect(hiredHandChoresDue(at, at + HIRED_HAND_CHORES_EVERY_MS - 1)).toBe(false);
    expect(hiredHandChoresDue(at, at + HIRED_HAND_CHORES_EVERY_MS)).toBe(true);
  });
});

describe("pickHiredHandChores", () => {
  it("waters unwatered seed first, then harvests what is ripe", () => {
    const rows = [
      row("ripe", { daysGrown: 2, startedAt: ago(6 * MIN), lastWateredAt: ago(6 * MIN) }),
      row("seed", { daysGrown: 0, lastWateredAt: null, startedAt: ago(MIN) }),
      row("growing"),
    ];
    expect(pickHiredHandChores(rows, DAY, new Set())).toEqual({ water: ["seed"], harvest: ["ripe"] });
  });

  it("does at most a pass's worth of beds, oldest first", () => {
    const seeds = Array.from({ length: 6 }, (_, i) => row(`seed-${i}`, { daysGrown: 0, lastWateredAt: null, startedAt: ago((i + 1) * MIN) }));
    const ripe = row("ripe", { daysGrown: 2, startedAt: ago(6 * MIN), lastWateredAt: ago(6 * MIN) });
    const picked = pickHiredHandChores([...seeds, ripe], DAY, new Set());
    expect(picked.water).toEqual(["seed-5", "seed-4", "seed-3", "seed-2"]);
    expect(picked.water).toHaveLength(HIRED_HAND_BEDS_PER_PASS);
    expect(picked.harvest).toEqual([]);
  });

  it("leaves animals and sprinkled beds alone", () => {
    const rows = [
      row("hen", { stock: "hen" as StackAcresStock, lastWateredAt: null, lastFedAt: ago(MIN), readyAt: ago(MIN), startedAt: ago(10 * MIN) }),
      row("piped", { daysGrown: 0, lastWateredAt: null, startedAt: ago(MIN) }),
    ];
    expect(pickHiredHandChores(rows, DAY, new Set(["piped"]))).toEqual({ water: [], harvest: [] });
  });
});

describe("what he costs, said before he is hired", () => {
  const carrots = (count: number, permanent = false) =>
    Array.from({ length: count }, () => ({ stock: "carrot" as StackAcresStock, yieldQuantity: 3, growDays: 2, permanent }));

  it("counts what a bed brings in a farm day, less its seed", () => {
    // 3 carrots at 5, less a 1 Gold seed, over 2 farm days.
    expect(bedsEarnPerFarmDay(carrots(10))).toBe(70);
    expect(bedsEarnPerFarmDay(carrots(10, true))).toBe(75);
    expect(bedsEarnPerFarmDay([{ stock: "hen", yieldQuantity: 4, growDays: null, permanent: true }])).toBe(0);
  });
  it("says so when the fewest beds he signs on for earn less than his wage", () => {
    expect(bedsEarnPerFarmDay(carrots(HIRED_HAND_BEDS_TO_HIRE))).toBeLessThan(HIRED_HAND_DAILY_WAGE);
    expect(hiredHandTerms(carrots(HIRED_HAND_BEDS_TO_HIRE)).join(" ")).toContain("about 42 a farm day, sold as they are. That is less than he costs.");
    expect(hiredHandTerms(carrots(12)).join(" ")).not.toContain("less than he costs");
    expect(hiredHandTerms([]).join(" ")).toContain("Nothing is growing");
  });
  it("names the farm day, never a bare day", () => {
    expect(hiredHandTerms([]).join(" ")).toContain("45 Gold a farm day, about 15 real minutes.");
  });
});
