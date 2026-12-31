import { describe, expect, it } from "vitest";
import { stackacresExchangeDay, untilNextExchangeDay } from "./exchange";

describe("stackacresExchangeDay", () => {
  it("is UTC, matching the daily grant rather than the device", () => {
    expect(stackacresExchangeDay(new Date("2026-09-01T00:00:00.000Z"))).toBe("2026-09-01");
    expect(stackacresExchangeDay(new Date("2026-09-01T23:59:59.999Z"))).toBe("2026-09-01");
    expect(stackacresExchangeDay(new Date("2026-09-02T00:00:00.000Z"))).toBe("2026-09-02");
  });

  it("rolls over at the exact UTC millisecond, not a moment before or after", () => {
    expect(stackacresExchangeDay(new Date("2026-09-01T23:59:59.999Z"))).toBe("2026-09-01");
    expect(stackacresExchangeDay(new Date("2026-09-02T00:00:00.000Z"))).toBe("2026-09-02");
  });
});

describe("untilNextExchangeDay", () => {
  it("counts to the moment the day turns, rounding up so it is never promised early", () => {
    expect(untilNextExchangeDay(new Date("2026-12-30T00:00:00.000Z"))).toBe("about 24 real hours");
    expect(untilNextExchangeDay(new Date("2026-12-30T18:30:00.000Z"))).toBe("about 6 real hours");
    expect(untilNextExchangeDay(new Date("2026-12-30T23:59:59.999Z"))).toBe("about 1 real hour");
    expect(stackacresExchangeDay(new Date("2026-12-31T00:00:00.000Z"))).toBe("2026-12-31");
  });
});
