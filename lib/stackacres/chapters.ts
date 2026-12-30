/** The farm chapters. Bread and Stew finish when the food has been made; the others when their buildings are up. */

import type { StackAcresInventory } from "./inventory";
import { inventoryQuantity } from "./inventory";
import { machineItemLabel } from "./machine-items";
import { isMachineDone, MACHINE_CATALOGUE, type MachineKind, type StackAcresMachineSnapshot } from "./machines";
import { RECIPE_CATALOGUE } from "./recipes";
import type { SeedStock } from "./catalogue";
import type { StackAcresUnitSnapshot } from "./units";

export const CHAPTER_GOALS = ["bread", "stew"] as const;

export type ChapterGoal = (typeof CHAPTER_GOALS)[number];

export function isChapterGoal(item: string): item is ChapterGoal {
  return (CHAPTER_GOALS as readonly string[]).includes(item);
}

export function chapterMadeKey(goal: ChapterGoal): string {
  return `chapter-made:${goal}`;
}

export interface Chapter {
  number: number;
  title: string;
  blurb: string;
  steps: readonly MachineKind[];
  makes?: ChapterGoal;
  doneLine: string;
}

export const CHAPTERS: readonly Chapter[] = [
  {
    number: 1,
    title: "Bread",
    blurb: "Grow wheat, grind it into flour and bake bread.",
    steps: ["mill", "oven"],
    makes: "bread",
    doneLine: "There's your first loaf. Eat bread when your energy runs low and you can fish a few casts longer.",
  },
  {
    number: 2,
    title: "Stew",
    blurb: "Cook garden crops into a hearty stew.",
    steps: ["stew_pot"],
    makes: "stew",
    doneLine: "Now that smells like supper. Stew fills you right up. If the Supply Board asks for Stew, deliver it there to help Ada’s shelter.",
  },
  {
    number: 3,
    title: "Fresh Greens",
    blurb: "Toss greens into salad, and save some for the hens.",
    steps: ["counter"],
    doneLine: "A proper counter at last. Greens make a fine salad, and the hens will thank you for the scraps.",
  },
  {
    number: 4,
    title: "Feed the Herd",
    blurb: "Build a silo so the hens get fed while you're away.",
    steps: ["feed_silo"],
    doneLine: "The silo will feed the hens when you can't. That's when a farm starts working for you.",
  },
];

/** Why a chapter wants each building, said beside its price. */
export const STEP_WHY: Partial<Record<MachineKind, string>> = {
  mill: "It grinds your wheat into flour, and flour makes bread.",
  oven: "It bakes your flour into bread.",
  stew_pot: "It cooks your garden crops into stew.",
  counter: "It turns your greens into salad.",
  feed_silo: "It feeds the hens while you're away.",
};

export function isChapterDone(chapter: Chapter, built: ReadonlySet<MachineKind>, made: ReadonlySet<ChapterGoal>): boolean {
  return chapter.makes ? made.has(chapter.makes) : chapter.steps.every((step) => built.has(step));
}

export function chapterFinishedBy(kind: MachineKind, built: ReadonlySet<MachineKind>): Chapter | null {
  return CHAPTERS.find((chapter) => !chapter.makes && chapter.steps.includes(kind) && chapter.steps.every((step) => built.has(step))) ?? null;
}

export function chapterMadeBy(goal: ChapterGoal): Chapter | null {
  return CHAPTERS.find((chapter) => chapter.makes === goal) ?? null;
}

export interface GoalCue {
  line: string;
  at: MachineKind | null;
}

interface WheatSupply {
  units: readonly Pick<StackAcresUnitSnapshot, "stock" | "state">[];
  seedStock: SeedStock;
}

/** The grinder is short of wheat. Check the beds before asking for another planting. */
export function wheatStep({ units, seedStock }: WheatSupply) {
  if (units.some((unit) => unit.stock === "wheat" && unit.state === "ready")) return "pick";
  if (units.some((unit) => unit.stock === "wheat" && unit.state === "working")) return "growing";
  return (seedStock.wheat ?? 0) > 0 ? "sow" : "buy";
}

const WHEAT_TIP = {
  pick: "Pick your ripe wheat.",
  growing: "Your wheat is growing. Pick it when it's ripe.",
  sow: "Plant your wheat seed at home. It grows without watering.",
  buy: "Buy wheat seed from Cora at the Farmers’ Market in town.",
};

interface ChapterInput extends WheatSupply {
  inventory: StackAcresInventory;
  machines: readonly StackAcresMachineSnapshot[];
  nowMs: number;
}

export function chapterGoalCue(goal: ChapterGoal, input: ChapterInput): GoalCue {
  const { inventory, machines, nowMs } = input;
  const running = (kind: MachineKind) => machines.find((machine) => machine.kind === kind && machine.status !== "idle");
  const done = (machine: StackAcresMachineSnapshot) => isMachineDone(machine, new Date(nowMs));
  const occupied = (machine: StackAcresMachineSnapshot, next: string): GoalCue => {
    const name = MACHINE_CATALOGUE[machine.kind].label;
    const line = done(machine) ? `Collect what's in the ${name}, then ${next}.` : `The ${name} is busy. Collect what's in it when it's done, then ${next}.`;
    return { line, at: machine.kind };
  };
  const short = (recipe: "bread" | "flour" | "stew") =>
    RECIPE_CATALOGUE[recipe].inputs
      .map((input) => ({ item: input.item, quantity: input.quantity - inventoryQuantity(inventory, input.item) }))
      .filter((input) => input.quantity > 0);
  const list = (parts: readonly string[]) => (parts.length <= 1 ? (parts[0] ?? "") : `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}`);
  const amounts = (inputs: readonly { item: Parameters<typeof machineItemLabel>[0]; quantity: number }[]) =>
    list(inputs.map((input) => machineItemLabel(input.item, input.quantity)));

  if (goal === "stew") {
    const missing = short("stew");
    return missing.length === 0
      ? { line: "Cook a Hearty Stew at the Stew Pot.", at: "stew_pot" }
      : { line: `Stew still needs ${amounts(missing)}. Grow them in your beds.`, at: null };
  }

  const oven = running("oven");
  if (oven?.recipeId === "bread") {
    return { line: done(oven) ? "Collect your bread from the Oven." : "Your bread is baking. Collect it from the Oven when it's done.", at: "oven" };
  }
  if (short("bread").length === 0) {
    return oven ? occupied(oven, "bake bread") : { line: "Bake bread at the Oven.", at: "oven" };
  }
  // Never "the Mill": that is Tilly's building in the city.
  const grinder = MACHINE_CATALOGUE.mill.label;
  const mill = running("mill");
  if (mill?.recipeId === "flour") {
    return { line: done(mill) ? `Collect your flour from the ${grinder}.` : `The ${grinder} is grinding your flour. Collect it when it's done.`, at: "mill" };
  }
  const wheat = short("flour");
  if (wheat.length > 0) {
    return { line: `The ${grinder} still needs ${amounts(wheat)} for flour. ${WHEAT_TIP[wheatStep(input)]}`, at: null };
  }
  return mill ? occupied(mill, "grind your wheat") : { line: `Grind your wheat into flour at the ${grinder}.`, at: "mill" };
}
