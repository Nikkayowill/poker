import { describe, expect, it } from "vitest";

import { QUEST_PLACES } from "./places";
import {
  objectiveAdvance,
  segmentObjectives,
  type StoryObjective,
  type StoryQuest,
} from "./quests";

const WATER_3 = { kind: "water", target: 3 } as const;
const HARVEST_5 = { kind: "harvest-any-crop", target: 5 } as const;

const FLAT: StoryQuest = { id: "test.flat", title: "Flat", objectives: [WATER_3], turnInLabel: "Done" };
const SEGMENTED: StoryQuest = {
  id: "test.segmented",
  title: "Segmented",
  segments: [
    { id: "test.segmented.s0", objectives: [WATER_3] },
    { id: "test.segmented.s1", objectives: [HARVEST_5] },
  ],
  turnInLabel: "Done",
};

describe("reach-place objective", () => {
  const place = QUEST_PLACES[0];
  const objective: StoryObjective = { kind: "reach-place", place: place.id, target: 1 };

  it("advances only on a matching place-reached event", () => {
    expect(objectiveAdvance(objective, { kind: "place-reached", placeId: place.id })).toBe(1);
    for (const other of QUEST_PLACES) {
      if (other.id === place.id) continue;
      expect(objectiveAdvance(objective, { kind: "place-reached", placeId: other.id })).toBe(0);
    }
    expect(objectiveAdvance(objective, { kind: "watered", count: 3 })).toBe(0);
  });
});

describe("segmentObjectives", () => {
  it("returns a flat quest's whole list at index 0 and nothing elsewhere", () => {
    expect(segmentObjectives(FLAT, 0)).toEqual([WATER_3]);
    expect(segmentObjectives(FLAT, 1)).toEqual([]);
  });

  it("returns one segment's own objectives by index", () => {
    expect(segmentObjectives(SEGMENTED, 0)).toEqual([WATER_3]);
    expect(segmentObjectives(SEGMENTED, 1)).toEqual([HARVEST_5]);
    expect(segmentObjectives(SEGMENTED, 2)).toEqual([]);
  });
});

