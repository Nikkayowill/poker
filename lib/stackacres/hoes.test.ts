import { describe, expect, it } from "vitest";
import {
  HOE_ROW_MAX,
  STACKACRES_EQUIPMENT_DEFS,
  canRowLength,
  hoeRowLength,
  isStraightRow,
  ownedStackAcresEquipment,
  tilesAhead,
  workableRun,
} from "./hoes";

describe("tilesAhead", () => {
  it("starts on the front bed and runs the way he faces", () => {
    expect(tilesAhead({ tx: 3, ty: 4 }, "right", 3)).toEqual([
      { tx: 3, ty: 4 },
      { tx: 4, ty: 4 },
      { tx: 5, ty: 4 },
    ]);
    expect(tilesAhead({ tx: 3, ty: 4 }, "up", 2)).toEqual([
      { tx: 3, ty: 4 },
      { tx: 3, ty: 3 },
    ]);
    expect(tilesAhead({ tx: 0, ty: 0 }, "left", 2)).toEqual([
      { tx: 0, ty: 0 },
      { tx: -1, ty: 0 },
    ]);
    expect(tilesAhead({ tx: 0, ty: 0 }, "down", 2)).toEqual([
      { tx: 0, ty: 0 },
      { tx: 0, ty: 1 },
    ]);
  });

});

describe("workableRun", () => {
  it("stops at the first bed that cannot be worked, so the row stays unbroken", () => {
    const row = tilesAhead({ tx: 0, ty: 0 }, "right", 6);
    expect(workableRun(row, (tile) => tile.tx !== 3)).toEqual(row.slice(0, 3));
  });

  it("is empty when the front bed cannot be worked", () => {
    expect(workableRun(tilesAhead({ tx: 0, ty: 0 }, "right", 6), (tile) => tile.tx !== 0)).toEqual([]);
  });
});

describe("isStraightRow", () => {
  it("takes an unbroken row along either axis, in any order", () => {
    expect(isStraightRow(tilesAhead({ tx: 2, ty: 2 }, "right", 4))).toBe(true);
    expect(isStraightRow(tilesAhead({ tx: 2, ty: 2 }, "up", 5))).toBe(true);
    expect(isStraightRow([{ tx: 5, ty: 1 }, { tx: 3, ty: 1 }, { tx: 4, ty: 1 }])).toBe(true);
  });

  it("refuses beds off the line", () => {
    expect(isStraightRow([{ tx: 0, ty: 0 }, { tx: 1, ty: 1 }])).toBe(false);
    expect(isStraightRow([{ tx: 0, ty: 0 }, { tx: 1, ty: 0 }, { tx: 2, ty: 1 }])).toBe(false);
  });

  it("refuses a gap or a bed named twice", () => {
    expect(isStraightRow([{ tx: 0, ty: 0 }, { tx: 2, ty: 0 }])).toBe(false);
    expect(isStraightRow([{ tx: 0, ty: 0 }, { tx: 0, ty: 0 }])).toBe(false);
    expect(isStraightRow([{ tx: 0, ty: 0 }, { tx: 1, ty: 0 }, { tx: 1, ty: 0 }])).toBe(false);
  });

  it("refuses one bed and anything past the longest row", () => {
    expect(isStraightRow([{ tx: 0, ty: 0 }])).toBe(false);
    expect(isStraightRow(tilesAhead({ tx: 0, ty: 0 }, "right", HOE_ROW_MAX))).toBe(true);
    expect(isStraightRow(tilesAhead({ tx: 0, ty: 0 }, "right", HOE_ROW_MAX + 1))).toBe(false);
  });
});

describe("ownedStackAcresEquipment", () => {
  it("keeps known hoes in catalogue order and drops the rest", () => {
    expect(ownedStackAcresEquipment(["wide_hoe", "plough", "steel_hoe", "steel_hoe"])).toEqual(["steel_hoe", "wide_hoe"]);
    expect(ownedStackAcresEquipment(["tractor"])).toEqual([]);
    expect(ownedStackAcresEquipment([])).toEqual([]);
  });
});

describe("hoeRowLength", () => {
  it("is one bed with no better hoe, then three, then five", () => {
    expect(hoeRowLength([])).toBe(1);
    expect(hoeRowLength(["steel_hoe"])).toBe(3);
    expect(hoeRowLength(["steel_hoe", "wide_hoe"])).toBe(5);
  });

  it("ignores cans", () => {
    expect(hoeRowLength(["steel_can"])).toBe(1);
    expect(hoeRowLength(["steel_hoe", "steel_can"])).toBe(3);
  });

  it("never runs past what a request may name", () => {
    for (const def of Object.values(STACKACRES_EQUIPMENT_DEFS)) expect(def.rowLength).toBeLessThanOrEqual(HOE_ROW_MAX);
  });
});

describe("canRowLength", () => {
  it("is one bed with no better can, then three, then five", () => {
    expect(canRowLength([])).toBe(1);
    expect(canRowLength(["copper_can"])).toBe(3);
    expect(canRowLength(["copper_can", "steel_can"])).toBe(5);
  });

  it("ignores hoes", () => {
    expect(canRowLength(["steel_hoe", "wide_hoe"])).toBe(1);
  });
});

it("asks for the Copper Can before the Steel Can", () => {
  expect(STACKACRES_EQUIPMENT_DEFS.copper_can.needs).toBeNull();
  expect(STACKACRES_EQUIPMENT_DEFS.steel_can.needs).toBe("copper_can");
  expect(STACKACRES_EQUIPMENT_DEFS.steel_can.gold).toBeGreaterThan(STACKACRES_EQUIPMENT_DEFS.copper_can.gold);
});

it("asks for the Steel Hoe before the Wide Hoe", () => {
  expect(STACKACRES_EQUIPMENT_DEFS.steel_hoe.needs).toBeNull();
  expect(STACKACRES_EQUIPMENT_DEFS.wide_hoe.needs).toBe("steel_hoe");
  expect(STACKACRES_EQUIPMENT_DEFS.wide_hoe.gold).toBeGreaterThan(STACKACRES_EQUIPMENT_DEFS.steel_hoe.gold);
});
