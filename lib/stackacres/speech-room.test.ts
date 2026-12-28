import { describe, expect, it } from "vitest";
import { hasRoomToSpeak } from "./speech-room";

const box = (left: number, top: number) => ({ left, top, width: 100, height: 40 });

describe("hasRoomToSpeak", () => {
  it("has room when nobody else is talking, or they stand well apart", () => {
    expect(hasRoomToSpeak(box(0, 0), [])).toBe(true);
    expect(hasRoomToSpeak(box(0, 0), [box(120, 0), box(0, 60)])).toBe(true);
  });

  it("has none over somebody else's words, or right up against them", () => {
    expect(hasRoomToSpeak(box(0, 0), [box(50, 20)])).toBe(false);
    expect(hasRoomToSpeak(box(0, 0), [box(102, 0)])).toBe(false);
  });
});
