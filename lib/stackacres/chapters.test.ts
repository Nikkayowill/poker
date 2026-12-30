import { describe, expect, it } from "vitest";
import { chapterFinishedBy, chapterGoalCue } from "./chapters";
import { type MachineKind } from "./machines";

const built = (...kinds: MachineKind[]) => new Set(kinds);

describe("chapterFinishedBy", () => {
  it("names the chapter a building completes", () => {
    expect(chapterFinishedBy("counter", built("counter"))?.number).toBe(3);
    expect(chapterFinishedBy("feed_silo", built("feed_silo"))?.number).toBe(4);
  });

  it("never finishes a food chapter on construction", () => {
    expect(chapterFinishedBy("oven", built("mill", "oven"))).toBeNull();
    expect(chapterFinishedBy("stew_pot", built("stew_pot"))).toBeNull();
  });
});

describe("chapterGoalCue", () => {
  const farm = { machines: [], units: [], seedStock: {}, nowMs: 0 };

  it("walks bread from wheat to the Oven", () => {
    expect(chapterGoalCue("bread", { ...farm, inventory: { wheat: 1 } }).line).toContain("The Feed Grinder still needs 2 Wheat for flour.");
    expect(chapterGoalCue("bread", { ...farm, inventory: { wheat: 3 } }).line).toBe("Grind your wheat into flour at the Feed Grinder.");
    expect(chapterGoalCue("bread", { ...farm, inventory: { flour: 1 } }).line).toBe("Bake bread at the Oven.");
  });

  it("asks for only the stew crops still missing", () => {
    expect(chapterGoalCue("stew", { ...farm, inventory: { potato: 2, carrot: 2 } }).line).toBe("Stew still needs 1 Onion. Grow them in your beds.");
    expect(chapterGoalCue("stew", { ...farm, inventory: { potato: 2, carrot: 2, onion: 1 } }).at).toBe("stew_pot");
  });
});
