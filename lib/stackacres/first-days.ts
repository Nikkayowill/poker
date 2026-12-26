/**
 * A new farm's first days: no cutscene and no guided walk. The farmer starts on the porch with the
 * game in hand, Ray's letter waits on the step by the front door, and the Journal keeps a short list
 * of first jobs that can be done in any order or ignored.
 *
 * Nothing here moves Gold or reaches the server. The list only watches actions the server already
 * confirmed, so it is guidance kept on the device, the same as a dismissed hint.
 */

import type { Point } from "@/lib/stackacres-td/movement";
import type { RayMood } from "./ray-portrait";

/** Where every visit starts: the yard in front of the farmhouse, by the well. */
export const HOMESTEAD_PORCH: Point = { x: 300, y: 380 };

/** Ray's letter lies on the grass just right of the front door until it is read. */
export const RAY_LETTER_AT: Point = { x: 328, y: 346 };

/** The letter, a paragraph a line. */
export const RAY_LETTER: readonly string[] = [
  "I've worked this place most of my life and my knees have had enough of it. So it's yours now. It's run down, I know. Don't let that put you off. The ground is better than it looks.",
  "I sold the livestock before I left, so the barn and the doghouse are yours to fill.",
  "My old kitchen garden is beside the house. It's dry and a little weedy, but the soil's still good. Pull the weeds, dig a couple of beds with the hoe, put the radish seed in and water it from the well. Radishes come up by the next morning.",
  "I left a few carrots from my cellar in the barn. The general store in Town Square, down the west road, buys vegetables, if you want some money in your pocket.",
  "Most mornings I'm by the well. Come say hello.",
];

export type FirstDaysTask = "letter" | "clear" | "dig" | "plant" | "water" | "pick" | "sell";

export interface FirstDaysItem {
  readonly id: FirstDaysTask;
  readonly label: string;
  /** Where to go or what to press, for when the label is not enough. */
  readonly hint: string;
}

export const FIRST_DAYS_ITEMS: readonly FirstDaysItem[] = [
  { id: "letter", label: "Read Ray's letter", hint: "It's on the step by the front door." },
  { id: "clear", label: "Pull the weeds", hint: "Tap a weed in the grass west of the house." },
  { id: "dig", label: "Dig a bed", hint: "Tap open grass in the yard. The hoe comes out on its own." },
  { id: "plant", label: "Plant some seed", hint: "Tap the bed. The seed goes in on its own." },
  { id: "water", label: "Water it", hint: "Tap the bed. The can comes out on its own. The well fills it." },
  { id: "pick", label: "Pick a crop", hint: "Crops grow overnight. Sleep from 6 PM, then tap what's ripe." },
  { id: "sell", label: "Sell something in town", hint: "Iris in Town Square buys vegetables. Take the west road." },
];

export interface FirstDaysState {
  readonly done: readonly FirstDaysTask[];
  /** The player put the list away. The letter stays readable from the Journal either way. */
  readonly hidden: boolean;
}

/** A brand new farm gets the letter and the list. A farm that was already going gets neither. */
export function firstDaysStart(newFarm: boolean): FirstDaysState {
  return newFarm ? { done: [], hidden: false } : { done: ["letter"], hidden: true };
}

/** Slot 1 can reuse a deleted farm's profile id. An unclaimed pouch means the list starts over. */
export function initialFirstDays(starterClaimed: boolean, saved: FirstDaysState | null): FirstDaysState {
  if (!starterClaimed) return firstDaysStart(true);
  return saved ?? firstDaysStart(false);
}

export function firstDaysDone(state: FirstDaysState, task: FirstDaysTask): boolean {
  return state.done.includes(task);
}

export function firstDaysMark(state: FirstDaysState, task: FirstDaysTask): FirstDaysState {
  if (firstDaysDone(state, task)) return state;
  // A picked crop was watered one way or another (rain does it too).
  const ticked: FirstDaysTask[] = task === "pick" && !firstDaysDone(state, "water") ? ["water", "pick"] : [task];
  return { ...state, done: [...state.done, ...ticked] };
}

export function firstDaysComplete(state: FirstDaysState): boolean {
  return FIRST_DAYS_ITEMS.every((item) => state.done.includes(item.id));
}

/** The first job on the list not done yet, or null when they are all done. */
export function firstDaysNext(state: FirstDaysState): FirstDaysItem | null {
  return FIRST_DAYS_ITEMS.find((item) => !state.done.includes(item.id)) ?? null;
}

/** Which list item a confirmed farm action ticks off, or null for one the list does not track. */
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

/** What Ray says when tapped: the next job if the list is still out, otherwise something for the hour. */
export function rayGreeting(state: FirstDaysState, hour: number, rainy = false): { text: string; mood: RayMood } {
  // Rain waters the beds, so he does not ask for it on a wet day.
  const next = state.hidden ? null : firstDaysNext(rainy ? firstDaysMark(state, "water") : state);
  if (next && next.id !== "letter") return { text: `${next.label}, if you haven't yet. ${next.hint}`, mood: "neutral" };
  if (next) return { text: "I left you a letter on the step by the door. Have a read when you get a minute.", mood: "happy" };
  if (hour >= 20 || hour < 5) return { text: "It's late. I'm about ready to turn in myself.", mood: "tired" };
  if (hour < 10 && !rainy) return { text: "Morning. Get the watering done before the sun's up high.", mood: "happy" };
  return { text: "Place is looking better already. Keep at it.", mood: "happy" };
}

/* ------------------------------------------------------------------ */
/* Kept on the device                                                  */
/* ------------------------------------------------------------------ */

export function firstDaysStorageKey(profileId: string): string {
  return `stackacres-first-days:${profileId}`;
}

const TASKS = new Set<string>(FIRST_DAYS_ITEMS.map((item) => item.id));

/** What was saved, or null for nothing usable. Unknown tasks are dropped. */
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
