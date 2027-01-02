import type { RayLesson } from "./ray-story";

import type { Point } from "@/lib/stackacres-td/movement";
import type { Action } from "./farm-actions";
import { STARTER_SEED_COUNT } from "./starter-seeds";
import { MARKET_BOOTH_WOOD } from "./town-trade";
import { townBuyerFor } from "./town-buyers";
import type { RayMood } from "./ray-portrait";
import { STACKACRES_CROPS, isStackAcresCrop, type StackAcresCrop } from "./catalogue";
import { inventoryQuantity, type StackAcresInventory } from "./inventory";
import type { StackAcresUnitSnapshot } from "./units";

export const HOMESTEAD_PORCH: Point = { x: 300, y: 380 };

export const RAY_LETTER_AT: Point = { x: 310, y: 358 };

export const RAY_LETTER: readonly string[] = [
  "This farm used to feed the whole town. I had good people working it with me. Most of them have passed now, and I'm too old to run it on my own. That's why I'm glad you volunteered.",
  "Some folks in town have no home and not much to eat. They get by on food sent in from other places. I'd like it to come from here again.",
  "One little hen at my place gets pushed off the feed every morning. She waits by the kitchen step till I come out. I’ve been thinking about that old coop of ours.",
  "Let’s get a crop in. While it grows I’ll walk with you. There’s fish off the dock, and I reckon we can find enough good timber to put up a new coop.",
  `I left you ${STARTER_SEED_COUNT} radish seeds. The number on your pouch shows how many are left. Pull the weeds beside the house, dig beds with the hoe and plant one seed in each. Water them from the well and they'll be up tomorrow.`,
  `Sell your harvest or fish in town, or keep the radishes for bait. Get a free selling license at the Post Office. Bring ${MARKET_BOOTH_WOOD} Wood to the sign left of Cora to build your booth.`,
  "Most mornings I'm by the well. Come say hello.",
];

type FirstDaysTask = "letter" | "clear" | "dig" | "plant" | "water" | "pick" | "sell";

interface FirstDaysItem {
  readonly id: FirstDaysTask;
  readonly label: string;
  readonly hint: string;
  readonly why: string;
}

export const FIRST_DAYS_ITEMS: readonly FirstDaysItem[] = [
  { id: "letter", label: "Read Ray's letter", hint: "It's on the step by the front door.", why: "Ray explains how this farm used to feed the town and how you can get it growing again." },
  { id: "clear", label: "Pull the weeds", hint: "They're the green tufts in the grass west of the house. Tap one.", why: "Clearing weeds gives you room for beds." },
  { id: "dig", label: "Dig a bed", hint: "Use the Hoe on a clear square of soil or grass in the yard.", why: "Each bed holds one seed and can be planted again after harvest." },
  { id: "plant", label: "Plant some seed", hint: "Use Seeds on a bed. The pouch shows how many seeds are left.", why: "Ray's radishes are a quick crop you can sell or use as fishing bait." },
  { id: "water", label: "Water it", hint: "Use the watering can on the planted bed. Refill it at the well.", why: "Watered crops grow at 6 AM. Rain can do the watering for you." },
  { id: "pick", label: "Pick a crop", hint: "Crops grow overnight. Sleep from 6 PM, then use Hand or Smart on ripe crops.", why: "Harvesting puts the crop in your Bag and frees the bed for another seed." },
  { id: "sell", label: "Sell something in town", hint: `Take the west road. Get licensed at the Post Office, then build your booth left of Cora with ${MARKET_BOOTH_WOOD} Wood.`, why: "Selling crops or fish earns Gold for more seed and equipment like the Feed Grinder and Oven for your first loaf." },
];

export interface FirstDaysState {
  readonly done: readonly FirstDaysTask[];
  readonly hidden: boolean;
  readonly soldVegetable?: true;
  readonly rayLessons?: readonly RayLesson[];
  readonly rayRest?: boolean;
  readonly raySeen?: readonly string[];
  readonly rayNews?: { day: number; heard: readonly string[] };
  readonly spokenHints?: readonly FirstDaysTask[];
  /** Ray has spoken about the first loaf. */
  readonly loafPraised?: true;
  /** And about the first stew. */
  readonly stewPraised?: true;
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

/** Finish the bed in progress before going back to skipped jobs. Keep completed jobs last. */
export function firstDaysList(state: FirstDaysState): FirstDaysItem[] {
  const priority = ({ id }: FirstDaysItem) => {
    if (firstDaysDone(state, id)) return 2;
    if (id === "plant" && firstDaysDone(state, "dig")) return 0;
    if (id === "water" && firstDaysDone(state, "plant")) return 0;
    return 1;
  };
  return [...FIRST_DAYS_ITEMS].sort((a, b) => priority(a) - priority(b));
}

export function firstDaysNext(state: FirstDaysState): FirstDaysItem | null {
  return firstDaysList(state).find((item) => !firstDaysDone(state, item.id)) ?? null;
}

/** Town and back takes most of an afternoon, so after this the bed is the better idea. */
const LAST_TOWN_TRIP_HOUR = 16;

export function timeForTown(hour: number): boolean {
  return hour >= 6 && hour < LAST_TOWN_TRIP_HOUR;
}

/** A crop to take to town. Once a crop has been picked the hour no longer matters. */
export function sellBeforeNight(state: FirstDaysState, inventory: StackAcresInventory, hour: number): StackAcresCrop | null {
  if (firstDaysDone(state, "sell")) return null;
  if (!firstDaysDone(state, "pick") && !timeForTown(hour)) return null;
  return STACKACRES_CROPS.find((crop) => inventoryQuantity(inventory, crop) > 0 && townBuyerFor(crop)) ?? null;
}

/** Ray's words for the next step while a new player is still finding the yard. After that his usual tips know more. */
export function firstDaysTip(state: FirstDaysState): string | null {
  if (state.hidden) return null;
  const next = firstDaysNext(state);
  return next && ["letter", "clear", "dig", "plant"].includes(next.id) ? `${next.label}. ${next.hint}` : null;
}

export function firstDaysTaskFor(action: Action, harvest: readonly { item: string; quantity: number }[]): FirstDaysTask | null {
  switch (action.action) {
    case "work-land":
      return "clear";
    case "place-soil-tile":
      return "dig";
    case "stock":
      return isStackAcresCrop(action.stock) ? "plant" : null;
    case "water":
      return "water";
    case "collect":
    case "replant":
      return harvest.some(({ item, quantity }) => quantity > 0 && isStackAcresCrop(item)) ? "pick" : null;
    case "sell":
      return "sell";
    default:
      return null;
  }
}

const RAY_STARTER_HINT_LIMIT = 3;

/** A tap on Ray can teach a few early steps. A repeat tap goes straight to conversation. */
export function nextRayStarterHint(state: FirstDaysState, spoken = state.spokenHints ?? []): FirstDaysItem | null {
  if (state.hidden || firstDaysDone(state, "plant") || spoken.length >= RAY_STARTER_HINT_LIMIT) return null;
  const next = firstDaysNext(state);
  return next && ["letter", "clear", "dig", "plant"].includes(next.id) && !spoken.includes(next.id) ? next : null;
}

export function rayGreeting(hour: number): { text: string; mood: RayMood } {
  if (hour >= 20 || hour < 5) return { text: "It's late. I'm about ready to turn in myself.", mood: "tired" };
  return { text: "Good to see you. The old place is looking better already.", mood: "happy" };
}

/** The morning after the first loaf. */
export const RAY_ON_BREAD =
  "I could smell that bread from my porch. First loaf off this land in years.";

/** The morning after the first stew. */
export const RAY_ON_STEW =
  "Now that's a supper. The house hasn't smelled like that in years.";

/** Iris, over the first thing a new farmer ever sells her. */
export function irisFirstSale(item: string): string {
  return `${item}, from Ray's old farm? I’m glad to see you here at the market. I’ll take them!`;
}

export function firstDaysStorageKey(profileId: string, save?: string | null): string {
  const key = `stackacres-first-days:${profileId}`;
  return save ? `${key}:${save}` : key;
}

const TASKS = new Set<string>(FIRST_DAYS_ITEMS.map((item) => item.id));

function knownTasks(values: unknown[]): FirstDaysTask[] {
  return [...new Set(values.filter((task): task is FirstDaysTask => typeof task === "string" && TASKS.has(task)))];
}

export function parseFirstDays(raw: string | null): FirstDaysState | null {
  if (!raw) return null;
  try {
    const value: unknown = JSON.parse(raw);
    if (typeof value !== "object" || value === null) return null;
    const { done, hidden } = value as Record<string, unknown>;
    if (!Array.isArray(done) || typeof hidden !== "boolean") return null;
    const { spokenHints, rayNews, rayLessons, rayRest, raySeen } = value as Record<string, unknown>;
    const news = rayNews as Partial<NonNullable<FirstDaysState["rayNews"]>> | undefined;
    return {
      done: knownTasks(done),
      ...(rayRest === true && { rayRest: true }),
      ...(Array.isArray(raySeen) && { raySeen: raySeen.filter(id => typeof id === "string") }),
      ...(Array.isArray(rayLessons) && { rayLessons: rayLessons.filter((id): id is RayLesson =>
        ["fish", "timber", "hunt", "barn", "bread"].includes(id)) }),
      ...(typeof news?.day === "number" && Array.isArray(news.heard) && {
        rayNews: { day: news.day, heard: news.heard.filter(id => typeof id === "string") },
      }),
      hidden,
      ...(Array.isArray(spokenHints) && { spokenHints: knownTasks(spokenHints) }),
      ...("soldVegetable" in value && value.soldVegetable === true && { soldVegetable: true }),
      ...("loafPraised" in value && value.loafPraised === true && { loafPraised: true }),
      ...("stewPraised" in value && value.stewPraised === true && { stewPraised: true }),
    };
  } catch {
    return null;
  }
}
