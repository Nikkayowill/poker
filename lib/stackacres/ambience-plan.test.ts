import { describe, expect, it } from "vitest";
import {
  AMBIENCE_BEDS,
  livestockCue,
  riverBedGain,
  roomCues,
  roomMix,
} from "./ambience-plan";

describe("ambienceMix", () => {
  it("has no wind bed and no air bed", () => {
    // Both beds read as wind and were cut; they must not come back at any gain.
    expect([...AMBIENCE_BEDS] as string[]).not.toContain("wind");
    expect([...AMBIENCE_BEDS] as string[]).not.toContain("air");
  });
});

describe("livestockCue", () => {
  it("schedules nothing for an animal you do not own", () => {
    expect(livestockCue(0, "day")).toBeNull();
    expect(livestockCue(-1, "day")).toBeNull();
  });
});

describe("riverBedGain", () => {
  it("is silent until the farm's one wet sector is cleared, then real", () => {
    expect(riverBedGain(false)).toBe(0);
    expect(riverBedGain(true)).toBeGreaterThan(0);
    expect(riverBedGain(true)).toBeLessThanOrEqual(1);
  });
});


describe("a rainy day", () => {
  it("is heard as separate drops, with the birds and crickets gone", () => {
    for (const tod of ["day", "dusk", "night"] as const) {
      const cues = roomCues("outdoors", tod, true);
      expect(cues.filter((cue) => cue.cue === "water-drop")).toHaveLength(2);
      for (const quiet of ["bird-high", "bird-low", "cricket", "crow-caw", "owl-hoot", "pigeon-coo"]) {
        expect(cues.map((cue) => cue.cue)).not.toContain(quiet);
      }
      expect(roomMix("outdoors", tod, true).insects).toBe(0);
    }
  });

  it("is quieter indoors, and not heard in the grocery", () => {
    const outside = Math.max(...roomCues("outdoors", "day", true).filter((c) => c.cue === "water-drop").map((c) => c.gain));
    const inside = roomCues("house", "day", true).find((cue) => cue.cue === "water-drop");
    expect(inside?.gain).toBeLessThan(outside);
    expect(roomCues("grocery", "day", true).map((cue) => cue.cue)).toEqual(["fridge-hum"]);
    expect(roomCues("house", "day")).toEqual([]);
  });
});

describe("a storm and a snowfall", () => {
  const drops = (cues: ReturnType<typeof roomCues>) => cues.filter((cue) => cue.cue === "water-drop");

  it("says rain the same way whether it is called true or rain", () => {
    expect(roomCues("outdoors", "day", "rain")).toEqual(roomCues("outdoors", "day", true));
  });

  it("drips faster in a storm, outdoors and in, and no louder", () => {
    const rain = drops(roomCues("outdoors", "day", "rain"));
    const storm = drops(roomCues("outdoors", "day", "storm"));
    expect(storm).toHaveLength(rain.length);
    storm.forEach((cue, i) => {
      expect(cue.maxGapMs).toBeLessThan(rain[i].maxGapMs);
      expect(cue.gain).toBe(rain[i].gain);
    });
    expect(drops(roomCues("house", "day", "storm"))[0].maxGapMs).toBeLessThan(drops(roomCues("house", "day", "rain"))[0].maxGapMs);
  });

  it("falls without a sound when it is snow, with the birds still in", () => {
    const snow = roomCues("outdoors", "day", "snow");
    expect(drops(snow)).toHaveLength(0);
    for (const quiet of ["bird-high", "bird-low", "crow-caw", "pigeon-coo"]) expect(snow.map((cue) => cue.cue)).not.toContain(quiet);
    expect(roomCues("house", "day", "snow")).toEqual([]);
    expect(roomMix("outdoors", "night", "snow").insects).toBe(0);
  });
});

describe("winter outdoors", () => {
  const names = (cues: ReturnType<typeof roomCues>) => cues.map((cue) => cue.cue);

  it("has no crickets and no insect hum, by day or night", () => {
    for (const tod of ["day", "dusk", "night"] as const) {
      expect(names(roomCues("outdoors", tod, false, 3))).not.toContain("cricket");
      expect(roomMix("outdoors", tod, false, 3).insects).toBe(0);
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
