import { expect, it } from "vitest";
import { emptyInventory } from "./inventory";
import { dialogueNodeFor } from "./story/dialogue";
import { applyStoryEvent, applyTurnIn, freshStory, meetTraveler, storyView, type StoredStory } from "./story/state";

// Beara's farm quests share an old save key with Ivy. Keep their progress when retiring older story content.
it("carries Beara's harvest into Field Data, then awards one keepsake for watering", () => {
  const progress = { sectors: [], cropFieldsUnlocked: true, greenhouseBuilt: true, influence: 1 };
  const inventory = emptyInventory();
  const facts = { tool: "trowel", soilBeds: 6, sectorsCleared: 0 } as const;
  const view = (story: StoredStory) => storyView(story, progress, inventory, facts).travelers.ivy;
  const talk = (story: StoredStory) => dialogueNodeFor("ivy", view(story));
  const turnIn = (story: StoredStory) => applyTurnIn(story, "ivy", inventory, facts);

  const fresh = freshStory();
  expect(talk(fresh)).toMatchObject({ speakerName: "Beara", dialogueText: expect.stringContaining("12 crops") });
  const met = meetTraveler(fresh, "ivy", progress).story;
  const harvested = applyStoryEvent(met, { kind: "harvested", stock: "radish", count: 12 });
  expect(view(harvested).quest?.title).toBe("Real Roots");
  expect(talk(harvested).dialogueText).toContain("20 crops");

  const next = turnIn(harvested).story;
  const almost = applyStoryEvent(next, { kind: "watered", count: 19 });
  expect(view(almost).quest).toMatchObject({ title: "Field Data", objectives: [{ have: 19, need: 20 }] });
  expect(turnIn(almost).outcome).toBe("not-ready");
  const watered = applyStoryEvent(almost, { kind: "watered", count: 1 });
  expect(talk(watered).dialogueText).toContain("keepsake");
  const completed = turnIn(watered);
  expect(completed).toMatchObject({ outcome: "completed", granted: ["hyperdense_square_seeds"], inventory });
  expect(turnIn(completed.story).granted).toEqual([]);
});
