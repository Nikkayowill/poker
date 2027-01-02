import { describe, expect, it } from "vitest";
import { firstDaysChecklist, firstDaysStart, parseFirstDays } from "./first-days";
import type { PersonRow } from "./people-page";
import { FRESH_MEMORY } from "./talk/memory";
import { rayLead, rayNote } from "./ray-guide";

const planted = { done: ["letter", "clear", "dig", "plant"], hidden: false } as const;
const harvested = { done: [...planted.done, "water", "pick"], hidden: false } as const;
const town = { day: 12, people: [], record: {}, caughtFish: false, bakedBread: false, contract: null };
const water = { id: "water", label: "Water it", hint: "Tap the bed." };

describe("Ray on the farm", () => {
  it("teaches the same step with the player's controls, then waits for a tap", () => {
    expect(rayNote(planted, water, null, 12, "manual")).toMatchObject({ automatic: true, text: expect.stringContaining("Choose the watering can") });
    expect(rayNote(planted, water, null, 12, "touch")?.text).toContain("Tap the planted bed");
    const wet = firstDaysChecklist(planted, [{ state: "working", stock: "radish", isWatered: true }]);
    expect(rayNote(wet, { ...water, id: "rest" }, null, 12, "touch")?.automatic).toBe(false);
    expect(rayNote(harvested, water, null, 12, "manual")).toBeNull();
    expect(rayNote(firstDaysStart(false), water, null, 12, "manual")).toBeNull();
  });

  it("introduces people who share the player's interests and skips friends already met", () => {
    expect(rayLead(planted, town)).toBeNull();
    expect(rayLead(harvested, town)?.name).toBe("Dev");
    expect(rayLead(harvested, { ...town, caughtFish: true })?.name).toBe("Jonah");
    const record = { jonah: { ...FRESH_MEMORY, talks: 1 } };
    expect(rayLead(harvested, { ...town, record, caughtFish: true, bakedBread: true })?.name).toBe("Mateo");
    const contract = { id: "order", item: "stew", quantity: 2, goldReward: 20, influenceReward: 10, status: "open", createdAt: "" } as const;
    expect(rayLead(harvested, { ...town, contract })?.name).toBe("Ada");
    expect(rayLead(harvested, { ...town, contract: { ...contract, status: "passed" } })?.name).toBe("Dev");
  });

  it("passes on news of a new story before offering an introduction", () => {
    const person: PersonRow = {
      id: "ivy", name: "Beara", about: "Farmhand · the Homestead", points: 9, closeness: 1,
      standing: "Friend", toNext: 15, fill: 0, giftedToday: false, loved: null,
      story: { waiting: true, told: 1, of: 4 },
    };
    const lead = rayLead(harvested, { ...town, people: [person], caughtFish: true });
    expect(lead).toMatchObject({ id: "story:ivy:1", name: "Beara", line: expect.stringContaining("the Homestead") });
    expect(rayLead(harvested, { ...town, people: [{ ...person, story: null }], caughtFish: true })?.name).toBe("Jonah");
  });

  it("keeps a read clue quiet through reloads, and waits a farm day for a fresh one", () => {
    const read = parseFirstDays(JSON.stringify({ ...harvested, rayNews: { day: 12, heard: ["meet:jonah"] } }));
    expect(rayLead(read, { ...town, caughtFish: true })?.name).toBe("Jonah");
    const next = rayLead(read, { ...town, day: 13, caughtFish: true });
    expect(next?.name).toBe("Dev");
    expect(rayNote(read, water, next, 12, "manual")).toBeNull();
    expect(rayNote(read, water, next, 13, "manual")).toMatchObject({ automatic: false, label: "About Dev" });
    expect(rayLead(read, { ...town, record: { dev: { ...FRESH_MEMORY, talks: 1 } } })).toBeNull();
  });
});
