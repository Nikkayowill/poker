import { describe, expect, it } from "vitest";
import { animalRoom } from "./barn";
import { STACKACRES_MAX_EXTRA_CAP, stackacresCapacityPrice } from "./catalogue";
import { fullPen } from "./pen-room";

const kept = (count: number, permanent = true) => Array.from({ length: count }, () => ({ stock: "hen" as const, permanent }));
const base = { stock: "hen" as const, extraSlots: 0, hasBarn: false, wood: 2, restingNames: [] };

describe("a full pen", () => {
  it("is not full while there is a place left, whoever else is on the farm", () => {
    const others = Array.from({ length: 9 }, () => ({ stock: "pig" as const, permanent: true }));
    expect(fullPen({ ...base, units: [...kept(animalRoom(0, false) - 1), ...others] })).toBeNull();
  });

  it("offers one more place at the catalogue's own price", () => {
    const pen = fullPen({ ...base, units: kept(animalRoom(0, false)) });
    expect(pen?.buy).toEqual({ cost: stackacresCapacityPrice("hen"), timber: { need: 5, have: 2 } });
    expect(pen?.others).toEqual(["A Bigger Barn from the workshop has room for 2 more of each animal."]);
  });

  it("sells no more places than there are, and names only what would help", () => {
    const extraSlots = STACKACRES_MAX_EXTRA_CAP;
    const units = [...kept(animalRoom(extraSlots, true) - 1), ...kept(1, false)];
    const pen = fullPen({ ...base, units, extraSlots, hasBarn: true, restingNames: ["Olive"] });
    expect(pen?.buy).toBeNull();
    expect(pen?.others).toEqual(["A rented one leaves its place when its batch is collected.", "Olive has earned a rest and could go to the high meadow."]);
  });
});
