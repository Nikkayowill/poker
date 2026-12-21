import { describe, expect, it } from "vitest";
import { farmChannelName, farmSignalIsAhead, parseFarmChanged } from "./farm-channel";

describe("farm channel", () => {
  it("names the channel by the farm's profile id", () => {
    expect(farmChannelName("abc")).toBe("stackacres:abc");
  });

  it("reads a revision sent as a number or a numeric string", () => {
    expect(parseFarmChanged({ v: 1, revision: 7 })).toEqual({ v: 1, revision: 7 });
    expect(parseFarmChanged({ v: 1, revision: "12" })).toEqual({ v: 1, revision: 12 });
  });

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
