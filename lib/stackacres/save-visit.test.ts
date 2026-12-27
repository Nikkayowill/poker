import { describe, expect, it } from "vitest";
import { neverPlayed } from "./save-visit";

const first = { exists: true, name: null, lastPlayedAt: null, farmRevision: 0 };

describe("a farm nobody has played", () => {
  it("counts an empty slot, and the first slot of a new player", () => {
    expect(neverPlayed({ ...first, exists: false })).toBe(true);
    expect(neverPlayed(first)).toBe(true);
  });

  it("doesn't count a farm that was opened, worked or named", () => {
    expect(neverPlayed({ ...first, lastPlayedAt: "2026-12-01T00:00:00.000Z" })).toBe(false);
    expect(neverPlayed({ ...first, farmRevision: 3 })).toBe(false);
    expect(neverPlayed({ ...first, name: "Maple Hollow" })).toBe(false);
  });
});
