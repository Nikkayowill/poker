import { describe, expect, it } from "vitest";
import { HOT, SLIME, healthTone } from "../../components/stackstrike/hud-style";

describe("health bar colour", () => {
  it("is green while health is fine and red once it is low", () => {
    expect(healthTone(1)).toBe(SLIME);
    expect(healthTone(0.31)).toBe(SLIME);
    expect(healthTone(0.3)).toBe(HOT);
    expect(healthTone(0)).toBe(HOT);
  });
});
