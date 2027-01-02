import { describe, expect, it } from "vitest";
import { buildCost } from "./build-cost";
import { FIRST_DAYS_ITEMS, firstDaysMark, firstDaysStart, type FirstDaysState } from "./first-days";
import { DOCK_GOAL, HOUSE_GOAL, RAY_GOAL, WEED_GOAL, WORKSHOP_GOAL, farmGoal, type FarmGoalInput } from "./goal";
import { seedsOpenedLine } from "./seed-unlocks";
import { layoutMap } from "./map-layout";
import city from "@/public/stackacres-td/areas/city/area.json";

type FirstDaysTask = Parameters<typeof firstDaysMark>[1];
const after = (...tasks: FirstDaysTask[]): FirstDaysState => tasks.reduce(firstDaysMark, firstDaysStart(true));
const all = after(...FIRST_DAYS_ITEMS.map((item) => item.id));
const bed = (state: string, isWatered = true) => ({ stock: "radish", state, isWatered }) as FarmGoalInput["units"][number];
const at = (over: Partial<FarmGoalInput>) =>
  farmGoal({ marketProgress: "built", state: firstDaysStart(true), units: [], inventory: {}, seedStock: { radish: 3 }, hour: 9, loafStep: null, ...over });
const watered = after("letter", "clear", "dig", "plant", "water");
const growing = [bed("working")];

const job = (over: object = {}) =>
  ({ code: "easy_fish_1", slot: "easy", label: "Catch 1 fish", progress: 0, target: 1, goldReward: 60, claimable: false, claimed: false, ...over }) as NonNullable<FarmGoalInput["jobs"]>[number];
const wheat = { stock: "wheat", state: "working", isWatered: true, growDays: 4, daysGrown: 1 } as FarmGoalInput["units"][number];

describe("while the wheat grows", () => {
  const waiting = { state: all, units: [wheat], seedStock: {}, loafStep: "Needs wheat.", loafGrowing: true };

  it("offers today's job with its pay, and counts the mornings", () => {
    expect(at({ ...waiting, jobs: [job()] })).toMatchObject({ id: "job:easy_fish_1", label: "Catch 1 fish", hint: "Today's job pays 60 Gold. Your wheat is ripe in 3 mornings." });
  });

  it("sends the farmer for pay that is waiting, before the next job or bed", () => {
    const jobs = [job(), job({ code: "steady_mine_10", goldReward: 180, claimable: true })];
    expect(at({ ...waiting, hour: 20, jobs })).toMatchObject({ id: "paid:steady_mine_10", label: "Take your 180 Gold" });
    // Everything on the board is one visit, the week's job with it.
    const week = job({ code: "long_mine_45", slot: "long", goldReward: 900, claimable: true });
    expect(at({ ...waiting, jobs: [...jobs, week] })).toMatchObject({ label: "Take your 1,080 Gold", hint: expect.stringMatching(/^Jobs done\./) });
  });

  it("goes quiet when the jobs are done, and leaves the week's long job out", () => {
    expect(at({ ...waiting, jobs: [job({ claimed: true }), job({ slot: "long" })] })?.id).toBe("wheat");
    expect(at({ ...waiting, hour: 20, jobs: [job()] })?.id).toBe("sleep");
  });

  it("says to pick the wheat on the morning it is ripe", () => {
    const ripe = [{ ...wheat, state: "ready" }] as FarmGoalInput["units"];
    expect(at({ ...waiting, units: ripe, jobs: [job()] })).toMatchObject({ id: "ripe", label: "Pick your Wheat" });
    // Enough is in the barn already: the grinder is the next step, not the rest of the field.
    expect(at({ ...waiting, units: ripe, loafGrowing: false })?.id).toBe("loaf");
  });

  it("goes to the beds while the flour grinds, and to the grinder when it is done", () => {
    const grinding = { ...waiting, units: [bed("ready")], loafGrowing: false, loafMaking: true };
    expect(at({ ...grinding, loafBusy: true })?.id).toBe("ripe");
    expect(at({ ...grinding, units: [bed("dry")], loafBusy: true })?.id).toBe("dry");
    expect(at({ ...grinding, units: [bed("working")], loafBusy: true })?.id).toBe("loaf");
    expect(at({ ...grinding, loafBusy: false })?.id).toBe("loaf");
  });

  it("never offers a job the farm cannot do while it waits", () => {
    const offered = (code: string, units = [wheat]) => at({ ...waiting, units, jobs: [job({ code, label: code })] })?.id;
    for (const code of ["steady_harvest_10", "easy_harvest_3", "easy_water_5", "steady_flour_2", "steady_bread_1", "easy_forage_2", "easy_collect_2"]) {
      expect(offered(code), code).toBe("wheat");
    }
    for (const code of ["easy_chop_3", "steady_mine_10", "steady_fish_3", "easy_visit_ray"]) expect(offered(code), code).toBe(`job:${code}`);
  });

  it("tends the other beds before any job, and sows before bed", () => {
    const jobs = [job()];
    expect(at({ ...waiting, units: [wheat, bed("dry"), bed("ready")], jobs })).toMatchObject({ id: "ripe", label: "Pick your Radishes" });
    expect(at({ ...waiting, units: [wheat, bed("dry")], hour: 20, jobs })?.id).toBe("dry");
    expect(at({ ...waiting, seedStock: { eggplant: 2 }, hour: 20, jobs })?.id).toBe("sow");
  });

  it("suggests a quick crop, while there is time for town and it can beat the wheat", () => {
    const stall = { ...waiting, openSeeds: ["corn", "broccoli", "carrot", "wheat"] as const, day: 0, jobs: [job()] };
    expect(at(stall)).toMatchObject({ id: "quick-crop", hint: expect.stringContaining("Cora sells Carrot seed.") });
    const jobInstead = (over: Partial<FarmGoalInput>, why: string) => expect(at({ ...stall, ...over })?.id, why).toBe("job:easy_fish_1");
    jobInstead({ hour: 17 }, "too late for town");
    jobInstead({ units: [{ ...wheat, daysGrown: 0 }] }, "just back from town");
    jobInstead({ units: [wheat, bed("working")] }, "a quick crop is in");
    jobInstead({ units: [{ ...wheat, daysGrown: 3 }] }, "the wheat is up first");
  });

  it("sends the farmer back once for the seed a new building opened", () => {
    const lettuce = { ...bed("working"), stock: "lettuce" } as FarmGoalInput["units"][number];
    const carrot = { ...bed("working"), stock: "carrot" } as FarmGoalInput["units"][number];
    const stall = { ...waiting, openSeeds: ["lettuce", "spinach", "carrot", "wheat"] as const, day: 0 };
    expect(at({ ...stall, units: [wheat, carrot] })?.hint).toContain("Cora sells Lettuce and Spinach seed.");
    expect(at({ ...stall, units: [wheat, carrot, lettuce] })?.id).toBe("wheat");
  });

  it("names the next kitchen piece on a day with no jobs left", () => {
    const piece = (kind: "counter" | "stew_pot", gold: number) => ({ ...buildCost(kind, gold, {}), built: false, opens: seedsOpenedLine(kind) });
    const kitchen = (gold: number) => [piece("stew_pot", gold), piece("counter", gold)];
    expect(at({ ...waiting, kitchen: kitchen(1_040) })).toMatchObject({
      id: "kitchen:counter", label: "Build the Kitchen Counter", hint: expect.stringMatching(/^800 Gold at the stove in your house\. Opens .*Lettuce.* seeds\. Your wheat/), place: { tag: HOUSE_GOAL },
    });
    const saving = at({ ...waiting, kitchen: kitchen(300) });
    expect(saving).toMatchObject({ label: "Save for the Kitchen Counter", hint: expect.stringMatching(/^500 Gold to go\. Fish sell in town/) });
    expect(saving?.place, "too tired to cast").toBeUndefined();
    expect(at({ ...waiting, kitchen: kitchen(300), canFish: true })).toMatchObject({ hint: expect.stringContaining("Fish from the dock"), place: { tag: DOCK_GOAL } });
    expect(at({ ...waiting, kitchen: kitchen(1_040), jobs: [job()] })?.id, "a paid job comes first").toBe("job:easy_fish_1");
  });

  it("fills the beds a harvest left bare before it says to save up", () => {
    const stew = { ...buildCost("stew_pot", 300, {}), built: false, opens: seedsOpenedLine("stew_pot") };
    const lettuce = { ...bed("working"), stock: "lettuce" } as FarmGoalInput["units"][number];
    const tomorrow = { ...wheat, daysGrown: 3 };
    const bare = { ...waiting, units: [tomorrow, lettuce], bareBeds: 3, openSeeds: ["corn", "potato", "carrot", "wheat"] as const, day: 0, kitchen: [stew] };
    expect(at(bare)).toMatchObject({ id: "bare-beds", label: "Fill your bare beds", hint: expect.stringMatching(/^Cora sells Carrot.* seed\. .*Your wheat is ripe tomorrow morning\.$/), place: { tag: "stall:2" } });
    expect(at(bare)?.hint, "corn costs more than a new farm can spare").not.toContain("Corn");
    // A radish sells for twice its seed, so it is worth a bare bed, after the carrot.
    expect(at({ ...bare, openSeeds: ["radish", "carrot", "wheat"] })?.hint).toMatch(/^Cora sells Carrot and Radish seed\./);
    expect(at({ ...bare, openSeeds: ["radish", "wheat"] })?.hint).toMatch(/^Cora sells Radish seed\./);
    expect(at({ ...bare, bareBeds: 1 })?.label).toBe("Fill your bare bed");
    expect(at({ ...bare, canFish: true })?.id, "planting comes before fishing").toBe("bare-beds");
    expect(at({ ...bare, bareBeds: 0 })?.id).toBe("kitchen:stew_pot");
    expect(at({ ...bare, hour: 17 })?.id, "too late for town").toBe("kitchen:stew_pot");
    expect(at({ ...bare, jobs: [job()] })?.id).toBe("job:easy_fish_1");
    expect(at({ ...bare, seedStock: { carrot: 3 } })?.hint).toMatch(/^The beds you picked are ready for it\. Water it/);
    expect(at({ ...bare, seedStock: { carrot: 4 } })?.hint).toMatch(/^Dig a bed at home/);
  });

  it("sells the fresh produce but keeps the bait and the bread", () => {
    expect(at({ ...waiting, inventory: { radish: 6, wheat: 2 }, jobs: [job()] })?.id).toBe("job:easy_fish_1");
    expect(at({ ...waiting, inventory: { radish: 6, eggplant: 3 } })).toMatchObject({ id: "sell", label: "Sell your Eggplants in town" });
  });

  it("sells the catch once the fishing is over, never between casts", () => {
    const stew = { ...buildCost("stew_pot", 300, {}), built: false, opens: seedsOpenedLine("stew_pot") };
    const caught = { ...waiting, inventory: { trout: 4, bluegill: 3 }, kitchen: [stew], hour: 14 };
    expect(at(caught)).toMatchObject({ id: "sell-fish", hint: expect.stringMatching(/^They're worth 45 Gold at the Market Booth\./), place: { tag: "market-booth" } });
    expect(at({ ...caught, canFish: true })?.id, "still fishing").toBe("kitchen:stew_pot");
    expect(at({ ...caught, canFish: true, hour: 8 })?.id, "yesterday's catch").toBe("sell-fish");
    expect(at({ ...caught, hour: 17 })?.id, "too late for town").toBe("kitchen:stew_pot");
    expect(at({ ...caught, inventory: { bluegill: 9 } })?.id, "not worth the walk").toBe("kitchen:stew_pot");
    expect(at({ ...caught, jobs: [job()] })?.id, "a paid job comes first").toBe("job:easy_fish_1");
    expect(at({ ...caught, kitchen: [{ ...buildCost("stew_pot", 1_600, {}), built: false, opens: null }] })?.id, "the kitchen it can pay for comes first").toBe("kitchen:stew_pot");
  });

  it("shows the way to a job that happens in one spot", () => {
    expect(at({ ...waiting, jobs: [job()] })?.place?.tag).toBe(DOCK_GOAL);
    expect(at({ ...waiting, jobs: [job({ code: "easy_visit_ray" })] })?.place?.tag).toBe(RAY_GOAL);
    expect(at({ ...waiting, jobs: [job({ code: "easy_chop_3" })] })?.place).toBeUndefined();
  });

  it("names the Farm Board, which is where the game keeps jobs and pay", () => {
    expect(at({ ...waiting, jobs: [job()] })).toMatchObject({ opens: "board" });
    const paid = at({ ...waiting, jobs: [job({ claimable: true })] });
    expect(paid).toMatchObject({ opens: "board", hint: expect.stringContaining("Farm Board") });
    expect(at({ ...waiting })?.opens).toBeUndefined();
  });

  it("gives way to the loaf once there is something to do about it", () => {
    expect(at({ ...waiting, loafGrowing: false, jobs: [job()] })?.id).toBe("loaf");
    expect(at({ ...waiting, units: [wheat, { ...wheat, state: "ready" }], jobs: [job()] })?.id).toBe("ripe");
    expect(at({ ...waiting, loafMaking: true, jobs: [job()] })?.id).toBe("loaf");
  });
});

it("offers the early bedtime from noon, never before", () => {
  const beds = ["radish", "radish", "radish", "wheat"].map((stock) => ({ ...wheat, stock, daysGrown: 0 }) as FarmGoalInput["units"][number]);
  const day = { state: after("letter", "clear", "dig", "plant", "water", "sell"), units: beds, seedStock: {} };
  expect(at({ ...day, hour: 11 })?.id).toBe("wait");
  expect(at({ ...day, hour: 12 })).toMatchObject({ id: "early", place: { tag: HOUSE_GOAL } });
  // With only the first beds in, seed for tonight comes first.
  expect(at({ ...day, units: beds.slice(0, 3), hour: 14 })?.id).toBe("seed");
});

describe("from the first loaf to the first stew", () => {
  const pot = (gold: number) => [
    { ...buildCost("stew_pot", gold, {}), built: false, opens: seedsOpenedLine("stew_pot") },
    { ...buildCost("counter", gold, {}), built: false, opens: null },
  ];
  const plant = (stock: string, daysGrown = 0, state = "working") => ({ stock, state, isWatered: true, growDays: stock === "carrot" ? 2 : 3, daysGrown }) as FarmGoalInput["units"][number];
  const saving = { state: all, seedStock: {}, stewAhead: true, kitchen: pot(300), hour: 10, day: 0 };
  const cooking = { ...saving, kitchen: [], openSeeds: ["potato", "onion", "carrot", "wheat"] as const };

  it("saves for the pot Ray asked for, not whatever is cheapest", () => {
    expect(at({ ...saving, canFish: true })).toMatchObject({ id: "kitchen:stew_pot", label: "Save for the Stew Pot", hint: expect.stringMatching(/^700 Gold to go\. .*all you grow\.$/), place: { tag: DOCK_GOAL } });
    expect(at({ ...saving, kitchen: pot(1_000), inventory: { flour: 5 } })).toMatchObject({ label: "Build the Stew Pot", place: { tag: HOUSE_GOAL } });
    expect(at({ ...saving, stewAhead: false })).toBeNull();
    expect(at({ ...saving, state: { ...all, hidden: true } })).toBeNull();
  });

  it("keeps the farm's day going: pay, beds, town, the day's job, then bare beds", () => {
    expect(at({ ...saving, units: [plant("carrot", 0, "dry")], jobs: [job({ claimable: true })] })?.id).toBe("paid:easy_fish_1");
    expect(at({ ...saving, units: [plant("carrot", 0, "dry")], seedStock: { carrot: 2 } })?.id).toBe("dry");
    expect(at({ ...saving, seedStock: { carrot: 2 } })?.id).toBe("sow");
    expect(at({ ...saving, jobs: [job()] })).toMatchObject({ id: "job:easy_fish_1", hint: "Today's job pays 60 Gold." });
    expect(at({ ...saving, bareBeds: 4, openSeeds: ["carrot", "wheat"] })?.hint, "wheat is worth growing again").toMatch(/^Cora sells Carrot and Wheat seed\./);
    expect(at({ ...saving, hour: 19, jobs: [job()] })?.id).toBe("sleep");
  });

  it("takes the better load to town, and says what it is worth", () => {
    expect(at({ ...saving, inventory: { flour: 5, carrot: 3 } })).toMatchObject({ id: "sell:grain-elevator", label: "Sell your Flour in town", hint: expect.stringMatching(/^Your load is worth 120 Gold at the Grain Elevator\./), place: { tag: "elevator" } });
    expect(at({ ...saving, inventory: { flour: 1, carrot: 6 } })).toMatchObject({ label: "Sell your Carrots in town", place: { tag: "market-booth" } });
    expect(at({ ...saving, inventory: { bread: 9, radish: 9, lettuce: 2 } })?.id, "bread is for eating, radishes are bait").toBe("kitchen:stew_pot");
    const caught = { flour: 1, carrot: 3, trout: 6 };
    expect(at({ ...saving, inventory: caught, canFish: true }), "yesterday's catch goes too").toMatchObject({ label: "Sell your fish in town", hint: expect.stringContaining("worth 69 Gold at the Market Booth") });
    expect(at({ ...saving, inventory: caught, canFish: true, hour: 14 })?.hint, "still fishing").toContain("worth 24 Gold at the Grain Elevator");
    expect(at({ ...saving, inventory: { flour: 5 }, hour: 17 })?.id, "too late for town").toBe("kitchen:stew_pot");
  });

  it("goes from the pot to the bowl", () => {
    expect(at({ ...cooking, inventory: { carrot: 3 } })).toMatchObject({ id: "stew-seed", label: "Buy Potato and Onion seed", hint: "Your first stew needs 2 Potatoes and 1 Onion. Cora sells the seed.", place: { tag: "stall:2" } });
    expect(at({ ...cooking, inventory: { carrot: 3 }, bareBeds: 6 })?.hint, "one trip to Cora").toMatch(/Get Carrot and Wheat for your other beds while you're at Cora's\.$/);
    expect(at({ ...cooking, inventory: { carrot: 3, trout: 4 } })?.hint, "not sold by mistake").toBe("Your load is worth 41 Gold at the Market Booth. Keep 2 Carrots for your stew.");
    const planted = [plant("potato", 1), plant("onion", 1)];
    expect(at({ ...cooking, inventory: { carrot: 3 }, units: planted })).toMatchObject({ id: "stew", hint: expect.stringContaining("It's all ripe in 2 mornings.") });
    const later = [...planted, plant("carrot", 1), plant("carrot", 0), plant("potato", 0)];
    expect(at({ ...cooking, units: later })?.hint, "a later bed does not put it back").toContain("It's all ripe in 2 mornings.");
    expect(at({ ...cooking, inventory: { carrot: 2, potato: 3, onion: 1 } })).toMatchObject({ id: "stew-cook", place: { tag: HOUSE_GOAL } });
    expect(at({ ...cooking, inventory: { carrot: 4 }, units: planted })?.id, "two are for the stew and two are not worth the walk").toBe("stew");
  });
});

describe("the next step", () => {
  it("is the letter first, and nothing for a farm without the list or with it hidden", () => {
    expect(at({})?.id).toBe("letter");
    expect(at({ state: null })).toBeNull();
    expect(at({ state: { ...firstDaysStart(true), hidden: true } })).toBeNull();
  });

  it("points to the weeds, which are off the screen from the front door", () => {
    expect(at({ state: after("letter") })).toMatchObject({ id: "clear", place: { tag: WEED_GOAL } });
    expect(at({ state: after("letter", "clear") })?.place).toBeUndefined();
  });

  it("never sends anyone back to a job they walked past", () => {
    expect(at({ state: after("dig") })?.id).toBe("plant");
  });

  it("fills the first wait: other seeds, then produce already in the bag, then bed", () => {
    expect(at({ state: watered, units: growing, seedStock: { radish: 2 }, inventory: { carrot: 3 } })?.id).toBe("rest");
    expect(at({ state: watered, units: growing, seedStock: {}, inventory: { carrot: 3 } })).toMatchObject({ id: "sell", place: { name: "Farmers’ Market", tag: "market-booth" } });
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

it("can prepare a booth with no free produce and earn seed money from one fish", () => {
  const planted = { state: watered, units: growing, seedStock: {}, inventory: {} };
  expect(at({ ...planted, marketProgress: "unlicensed" })?.id).toBe("selling-license");
  expect(at({ ...planted, marketProgress: "licensed" })?.id).toBe("build-booth");
  const broke = { state: watered, units: [], seedStock: {}, gold: 0, canFish: true };
  expect(at(broke)?.id).toBe("fish-for-seed");
  expect(at({ ...broke, inventory: { perch: 1 } })?.id).toBe("sell-fish");
  expect(at({ ...broke, state: { ...watered, hidden: true } })).toBeNull();
});

it("routes a new seller to the counter, the plot, then the booth", () => {
  const sale = { state: watered, units: growing, seedStock: {}, inventory: { carrot: 3 } };
  expect(at({ ...sale, marketProgress: "unlicensed" })).toMatchObject({ id: "selling-license", place: { tag: "postoffice" } });
  expect(at({ ...sale, marketProgress: "licensed" })).toMatchObject({ id: "build-booth", place: { tag: "market-booth" }, hint: expect.stringContaining("5 Wood") });
  expect(at({ ...sale, marketProgress: "built" })).toMatchObject({ id: "sell", place: { name: "Farmers’ Market", tag: "market-booth" } });
});
