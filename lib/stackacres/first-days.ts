/** A new farm's first days: no cutscene and no guided walk. */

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
  "Take the west gate to town. The Sale Barn rents and sells animals. The General Store has feed, tools and hunting supplies.",
  "Chop trees for Wood and break boulders for Stone. Open your bag and choose Build & arrange to put up a Workshop or Barn. You pick the spot and can move it for free.",
  `I left you ${STARTER_SEED_COUNT} radish seeds. The number on your pouch shows how many are left. Pull the weeds beside the house, dig beds with the hoe and plant one seed in each. Water them from the well and they'll be up tomorrow.`,
  `I left you a few carrots too. Take the west road to town. Get a free selling license at the Post Office. Bring ${MARKET_BOOTH_WOOD} Wood to the sign left of Cora to build your booth.`,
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
  { id: "clear", label: "Pull the weeds", hint: "They're the green tufts in the grass west of the house. Tap one." },
  { id: "dig", label: "Dig a bed", hint: "Find clear soil or grass in the yard, then tap the square in front of you." },
  { id: "plant", label: "Plant some seed", hint: "Tap a bed to use one seed. Check the pouch for how many are left." },
  { id: "water", label: "Water it", hint: "Tap the bed. The can comes out on its own. The well fills it." },
  { id: "pick", label: "Pick a crop", hint: "Crops grow overnight. Sleep from 6 PM, then tap what's ripe." },
  { id: "sell", label: "Sell something in town", hint: `Take the west road. Get licensed at the Post Office, then build your booth left of Cora with ${MARKET_BOOTH_WOOD} Wood.` },
];

export interface FirstDaysState {
  readonly done: readonly FirstDaysTask[];
  readonly hidden: boolean;
  readonly soldVegetable?: true;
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

/** A crop to take to town. Ray leaves carrots so there is something to sell while the first seeds grow, and
 * once a crop has been picked the hour no longer matters. */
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

/** The morning after the first loaf: what it meant to him, and the next thing worth wanting. */
export const RAY_ON_BREAD =
  "I could smell that bread from my porch. First loaf off this land in years. A Stew Pot next, and you could feed a whole table.";

/** The morning after the first stew, on a farm with no hens yet. */
export const RAY_ON_STEW =
  "Now that's a supper. You know what this yard's missing? Hens. They'll want a coop first, so start putting some Gold by.";

/** Iris, over the first thing a new farmer ever sells her. */
export function irisFirstSale(item: string): string {
  return `${item}, from Ray's old farm? I’m glad to see you here at the market. I’ll take them!`;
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
    return { done: [...new Set(tasks)], hidden, ...("soldVegetable" in value && value.soldVegetable === true && { soldVegetable: true }), ...("loafPraised" in value && value.loafPraised === true && { loafPraised: true }), ...("stewPraised" in value && value.stewPraised === true && { stewPraised: true }) };
  } catch {
    return null;
  }
}
