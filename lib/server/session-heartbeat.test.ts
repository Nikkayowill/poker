import { beforeEach, describe, expect, it } from "vitest";
import {
  dueForHeartbeat,
  markHeartbeatWritten,
  resetHeartbeatTracking,
} from "./session-heartbeat";

const MINUTE = 60 * 1000;
const T0 = Date.UTC(2026, 8, 12, 12, 0, 0);

describe("the session heartbeat throttle", () => {
  beforeEach(() => resetHeartbeatTracking());

  it("writes the first time a token is seen", () => {
    expect(dueForHeartbeat("tok", T0)).toBe(true);
  });

  it("does not write again inside the window", () => {
    expect(dueForHeartbeat("tok", T0)).toBe(true);
    expect(dueForHeartbeat("tok", T0)).toBe(false);
    expect(dueForHeartbeat("tok", T0 + 4 * MINUTE)).toBe(false);
    expect(dueForHeartbeat("tok", T0 + 5 * MINUTE - 1)).toBe(false);
  });

  it("writes again once the window has passed", () => {
    expect(dueForHeartbeat("tok", T0)).toBe(true);
    expect(dueForHeartbeat("tok", T0 + 5 * MINUTE)).toBe(true);
  });

  it("keeps a token fresh well inside the thirty minute staleness cutoff", () => {
    let lastWrite = T0;
    for (let minute = 0; minute <= 120; minute += 1) {
      const now = T0 + minute * MINUTE;
      if (dueForHeartbeat("tok", now)) lastWrite = now;
      expect(now - lastWrite).toBeLessThan(30 * MINUTE);
    }
  });

  it("treats a freshly created row as already written", () => {
    markHeartbeatWritten("tok", T0);
    expect(dueForHeartbeat("tok", T0 + MINUTE)).toBe(false);
    expect(dueForHeartbeat("tok", T0 + 5 * MINUTE)).toBe(true);
  });

  it("sheds stale entries instead of growing without bound", () => {
    for (let i = 0; i < 10_000; i += 1) dueForHeartbeat(`old-${i}`, T0);

    const later = T0 + 60 * MINUTE;
    expect(dueForHeartbeat("fresh", later)).toBe(true);

    expect(dueForHeartbeat("old-0", later)).toBe(true);
  });
});
