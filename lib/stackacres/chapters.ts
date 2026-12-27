/** The farm chapters. Bread and Stew finish when the food has been made; the others when their buildings are up. */

import type { StackAcresInventory } from "./inventory";
import { inventoryQuantity } from "./inventory";
import { machineItemLabel } from "./machine-items";
import { MACHINE_CATALOGUE, type MachineKind, type StackAcresMachineSnapshot } from "./machines";
import { RECIPE_CATALOGUE } from "./recipes";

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
    doneLine: "Now that smells like supper. Stew fills you up a lot more than bread does.",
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

export interface FarmStock {
  gold: number;
  inventory: StackAcresInventory;
}

export interface Need {
  label: "Gold" | "Wood" | "Stone";
  have: number;
  need: number;
}

export interface StepView {
  kind: MachineKind;
  name: string;
  built: boolean;
  needs: Need[];
}

export interface ChapterView {
  chapter: Chapter;
  steps: StepView[];
  done: boolean;
}

const MATERIAL_LABEL = { wood: "Wood", stone: "Stone" } as const;

function stepView(kind: MachineKind, built: ReadonlySet<MachineKind>, stock: FarmStock): StepView {
  const def = MACHINE_CATALOGUE[kind];
  const needs: Need[] = [{ label: "Gold", have: Math.min(stock.gold, def.placeCost), need: def.placeCost }];
  for (const material of def.materials ?? []) {
    const label = MATERIAL_LABEL[material.item as keyof typeof MATERIAL_LABEL];
    if (!label) continue;
    needs.push({ label, have: Math.min(inventoryQuantity(stock.inventory, material.item), material.quantity), need: material.quantity });
  }
  return { kind, name: def.label, built: built.has(kind), needs };
}

export function isChapterDone(chapter: Chapter, built: ReadonlySet<MachineKind>, made: ReadonlySet<ChapterGoal>): boolean {
  return chapter.makes ? made.has(chapter.makes) : chapter.steps.every((step) => built.has(step));
}

export function chapterViews(built: ReadonlySet<MachineKind>, stock: FarmStock, made: ReadonlySet<ChapterGoal>): ChapterView[] {
  return CHAPTERS.map((chapter) => {
    const steps = chapter.steps.map((kind) => stepView(kind, built, stock));
    return { chapter, steps, done: isChapterDone(chapter, built, made) };
  });
}

export function currentChapter(views: readonly ChapterView[]): ChapterView | null {
  return views.find((view) => !view.done) ?? null;
}

export function nextStep(view: ChapterView): StepView | null {
  return view.steps.find((step) => !step.built) ?? null;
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

export function chapterGoalCue(goal: ChapterGoal, inventory: StackAcresInventory, machines: readonly StackAcresMachineSnapshot[]): GoalCue {
  const running = (kind: MachineKind) => machines.find((machine) => machine.kind === kind && machine.status !== "idle");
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
    return { line: oven.done ? "Collect your bread from the Oven." : "Your bread is baking. Collect it from the Oven when it's done.", at: "oven" };
  }
  if (short("bread").length === 0) {
    return { line: oven ? "Collect what's in the Oven, then bake bread." : "Bake bread at the Oven.", at: "oven" };
  }
  const mill = running("mill");
  if (mill?.recipeId === "flour") {
    return { line: mill.done ? "Collect your flour from the Mill." : "The Mill is grinding your flour. Collect it when it's done.", at: "mill" };
  }
  const wheat = short("flour");
  return wheat.length === 0
    ? { line: "Grind your wheat into flour at the Mill.", at: "mill" }
    : { line: `The Mill still needs ${amounts(wheat)} for flour. Grow it in your beds.`, at: null };
}
