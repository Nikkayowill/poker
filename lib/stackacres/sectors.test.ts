import { describe, expect, it } from "vitest";
import {
  CROP_FIELDS_UPKEEP_PLOTS,
  HOME_SECTOR,
  SECTOR_LADDER,
  STACKACRES_SECTORS,
  sectorClearCheck,
  sectorLabel,
  unlockedPlotCount,
  unlockedSectors,
  type SectorId,
} from "./sectors";
import { STACKACRES_UPKEEP_FREE_PLOTS, stackacresUpkeepFee } from "./upkeep";
import {
  type StackAcresStock,
} from "./catalogue";

function owning(...stocks: StackAcresStock[]) {
  return stocks.map((stock) => ({ stock }));
}

describe("unlockedSectors", () => {
  it("includes what was explicitly cleared", () => {
    const open = unlockedSectors(["wallow"], []);
    expect(open).toContain("wallow");
    expect(open).not.toContain("oxfields");
  });

  it("treats stock standing in a district as proof that district is yours", () => {
    // The live-farm clause: a player who already keeps cattle keeps Ox Fields without any backfill having to get
    // it right.
    expect(unlockedSectors([], owning("cattle"))).toContain("oxfields");
    expect(unlockedSectors([], owning("pig"))).toContain("wallow");
  });

  it("does not double-count a district both cleared and stocked", () => {
    const open = unlockedSectors(["oxfields"], owning("cattle", "cattle"));
    expect(open.filter((id) => id === "oxfields")).toHaveLength(1);
  });
});

describe("sectorClearCheck", () => {
  const noUnits = { unlocked: [HOME_SECTOR] as SectorId[], unitCount: 0 };

  it("reports land you already hold as nothing to buy", () => {
    const check = sectorClearCheck("farmstead", noUnits);
    expect(check.ok).toBe(false);
    expect(check.requirements).toEqual([]);
  });

  it("quotes the price even when the requirements are not met yet", () => {
    const check = sectorClearCheck("wallow", noUnits);
    expect(check.ok).toBe(false);
    expect(check.cost).toBe(STACKACRES_SECTORS.wallow.clearCost);
    expect(check.requirements.some((requirement) => !requirement.met)).toBe(true);
  });

  it("opens the first rung once enough stock is going", () => {
    const check = sectorClearCheck("wallow", {
      unlocked: [HOME_SECTOR],
      unitCount: STACKACRES_SECTORS.wallow.requiresUnits,
    });
    expect(check.ok).toBe(true);
    expect(check.requirements.every((requirement) => requirement.met)).toBe(true);
  });

  it("holds a later rung shut until the one before it is cleared", () => {
    const plenty = { unlocked: [HOME_SECTOR] as SectorId[], unitCount: 99 };
    const second = SECTOR_LADDER[1];
    const blocked = sectorClearCheck(second, plenty);
    expect(blocked.ok).toBe(false);
    expect(blocked.requirements[0].label).toContain(sectorLabel(SECTOR_LADDER[0]));

    const open = sectorClearCheck(second, {
      unlocked: [HOME_SECTOR, SECTOR_LADDER[0]],
      unitCount: 99,
    });
    expect(open.ok).toBe(true);
  });
});

describe("unlockedPlotCount", () => {
  const hen = { stock: "hen" } as const;

  it("counts the hen pen once a hen lives there, however many there are", () => {
    expect(unlockedPlotCount([], false)).toBe(0);
    expect(unlockedPlotCount([hen], false)).toBe(STACKACRES_UPKEEP_FREE_PLOTS);
    expect(unlockedPlotCount([hen, hen, hen, hen], false)).toBe(STACKACRES_UPKEEP_FREE_PLOTS);
  });

  it("does not charge for herd or market animals, or for crops", () => {
    expect(unlockedPlotCount([{ stock: "pig" }, { stock: "cattle" }, { stock: "hog" }, { stock: "steer" }, { stock: "carrot" }], false)).toBe(0);
  });

  it("charges Crop Fields as one flat sector, only once its standalone flag is set", () => {
    expect(unlockedPlotCount([], true)).toBe(CROP_FIELDS_UPKEEP_PLOTS);
    expect(unlockedPlotCount([hen], true)).toBe(STACKACRES_UPKEEP_FREE_PLOTS + CROP_FIELDS_UPKEEP_PLOTS);
  });

  it("starts the land fee only when a farm has both hens and an open crop field", () => {
    const fee = (units: readonly (typeof hen)[], field: boolean) => stackacresUpkeepFee(unlockedPlotCount(units, field));
    expect([fee([], false), fee([hen], false), fee([], true)]).toEqual([0, 0, 0]);
    expect(fee([hen], true)).toBe(130);
  });
});
