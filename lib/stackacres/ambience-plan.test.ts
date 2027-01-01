import { describe, expect, it } from "vitest";
import { livestockCue, roomCues } from "./ambience-plan";

describe("livestockCue", () => {
  it("schedules nothing for an animal you do not own", () => {
    expect(livestockCue(0, "day")).toBeNull();
    expect(livestockCue(-1, "day")).toBeNull();
  });
});

describe("wet weather", () => {
  it.each([true, "rain", "storm", "snow"] as const)("leaves the rain to the score and the birds sheltered in %s", (falling) => {
    for (const tod of ["day", "dusk", "night"] as const) {
      const cues = roomCues("outdoors", tod, falling).map((cue) => cue.cue);
      for (const quiet of ["water-drop", "bird-high", "bird-low", "cricket", "crow-caw", "owl-hoot", "pigeon-coo"]) {
        expect(cues).not.toContain(quiet);
      }
      expect(roomCues("house", tod, falling)).toEqual([]);
      expect(roomCues("grocery", tod, falling).map((cue) => cue.cue)).toEqual(["fridge-hum"]);
    }
  });
});

describe("winter outdoors", () => {
  const names = (cues: ReturnType<typeof roomCues>) => cues.map((cue) => cue.cue);

  it("has no crickets, by day or night", () => {
    for (const tod of ["day", "dusk", "night"] as const) {
      expect(names(roomCues("outdoors", tod, false, 3))).not.toContain("cricket");
    }
    expect(names(roomCues("outdoors", "night", false, 1))).toContain("cricket");
  });

  it("keeps the songbirds, singing half as often", () => {
    const high = (season: number) => roomCues("outdoors", "day", false, season).find((cue) => cue.cue === "bird-high")!;
    expect(high(3).minGapMs).toBe(high(0).minGapMs * 2);
    expect(high(3).gain).toBe(high(0).gain);
  });

  it("leaves the other seasons and every room as they were", () => {
    for (const season of [0, 1, 2]) expect(roomCues("outdoors", "day", false, season)).toEqual(roomCues("outdoors", "day"));
    expect(roomCues("house", "day", false, 3)).toEqual(roomCues("house", "day"));
  });
});
