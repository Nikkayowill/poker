import { describe, expect, it } from "vitest";
import {
  TAP_FOOT,
  tapPassesThrough,
} from "./see-through";

describe("tapPassesThrough", () => {
  it("lets a tap through a faded crown to the bed behind it", () => {
    expect(tapPassesThrough(true, 200, 170)).toBe(true);
  });

  it("still catches a tap on the foot it stands on", () => {
    expect(tapPassesThrough(true, 200, 200 - TAP_FOOT + 2)).toBe(false);
  });
});
