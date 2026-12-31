import { describe, expect, it } from "vitest";
import { STACKACRES_CATALOGUE, STACKACRES_CROPS } from "./catalogue";
import { STACKACRES_YIELDS } from "./items";
import { plantingLine, plantingOutlook, plantingWarning } from "./planting-outlook";
import { cropStress } from "./weather";

const YEAR = Array.from({ length: 56 }, (_, day) => day);

describe("what a seed would do outdoors today", () => {
  it("has nothing to warn of when a crop is in season and the weather holds", () => {
    const day = YEAR.find((d) => cropStress("farm", "wheat", d, 14) === 0) ?? 0;
    const outlook = plantingOutlook("farm", "wheat", day);
    expect(outlook).toMatchObject({ slower: 0, losesOne: false, days: STACKACRES_CATALOGUE.wheat.growDays });
    expect(plantingWarning(outlook)).toBeNull();
    expect(plantingLine(outlook)).toMatch(/^Ready in \d+ days?\.$/);
  });

  it("says how much longer a tomato takes in winter", () => {
    const outlook = plantingOutlook("farm", "tomato", 42);
    expect(outlook.inSeason).toBe(false);
    expect(outlook.slower).toBeGreaterThan(0);
    expect(plantingLine(outlook)).toContain("longer than in season");
    expect(plantingWarning(outlook)).not.toBeNull();
  });

  it("warns of weather only for a crop that has one to lose", () => {
    const outlooks = ["a", "b", "c", "d"].flatMap((farm) => STACKACRES_CROPS.flatMap((crop) => YEAR.map((day) => ({ crop, ...plantingOutlook(farm, crop, day) }))));
    const losing = outlooks.filter((outlook) => outlook.losesOne);
    expect(losing.length).toBeGreaterThan(0);
    for (const outlook of losing) {
      expect(STACKACRES_YIELDS[outlook.crop].quantity).toBeGreaterThan(1);
      expect(plantingWarning(outlook)).toBe("risky");
    }
  });
});
