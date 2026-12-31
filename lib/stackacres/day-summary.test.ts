import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { StackAcresDaySummary } from "@/components/arcade/stackacres/stackacres-day-summary";
import { DayTally, NEW_DAY, type DayTallyData } from "./day-tally";

function recap(changes: Partial<DayTallyData>) {
  return renderToStaticMarkup(createElement(StackAcresDaySummary, {
    data: { ...NEW_DAY, ...changes }, onClose: () => {},
  })).replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
}

describe("the sleep summary", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("keeps the morning harvest count and Wake up on a quiet day", () => {
    const text = recap({});
    expect(text).toContain("Crops ready to harvest 0 Wake up");
    expect(text).not.toMatch(/Gold|Built|watered/);
  });

  it("shows a first sale after reopening only on the same farm and day", () => {
    const stored = new Map<string, string>();
    vi.stubGlobal("window", { localStorage: {
      getItem: (key: string) => stored.get(key) ?? null,
      setItem: (key: string, value: string) => stored.set(key, value),
    } });
    const open = (save: string, day: number) => new DayTally(() => ({ save, day }));
    open("farmer:1", 4).add({ earned: 60 });
    expect(recap(open("farmer:2", 4).get())).toBe(recap({}));
    const text = recap(open("farmer:1", 4).get());
    expect(text).toContain("Today’s tally on this device");
    expect(text).toContain("Gold earned +60 Wake up");
    expect(text).not.toMatch(/Gold spent|Net Gold/);
    expect(recap(open("farmer:1", 5).get())).toBe(recap({}));
  });

  it("keeps building costs separate even when they outweigh the surplus", () => {
    const text = recap({ built: ["Oven"], invested: 500, earned: 60, spent: 35 });
    expect(text).toContain("Built Oven Gold put into the farm 500 Gold earned +60 Gold spent -35 Net Gold before builds +25");
  });

  it.each([[60, "0"], [90, "-30"]] as const)("shows the net after spending %i without builds", (spent, net) => {
    expect(recap({ earned: 60, spent })).toContain(`Net Gold ${net} Wake up`);
  });
});
