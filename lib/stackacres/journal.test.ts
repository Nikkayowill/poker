import { describe, expect, it } from "vitest";
import {
  journalView,
  type JournalCueKind,
  type JournalInput,
} from "./journal";
import { CHAPTERS } from "./chapters";
import { firstDaysMark, type FirstDaysState } from "./first-days";
import { emptyInventory, type StackAcresInventory } from "./inventory";
import { withMachineClock, type MachineKind } from "./machines";
import { RECIPE_CATALOGUE } from "./recipes";
import type { StackAcresUnitSnapshot } from "./units";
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
    expect(now(picked, harvest).line).toMatch(/2 Radishes.*west road.*Post Office/);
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

  const loaf = (patch: Partial<JournalInput>) => journalView(farm({
    built: new Set(["mill", "oven"]), workshop: "placed", units: [],
    firstDays: { state: complete, hour: 9 }, ...patch,
  }));

  it("checks the field and the pouch before sending a returning farmer for wheat seed", () => {
    expect(loaf({ units: [unit("ready")] }).milestoneStep).toContain("Pick your ripe wheat");
    expect(loaf({ units: [unit("working")] }).milestoneStep).toContain("when it ripens");
    expect(loaf({ seedStock: { wheat: 1 } }).now.line).toContain("Plant the wheat seed");
    expect(loaf({ seedStock: { carrot: 1 } }).now.line).toContain("Buy wheat seed from Cora");
  });

  // Saved grinder batches still have their original 20-second wait.
  function batchAt(recipeId: "cattle_feed" | "cake", nowMs: number) {
    const recipe = RECIPE_CATALOGUE[recipeId];
    const start = FRESH.nowMs;
    const machine = {
      id: "m", kind: recipe.machine, status: "working" as const, recipeId, unitsProcessing: recipe.output.quantity,
      startedAt: new Date(start).toISOString(), readyAt: new Date(start + (recipe.processingMs || 20_000)).toISOString(), autoFeedsLeft: null,
    };
    return { nowMs, machines: withMachineClock([machine], new Date(nowMs)) };
  }

  it.each([
    ["cattle_feed", { wheat: 3 }, "Workshop", "grind"],
    ["cake", { flour: 1 }, "House", "bake"],
  ] as const)("waits for %s to finish before sending the farmer to collect it", (recipeId, inventory, where, action) => {
    const recipe = RECIPE_CATALOGUE[recipeId];
    const end = FRESH.nowMs + (recipe.processingMs || 20_000);
    const busy = loaf({ inventory, ...batchAt(recipeId, end - 1) });
    expect(busy.milestoneBusy).toBe(true);
    expect(busy.milestoneStep).toBe(busy.now.line);
    expect(busy.chapters[0].goal?.line).toBe(busy.now.line);
    expect(busy.now.line).toMatch(/^When .* finishes making/);
    expect(busy.now.line).toContain(recipe.label);
    expect(busy.now.line).toContain(action);

    const ready = loaf({ inventory, ...batchAt(recipeId, end) });
    expect(ready.now).toMatchObject({ kind: "collect", where });
    expect(ready.milestoneBusy).toBe(false);
    expect(ready.milestoneStep).toMatch(/^Head to .*Collect/);
    expect(ready.milestoneStep).toContain(action);
  });

  it("only waits on the grinder when the loaf still needs it", () => {
    const feed = batchAt("cattle_feed", FRESH.nowMs);
    const idle = { ...feed.machines[0], status: "idle" as const, recipeId: null, readyAt: null, startedAt: null, unitsProcessing: 0, progress: null };
    expect(loaf({ inventory: { wheat: 3 }, machines: [idle] }).milestoneStep).toMatch(/^Head to the workbench.*Grind your wheat/);
    expect(loaf({ inventory: { flour: 1 }, ...feed }).milestoneStep).toMatch(/^Head to the stove.*Bake bread/);
    expect(loaf({ inventory: { wheat: 3 }, ...feed, made: new Set(["bread"]) }).chapters[0].goal).toBeNull();
  });

  it("leaves urgent work ahead of starter advice", () => {
    expect(now(watered, { units: [growing, unit("hungry", "hen")] }).kind).toBe("hungry");
    expect(now(picked, { inventory: { radish: 2 }, contract: order("radish", 2) }).kind).toBe("contract");
    expect(now(complete, { units: [unit("ready")] }).kind).toBe("harvest");
  });

  it("sends a previous harvest to town while the first seeds grow, unless it is getting late", () => {
    const day = now(watered, { inventory: { carrot: 3 } }, 11);
    expect(day.kind).toBe("sell");
    expect(day.line).toMatch(/^Crops grow at 6 AM\. .*3 Carrots.*west road/);
    expect(now(watered, { inventory: { carrot: 3 } }, 17).kind).toBe("grow");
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
    expect(journalView(farm({ built, made, units: [{ ...unit("working", "hen"), permanent: true }] })).milestoneStep).toContain("12,000 Gold");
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
    expect(cue.line).toContain("900 Gold");
  });

  it("tells the owner of a hungry sheep about Straw, and speaks of a missing animal by name", () => {
    const line = (farmInput: Parameters<typeof farm>[0]) => journalView(farm(farmInput)).now;
    expect(line({ units: [unit("hungry", "pig")] }).line).toContain("Harvest Wheat");
    expect(line({ units: [unit("hungry", "hen")] }).line).not.toContain("Wheat");
    expect(line({ units: [{ ...unit("hungry", "hen"), hungryAt: "2026-09-21T00:03:00.000Z" }] }).line).toContain("Nothing more comes");
    expect(line({ units: [{ ...unit("hungry", "hog"), hungryAt: "2026-09-21T00:06:00.000Z" }] }).line).toContain("One more meal and you can sell it");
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
    expect(gather.line).toBe("The Feed Grinder still wants 15 more Wood and 600 more Gold. Chop the trees on the Homestead. It grinds your wheat into flour, and flour makes bread.");
    expect(gather.short).toBe("The Feed Grinder still wants 15 more Wood and 600 more Gold.");
    const build = journalView(farm({ gold: 600, inventory: holding("wood", 15) })).now;
    expect(build.short).toBe("You can put up the Feed Grinder now.");
    expect(build.where).toBe("Workshop");
  });

  it("keeps the milestone's own step to hand when something more urgent leads", () => {
    const view = journalView(farm({ units: [unit("ready")], gold: 600, inventory: holding("wood", 15) }));
    expect(view.now.kind).toBe("harvest");
    // Nobody needs to go and stand by a machine that is still running.
    const grinder = { id: "m", kind: "mill" as const, status: "working" as const, startedAt: null, readyAt: null, recipeId: "flour" as const, unitsProcessing: 6, progress: 0.5, autoFeedsLeft: null };
    const making = (done: boolean) => journalView(farm({ built: new Set(["mill", "oven"] as const), workshop: "placed", machines: [{ ...grinder, done }] }));
    expect(making(false)).toMatchObject({ milestoneBusy: true, milestoneStep: expect.stringMatching(/^The Feed Grinder is grinding/) });
    expect(making(true)).toMatchObject({ milestoneBusy: false, milestoneStep: expect.stringMatching(/^Head to the workbench in your Workshop\. Collect your flour/) });
    // A place's own name is no help to a farmer already standing in it.
    expect(view.milestoneStep).toMatch(/^Head to the workbench in your Workshop\. .*Feed Grinder/);
    const kitchen = farm({ built: new Set(["mill"] as const), gold: 1_000 });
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
    const workshopRows = (machine: typeof mill) => journalView(farm({ machines: [machine] })).waiting.filter((row) => row.key === "runs-Workshop");
    const [finished, ...others] = workshopRows(mill);
    expect(others).toEqual([]);
    expect(finished).toMatchObject({ label: "The Workshop", detail: "1 finished, waiting to be taken", ready: true });

    const still = { ...mill, readyAt: "2026-09-21T13:00:00.000Z", done: false };
    expect(workshopRows(still)[0]).toMatchObject({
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

describe("a hungry animal", () => {
  const line = (patch: Partial<JournalInput>) => journalView(farm({ units: [unit("hungry", "hog")], ...patch })).now.line;

  it("says where feed is sold only when there is nothing it could eat", () => {
    expect(line({ feed: 0 })).toBe("Your hog is hungry. Nothing more comes until you feed it. You have no feed. The General Store sells it.");
    expect(line({ feed: 2 })).not.toContain("General Store");
    expect(line({ feed: 0, inventory: { corn: 1 } })).not.toContain("General Store");
  });
});

describe("after the first stew", () => {
  const cooked = { built: new Set<MachineKind>(["mill", "oven", "stew_pot", "counter"]), made: new Set(["bread", "stew"] as const) };
  const says = (patch: Partial<JournalInput>) => journalView(farm({ ...cooked, ...patch })).now.line;
  const none = { state: "unbuilt", missing: "Hens need a Chicken Coop." } as const;

  it("leads to the first hen in the order the farm needs, never to a Sale Barn that will refuse", () => {
    expect(says({ coop: none, gold: 787 })).toBe("Hens come next, and they need a Chicken Coop. You're 1,713 Gold away. Raising a Feeder Pig from the Sale Barn earns well while you save.");
    expect(says({ coop: none, gold: 345 }), "a pig it could not feed").toBe("Hens come next, and they need a Chicken Coop. You're 2,155 Gold away.");
    expect(says({ coop: none, gold: 787, units: [unit("working"), unit("working", "hog")] }), "a pig is not a hen, and one is enough to suggest").toBe("Hens come next, and they need a Chicken Coop. You're 1,713 Gold away.");
    expect(says({ coop: none, gold: 2_500, inventory: { wood: 25 } })).toBe("You need 12 more Straw for the Chicken Coop. Pick Wheat to get some.");
    expect(says({ coop: none, gold: 2_500, inventory: { wood: 25, straw: 12 } })).toContain("Build & arrange");
    expect(says({ coop: { state: "stored", missing: "x" } })).toContain("stored Chicken Coop");
    expect(says({ coop: { state: "placed", missing: "Your Chicken Coop needs 4 pieces of fence." } })).toContain("4 pieces of fence");
    expect(says({ coop: { state: "placed", missing: null } })).toContain("Rent one for 25 Gold a batch");
  });

  it("goes from a rented hen to one that stays, and only then to the Feed Silo", () => {
    const ready = { state: "placed", missing: null } as const;
    const rented = [unit("working"), unit("working", "hen")];
    expect(says({ coop: ready, units: rented, gold: 446 })).toBe("A rented hen leaves after one batch. One to keep is 1,250 Gold, and you're 804 away.");
    expect(says({ coop: ready, units: rented, gold: 1_250 })).toContain("You can buy one to keep for 1,250 Gold");
    expect(says({ coop: ready, gold: 1_250 })).toContain("Buy one to keep for 1,250 Gold");
    const kept = [unit("working"), { ...unit("working", "hen"), permanent: true }];
    expect(says({ coop: ready, units: kept, gold: 446, inventory: { stone: 4 } }), "new land first").toBe(
      "Next: dig a bed on cleared land beyond the Homestead yard. The 12,000 Gold Feed Silo can wait.",
    );
    const price = { gold: 300, wood: 15, stone: 5 };
    expect(says({ coop: ready, units: kept, gold: 446, inventory: { wood: 15, stone: 4 }, acrePrice: price })).toBe(
      "Next: buy an acre at the south end and dig a bed there. Your Hoe shows the price. You need 1 more Stone. The 12,000 Gold Feed Silo can wait.",
    );
    const reached = { sectors: ["henhaven"], influence: 8, greenhouseBuilt: false, cropFieldsUnlocked: true } as const;
    expect(says({ coop: ready, units: kept, gold: 446, progress: reached })).toContain("rent or buy a Sheep. You have enough for it now.");
    expect(says({ coop: ready, units: kept, gold: 100, progress: reached })).toContain("rent or buy a Sheep. You need 70 more Gold.");
    const done = { ...reached, sectors: ["henhaven", "wallow", "oxfields"], greenhouseBuilt: true } as const;
    expect(says({ coop: ready, units: kept, gold: 446, inventory: { stone: 4 }, progress: done }), "the Gold is named with the Stone").toContain("The Feed Silo still wants 16 more Stone and 11,554 more Gold.");
    expect(says({ coop: ready, units: kept, gold: 12_000, inventory: { stone: 20 } })).toContain("You can put up the Feed Silo now.");
  });
});
