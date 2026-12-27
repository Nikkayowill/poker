import { describe, expect, it } from "vitest";
import { farmSignalIsAhead, parseFarmChanged } from "./farm-channel";

describe("farm channel", () => {
  it("rejects payloads with no usable revision", () => {
    for (const bad of [null, undefined, "x", 3, {}, { revision: "" }, { revision: "NaN" }, { revision: -1 }, { revision: Infinity }, { revision: {} }]) {
      expect(parseFarmChanged(bad)).toBeNull();
    }
  });

  it("only asks for a fetch when the signal is ahead of what the screen holds", () => {
    const event = { v: 1, revision: 5 };
    expect(farmSignalIsAhead(event, 4)).toBe(true);
    expect(farmSignalIsAhead(event, 5)).toBe(false);
    expect(farmSignalIsAhead(event, 9)).toBe(false);
  });
});
