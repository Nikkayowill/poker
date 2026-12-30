import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  AMBIENCE_BEDS,
  livestockCue,
  riverBedGain,
  roomCues,
  roomMix,
  roomOf,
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

describe("map ambience", () => {
  const areas = join(process.cwd(), "public/stackacres-td/areas");
  const maps = readdirSync(areas, { withFileTypes: true }).filter((entry) => entry.isDirectory());

  it.each(maps.map((entry) => entry.name))("matches the indoor flag of %s", (area) => {
    const { indoor } = JSON.parse(readFileSync(join(areas, area, "area.json"), "utf8"));
    expect(roomOf(area) !== "outdoors").toBe(indoor);
  });

  it("keeps outdoor sounds outside the Lantern Lounge in the rain", () => {
    const room = roomOf("lounge");
    expect(roomCues(room, "night", true)).toEqual(roomCues("house", "night", true));
    expect(roomMix(room, "night", true)).toEqual({ grass: 0, water: 0, insects: 0 });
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
