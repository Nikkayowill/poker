import { describe, expect, it } from "vitest";
import { liftFor } from "./keyboard-room";

describe("room for a phone's keyboard", () => {
  it("leaves a field alone when the keyboard does not reach it", () => {
    expect(liftFor({ top: 40, bottom: 80 }, 150)).toBe(0);
  });
  it("lifts a covered field until it clears the keyboard", () => {
    expect(liftFor({ top: 180, bottom: 220 }, 150)).toBe(-82);
  });
  it("never lifts a field's top off the screen, however little room is left", () => {
    expect(liftFor({ top: 30, bottom: 200 }, 100)).toBe(-18);
    expect(liftFor({ top: 4, bottom: 200 }, 100)).toBe(0);
  });
});
