/** A new farm's first days: no cutscene and no guided walk. */

import type { Point } from "@/lib/stackacres-td/movement";
import type { RayMood } from "./ray-portrait";
import { isStackAcresCrop } from "./catalogue";
import type { StackAcresUnitSnapshot } from "./units";

export const HOMESTEAD_PORCH: Point = { x: 300, y: 380 };

export const RAY_LETTER_AT: Point = { x: 310, y: 358 };

export const RAY_LETTER: readonly string[] = [
  "This farm used to feed the whole town. I had good people working it with me. Most of them have passed now, and I'm too old to run it on my own. That's why I'm glad you volunteered.",
  "Some folks in town have no home and not much to eat. They get by on food sent in from other places. I'd like it to come from here again.",
  "The house is still standing. I left my tools on the table east of the porch. The apple crate beside it marks the way to my shop.",
  "Chop the trees and clear the brush for Wood. Open your bag and choose Build & arrange. You decide where everything goes, and you can move it for free.",
  "My old kitchen garden is beside the house. It's dry and a little weedy, but the soil's still good. Pull the weeds, dig a couple of beds with the hoe, put the radish seed in and water it from the well. Radishes come up by the next morning.",
  "I left a few carrots from my cellar in the barn. The general store in Town Square, down the west road, buys vegetables, if you want some money in your pocket.",
  "Most mornings I'm by the well. Come say hello.",
];

type FirstDaysTask = "letter" | "clear" | "dig" | "plant" | "water" | "pick" | "sell";

interface FirstDaysItem {
  readonly id: FirstDaysTask;
  readonly label: string;
  readonly hint: string;
}

export const FIRST_DAYS_ITEMS: readonly FirstDaysItem[] = [
  { id: "letter", label: "Read Ray's letter", hint: "It's on the step by the front door." },
  { id: "clear", label: "Pull the weeds", hint: "Tap a weed in the grass west of the house." },
  { id: "dig", label: "Dig a bed", hint: "Find clear soil or grass in the yard, then tap the square in front of you." },
  { id: "plant", label: "Plant some seed", hint: "Tap the bed. The seed goes in on its own." },
  { id: "water", label: "Water it", hint: "Tap the bed. The can comes out on its own. The well fills it." },
  { id: "pick", label: "Pick a crop", hint: "Crops grow overnight. Sleep from 6 PM, then tap what's ripe." },
  { id: "sell", label: "Sell something in town", hint: "The General Store in town buys vegetables. Take the west road. It's marked on the Map." },
];

export interface FirstDaysState {
  readonly done: readonly FirstDaysTask[];
  readonly hidden: boolean;
}

export function firstDaysStart(newFarm: boolean): FirstDaysState {
  return newFarm ? { done: [], hidden: false } : { done: ["letter"], hidden: true };
}

export function initialFirstDays(starterClaimed: boolean, saved: FirstDaysState | null): FirstDaysState {
  if (!starterClaimed) return firstDaysStart(true);
  return saved ?? firstDaysStart(false);
}

export function firstDaysDone(state: FirstDaysState, task: FirstDaysTask): boolean {
  return state.done.includes(task);
}

export function firstDaysMark(state: FirstDaysState, task: FirstDaysTask): FirstDaysState {
  if (firstDaysDone(state, task)) return state;
  const ticked: FirstDaysTask[] = task === "pick" && !firstDaysDone(state, "water") ? ["water", "pick"] : [task];
  return { ...state, done: [...state.done, ...ticked] };
}

/** Rain and self-watering crops can satisfy the bed before the first manual watering.
 * Only change the displayed list. Picking the crop records the permanent tick. */
export function firstDaysChecklist(
  state: FirstDaysState,
  units: readonly Pick<StackAcresUnitSnapshot, "stock" | "state" | "isWatered">[],
): FirstDaysState {
  if (state.hidden || !firstDaysDone(state, "plant") || firstDaysDone(state, "water")) return state;
  const wet = units.some((unit) => isStackAcresCrop(unit.stock) && unit.isWatered && (unit.state === "working" || unit.state === "ready"));
  return wet ? firstDaysMark(state, "water") : state;
}

export function firstDaysComplete(state: FirstDaysState): boolean {
  return FIRST_DAYS_ITEMS.every((item) => state.done.includes(item.id));
}

export function firstDaysNext(state: FirstDaysState): FirstDaysItem | null {
  return FIRST_DAYS_ITEMS.find((item) => !state.done.includes(item.id)) ?? null;
}

/** Ray's words for the next step while a new player is still finding the yard. After that his usual tips know more. */
export function firstDaysTip(state: FirstDaysState): string | null {
  if (state.hidden) return null;
  const next = firstDaysNext(state);
  return next && ["letter", "clear", "dig", "plant"].includes(next.id) ? `${next.label}. ${next.hint}` : null;
}

export function firstDaysTaskFor(action: string): FirstDaysTask | null {
  switch (action) {
    case "work-land":
      return "clear";
    case "place-soil-tile":
      return "dig";
    case "stock":
      return "plant";
    case "water":
      return "water";
    case "collect":
    case "replant":
      return "pick";
    case "sell":
      return "sell";
    default:
      return null;
  }
}

export function rayGreeting(state: FirstDaysState, hour: number, rainy = false): { text: string; mood: RayMood } {
  const next = state.hidden ? null : firstDaysNext(rainy ? firstDaysMark(state, "water") : state);
  if (next && next.id !== "letter") return { text: `${next.label}, if you haven't yet. ${next.hint}`, mood: "neutral" };
  if (next) return { text: "I left you a letter on the step by the door. Have a read when you get a minute.", mood: "happy" };
  if (hour >= 20 || hour < 5) return { text: "It's late. I'm about ready to turn in myself.", mood: "tired" };
  if (hour < 10 && !rainy) return { text: "Morning. Get the watering done before the sun's up high.", mood: "happy" };
  return { text: "Place is looking better already. Keep at it.", mood: "happy" };
}

/** What Ray says once his list is done, while the farm has not baked its first loaf. */
export function rayAfterList(nextStep: string): string {
  return `That's my list done. Fancy baking bread? ${nextStep}`;
}

export function firstDaysStorageKey(profileId: string): string {
  return `stackacres-first-days:${profileId}`;
}

const TASKS = new Set<string>(FIRST_DAYS_ITEMS.map((item) => item.id));

export function parseFirstDays(raw: string | null): FirstDaysState | null {
  if (!raw) return null;
  try {
    const value: unknown = JSON.parse(raw);
    if (typeof value !== "object" || value === null) return null;
    const { done, hidden } = value as Record<string, unknown>;
    if (!Array.isArray(done) || typeof hidden !== "boolean") return null;
    const tasks = done.filter((task): task is FirstDaysTask => typeof task === "string" && TASKS.has(task));
    return { done: [...new Set(tasks)], hidden };
  } catch {
    return null;
  }
}
