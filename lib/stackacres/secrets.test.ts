import { describe, expect, it } from "vitest";
import { secretZoneAttemptKey } from "./secrets";

describe("ledger keys", () => {
  it("builds a stable, zone-and-day-scoped attempt key", () => {
    expect(secretZoneAttemptKey("wishing-well", "2026-09-04")).toBe(
      "secret-attempt:wishing-well:2026-09-04",
    );
    expect(secretZoneAttemptKey("loose-board", "2026-09-04")).not.toBe(
      secretZoneAttemptKey("wishing-well", "2026-09-04"),
    );
    expect(secretZoneAttemptKey("wishing-well", "2026-09-05")).not.toBe(
      secretZoneAttemptKey("wishing-well", "2026-09-04"),
    );
  });
});
