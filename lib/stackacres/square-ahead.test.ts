import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { type AheadPlan, createSquareAhead, planReader, samePlan } from "@/components/arcade/stackacres/square-ahead";
import type { FrontProbe } from "@/components/arcade/stackacres/world-contract";
import { NO_PLAN } from "./smart-action";

const square = (tx: number) => ({ square: { tile: { tx, ty: 0 } }, world: null }) as unknown as FrontProbe;
const dig: AheadPlan = { smart: { ...NO_PLAN, kind: "dig", word: "Dig" }, live: new Set(["hoe"]) };
const water: AheadPlan = { smart: { ...NO_PLAN, kind: "water", word: "Water" }, live: new Set(["can"]) };
const copy = (plan: AheadPlan): AheadPlan => ({ smart: { ...plan.smart }, live: new Set(plan.live) });
const txOf = (probe: FrontProbe | null) => (probe as unknown as { square: { tile: { tx: number } } }).square.tile.tx;

describe("the square ahead of the farmer", () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });

  it("tells the screen after the map's frame, once, however many squares went by, and reads as new meanwhile", () => {
    const ahead = createSquareAhead();
    const listener = vi.fn();
    ahead.subscribe(listener);
    ahead.set(square(1));
    ahead.set(square(2));
    expect(listener).not.toHaveBeenCalled();
    expect(txOf(ahead.get())).toBe(2);
    vi.runAllTimers();
    expect(listener).toHaveBeenCalledTimes(1);
    ahead.set(square(3));
    vi.runAllTimers();
    expect(listener).toHaveBeenCalledTimes(2);
  });

  it("hands back the same plan, not a copy, for a new square where the Use key would do the same", () => {
    const ahead = createSquareAhead();
    const read = planReader(ahead, () => copy(dig));
    ahead.set(square(1));
    const first = read();
    ahead.set(square(2));
    expect(read()).toBe(first);
  });

  it("hands back a new plan as soon as a square changes what the key does", () => {
    const ahead = createSquareAhead();
    const read = planReader(ahead, (probe) => copy(txOf(probe) < 5 ? dig : water));
    ahead.set(square(4));
    expect(read().smart.word).toBe("Dig");
    ahead.set(square(5));
    expect(read().smart.word).toBe("Water");
    ahead.set(square(4));
    expect(read().smart.word).toBe("Dig");
  });

  it("plans for where he is now when the farm changes, though earlier squares caused no render", () => {
    const ahead = createSquareAhead();
    const before = planReader(ahead, () => copy(dig));
    ahead.set(square(1));
    before();
    ahead.set(square(9));
    before();
    const asked: number[] = [];
    const after = planReader(ahead, (probe) => { asked.push(txOf(probe)); return copy(water); });
    expect(after().smart.word).toBe("Water");
    expect(asked).toEqual([9]);
  });

  it("works a square out once however often it is read", () => {
    const ahead = createSquareAhead();
    const plan = vi.fn(() => copy(dig));
    const read = planReader(ahead, plan);
    ahead.set(square(1));
    read(); read(); read();
    expect(plan).toHaveBeenCalledTimes(1);
  });

  it("tells every plan apart that would look or act differently", () => {
    expect(samePlan(dig, copy(dig))).toBe(true);
    for (const change of [{ kind: "none" }, { tier: 2 }, { tool: "hoe" }, { world: true }, { word: "x" }, { icon: "axe" }]) {
      expect(samePlan(dig, { ...dig, smart: { ...dig.smart, ...change } as AheadPlan["smart"] }), JSON.stringify(change)).toBe(false);
    }
    expect(samePlan(dig, { ...dig, live: new Set(["can"]) })).toBe(false);
    expect(samePlan(dig, { ...dig, live: new Set(["hoe", "can"]) })).toBe(false);
  });

  it("stops telling a listener that has left", () => {
    const ahead = createSquareAhead();
    const listener = vi.fn();
    const leave = ahead.subscribe(listener);
    ahead.set(square(1));
    vi.runAllTimers();
    leave();
    ahead.set(square(2));
    vi.runAllTimers();
    expect(listener).toHaveBeenCalledTimes(1);
  });
});
