import { describe, expect, it } from "vitest";
import { STACKACRES_CATALOGUE } from "./catalogue";
import { STACKACRES_DAY_MS } from "./clock";

describe("StackAcres early crop loop", () => {
  it("keeps a crop's nominal duration in step with its days, and animals in real time", () => {
    expect(STACKACRES_CATALOGUE.carrot.durationMs).toBe(2 * STACKACRES_DAY_MS);
    expect(STACKACRES_CATALOGUE.hen.growDays).toBeNull();
    expect(STACKACRES_CATALOGUE.hen.durationMs).toBe(15 * 60 * 1000);
  });
});
