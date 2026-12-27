import { describe, expect, it } from "vitest";
import { buildingCues, type BuildingCueInput } from "./building-cues";
import type { StackAcresMachineSnapshot } from "./machines";
import type { VatContainer } from "./aging";

const NOW = Date.parse("2026-09-22T12:00:00.000Z");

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

const finished = (kind: StackAcresMachineSnapshot["kind"]) =>
  machine({ kind, status: "working", readyAt: new Date(NOW - 1000).toISOString() });

const container = (status: VatContainer["status"]): Pick<VatContainer, "status"> => ({ status });

const farm = (patch: Partial<BuildingCueInput> = {}): BuildingCueInput => ({
  machines: [],
  vat: null,
  cellar: null,
  nowMs: NOW,
  ...patch,
});

describe("building cues", () => {
  it("puts a finished Mill run behind the Workshop door", () => {
    const cues = buildingCues(farm({ machines: [finished("mill")] }));
    expect(cues).toHaveLength(1);
    expect(cues[0].door).toBe("workshop");
    expect(cues[0].where).toBe("Workshop");
    expect(cues[0].line).toContain("Workshop");
  });

  it("ignores a run that has not finished yet", () => {
    const working = machine({ status: "working", readyAt: new Date(NOW + 60_000).toISOString() });
    expect(buildingCues(farm({ machines: [working] }))).toEqual([]);
  });

  it("gives the vat and the cellar their own lines, not a machine count", () => {
    const cues = buildingCues(
      farm({
        machines: [finished("vat"), finished("cellar")],
        vat: container("collectible"),
        cellar: container("collectible"),
      }),
    );
    expect(cues.map((cue) => cue.line)).toEqual([
      "The jars in the cellar have finished aging.",
      "There's a batch sitting ready in the vat.",
    ]);
  });
});
