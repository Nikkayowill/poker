import { describe, expect, it } from "vitest";
import { phaseOnDeactivate, remainingHoldMs } from "./min-hold-fade";

describe("remainingHoldMs", () => {
  it("counts down as elapsed time grows", () => {
    expect(remainingHoldMs(200, 450)).toBe(250);
  });

  it("never goes negative once the floor has passed", () => {
    expect(remainingHoldMs(9_000, 450)).toBe(0);
  });
});

describe("phaseOnDeactivate", () => {
  it("stays visible when deactivated before the minimum hold elapses", () => {
    expect(phaseOnDeactivate(50, 450, false)).toBe("visible");
  });

  it("starts hiding once the minimum hold has elapsed", () => {
    expect(phaseOnDeactivate(450, 450, false)).toBe("hiding");
  });

  it("skips straight to hidden under reduced motion, even past the floor", () => {
    expect(phaseOnDeactivate(450, 450, true)).toBe("hidden");
  });
});
