/** One recipe card for the whole order, including after putting it down or reloading. */
import { hashString, mulberry32 } from "@/lib/seeded-random";
import type { CookStep } from "./restaurant-cooking";
import { dishInputs, type DishId } from "./restaurant-menu";

/** Stable input IDs: quantities are scoops, with the same recipe as the pantry debit. */
export const BAKERY_PANTRY = ["flour", "eggs", "milk", "potato", "carrot", "onion", "meat"] as const;
export function bakeryAssembly(dish: DishId): number[] {
  return dishInputs(dish).flatMap(({ item, quantity }) =>
    Array.from({ length: quantity }, () => BAKERY_PANTRY.indexOf(item as typeof BAKERY_PANTRY[number])));
}
export function matchesBakeryRecipe(dish: DishId, scoops: readonly number[]): boolean {
  const needed = bakeryAssembly(dish).sort((a, b) => a - b);
  return scoops.length === needed.length && [...scoops].sort((a, b) => a - b).every((n, i) => n === needed[i]);
}

export const POUR_MS = 3_600;
export const BAKE_MS = 9_000;
export const BAKERY_LOCK_MS = 60_000;
export const SHADES = ["Light", "Golden", "Toasty"] as const;
const POURS = [50, 65, 80] as const;
const SWEET = { mixes: ["Honey", "Berry", "Cocoa"], finishes: ["Cream", "Cherry", "Chips"] } as const;
const SAVOURY = { mixes: ["Cheddar", "Herbs", "Pepper"], finishes: ["Butter", "Thyme", "Tomato"] } as const;
export type Flavour = (typeof SWEET | typeof SAVOURY)["mixes" | "finishes"][number];
export type Mark = { x: number; y: number };

export type Bake = {
  mix?: number;
  pour?: number;
  turn?: number;
  pull?: number;
  finish?: number;
  marks?: Mark[];
};

export type Recipe = { dish: DishId; mix: number };
export const flavoursFor = (dish: DishId) => dish === "pot_pie" || dish === "meat_pie" ? SAVOURY : SWEET;
export const upgrades = [
  { at: 2, name: "Steady mixer", effect: "Wider pour target" },
  { at: 4, name: "Precision oven", effect: "Wider tray targets" },
  { at: 6, name: "Double display", effect: "Six display spots" },
] as const;

export const caseSize = (learned: number) => learned >= upgrades[2].at ? 6 : 3;

export function bakeryOrder(seed: number, ticket: { id: string; guest: string; dish: DishId }, learned = 0) {
  const { dish, guest } = ticket;
  const rand = mulberry32(hashString(`bake:${seed}:${ticket.id}:${guest}:${dish}`));
  const pick = () => Math.floor(rand() * 3);
  const flavours = flavoursFor(dish);
  const mix = pick();
  const pour = POURS[pick()];
  const shade = pick();
  const finish = pick();
  const pull = 6000 + shade * 800;
  const turn = Math.round(pull * (0.38 + rand() * 0.15));
  // Coordinates are in the same 300 × 180 space as the baker's work surface.
  const marks: Mark[] = [];
  if (dish === "bread") {
    const slope = rand() > 0.5 ? 1 : -1;
    for (const n of [-1, 0, 1]) marks.push({ x: 150 + n * 60, y: 84 + n * slope * 12 });
  } else if (dish === "biscuits") {
    for (const y of [54, 117]) for (const x of [105, 195]) marks.push({ x, y });
  } else {
    const count = dish === "cake" ? 5 : 4;
    const offset = rand() * Math.PI;
    for (let i = 0; i < count; i++) {
      const angle = offset + i * 2 * Math.PI / count;
      marks.push({ x: Math.round(150 + Math.cos(angle) * 69), y: Math.round(82 + Math.sin(angle) * 42) });
    }
  }
  return {
    dish, guest, ...flavours, mix, pour, shade, turn, pull, finish, marks,
    pourWindow: learned >= upgrades[0].at ? 270 : POUR_WINDOW,
    turnWindow: learned >= upgrades[1].at ? 600 : TURN_WINDOW,
    pullWindow: learned >= upgrades[1].at ? 500 : PULL_WINDOW,
  };
}
export type BakeryOrder = ReturnType<typeof bakeryOrder>;

export const pourTime = (order: BakeryOrder) => order.pour / 100 * POUR_MS;
const POUR_WINDOW = 180;
const TURN_WINDOW = 460;
const PULL_WINDOW = 360;
export const MARK_RADIUS = 13;

function accuracy(error: number, tolerance: number) {
  return Math.max(0, Math.min(1, 1 - (Math.abs(error) - tolerance) / (tolerance * 2)));
}

/** A dot can satisfy only one guide. The partial-credit circles may overlap, so try each pairing. */
function placementScore(marks: readonly Mark[], targets: readonly Mark[]): number {
  if (!marks.length) return 0;
  const [first, ...rest] = marks;
  return Math.max(...targets.map((target, i) =>
    accuracy(Math.hypot(first.x - target.x, first.y - target.y), MARK_RADIUS)
    + placementScore(rest, targets.filter((_, j) => j !== i))));
}

/** Decode the station's bounded inputs. Only these validated details may follow the ticket. */
export function bakeryResult(order: BakeryOrder, step: CookStep, inputs: readonly number[], elapsed: number): { score: number; bake: Bake } | null {
  if (!inputs.every((n) => Number.isSafeInteger(n) && n >= 0)) return null;
  const [first, second] = inputs;
  if (step === "prep") {
    // Mix index and held milliseconds.
    // Two values remain valid for an already-open older client. New clients append the recipe scoops.
    if (inputs.length !== 2 && !matchesBakeryRecipe(order.dish, inputs.slice(2))) return null;
    if (inputs.length < 2 || first > 2 || !second || second > POUR_MS || second > elapsed) return null;
    const measure = accuracy(second - pourTime(order), order.pourWindow);
    return { score: (first === order.mix ? 0.4 : 0) + 0.6 * measure, bake: { mix: first, pour: second } };
  }
  if (step === "cook") {
    // Both times run from sliding the tray in. A missed turn has time zero.
    if (inputs.length !== 2 || !second || first > second || second > BAKE_MS || second > elapsed) return null;
    const score = 0.35 * accuracy(first - order.turn, order.turnWindow) + 0.65 * accuracy(second - order.pull, order.pullWindow);
    return { score, bake: { turn: first, pull: second } };
  }
  // Topping index followed by x,y pairs. Bound the count before matching.
  if (inputs.length !== 1 + 2 * order.marks.length || first > 2) return null;
  const marks = order.marks.map((_, i) => ({ x: inputs[1 + 2 * i], y: inputs[2 + 2 * i] }));
  if (marks.some(({ x, y }) => x > 300 || y > 180)) return null;
  const precision = placementScore(marks, order.marks) / marks.length;
  return { score: (first === order.finish ? 0.35 : 0) + 0.65 * precision, bake: { finish: first, marks } };
}

/** One memory per shop guest, updated only on a successful hand delivery. */
export type BakeryVisit = { guest: string; visits: number; dish: DishId; mix?: number };

export function recordBakeryVisit(regulars: BakeryVisit[] = [], ticket: { guest: string; dish: DishId; bake?: Bake }) {
  const { guest, dish } = ticket;
  const visits = 1 + (regulars.find(r => r.guest === guest)?.visits ?? 0);
  return [...regulars.filter(r => r.guest !== guest), { guest, visits, dish, mix: ticket.bake?.mix }];
}
