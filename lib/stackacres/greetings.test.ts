import { describe, expect, it } from "vitest";
import { FRIENDSHIP_NPCS } from "./friendship";
import { GIFT_GREETINGS, giftGreeting } from "./greetings";

describe("gift greetings", () => {
  it("gives everyone on the personality board a few short, plain lines", () => {
    for (const npc of FRIENDSHIP_NPCS) {
      expect(GIFT_GREETINGS[npc].length, npc).toBeGreaterThanOrEqual(3);
      for (const line of GIFT_GREETINGS[npc]) {
        expect(line.length, line).toBeLessThanOrEqual(48);
        expect(line, line).not.toMatch(/[—–]/);
        expect(line.toLowerCase(), line).not.toMatch(/beer|six-pack/);
      }
    }
  });

  it("picks a line for any roll, including the very top", () => {
    expect(GIFT_GREETINGS.ray).toContain(giftGreeting("ray", 0));
    expect(GIFT_GREETINGS.ray).toContain(giftGreeting("ray", 0.999999));
    expect(GIFT_GREETINGS.ray).toContain(giftGreeting("ray", 1));
  });
});
