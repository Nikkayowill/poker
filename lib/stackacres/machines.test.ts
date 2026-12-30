import { describe, expect, it } from "vitest";
import {
  AUTO_START_MACHINES,
  canStartMachine,
  isMachineDone,
  withMachineClock,
} from "./machines";
import { RECIPE_CATALOGUE } from "./recipes";

describe("AUTO_START_MACHINES", () => {
  it("is the Feed Grinder alone, so the worker pass never spends flour on an Oven nobody started", () => {
    expect([...AUTO_START_MACHINES]).toEqual(["mill"]);
  });
});

describe("canStartMachine", () => {
  it("requires the mill's full input batch, not just some of it", () => {
    const wheat = RECIPE_CATALOGUE.flour.inputs[0].quantity;
    expect(canStartMachine({ wheat: wheat - 1 }, "mill")).toBe(false);
    expect(canStartMachine({ wheat }, "mill")).toBe(true);
    expect(canStartMachine({ wheat: wheat + 5 }, "mill")).toBe(true);
  });

  it("lets an Oven start on whichever of its recipes the shelf covers", () => {
    expect(canStartMachine({ eggs: 2, milk: 1, flour: 1 }, "oven")).toBe(true);
    expect(canStartMachine({ flour: 1 }, "oven")).toBe(true);
    expect(canStartMachine({ eggs: 2, milk: 1 }, "oven")).toBe(false);
  });

  it("does not confuse one machine's input for another's", () => {
    expect(canStartMachine({ milk: 99 }, "mill")).toBe(false);
    expect(canStartMachine({ wheat: 99 }, "dairy")).toBe(false);
    expect(canStartMachine({ milk: RECIPE_CATALOGUE.cheese.inputs[0].quantity }, "dairy")).toBe(true);
    expect(canStartMachine({ wool: RECIPE_CATALOGUE.cloth.inputs[0].quantity }, "loom")).toBe(true);
  });
});

describe("isMachineDone", () => {
  it("is false while idle regardless of readyAt", () => {
    expect(
      isMachineDone({ status: "idle", readyAt: "2020-01-01T00:00:00.000Z" }, new Date()),
    ).toBe(false);
  });

  it("is true once a working machine's readyAt has passed", () => {
    expect(
      isMachineDone(
        { status: "working", readyAt: "2026-09-04T00:00:20.000Z" },
        new Date("2026-09-04T00:00:20.000Z"),
      ),
    ).toBe(true);
    expect(
      isMachineDone(
        { status: "working", readyAt: "2026-09-04T00:00:20.000Z" },
        new Date("2026-09-04T00:00:19.000Z"),
      ),
    ).toBe(false);
  });
});

describe("withMachineClock", () => {
  it("finishes a machine when its time comes, whatever the last answer from the server said", () => {
    const mill = { id: "m", status: "working" as const, startedAt: "2026-09-21T12:00:00.000Z", readyAt: "2026-09-21T12:02:00.000Z", done: false };
    const at = (time: string) => withMachineClock([mill], new Date(`2026-09-21T${time}.000Z`))[0];
    expect(at("12:01:00")).toMatchObject({ id: "m", done: false, progress: 0.5 });
    expect(at("12:02:00")).toMatchObject({ done: true, progress: 1 });
  });
});
