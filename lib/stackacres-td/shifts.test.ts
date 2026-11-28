import { describe, expect, it } from "vitest";
import { STORE_STAFF } from "./store-cast";
import { onDuty, rushShape } from "./shifts";
import { WORKSITE_TUNING } from "./worksite";

const FULL = STORE_STAFF.map(({ name, job }) => ({ name, job }));
const STARTING = [
  { name: "june", job: "cashier" as const },
  { name: "omar", job: "cashier" as const },
  { name: "rosa", job: "produce" as const },
  { name: "dale", job: "stocker" as const },
];
const sizeAt = (crew: typeof FULL, hour: number) => onDuty(crew, hour).size;

describe("who is on the floor", () => {
  it("is nobody in the small hours, or in the early morning before setup", () => {
    for (const hour of [0, 3, 5, 6, 6.4, 22.1, 23.5]) expect(sizeAt(FULL, hour), `${hour}h`).toBe(0);
  });

  it("is a stocker and a cashier setting up for the half hour before the doors open", () => {
    const setup = onDuty(FULL, 6.75);
    expect(setup.size).toBe(2);
    expect([...setup].sort()).toEqual(["dale", "june"]);
  });

  it("opens with a light crew: two cashiers, a produce clerk and a stocker", () => {
    expect(sizeAt(FULL, 7.5)).toBe(4);
    expect(sizeAt(FULL, 9)).toBe(4);
  });

  it("has everyone on at the height of the lunch and dinner rushes, and a light crew between", () => {
    expect(sizeAt(FULL, 12.5)).toBe(FULL.length);
    expect(sizeAt(FULL, 18)).toBe(FULL.length);
    expect(sizeAt(FULL, 15.5)).toBeLessThanOrEqual(5);
    expect(sizeAt(FULL, 20.5)).toBeLessThanOrEqual(5);
  });

  it("follows the store's own customer curve: more people on when it is busier", () => {
    // Staff are brought in half an hour ahead of the shoppers, so compare the crew with the curve a bit later.
    for (let hour = 7; hour < 20.5; hour += 0.25) {
      const later = rushShape(hour + 0.5);
      const here = sizeAt(FULL, hour);
      if (later > 0.9) expect(here, `${hour}h`).toBeGreaterThanOrEqual(8);
      if (later < 0.05 && rushShape(hour) < 0.05) expect(here, `${hour}h`).toBeLessThanOrEqual(4);
    }
  });

  it("shares its curve with the store's rush", () => {
    // The rush multiplier is 1 + rushLift * shape: busiest at the two peaks, quiet at 9 in the morning.
    expect(rushShape(12.5)).toBeCloseTo(1, 5);
    expect(rushShape(18)).toBeCloseTo(1, 5);
    expect(rushShape(9)).toBeLessThan(0.05);
    expect(WORKSITE_TUNING.rushLift).toBeGreaterThan(0);
  });

  it("leaves one stocker to clear up for an hour after closing", () => {
    expect([...onDuty(FULL, 21.5)]).toEqual(["dale"]);
    expect(sizeAt(FULL, 22.5)).toBe(0);
  });

  it("always takes people in the order they were hired, so the newest hire comes in last", () => {
    const light = onDuty(FULL, 9);
    const busy = onDuty(FULL, 12.5);
    for (const name of light) expect(busy.has(name)).toBe(true);
    expect(light.has("cole")).toBe(false);
    expect(busy.has("cole")).toBe(true);
  });

  it("never leaves an open store without two cashiers when it has them, or one when it has one", () => {
    for (let hour = 7; hour < 21; hour += 0.25) {
      const here = onDuty(FULL, hour);
      expect(FULL.filter((m) => m.job === "cashier" && here.has(m.name)).length, `${hour}h`).toBeGreaterThanOrEqual(2);
      const small = onDuty([STARTING[0]], hour);
      expect(small.size, `${hour}h`).toBe(1);
    }
  });

  it("keeps a starting crew of four on the floor all day, since that is the least a store can run on", () => {
    for (let hour = 7; hour < 21; hour += 0.5) expect(onDuty(STARTING, hour).size, `${hour}h`).toBe(4);
  });

  it("copes with a crew that has none of a job", () => {
    expect(onDuty([], 12).size).toBe(0);
    expect(onDuty([{ name: "rosa", job: "produce" }], 12).size).toBe(1);
  });

  it("follows whatever hours the store keeps", () => {
    expect(onDuty(FULL, 7.5, { opens: 9, closes: 17 }).size).toBe(0);
    expect(onDuty(FULL, 9.5, { opens: 9, closes: 17 }).size).toBeGreaterThan(0);
  });

  it("wraps hours past midnight", () => {
    expect(sizeAt(FULL, 31)).toBe(sizeAt(FULL, 7));
  });

  it("changes crew size gradually, a person or two at a time, not all at once", () => {
    let last = sizeAt(FULL, 7);
    for (let hour = 7.05; hour < 21; hour += 0.05) {
      const now = sizeAt(FULL, hour);
      expect(Math.abs(now - last), `${hour.toFixed(2)}h`).toBeLessThanOrEqual(3);
      last = now;
    }
  });
});
