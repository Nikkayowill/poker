import { describe, expect, it } from "vitest";
import { AWAKE_FOR_MS, shouldStayAwake } from "./wake";

describe("keeping the screen awake", () => {
  it("holds it while the farm is showing and was touched lately", () => {
    expect(shouldStayAwake(10_000, 0, true)).toBe(true);
  });
  it("lets a phone left alone go to sleep", () => {
    expect(shouldStayAwake(AWAKE_FOR_MS, 0, true)).toBe(false);
  });
  it("never holds it for a tab that is not showing", () => {
    expect(shouldStayAwake(1_000, 0, false)).toBe(false);
  });
});
