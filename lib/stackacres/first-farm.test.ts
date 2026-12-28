import { describe, expect, it } from "vitest";
import { introOwed, neverPlayed, openingStep } from "./intro";

const slot = (over: Partial<{ exists: boolean; lastPlayedAt: string | null; farmRevision: number }> = {}) => ({
  exists: true, lastPlayedAt: null, farmRevision: 0, ...over,
});

describe("a farm nobody has played", () => {
  it("counts the farm an account is made with as new", () => {
    expect(neverPlayed(slot())).toBe(true);
    expect(neverPlayed(slot({ exists: false }))).toBe(true);
  });

  it("does not count a farm that has been opened, or one with work saved on it", () => {
    expect(neverPlayed(slot({ lastPlayedAt: "2026-12-20T00:00:00Z" }))).toBe(false);
    expect(neverPlayed(slot({ farmRevision: 3 }))).toBe(false);
  });

  it("opens with the farmer and then the film", () => {
    const moviePending = introOwed({ newFarm: neverPlayed(slot()), replay: false, off: false });
    const at = { settled: true, chosen: false, newSlot: true, requestCreator: false, off: false, moviePending };
    expect(openingStep({ ...at, creatorClosed: false })).toBe("creator");
    expect(openingStep({ ...at, creatorClosed: true })).toBe("movie");
  });
});
