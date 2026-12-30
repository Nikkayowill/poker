import { describe, expect, it } from "vitest";
import {
  HOME_SECTOR,
  SECTOR_LADDER,
  STACKACRES_SECTORS,
  sectorClearCheck,
  sectorLabel,
  unlockedSectors,
  type SectorId,
} from "./sectors";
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
