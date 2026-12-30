import { describe, expect, it } from "vitest";
import { FIRST_DAYS_ITEMS, firstDaysMark, firstDaysStart, type FirstDaysState } from "./first-days";
import { HOUSE_GOAL, WORKSHOP_GOAL, farmGoal, type FarmGoalInput } from "./goal";
import { layoutMap } from "./map-layout";
import city from "@/public/stackacres-td/areas/city/area.json";

type FirstDaysTask = Parameters<typeof firstDaysMark>[1];
const after = (...tasks: FirstDaysTask[]): FirstDaysState => tasks.reduce(firstDaysMark, firstDaysStart(true));
const all = after(...FIRST_DAYS_ITEMS.map((item) => item.id));
const bed = (state: string, isWatered = true) => ({ stock: "radish", state, isWatered }) as FarmGoalInput["units"][number];
const at = (over: Partial<FarmGoalInput>) =>
  farmGoal({ state: firstDaysStart(true), units: [], inventory: {}, seedStock: { radish: 3 }, hour: 9, loafStep: null, ...over });
const watered = after("letter", "clear", "dig", "plant", "water");
const growing = [bed("working")];

describe("the next step", () => {
  it("is the letter first, and nothing for a farm without the list or with it hidden", () => {
    expect(at({})?.id).toBe("letter");
    expect(at({ state: null })).toBeNull();
    expect(at({ state: { ...firstDaysStart(true), hidden: true } })).toBeNull();
  });

  it("never sends anyone back to a job they walked past", () => {
    expect(at({ state: after("dig") })?.id).toBe("plant");
  });

  it("fills the first wait: other seeds, then Ray's carrots, then bed", () => {
    expect(at({ state: watered, units: growing, seedStock: { radish: 2 }, inventory: { carrot: 3 } })?.id).toBe("rest");
    expect(at({ state: watered, units: growing, seedStock: {}, inventory: { carrot: 3 } })).toMatchObject({ id: "sell", place: { name: "General Store", tag: "generalstore" } });
    expect(at({ state: watered, units: growing, seedStock: {}, inventory: { carrot: 3 }, hour: 19 })?.id).toBe("sleep");
  });

  it("puts a dry bed before anything else, and a ripe one before that", () => {
    expect(at({ state: watered, units: [bed("dry", false), bed("working")], inventory: { carrot: 3 } })?.id).toBe("dry");
    expect(at({ state: watered, units: [bed("dry", false), bed("ready")], inventory: { carrot: 3 } })?.id).toBe("ripe");
  });

  it("points at the seed counter when the pouch is empty", () => {
    const sold = firstDaysMark(watered, "sell");
    expect(at({ state: sold, units: growing, seedStock: {} })).toMatchObject({ id: "seed", place: { name: "Farmers’ Market" } });
    expect(at({ state: all, seedStock: {}, loafStep: "Next." })?.id).toBe("wheat-seed");
  });

  it("wants new seed in the ground before bed, and does not send anyone shopping twice", () => {
    const sold = firstDaysMark(watered, "sell");
    expect(at({ state: sold, units: growing, seedStock: { wheat: 4 }, hour: 19 })?.id).toBe("sow");
    expect(at({ state: sold, units: growing, seedStock: { wheat: 4 }, hour: 23 })?.id).toBe("sleep");
    expect(at({ state: sold, units: Array(7).fill(growing[0]), seedStock: {}, hour: 12 })?.id).toBe("wait");
  });

  it("follows the first loaf, then goes away for good", () => {
    expect(at({ state: all, seedStock: { wheat: 4 }, loafStep: "Grind the wheat." })).toMatchObject({ id: "loaf", hint: "Grind the wheat." });
    expect(at({ state: all, loafStep: null })).toBeNull();
  });

  it("points at the Workshop when the loaf's next step is inside it", () => {
    expect(at({ state: all, seedStock: { wheat: 4 }, loafStep: "Put up the Oven.", loafAt: "Workshop" })?.place).toEqual({ name: "Workshop", tag: WORKSHOP_GOAL });
    expect(at({ state: all, seedStock: { wheat: 4 }, loafStep: "Choose a spot.", loafAt: "The Homestead" })?.place).toBeUndefined();
    expect(at({ state: all, seedStock: { wheat: 4 }, loafStep: "Bake.", loafAt: "House" })?.place?.tag).toBe(HOUSE_GOAL);
  });

  it("does not send anyone for more wheat while the last of it is being ground", () => {
    const empty = { state: all, units: [], seedStock: {}, inventory: {}, loafStep: "The Feed Grinder is grinding your flour." };
    expect(at({ ...empty })?.id).toBe("wheat-seed");
    expect(at({ ...empty, loafMaking: true })?.id).toBe("loaf");
  });

  it("spends the wait on what the first loaf needs", () => {
    const sold = firstDaysMark(watered, "sell");
    const wait = { state: sold, units: Array(7).fill(growing[0]), seedStock: {}, hour: 12 };
    expect(at({ ...wait, loafStep: "You need 24 more Wood." })?.hint).toContain("You need 24 more Wood.");
    expect(at({ ...wait, loafStep: null })?.hint).toContain("fish");
  });

  it("names places the way the map sheet does", () => {
    const labels = layoutMap(4).areas.flatMap((area) => area.labels.map((label) => label.text));
    expect(labels).toEqual(expect.arrayContaining(["General Store", "Farmers’ Market"]));
    const tags = new Set<string | undefined>(city.props.map((prop) => (prop as { tag?: string }).tag));
    for (const tag of ["generalstore", "elevator", "stall:2"]) expect(tags.has(tag)).toBe(true);
  });
});
