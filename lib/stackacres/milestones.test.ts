import { describe, expect, it } from "vitest";
import { MILESTONES, milestoneGoalCue, isMilestoneDone } from "./milestones";
import { MACHINE_CATALOGUE, isRetiredMachine } from "./machines";

describe("the milestones", () => {
  it("only ask for buildings that exist", () => {
    for (const milestone of MILESTONES) for (const kind of milestone.steps) expect(MACHINE_CATALOGUE[kind]).toBeDefined();
  });

  it("uses distinct active buildings", () => {
    for (const milestone of MILESTONES) for (const kind of milestone.steps) expect(isRetiredMachine(kind)).toBe(false);
    const all = MILESTONES.flatMap((c) => c.steps);
    expect(new Set(all).size).toBe(all.length);
  });

});

it("records stew independently from bread and preserves legacy completion", () => {
  const made = new Set(["stew"] as const);
  expect(isMilestoneDone(MILESTONES[1], new Set(), made)).toBe(true);
  expect(isMilestoneDone(MILESTONES[0], new Set(["mill", "oven"]), made)).toBe(false);
});

describe("milestoneGoalCue", () => {
  it("walks bread from wheat to the Oven", () => {
    expect(milestoneGoalCue("bread", { wheat: 1 }, []).line).toBe("The Mill still needs 2 Wheat for flour. Grow it in your beds.");
    expect(milestoneGoalCue("bread", { wheat: 3 }, []).line).toBe("Grind your wheat into flour at the Mill.");
    expect(milestoneGoalCue("bread", { flour: 1 }, []).line).toBe("Bake bread at the Oven.");
  });

  it("asks for only the stew crops still missing", () => {
    expect(milestoneGoalCue("stew", { potato: 2, carrot: 2 }, []).line).toBe("Stew still needs 1 Onion. Grow them in your beds.");
    expect(milestoneGoalCue("stew", { potato: 2, carrot: 2, onion: 1 }, []).at).toBe("stew_pot");
  });
});
