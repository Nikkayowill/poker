import { describe, expect, it } from "vitest";
import {
  CROP_FIELDS_UPKEEP_PLOTS,
  HOME_SECTOR,
  HOME_SECTORS,
  SECTOR_IDS,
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
  STACKACRES_LIVESTOCK,
  STACKACRES_STOCK,
  capFor,
  stackacresCapacityMaterials,
  stackacresCapacityPrice,
  type StackAcresLivestock,
  type StackAcresStock,
} from "./catalogue";
// Test-only, and Phaser-free at runtime (that module imports Phaser as a
// TYPE only): the scene's painter table, so overgrowth can be held to what
// can actually be drawn. Same arrangement props.test.ts has with art-props.
import { stockZone } from "./world";
import { ZONE_IDS } from "./zones";

/** A stand-in for a unit snapshot: `unlockedSectors` only ever reads `stock`. */
function owning(...stocks: StackAcresStock[]) {
  return stocks.map((stock) => ({ stock }));
}

describe("the sector ladder", () => {
  it("covers every district exactly once, home first", () => {
    expect([...SECTOR_IDS].sort()).toEqual([...ZONE_IDS].sort());
    expect(SECTOR_IDS[0]).toBe(HOME_SECTOR);
    expect(SECTOR_LADDER).not.toContain(HOME_SECTOR);
    expect(new Set(SECTOR_LADDER).size).toBe(SECTOR_LADDER.length);
  });

  it("names each rung's prerequisite as the rung before it", () => {
    expect(STACKACRES_SECTORS[SECTOR_LADDER[0]].requires).toBeNull();
    for (let i = 1; i < SECTOR_LADDER.length; i += 1) {
      expect(STACKACRES_SECTORS[SECTOR_LADDER[i]].requires).toBe(SECTOR_LADDER[i - 1]);
    }
  });

  it("charges nothing for home and rises with every rung after it", () => {
    expect(STACKACRES_SECTORS[HOME_SECTOR].clearCost).toBe(0);
    expect(STACKACRES_SECTORS[HOME_SECTOR].requiresUnits).toBe(0);
    const costs = SECTOR_LADDER.map((id) => STACKACRES_SECTORS[id].clearCost);
    const units = SECTOR_LADDER.map((id) => STACKACRES_SECTORS[id].requiresUnits);
    for (let i = 1; i < costs.length; i += 1) {
      expect(costs[i]).toBeGreaterThan(costs[i - 1]);
      expect(units[i]).toBeGreaterThan(units[i - 1]);
    }
  });

  it("never asks for more stock than the already-cleared land can hold", () => {
    // The trap this catches: raising a rung's `requiresUnits` past the number
    // of slots the previous rungs actually give you makes it unreachable, and
    // there is no error anywhere to notice that -- the modal just never ticks.
    let reachable = 0;
    for (const id of [...HOME_SECTORS, ...SECTOR_LADDER]) {
      if (!HOME_SECTORS.includes(id)) {
        expect(STACKACRES_SECTORS[id].requiresUnits).toBeLessThanOrEqual(reachable);
      }
      reachable += STACKACRES_STOCK.filter((stock) => stockZone(stock) === id).length * capFor(0);
    }
  });
});

describe("unlockedSectors", () => {
  it("always includes home, even with nothing cleared and nothing owned", () => {
    // Two home sectors since the 2026-09-07 re-lay: the hens moved out of the
    // Farmstead into Hen Haven, and gating the only affordable animal behind
    // Gold would leave a new farm with no first move.
    expect(unlockedSectors([], [])).toEqual([...HOME_SECTORS]);
  });

  it("includes what was explicitly cleared", () => {
    const open = unlockedSectors(["wallow"], []);
    expect(open).toContain("wallow");
    expect(open).not.toContain("oxfields");
  });

  it("treats stock standing in a district as proof that district is yours", () => {
    // The live-farm clause: a player who already keeps cattle keeps Ox Fields
    // without any backfill having to get it right. Crops don't test this any
    // more -- they're zoned to the Farmstead (a HOME sector) since the
    // 2026-09-08 merge, so owning one proves nothing about a paid sector.
    expect(unlockedSectors([], owning("cattle"))).toContain("oxfields");
    expect(unlockedSectors([], owning("pig"))).toContain("wallow");
  });

  it("does not double-count a district both cleared and stocked", () => {
    const open = unlockedSectors(["oxfields"], owning("cattle", "cattle"));
    expect(open.filter((id) => id === "oxfields")).toHaveLength(1);
  });

  it("returns a stable SECTOR_IDS order whatever order the inputs arrive in", () => {
    const a = unlockedSectors(["oxfields", "wallow"], owning("pig"));
    const b = unlockedSectors(["wallow", "oxfields"], owning("pig"));
    expect(a).toEqual(b);
    expect(a).toEqual(SECTOR_IDS.filter((id) => a.includes(id)));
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
    // A player saving up needs the number before they qualify for it.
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

  it("says how many units the player has, not just how many are wanted", () => {
    const check = sectorClearCheck("wallow", { unlocked: [HOME_SECTOR], unitCount: 1 });
    const line = check.requirements.find((requirement) => requirement.label.includes("going"));
    expect(line?.label).toContain("you have 1");
  });
});

describe("unlockedPlotCount", () => {
  // `cropFieldsUnlocked: false` throughout except the one test that varies
  // it on purpose -- see that function's own header on why the flag has to
  // be passed at all: `farmstead` never leaves the unlocked list (it is a
  // HOME sector), so every crop kind's slots would otherwise count against a
  // farm that has never spent the Gold to unlock the Crop Fields.
  it("counts only slots standing on cleared ground", () => {
    // Home is the Hen Coop's own three free slots, which is exactly the free
    // base -- so a brand-new farm owes nothing. Those slots stand at Hen Haven
    // now rather than in the Farmstead's yard, so the count is over both home
    // sectors; the number it produces is unchanged.
    const home = unlockedPlotCount([...HOME_SECTORS], {}, false);
    expect(home).toBe(capFor(0));
    // Exactly the free base, so a brand-new farm owes nothing. The fee itself
    // now lives in ./upkeep.ts; upkeep.test.ts holds that half.
    expect(home).toBe(STACKACRES_UPKEEP_FREE_PLOTS);
  });

  it("does not charge for sheep or cattle", () => {
    // Keeping a sheep or a cow opens the Fold or the Cattle Pasture, and
    // that must not move the fee, nor must the pen slots bought for them.
    const home = unlockedPlotCount([...HOME_SECTORS], {}, false);
    expect(unlockedPlotCount([...HOME_SECTORS, "wallow", "oxfields"], { pig: 3, cattle: 3 }, false)).toBe(home);
  });

  it("grows as capacity is bought on cleared ground", () => {
    const before = unlockedPlotCount([...HOME_SECTORS], {}, false);
    const after = unlockedPlotCount([...HOME_SECTORS], { hen: 2 }, false);
    expect(after).toBe(before + 2);
  });

  it("ignores capacity bought for a kind whose land is still wild", () => {
    // Nothing stops a player having capacity rows from before the land was
    // gated; they must not be billed for slots they cannot reach.
    expect(unlockedPlotCount([HOME_SECTOR], { cattle: 3 }, false)).toBe(
      unlockedPlotCount([HOME_SECTOR], {}, false),
    );
  });

  it("charges Crop Fields as one flat sector, not once per crop kind, only once its standalone flag is set", () => {
    // The regression this guards: the Farmstead is a HOME sector and never
    // leaves the unlocked list, so a naive sector-only check would count
    // Crop Fields against a farm that has never unlocked them at all (see
    // ./crop-fields.ts). Flat, not `STACKACRES_CROPS.length * capFor(0)`:
    // crops are uncapped, so there is no per-kind capacity left to charge
    // for, and scaling by the catalogue's own size is what ran the fee to
    // 8,314 Gold/day before a single crop was planted (see this function's
    // own header).
    const locked = unlockedPlotCount([...HOME_SECTORS], {}, false);
    const unlocked = unlockedPlotCount([...HOME_SECTORS], {}, true);
    expect(unlocked).toBe(locked + CROP_FIELDS_UPKEEP_PLOTS);
  });
});

describe("what a land clear costs", () => {
  it("costs more Gold the further out the land is", () => {
    for (let i = 1; i < SECTOR_LADDER.length; i += 1) {
      expect(STACKACRES_SECTORS[SECTOR_LADDER[i]].clearCost).toBeGreaterThan(
        STACKACRES_SECTORS[SECTOR_LADDER[i - 1]].clearCost,
      );
    }
  });
});

describe("what a pen slot costs in materials", () => {
  it("asks every kind for timber, and the dearer the stock the more of it", () => {
    const wood = (stock: StackAcresLivestock) =>
      stackacresCapacityMaterials(stock).find((material) => material.item === "wood")?.quantity ?? 0;
    for (const stock of STACKACRES_LIVESTOCK) expect(wood(stock)).toBeGreaterThan(0);
    const byPrice = [...STACKACRES_LIVESTOCK].sort(
      (a, b) => stackacresCapacityPrice(a) - stackacresCapacityPrice(b),
    );
    for (let i = 1; i < byPrice.length; i += 1) {
      expect(wood(byPrice[i])).toBeGreaterThan(wood(byPrice[i - 1]));
    }
  });

  // Repeatable, unlike every other material cost in the game: nine slots
  // across the three kinds. That is the whole point -- it is what keeps the
  // trees worth chopping once the Mill and the Loom are up. Stone cannot do
  // this job because its boulders are shared by every player on the server.
  it("never asks for Stone, because a pen slot is bought again and again", () => {
    for (const stock of STACKACRES_LIVESTOCK) {
      for (const material of stackacresCapacityMaterials(stock)) {
        expect(material.item).toBe("wood");
      }
    }
  });
});
