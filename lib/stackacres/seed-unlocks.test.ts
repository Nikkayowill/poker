import { describe, expect, it } from "vitest";
import { type MachineKind } from "./machines";
import { isSeedUnlocked, seedLockLine, seedsOpenedBy, seedsOpenedLine } from "./seed-unlocks";

const built = (...kinds: MachineKind[]) => new Set<MachineKind>(kinds);

describe("seed locks", () => {
  it("keeps carrot and wheat available for the first farming loop", () => {
    expect(isSeedUnlocked("carrot", built())).toBe(true);
    expect(isSeedUnlocked("wheat", built())).toBe(true);
    expect(seedLockLine("carrot", built())).toBeNull();
  });

  it("opens a crop only once every building it needs is built", () => {
    expect(isSeedUnlocked("potato", built())).toBe(false);
    expect(isSeedUnlocked("potato", built("stew_pot"))).toBe(true);
    expect(isSeedUnlocked("tomato", built("stew_pot"))).toBe(false);
    expect(isSeedUnlocked("tomato", built("stew_pot", "counter"))).toBe(true);
    expect(isSeedUnlocked("corn", built("mill"))).toBe(true);
    expect(isSeedUnlocked("eggplant", built("oven"))).toBe(true);
  });

  it("distinguishes the first kitchen purchase from completing the pair", () => {
    for (const [first, second] of [["counter", "stew_pot"], ["stew_pot", "counter"]] as const) {
      const preview = seedsOpenedLine(first, built());
      expect(preview?.split(".")[0]).not.toContain("Tomato");
      expect(preview).toContain("Tomato");
      expect(preview).toContain(first === "counter" ? "Stew Pot" : "Kitchen Counter");
      expect(seedsOpenedLine(second, built(first))).toBe(seedsOpenedBy([second], built(first, second)));
    }
  });

  it("names only the buildings still missing", () => {
    expect(seedLockLine("tomato", built())).toBe("Build the Stew Pot and the Kitchen Counter to unlock");
    expect(seedLockLine("tomato", built("counter"))).toBe("Build the Stew Pot to unlock");
    expect(seedLockLine("lettuce", built("counter"))).toBeNull();
  });
});

describe("seedsOpenedBy", () => {
  it("adds the seeds that needed two buildings once the second one is built", () => {
    const line = seedsOpenedBy(["counter"], new Set<MachineKind>(["stew_pot", "counter"]));
    expect(line).toContain("Lettuce");
    expect(line).toContain("Tomato");
    expect(line).not.toContain("Potato");
  });
});
