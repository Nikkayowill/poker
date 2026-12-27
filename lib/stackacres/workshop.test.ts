import { describe, expect, it } from "vitest";
import type { StackAcresMachineSnapshot } from "./machines";
import { finishedMachineCount } from "./workshop";

const NOW = Date.parse("2026-09-09T12:00:00.000Z");

function machine(overrides: Partial<StackAcresMachineSnapshot> = {}): StackAcresMachineSnapshot {
  return {
    id: "m1",
    kind: "mill",
    status: "idle",
    startedAt: null,
    readyAt: null,
    recipeId: null,
    unitsProcessing: 0,
    done: false,
    progress: null,
    autoFeedsLeft: null,
    standingRecipe: null,
    kitchenSince: null,
    ...overrides,
  };
}

describe("work due", () => {
  it("counts finished runs and ignores idle machines", () => {
    const done = machine({ status: "working", readyAt: new Date(NOW - 1000).toISOString() });
    const running = machine({ id: "m2", status: "working", readyAt: new Date(NOW + 1000).toISOString() });
    const idle = machine({ id: "m3" });
    expect(finishedMachineCount([done, running, idle], NOW)).toBe(1);
  });
});
