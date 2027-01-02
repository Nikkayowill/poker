import { describe, expect, it } from "vitest";
import { STORE_STAFF } from "./store-cast";
import { marketOpen, onDuty, rushShape } from "./shifts";

const FULL = STORE_STAFF.map(({ name, job }) => ({ name, job }));
const STARTING = [
  { name: "june", job: "cashier" as const },
  { name: "omar", job: "cashier" as const },
  { name: "rosa", job: "produce" as const },
  { name: "dale", job: "stocker" as const },
];
const sizeAt = (crew: typeof FULL, hour: number) => onDuty(crew, hour).size;

describe("who is on the floor", () => {
  it("opens at wake-up and closes at 10 PM sharp", () => {
    expect([0, 5.99, 6, 21.99, 22, 23.99].map(marketOpen)).toEqual([false, false, true, true, false, false]);
  });

  it("is a stocker and a cashier setting up for the half hour before the doors open", () => {
    const setup = onDuty(FULL, 5.75);
    expect(setup.size).toBe(2);
    expect([...setup].sort()).toEqual(["dale", "june"]);
  });

  it("follows the store's own customer curve: more people on when it is busier", () => {
    for (let hour = 7; hour < 20.5; hour += 0.25) {
      const later = rushShape(hour + 0.5);
      const here = sizeAt(FULL, hour);
      if (later > 0.9) expect(here, `${hour}h`).toBeGreaterThanOrEqual(8);
      if (later < 0.05 && rushShape(hour) < 0.05) expect(here, `${hour}h`).toBeLessThanOrEqual(4);
    }
  });

  it("always takes people in the order they were hired, so the newest hire comes in last", () => {
    const light = onDuty(FULL, 9);
    const busy = onDuty(FULL, 12.5);
    for (const name of light) expect(busy.has(name)).toBe(true);
    expect(light.has("cole")).toBe(false);
    expect(busy.has("cole")).toBe(true);
  });

  it("never leaves an open store without two cashiers when it has them, or one when it has one", () => {
    for (let hour = 6; hour < 22; hour += 0.25) {
      const here = onDuty(FULL, hour);
      expect(FULL.filter((m) => m.job === "cashier" && here.has(m.name)).length, `${hour}h`).toBeGreaterThanOrEqual(2);
      const small = onDuty([STARTING[0]], hour);
      expect(small.size, `${hour}h`).toBe(1);
    }
  });

  it("wraps hours past midnight", () => {
    expect(sizeAt(FULL, 31)).toBe(sizeAt(FULL, 7));
  });
});
