import type { StackAcresInventory } from "./inventory";
import { inventoryQuantity } from "./inventory";
import { machineItemLabel } from "./machine-items";
import { type MachineKind, type StackAcresMachineSnapshot } from "./machines";
import { RECIPE_CATALOGUE } from "./recipes";

export const MILESTONE_GOALS = ["bread", "stew"] as const;

/** A food a milestone asks the player to make. */
export type MilestoneGoal = (typeof MILESTONE_GOALS)[number];

export function isMilestoneGoal(item: string): item is MilestoneGoal {
  return (MILESTONE_GOALS as readonly string[]).includes(item);
}

/** The secret-ledger key that says this farm has made `goal` at least once. */
export function milestoneMadeKey(goal: MilestoneGoal): string {
  return `chapter-made:${goal}`;
}

export interface Milestone {
  title: string;
  /** One line on what the milestone is about. */
  blurb: string;
  /** The buildings this milestone needs. */
  steps: readonly MachineKind[];
  /** The food that finishes the milestone. Left out, building the steps finishes it. */
  makes?: MilestoneGoal;
}

export const MILESTONES: readonly Milestone[] = [
  {
    title: "Bake bread",
    blurb: "Grow wheat, grind it into flour and bake bread.",
    steps: ["mill", "oven"],
    makes: "bread",
  },
  {
    title: "Cook stew",
    blurb: "Cook garden crops into a hearty stew.",
    steps: ["stew_pot"],
    makes: "stew",
  },
  {
    title: "Build a counter",
    blurb: "Toss greens into salad, and save some for the hens.",
    steps: ["counter"],
  },
  {
    title: "Build a feed silo",
    blurb: "Build a silo so the hens get fed while you're away.",
    steps: ["feed_silo"],
  },
];

export function isMilestoneDone(milestone: Milestone, built: ReadonlySet<MachineKind>, made: ReadonlySet<MilestoneGoal>): boolean {
  return milestone.makes ? made.has(milestone.makes) : milestone.steps.every((step) => built.has(step));
}

export interface GoalCue {
  /** The next thing to do, as one or two plain sentences. */
  line: string;
  /** The building that thing happens at, or null for work out in the beds. */
  at: MachineKind | null;
}

/** The next action towards making `goal`, once its buildings are up. */
export function milestoneGoalCue(goal: MilestoneGoal, inventory: StackAcresInventory, machines: readonly StackAcresMachineSnapshot[]): GoalCue {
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
