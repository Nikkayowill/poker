import { describe, expect, it } from "vitest";
import { livestockCue, roomCues } from "./ambience-plan";

describe("livestockCue", () => {
  it("schedules nothing for an animal you do not own", () => {
    expect(livestockCue(0, "day")).toBeNull();
    expect(livestockCue(-1, "day")).toBeNull();
  });
});

const names = (cues: ReturnType<typeof roomCues>) => cues.map((cue) => cue.cue);

describe("wet weather", () => {
  it.each([true, "rain", "storm", "snow"] as const)("leaves the rain to the score and the animals sheltered in %s", (falling) => {
    for (const tod of ["day", "dusk", "night"] as const) {
      for (const quiet of ["place-water", "chick", "duck", "bee", "horse", "hog"]) {
        expect(names(roomCues("outdoors", tod, falling))).not.toContain(quiet);
      }
    }
  });
});

it("is quiet indoors, and the animals sleep at night", () => {
  for (const room of ["house", "barn", "workshop", "grocery"] as const) expect(roomCues(room, "day")).toEqual([]);
  expect(names(roomCues("outdoors", "day"))).toContain("chick");
  expect(names(roomCues("outdoors", "night"))).not.toContain("chick");
});

it("has bees by day in every season but winter", () => {
  for (const season of [0, 1, 2]) expect(names(roomCues("outdoors", "day", false, season))).toContain("bee");
  expect(names(roomCues("outdoors", "day", false, 3))).not.toContain("bee");
});
