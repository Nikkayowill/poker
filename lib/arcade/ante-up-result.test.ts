import { describe, expect, it } from "vitest";
import { anteUpResultLine } from "./ante-up-result";

// The boards once celebrated any payout above zero, including wins that still cost the player Gold.
describe("anteUpResultLine", () => {
  it("reports profit as the net, not the gross payout", () => {
    const result = anteUpResultLine(1000, 2500);
    expect(result.net).toBe(1500);
    expect(result.profited).toBe(true);
    expect(result.label).toContain("1,500");
  });

  it("does not call a sub-1x win a profit", () => {
    const result = anteUpResultLine(1000, 600);
    expect(result.profited).toBe(false);
    expect(result.net).toBe(-400);
  });

  it("names both halves of a sub-1x win so it cannot read as a gain", () => {
    const { label } = anteUpResultLine(1000, 600);
    expect(label).toContain("600");
    expect(label).toContain("400");
    expect(label).not.toContain("+");
  });

  it("never claims a profit on free practice, won or lost", () => {
    expect(anteUpResultLine(0, 0).profited).toBe(false);
    expect(anteUpResultLine(0, 0).net).toBe(0);
    expect(anteUpResultLine(0, 0).label).toContain("Practice");
  });
});
