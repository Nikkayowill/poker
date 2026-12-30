import { describe, expect, it } from "vitest";
import { rotatePrompt } from "./rotate-prompt";

describe("rotatePrompt", () => {
  it("tells a phone to turn, with the rotation lock hint", () => {
    const prompt = rotatePrompt({ mouse: false, wide: false });
    expect(prompt.title).toBe("Turn your phone sideways");
    expect(prompt.line).toContain("phone's rotation lock");
    expect(prompt.turn).toBe("Turn it for me");
  });

  it("calls a tablet a tablet", () => {
    const prompt = rotatePrompt({ mouse: false, wide: true });
    expect(prompt.title).toBe("Turn your tablet sideways");
    expect(prompt.line).not.toContain("phone");
  });

  it("asks a computer for a wider window and never mentions turning anything", () => {
    for (const wide of [true, false]) {
      const prompt = rotatePrompt({ mouse: true, wide });
      expect(prompt.title).toBe("Make this window wider");
      expect(prompt.turn).toBeNull();
      expect(`${prompt.title} ${prompt.line}`).not.toMatch(/phone|tablet|sideways|rotation/);
    }
  });
});
