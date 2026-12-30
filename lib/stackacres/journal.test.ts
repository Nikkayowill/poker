import { describe, expect, it } from "vitest";
import {
  journalView,
  type JournalCueKind,
  type JournalInput,
} from "./journal";
import { CHAPTERS } from "./chapters";
import { firstDaysMark, type FirstDaysState } from "./first-days";
import { farmGoal, HOUSE_GOAL, WORKSHOP_GOAL } from "./goal";
import { emptyInventory, type StackAcresInventory } from "./inventory";
import { toMachineSnapshot, type MachineKind } from "./machines";
import { RECIPE_CATALOGUE } from "./recipes";
import { optimisticallyStockedUnit, withLocalClockUnit, type StackAcresUnitSnapshot } from "./units";
import { STACKACRES_CATALOGUE, type StackAcresStock } from "./catalogue";
import type { StackAcresUnitState } from "./units";
import type { StackAcresContractRow } from "./contracts";

const FRESH: JournalInput = {
  gold: 0,
  inventory: emptyInventory(),
  built: new Set<MachineKind>(),
  made: new Set(),
  units: [],
  contract: null,
  farmBoard: null,
  progress: { sectors: [], influence: 0, greenhouseBuilt: false, cropFieldsUnlocked: false },
  machines: [],
  woodNodes: [],
  stoneNodes: [],
  forageNodes: [],
  seedStock: {},
  nowMs: Date.parse("2026-09-21T12:00:00.000Z"),
};

const farm = (patch: Partial<JournalInput> = {}): JournalInput => ({ ...FRESH, units: [unit("working")], ...patch });

const unit = (state: StackAcresUnitState, stock: StackAcresStock = "wheat"): StackAcresUnitSnapshot => ({
  id: `u-${state}-${stock}`,
  state,
  stock,
  stake: 0,
  yieldQuantity: 1,
  startedAt: "2026-09-21T00:00:00.000Z",
  readyAt: "2026-09-21T00:05:00.000Z",
  progress: 1,
  hungryAt: null,
  thirstyAt: null,
  isWatered: true,
  seed: false,
  soilSlot: null,
  muckFee: null,
  permanent: false,
  housedIn: null,
});

const order = (item: StackAcresContractRow["item"], quantity: number): StackAcresContractRow => ({
  id: "c1",
  item,
  quantity,
  goldReward: 140,
  influenceReward: 10,
  status: "open",
  createdAt: "2026-09-21T00:00:00.000Z",
});

const holding = (item: string, quantity: number): StackAcresInventory => ({ [item]: quantity });

const cueFor = (patch: Partial<JournalInput>): JournalCueKind => journalView(farm(patch)).now.kind;

describe("Ray's first days on the farm", () => {
  const planted: FirstDaysState = { done: ["letter", "clear", "dig", "plant"], hidden: false };
  const watered = firstDaysMark(planted, "water");
  const picked = firstDaysMark(watered, "pick");
  const complete = firstDaysMark(picked, "sell");
  const growing = { ...unit("working", "radish"), growDays: 1 };
  const now = (state: FirstDaysState, patch: Partial<JournalInput> = {}, hour = 9) =>
    journalView(farm({ units: [growing], seedStock: { radish: 2 }, firstDays: { state, hour }, ...patch })).now;

  it("connects a watered bed to dawn, including when the rain did the watering", () => {
    expect(now(planted).line).toContain("6 AM");
    expect(now(watered).line).toContain("house from 6 PM");
    for (const hour of [18, 23, 1]) expect(now(watered, {}, hour).line).toContain("house now");
    expect(now(watered, {}, 6).line).toContain("from 6 PM");
  });

  it("uses the current bed, even when ticks say yesterday's watering is done", () => {
    expect(now(watered, { units: [unit("ready", "radish")] }).line).toContain("radish is ripe");
    expect(now(watered, { units: [growing, unit("dry")], water: 0 }).where).toBe("The well");
    expect(now(watered, { units: [unit("working", "hen")] }).kind).toBe("sow");
    expect(now(watered, { units: [] }).kind).toBe("sow");
    expect(now({ ...watered, hidden: true }).kind).toBe("gather");
  });

  it("names a real buyer for what remains without repeating a sale made out of order", () => {
    const harvest = { units: [], inventory: { radish: 2, carrot: 3 } };
    expect(now(picked, harvest).line).toMatch(/2 Radishes.*west road.*General Store/);
    expect(now(picked, { units: [], inventory: { wheat: 3 } }).line).toContain("Grain Elevator");
    expect(now(picked, { units: [], inventory: { radish: 0, stone: 4 } }).kind).toBe("sow");
    expect(now(firstDaysMark(watered, "sell")).kind).toBe("grow");
    expect(now(complete, harvest).kind).toBe("loaf");
  });

  it("keeps the bread route available across empty beds until hidden or baked", () => {
    const supplied = { units: [], gold: 700, inventory: { wood: 15, wheat: 3 } };
    expect(now(complete, supplied)).toMatchObject({ kind: "loaf", where: "Workshop" });
    const equipped = { ...supplied, built: new Set<MachineKind>(["mill", "oven"]) };
    expect(now(complete, equipped).line).toContain("Grind your wheat");
    expect(now(complete, { ...equipped, inventory: { flour: 1 } })).toMatchObject({ where: "House", line: "Bake bread at the Oven." });
    expect(now({ ...complete, hidden: true }, equipped).kind).toBe("sow");
    expect(now(complete, { ...equipped, made: new Set(["bread"]) }).kind).toBe("sow");
  });

  it("leaves urgent work ahead of starter advice", () => {
    expect(now(watered, { units: [growing, unit("hungry", "hen")] }).kind).toBe("hungry");
    expect(now(watered, { inventory: { carrot: 3 }, contract: order("carrot", 2) }).kind).toBe("contract");
    expect(now(picked, { inventory: { radish: 2 }, contract: order("radish", 2) }).kind).toBe("contract");
    expect(now(complete, { units: [unit("ready")] }).kind).toBe("harvest");
  });

  it("keeps Ray and the tag on the remaining radishes before the trip to sell carrots", () => {
    const advice = (radish: number, hour = 11) => {
      const units = Array.from({ length: 3 - radish }, (_, i) => ({ ...growing, id: `bed-${i}` }));
      const input = { units, inventory: { carrot: 3 }, seedStock: { radish } };
      const goal = farmGoal({ ...input, state: watered, hour, loafStep: null });
      return { goal: goal?.id, ray: now(watered, input, hour) };
    };
    const first = advice(2);
    expect(first).toMatchObject({ goal: "rest", ray: { kind: "grow" } });
    expect(first.ray.line).toMatch(/Plant.*2 radish seeds/);
    expect(first.ray.line).not.toContain("General Store");
    expect(advice(1).ray.line).toMatch(/Plant.*last radish seed\b/);
    const town = advice(0);
    expect(town).toMatchObject({ goal: "sell", ray: { kind: "sell" } });
    expect(town.ray.line).toMatch(/^Crops grow at 6 AM\. .*3 Carrots.*west road/);
    expect(advice(0, 16).ray.kind).toBe("grow");
  });

  it("counts rain, ignores other seed and lets a harvest go to town even after dark", () => {
    const carrots = { inventory: { carrot: 3 } };
    expect(now(planted, carrots).line).toMatch(/Plant.*2 radish seeds/);
    expect(now(watered, { ...carrots, seedStock: { wheat: 4 } }).kind).toBe("sell");
    expect(now(picked, { inventory: { radish: 2 } }, 19).kind).toBe("sell");
  });

  const bread = (patch: Partial<JournalInput>) => {
    const input = farm({ firstDays: { state: complete, hour: 11 }, units: [], built: new Set(["mill", "oven"]), workshop: "placed", ...patch });
    const journal = journalView(input);
    const goal = farmGoal({
      ...input, state: complete, hour: 11, loafStep: journal.chapters[0].current ? journal.milestoneStep : null, loafAt: journal.milestoneAt,
      loafGrowing: journal.chapters[0].goal?.at === null,
      loafMaking: input.machines.some(({ recipeId }) => recipeId === "flour" || recipeId === "bread"),
    });
    return { journal, goal };
  };

  it("points to the wheat seller with only carrot seed, then home with wheat seed", () => {
    const buy = bread({ seedStock: { carrot: 2 } });
    expect(buy.goal).toMatchObject({ id: "wheat-seed", place: { tag: "stall:2" } });
    expect(buy.journal.now.line).toContain("Cora");
    const sow = bread({ seedStock: { carrot: 2, wheat: 1 } });
    expect(sow.goal).toMatchObject({ id: "sow", place: { tag: "home" } });
    expect(sow.journal.now.line).toMatch(/plant.*wheat/i);
  });

  it("recognises the wheat already in the ground and ready after missed mornings", () => {
    const wheat = optimisticallyStockedUnit({ id: "bed", stock: "wheat", permanent: false, inGreenhouse: false, nowMs: FRESH.nowMs, day: 1 });
    expect(bread({ units: [wheat] }).journal.milestoneStep).toMatch(/wheat is growing/i);
    const ripe = withLocalClockUnit(wheat, FRESH.nowMs, 1 + wheat.growDays! + 2);
    const harvest = bread({ units: [ripe] });
    expect(harvest.goal?.id).toBe("ripe");
    expect(harvest.journal.milestoneStep).toMatch(/pick.*wheat/i);
    const grind = bread({ inventory: { wheat: ripe.yieldQuantity } });
    expect(grind.goal).toMatchObject({ place: { tag: WORKSHOP_GOAL } });
    expect(grind.goal?.hint).toContain("Grind your wheat");
  });

  function run(recipeId: "flour" | "bread" | "cattle_feed" | "cake") {
    const recipe = RECIPE_CATALOGUE[recipeId];
    const started = new Date(FRESH.nowMs - recipe.processingMs);
    return toMachineSnapshot({
      id: recipe.machine, kind: recipe.machine, status: "working", recipeId, startedAt: started.toISOString(),
      readyAt: new Date(FRESH.nowMs).toISOString(), unitsProcessing: recipe.output.quantity, autoFeedDay: null, autoFeeds: 0, version: 1,
    }, started);
  }

  it.each([["flour", WORKSHOP_GOAL], ["bread", HOUSE_GOAL]] as const)("updates the %s direction at completion without another snapshot", (recipe, tag) => {
    const machines = [run(recipe)];
    expect(bread({ machines, nowMs: FRESH.nowMs - 1 }).goal?.hint).not.toContain(`Collect your ${recipe}`);
    const ready = bread({ machines });
    expect(ready.journal.now.kind).toBe("collect");
    expect(ready.goal?.place?.tag).toBe(tag);
    expect(ready.goal?.hint).toContain(`Collect your ${recipe}`);
  });

  it("puts a stored Workshop back before directing the farmer to finished flour", () => {
    const machines = [run("flour")];
    const stored = bread({ machines, workshop: "stored" });
    expect(stored.goal?.place).toBeUndefined();
    expect(stored.journal.now.line).toContain("Place your stored Workshop");
    expect(stored.journal.chapters[0].goal?.line).toContain("Place your stored Workshop");
    expect(bread({ machines, workshop: "placed" }).goal?.place?.tag).toBe(WORKSHOP_GOAL);
  });

  it.each([
    ["cattle_feed", { wheat: 3 }, "Feed Grinder"],
    ["cake", { flour: 1 }, "Oven"],
  ] as const)("waits for %s to finish before asking to collect it and start the next recipe", (recipe, inventory, name) => {
    const machines = [run(recipe)];
    expect(bread({ machines, inventory, nowMs: FRESH.nowMs - 1 }).goal?.hint).toContain(`${name} is busy`);
    expect(bread({ machines, inventory }).goal?.hint).toContain(`Collect what's in the ${name}`);
  });
});

describe("the one line", () => {
  it("shows community supply even before the first delivery", () => {
    const community = { shelter: 0, grocery: 0 };
    expect(journalView(farm({ community })).community).toEqual(community);
  });

  it("explains the silo to farms without livestock and keeps the cost hint for hen owners", () => {
    const built = new Set<MachineKind>(["mill", "oven", "stew_pot", "counter"]);
    const made = new Set(["bread", "stew"] as const);
    expect(journalView(farm({ built, made })).milestoneStep).toContain("Livestock");
    expect(journalView(farm({ built, made, units: [unit("working", "hen")] })).milestoneStep).toContain("Stone");
  });

  it("tells a farm with seed and nothing planted to sow first, before any building", () => {
    const cue = journalView(farm({ units: [], seedStock: { wheat: 12 } })).now;
    expect(cue.kind).toBe("sow");
    expect(cue.line).toContain("Dig a bed");
    // The same line is read after every harvest, with beds already dug.
    expect(cue.line).not.toContain("yet");
    expect(cue.line).toContain("if you need one");
  });

  it("sends the Market's owner to the truck on the farm, not to town where it is only unloaded", () => {
    const view = { cycle: 1, lines: [{ item: "wood" as const, need: 18, loaded: 4, held: 14 }], full: false, unsettled: false, last: null, bareShelves: false };
    const cue = journalView(farm({ bus: { view, phase: { kind: "here", cycle: 1 }, hour: 9 } })).now;
    expect(cue.kind).toBe("bus");
    expect(cue.where).toContain("The Homestead");
    expect(cue.line).toContain("14 Wood");
  });

  it("sends a farm with nothing planted and no seed to Cora in the city", () => {
    const cue = journalView(farm({ units: [], seedStock: {} })).now;
    expect(cue.kind).toBe("seeds");
    expect(cue.line).toContain("Cora");
    expect(cue.where).toBe("Town Square");
  });

  it("guides a farmer through gathering, building and reusing the Workshop before the Feed Grinder", () => {
    const ready = { gold: 500, inventory: { wood: 24, stone: 12 } };
    expect(journalView(farm({ workshop: "unbuilt", gold: 500, inventory: { wood: 24 } })).now.line).toContain("12 more Stone");
    expect(journalView(farm({ workshop: "unbuilt", ...ready })).now.line).toContain("Build & arrange");
    expect(journalView(farm({ workshop: "stored" })).now.line).toContain("for free");
    expect(journalView(farm({ workshop: "placed", ...ready })).now.line).toContain("Feed Grinder");
  });

  it("points a farm with a crop planted at its first building, and says where the Wood comes from", () => {
    const cue = journalView(farm()).now;
    expect(cue.kind).toBe("gather");
    expect(cue.line).toContain("Feed Grinder");
    expect(cue.line).toContain("Wood");
    expect(cue.line).toContain("Chop the trees");
  });

  it("names the Gold shortfall for a building that asks for no materials", () => {
    const cue = journalView(farm({ built: new Set<MachineKind>(["mill"]), gold: 100 })).now;
    expect(cue.kind).toBe("gather");
    expect(cue.line).toContain("Oven");
    expect(cue.line).toContain("400 Gold");
  });

  it("tells the owner of a hungry sheep about Straw, and speaks of a missing animal by name", () => {
    const line = (farmInput: Parameters<typeof farm>[0]) => journalView(farm(farmInput)).now;
    expect(line({ units: [unit("hungry", "pig")] }).line).toContain("Harvest Wheat");
    expect(line({ units: [unit("hungry", "hen")] }).line).not.toContain("Wheat");
    expect(line({ units: [{ ...unit("hungry", "hen"), hungryAt: "2026-09-21T00:03:00.000Z" }] }).line).toContain("Nothing more comes");
    expect(line({ units: [{ ...unit("hungry", "hen"), hungryAt: "2026-09-21T00:06:00.000Z" }] }).line).toContain("ready to collect once you feed it");
    const gone = line({ units: [{ ...unit("hungry", "pig"), away: "wandered" }] });
    expect(gone.kind).toBe("away");
    expect(gone.line).toMatch(/^Your sheep \w+ wandered off in the night/);
  });

  it("puts hungry animals above everything", () => {
    expect(
      cueFor({
        units: [unit("hungry", "hen"), unit("ready")],
        gold: 200,
        inventory: holding("wood", 15),
      }),
    ).toBe("hungry");
  });

  it("counts a finished machine run as something to collect, and says where", () => {
    const mill = {
      id: "m1",
      kind: "mill" as const,
      status: "working" as const,
      startedAt: "2026-09-21T11:00:00.000Z",
      readyAt: "2026-09-21T11:30:00.000Z",
      recipeId: null,
      unitsProcessing: 1,
      done: true,
      progress: 1,
      autoFeedsLeft: null,
    };
    const view = journalView(farm({ machines: [mill] }));
    expect(view.now.kind).toBe("collect");
    expect(view.now.where).toBe("Workshop");
  });

  it("puts a fillable order above a ready harvest", () => {
    expect(cueFor({ contract: order("flour", 2), inventory: holding("flour", 2), units: [unit("ready")] })).toBe(
      "contract",
    );
  });

  it("stays quiet about an order that cannot be filled yet", () => {
    expect(cueFor({ contract: order("flour", 4), inventory: holding("flour", 3) })).not.toBe("contract");
  });

  it("says to fill the can when a bed is dry and the can is empty", () => {
    const cue = journalView(farm({ units: [unit("dry")], water: 0 })).now;
    expect(cue.kind).toBe("water");
    expect(cue.line).toContain("well");
  });

  it("has nothing to say on a finished farm", () => {
    expect(
      cueFor({
        built: new Set(CHAPTERS.flatMap((chapter) => chapter.steps)), made: new Set(["bread", "stew"] as const),
        progress: {
          sectors: ["wallow", "oxfields"],
          influence: 10,
          greenhouseBuilt: true,
          cropFieldsUnlocked: true,
        },
      }),
    ).toBe("idle");
  });

  it("gives the chip the first sentence and the sheet the whole line", () => {
    const gather = journalView(farm()).now;
    expect(gather.line).toBe("The Feed Grinder still wants 15 more Wood. Chop the trees on the Homestead. It grinds your wheat into flour, and flour makes bread.");
    expect(gather.short).toBe("The Feed Grinder still wants 15 more Wood.");
    const build = journalView(farm({ gold: 200, inventory: holding("wood", 15) })).now;
    expect(build.short).toBe("You can put up the Feed Grinder now.");
    expect(build.where).toBe("Workshop");
  });

  it("keeps the milestone's own step to hand when something more urgent leads", () => {
    const view = journalView(farm({ units: [unit("ready")], gold: 200, inventory: holding("wood", 15) }));
    expect(view.now.kind).toBe("harvest");
    expect(view.milestoneStep).toMatch(/Workshop.*Feed Grinder/);
    // The kitchen is built and used at the stove, which "the House" does not say.
    const kitchen = farm({ built: new Set(["mill"] as const), gold: 500 });
    expect(journalView(kitchen).milestoneStep).toMatch(/^Head to the stove in your house\. .*Oven/);
    const finished = { built: new Set(CHAPTERS.flatMap((chapter) => chapter.steps)), made: new Set(["bread", "stew"] as const) };
    expect(journalView(farm(finished)).milestoneStep).toBeNull();
  });
});

describe("what filled up while you were away", () => {
  it("gives each room one row: what is running in it, and what is finished", () => {
    const mill = {
      id: "m1",
      kind: "mill" as const,
      status: "working" as const,
      startedAt: "2026-09-21T11:00:00.000Z",
      readyAt: "2026-09-21T11:30:00.000Z",
      recipeId: null,
      unitsProcessing: 1,
      done: true,
      progress: 1,
      autoFeedsLeft: null,
    };
    const [finished] = journalView(farm({ machines: [mill] })).waiting;
    expect(finished).toMatchObject({ label: "The Workshop", detail: "1 finished, waiting to be taken", ready: true });

    const still = { ...mill, readyAt: "2026-09-21T13:00:00.000Z", done: false };
    expect(journalView(farm({ machines: [still] })).waiting[0]).toMatchObject({
      detail: "1 still running",
      ready: false,
    });
  });

  it("never lights the dot for trees and bushes, and only lists trees that are growing back", () => {
    const up = { ready: true };
    const down = { ready: false };
    const untouched = journalView(farm({ units: [], woodNodes: [up, up], forageNodes: [up] })).waiting;
    expect(untouched.map((row) => [row.key, row.ready])).toEqual([["bushes", false]]);
    const chopped = journalView(farm({ units: [], woodNodes: [up, down] })).waiting;
    expect(chopped).toEqual([expect.objectContaining({ key: "trees", detail: "1 growing back", ready: false })]);
  });

  it("leads the pens with hunger, because hunger is a loss and a harvest is not", () => {
    const hungry = journalView(farm({ units: [unit("hungry", "hen"), unit("ready", "hen")] })).waiting;
    expect(hungry.at(-1)).toMatchObject({ key: "animals", detail: "1 hungry", ready: true });
    const calm = journalView(farm({ units: [unit("ready", "hen"), unit("working", "hen")] })).waiting;
    expect(calm.at(-1)).toMatchObject({ detail: "1 ready to collect", ready: true });
  });
});

describe("the production track", () => {
  it("shows every chapter, with exactly one current until they are all done", () => {
    const view = journalView(FRESH);
    expect(view.chapters).toHaveLength(CHAPTERS.length);
    expect(view.chapters.filter((chapter) => chapter.current)).toHaveLength(1);
  });
});

describe("the expansion track", () => {
  it("ticks a flag off the farm has already earned, and raises Standing", () => {
    const view = journalView(farm({ progress: { ...FRESH.progress, influence: 10 } }));
    expect(view.standing).toBe(2);
    expect(view.reach.find((step) => step.flag === "town_trusted")?.done).toBe(true);
  });

  it("prices every rung that is bought", () => {
    const view = journalView({ ...FRESH, acrePrice: { gold: 300, wood: 15, stone: 5 } });
    const cost = (flag: string) => view.reach.find((step) => step.flag === flag)?.cost;
    expect(cost("crop_fields_unlocked")).toBe("300 Gold + 15 Wood + 5 Stone");
    expect(cost("cleared_wallow")).toBe(`${STACKACRES_CATALOGUE.pig.seedCost.toLocaleString()} Gold`);
    expect(cost("cleared_oxfields")).toBe(`${STACKACRES_CATALOGUE.cattle.seedCost.toLocaleString()} Gold`);
    expect(cost("town_trusted")).toBeNull();
    expect(cost("greenhouse_raised")).toBeNull();
  });
});

describe("the road to the Market", () => {
  const market = (patch: Partial<NonNullable<JournalInput["market"]>> = {}) => ({ owned: false, loanOwed: 0, day: 0, hour: 8, ...patch });

  it("turns into the loan once the store is owned, and goes away when it is paid", () => {
    expect(journalView(farm({ market: market({ owned: true, loanOwed: 40_000 }) })).market?.kind).toBe("loan");
    expect(journalView(farm({ market: market({ owned: true, loanOwed: 0 }) })).market).toBeNull();
  });
});

