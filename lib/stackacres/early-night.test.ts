import { describe, expect, it } from "vitest";
import { earlyNight } from "./early-night";

type Unit = Parameters<typeof earlyNight>[1][number];
const bed = (over: Partial<Unit> = {}): Unit => ({ stock: "radish", state: "working", daysGrown: 0, ...over });

describe("the one early bedtime", () => {
  it("opens at noon and hands over to the usual bedtime at six", () => {
    expect([9, 11.9, 12, 17.9, 18, 2].map((hour) => earlyNight(hour, [bed()]))).toEqual([false, false, true, true, false, false]);
  });

  it("waits for every bed to be sown today and need nothing more", () => {
    expect(earlyNight(13, [])).toBe(false);
    expect(earlyNight(13, [bed({ stock: "hen", state: "working" })])).toBe(false);
    expect(earlyNight(13, [bed(), bed({ state: "dry" })])).toBe(false);
    expect(earlyNight(13, [bed(), bed({ state: "ready" })])).toBe(false);
    expect(earlyNight(13, [bed({ stock: "wheat", daysGrown: 1 })])).toBe(false);
  });
});
