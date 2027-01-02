import { describe, expect, it } from "vitest";
import { parseFirstDays } from "./first-days";
import { RAY_LESSONS, rayStory } from "./ray-story";

const start = { done: ["letter", "clear", "dig", "plant", "water"], hidden: false } as const;
const farm = {
  stage: "home", coop: { state: "unbuilt", missing: "Build a coop" },
  inventory: {}, gold: 0, wheatSeed: 0, growing: 0, fish: false, hunted: false, baked: false,
  hens: 0, extra: 0, hasBarn: false,
} as const;

describe("Ray walks the farm", () => {
  it("teaches by what the player has done and lets side trips wait", () => {
    expect(rayStory({ ...start, done: ["plant"] }, farm)).toBeNull();
    expect(rayStory(start, farm)?.lesson).toBe("fish");
    expect(rayStory(start, { ...farm, fish: true })?.lesson).toBe("timber");
    const state = { ...start, rayLessons: ["timber", "fish"] } as const;
    expect(rayStory(state, farm)?.lesson).toBe("hunt");
    expect(rayStory(state, { ...farm, hunted: true })?.lesson).toBe("barn");
    const grain = { ...state, rayLessons: [...state.rayLessons, "hunt", "barn"] } as const;
    expect(rayStory(grain, farm)?.why).toContain("4 more Wheat beds");
    expect(rayStory(grain, { ...farm, growing: 1 })?.lesson).toBe("bread");
    expect(rayStory({ ...start, rayLessons: RAY_LESSONS }, { ...farm, inventory: { wood: 25, straw: 12 }, gold: 2500 })?.text).toContain("Build & arrange");
  });

  it("remembers a pause without marking any jobs done", () => {
    const state = parseFirstDays(JSON.stringify({ ...start, rayLessons: ["fish", "unknown"], rayRest: true, raySeen: ["ray-fish"] }));
    expect(state?.rayLessons).toEqual(["fish"]);
    expect(state?.done).toEqual(start.done);
    expect(rayStory(state, farm)).toBeNull();
    expect(rayStory({ ...state!, rayRest: false }, farm)?.lesson).toBe("timber");
  });

  it("waits for the roof and fence, asks before offering and steps aside after the gift", () => {
    const ready = { ...farm, coop: { state: "placed", missing: null } } as const;
    expect(rayStory(start, { ...ready, coop: { state: "placed", missing: "One more" } })?.id).toBe("ray-fence");
    expect(rayStory(start, { ...ready, inventory: { wheat: 1 } })?.id).toBe("ray-favour");
    expect(rayStory(start, { ...ready, stage: "asked" })?.id).toBe("ray-supper");
    const offer = { ...ready, stage: "asked", inventory: { wheat: 1 } } as const;
    expect(rayStory(start, { ...offer, hens: 3 })?.id).toBe("ray-room");
    expect(rayStory(start, offer)?.id).toBe("ray-offer");
    expect(rayStory(start, { ...offer, stage: "given" })).toBeNull();
  });
});
