import { describe, expect, it } from "vitest";
import { fieldReports } from "./field-report";
import type { StackAcresUnitSnapshot } from "./units";

const crop = (state: StackAcresUnitSnapshot["state"], daysLeft = 2, housedIn: "greenhouse" | null = null) =>
  ({ stock: "carrot", state, growDays: 4, daysGrown: 4 - daysLeft, housedIn }) as StackAcresUnitSnapshot;
const beds = (units: StackAcresUnitSnapshot[], dug?: number) => fieldReports(units, dug)[0];

describe("the crops on the Farm menu", () => {
  it("puts what needs doing first", () => {
    expect(beds([crop("ready"), crop("ready"), crop("dry"), crop("working")], 9)).toEqual({ place: "beds", detail: "2 ready to pick, 1 needs water", ready: true });
    expect(beds([crop("dry"), crop("dry")], 5).detail).toBe("2 need water, 3 empty");
  });

  it("says how long the rest will be when nothing does", () => {
    expect(beds([crop("working", 1), crop("working", 1)])).toEqual({ place: "beds", detail: "2 growing, ready in 1 day", ready: false });
    expect(beds([crop("working", 1), crop("working", 3), crop("working", 3)], 4).detail).toBe("3 growing, the first one in 1 day, 1 empty");
  });

  it("tells of empty beds, but not of a farm with none dug", () => {
    expect(beds([], 6)).toEqual({ place: "beds", detail: "6 empty", ready: false });
    expect(fieldReports([], 0)).toEqual([]);
  });

  it("keeps the Greenhouse apart, and animals out", () => {
    const hen = { ...crop("hungry"), stock: "hen" } as StackAcresUnitSnapshot;
    expect(fieldReports([crop("ready", 0, "greenhouse"), crop("working"), hen], 1)).toEqual([
      { place: "beds", detail: "1 growing, ready in 2 days", ready: false },
      { place: "greenhouse", detail: "1 ready to pick", ready: true },
    ]);
  });
});
