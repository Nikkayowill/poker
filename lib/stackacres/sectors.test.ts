import { describe, expect, it } from "vitest";
import {
  CROP_FIELDS_UPKEEP_PLOTS,
  HOME_SECTOR,
  HOME_SECTORS,
  SECTOR_LADDER,
  STACKACRES_SECTORS,
  sectorClearCheck,
  sectorLabel,
  unlockedPlotCount,
  unlockedSectors,
  type SectorId,
} from "./sectors";
import { STACKACRES_UPKEEP_FREE_PLOTS } from "./upkeep";
import {
  capFor,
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
    expect(check.alreadyOpen).toBe(true);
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
  it("counts only slots standing on cleared ground", () => {
    const home = unlockedPlotCount([...HOME_SECTORS], {}, false);
    expect(home).toBe(capFor(0));
    expect(home).toBe(STACKACRES_UPKEEP_FREE_PLOTS);
  });

  it("does not charge for sheep or cattle", () => {
    const home = unlockedPlotCount([...HOME_SECTORS], {}, false);
    expect(unlockedPlotCount([...HOME_SECTORS, "wallow", "oxfields"], { pig: 3, cattle: 3 }, false)).toBe(home);
  });

  it("ignores capacity bought for a kind whose land is still wild", () => {
    expect(unlockedPlotCount([HOME_SECTOR], { cattle: 3 }, false)).toBe(
      unlockedPlotCount([HOME_SECTOR], {}, false),
    );
  });

  it("charges Crop Fields as one flat sector, not once per crop kind, only once its standalone flag is set", () => {
    // Regression guard: the Farmstead is never locked, so a sector-only check would bill Crop Fields to a farm
    // that never opened them.
    const locked = unlockedPlotCount([...HOME_SECTORS], {}, false);
    const unlocked = unlockedPlotCount([...HOME_SECTORS], {}, true);
    expect(unlocked).toBe(locked + CROP_FIELDS_UPKEEP_PLOTS);
  });
});

