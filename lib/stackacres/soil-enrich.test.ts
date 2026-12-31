import { describe, expect, it } from "vitest";
import { STACKACRES_CATALOGUE, STACKACRES_CROPS } from "./catalogue";
import { enrichmentHelps } from "./crop-days";

import {
  ENRICHED_GROWTH_MULTIPLIER,
  enrichedGrowthMultiplier,
  enrichedLine,
  isSoilTileEnriched,
} from "./soil-enrich";

describe("soil enrichment", () => {
  it("an enriched bed grows the next crop in 75% of the time", () => {
    expect(ENRICHED_GROWTH_MULTIPLIER).toBe(0.75);
    expect(enrichedGrowthMultiplier(true)).toBe(0.75);
    expect(enrichedGrowthMultiplier(false)).toBe(1);
    expect(Math.round(60_000 * enrichedGrowthMultiplier(true))).toBe(45_000);
  });

  it("is told as the beans are picked, and names the crops it helps", () => {
    expect(enrichedLine(["carrot", "wheat"])).toBeNull();
    expect(enrichedLine(["green_bean"])).toBe("The beans fed that bed. The next crop there grows faster, if it takes 3 days or more.");
    expect(enrichedLine(["green_bean", "carrot", "green_bean"])).toContain("2 beds");
    for (const crop of STACKACRES_CROPS) expect(enrichmentHelps(crop)).toBe((STACKACRES_CATALOGUE[crop].growDays ?? 0) >= 3);
  });

  it("an absent flag reads as a plain bed", () => {
    expect(isSoilTileEnriched({})).toBe(false);
    expect(isSoilTileEnriched({ enriched: true })).toBe(true);
  });
});
