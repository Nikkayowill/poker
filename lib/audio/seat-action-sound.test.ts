import { describe, expect, it } from "vitest";
import { soundForSeatAction } from "./seat-action-sound";

describe("soundForSeatAction", () => {
  it.each([
    ["Timed out · Fold", "fold"],
    ["Timed out · Check", "check"],
  ])("%s sounds the same as choosing it", (label, expected) => {
    expect(soundForSeatAction(label)).toBe(expected);
  });

  it("stays silent for a posted blind, which the chip sound already covers", () => {
    expect(soundForSeatAction("Small blind · 5")).toBeNull();
    expect(soundForSeatAction("Big blind · 10")).toBeNull();
  });

  it("stays silent for a seat that has not acted", () => {
    expect(soundForSeatAction(null)).toBeNull();
    expect(soundForSeatAction("")).toBeNull();
  });
});
