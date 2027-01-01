import type { cookingStyle } from "@/lib/stackacres/restaurant-cooking";
import type { StepSurface } from "@/lib/stackacres-td/step-surface";
import { loadRifleSamples, playFarmAnimal, playFarmSample, startFarmLoop, type FarmLoop } from "./stackacres-ambience";
import type { StackAcresStock } from "@/lib/stackacres/catalogue";
import type { FoodItem } from "@/lib/stackacres/energy";
import { comboRate } from "@/lib/stackacres/combo";
import { PULL_CATCH_MS, PULL_POP_MS } from "@/lib/stackacres-td/pull";

export function sowSound() {
  playFarmSample("pat");
}

const LEAFY: ReadonlySet<StackAcresStock> = new Set(["lettuce", "spinach", "cabbage", "broccoli", "celery", "wheat"]);
const ROOTS: ReadonlySet<StackAcresStock> = new Set(["radish", "onion", "carrot", "potato"]);

/** Whether the stock is an animal, and if so its voice. */
function animalSound(stock: StackAcresStock, gain: number): boolean {
  if (stock === "hen" || stock === "pig" || stock === "cattle") playFarmAnimal(stock, gain);
  else if (stock === "steer") playFarmAnimal("cattle", gain);
  else if (stock === "hog") playFarmSample("hog", gain);
  else return false;
  return true;
}

/** A tug, then the crop pops free and lands in his hands on a note that climbs as one pick follows another. */
export function collectSound(stock: StackAcresStock, combo = 1) {
  if (animalSound(stock, 0.55)) {
    window.setTimeout(() => playFarmSample("item-collect"), 220);
    return;
  }
  playFarmSample("tug");
  window.setTimeout(() => {
    playFarmSample("harvest-pop");
    // Well under the pop: the cut of a stalk, or soil falling off a root.
    if (LEAFY.has(stock)) playFarmSample("crop-chop", 0.4);
    else if (ROOTS.has(stock)) playFarmSample("rustle", 0.3);
  }, PULL_POP_MS);
  window.setTimeout(() => playFarmSample("pick-note", 1, 0, comboRate(combo)), PULL_CATCH_MS);
}

export function feedSound(stock: StackAcresStock) {
  playFarmSample("place-dirt");
  window.setTimeout(() => animalSound(stock, 0.45), 340);
}

/** Looking in on an animal: straw underfoot, and it answers. */
export function tendSound(stock: StackAcresStock) {
  playFarmSample("rustle", 0.6);
  window.setTimeout(() => animalSound(stock, 0.4), 160);
}

/** The can poured over a row. */
export function pourSound() {
  playFarmSample("pour");
}

/** The can filled at the well. */
export function scoopSound() {
  playFarmSample("scoop");
}

/** Something big breaking the water, out fishing. */
export function waterSound() {
  playFarmSample("scoop");
}

export function muckSound() {
  playFarmSample("dig");
}

/** The tool coming round, before it lands. */
export function swingSound() {
  playFarmSample("swing");
}

export function hoeSound() {
  playFarmSample("till");
}

export function axeSound() {
  playFarmSample("chop");
}

export function pickSound() {
  playFarmSample("stone-hit");
}

export function piecesSound() {
  playFarmSample("pick-up");
}

/** The trunk going over: a creak, with the crash as it lands (FELL_MS). */
export function timberSound() {
  playFarmSample("timber", 1, 0);
}

export function treeFallSound() {
  playFarmSample("tree-fell", 0.6);
}

/** A whole row pressed in. */
export function sowRowSound() {
  playFarmSample("pat-row");
}

/** Morning: the rooster, the crops coming on, and the sprinklers if there are any. */
export function morningSound(sprinklers: boolean) {
  playFarmSample("rooster", 0.8);
  window.setTimeout(() => playFarmSample("grow"), 900);
  if (sprinklers) window.setTimeout(() => playFarmSample("spray"), 1600);
}

export function rockBreakSound() {
  playFarmSample("stone-break");
}

/** Brush cleared, or a fence taken out. */
export function breakSound() {
  playFarmSample("break");
}

/** Something set down, by what it is made of. */
export function placeSound(material: "wood" | "stone" | "dirt") {
  playFarmSample(`place-${material}`);
}

export function sprinklerSound() {
  playFarmSample("place-wood", 0.7);
  window.setTimeout(() => playFarmSample("spray"), 120);
}

/** Furniture, a building or an animal picked up and put down. */
export function setDownSound() {
  playFarmSample("drop");
}

export function liftSound() {
  playFarmSample("pick-up");
}

const SOUP: ReadonlySet<FoodItem> = new Set(["stew", "venison_stew", "fish_chowder", "catfish_stew"]);
const CRUNCHY: ReadonlySet<FoodItem> = new Set(["biscuits", "salad", "coleslaw", "fish_fry"]);

export function eatSound(food: FoodItem) {
  playFarmSample(SOUP.has(food) ? "sip" : CRUNCHY.has(food) ? "crunch" : "chew");
  window.setTimeout(() => playFarmSample("swallow"), 900);
}

export function petSound(pet: "dog" | "cat") {
  playFarmSample(pet, 0.7);
}

/** A newborn. A hen's is a chick. */
export function babySound(stock: StackAcresStock) {
  playFarmSample("rustle", 0.6);
  window.setTimeout(() => {
    if (stock === "hen") playFarmSample("chick", 0.7);
    else animalSound(stock, 0.4);
  }, 160);
}

export function buySound() {
  playFarmSample("item-collect");
}

/** Gold arriving: three notes going up. */
export function goldSound() {
  for (const [i, step] of [1, 3, 6].entries()) {
    window.setTimeout(() => playFarmSample("pick-note", 0.9, 0, comboRate(step)), i * 75);
  }
}

export function sellSound() {
  playFarmSample("drop");
  window.setTimeout(() => playFarmSample("item-collect"), 220);
}

/** Paying Gold to raise a capacity ceiling: a new fence post going in. */
export function expandSound() {
  playFarmSample("place-wood");
  window.setTimeout(() => playFarmSample("place-wood", 0.7), 260);
}

export function refusedSound() {
  playFarmSample("drop", 1, 0, 0.75);
}

export function panelSound() {
  playFarmSample("pick-up", 0.8);
}

export function toolSound() {
  playFarmSample("pick-up", 0.8);
}

/** A Town Favor rung reached. */
export function townFavorSound() {
  for (const [i, step] of [1, 2, 4, 6].entries()) {
    window.setTimeout(() => playFarmSample("pick-note", 0.9, 0, comboRate(step)), i * 110);
  }
}

const STEP_LEVEL: Readonly<Record<StepSurface, number>> = { grass: 0.26, dirt: 0.26, stone: 0.2, wood: 0.22 };

export function footstepSound(surface: StepSurface, loudness = 1) {
  playFarmSample(`step-${surface}`, STEP_LEVEL[surface] * loudness * (0.85 + Math.random() * 0.25), 0.1);
}

/** A boot in a puddle, over the step itself and quieter than it. Set by reading the levels round it, not by ear. */
export function puddleStepSound() {
  playFarmSample("place-water", 0.1, 0.3);
}

export function scannerBeepSound() {
  playFarmSample("tick", 0.6);
}

export function storeChimeSound() {
  playFarmSample("item-collect", 0.8);
}

/** A breath drawn in and held, behind the scope. */
export function breathSound() {
  playFarmSample("swing", 0.4);
}

/** The rifle, its echo off the trees, and the bolt being worked. */
export function rifleShotSound() {
  playFarmSample("rifle-shot", 1, 0.04);
  window.setTimeout(() => playFarmSample("rifle-echo", 0.6, 0.04), 160);
  window.setTimeout(() => playFarmSample("rifle-bolt", 0.55), 520);
}

/** The string let go: a short rush of air. */
export function bowShotSound() {
  playFarmSample("swing", 1, 0.04);
}

/** The call that stops an animal in its tracks. */
export function whistleSound() {
  playFarmSample("duck");
}

/** What he hears on the stalk: one blowing as its head comes up, the brush as they run. */
export function stalkSound(sound: "looked" | "fled" | "charge") {
  if (sound === "fled") playFarmSample("rustle", 1);
  else playFarmSample("snort", sound === "charge" ? 1.3 : 0.8);
}

/** Where the bullet ends up: a dull thud, or brush thrashing as it bolts. */
export function bulletSound(hit: boolean) {
  if (hit) playFarmSample("drop");
  else playFarmSample("rustle", 0.9);
}

/** Calling the herd in. */
export function herdCallSound() {
  playFarmSample("dog");
}

/** Walking into a building, or out and shutting it behind him. */
export function doorSound(leaving: boolean) {
  playFarmSample(leaving ? "door-close" : "door-open", 0.7);
}

export function journalSound() {
  playFarmSample("paper");
}

export function mapSound() {
  playFarmSample("paper");
}

export function forageSound() {
  playFarmSample("rustle", 0.6);
  window.setTimeout(() => playFarmSample("item-collect"), 220);
}

let reel: { slow: FarmLoop | null; fast: FarmLoop | null } | null = null;

export function reelStart(speed: number) {
  reelStop();
  reel = { slow: startFarmLoop("reel-slow", 0, 1), fast: startFarmLoop("reel-fast", 0, 1) };
  reelSpeed(speed);
}

export function reelSpeed(speed: number) {
  if (!reel) return;
  const s = Math.min(1, Math.max(0, speed));
  reel.slow?.set(0.5 * (1 - s), 0.9 + 0.2 * s);
  reel.fast?.set(0.65 * s, 0.85 + 0.25 * s);
}

export function reelStop() {
  reel?.slow?.stop();
  reel?.fast?.stop();
  reel = null;
}

let lineOut: FarmLoop | null = null;

export function lineOutStart() {
  lineOut?.stop();
  lineOut = startFarmLoop("line-out", 0.55, 1);
}

export function lineOutStop() {
  lineOut?.stop(0.08);
  lineOut = null;
}

/** Under the water with the fish: a low rush and a few bubbles, for as long as a fight lasts. */
let underwater: FarmLoop | null = null;

export function underwaterStart() {
  underwater?.stop();
  underwater = startFarmLoop("underwater", 0.5, 1);
}

export function underwaterStop() {
  underwater?.stop(0.3);
  underwater = null;
}

export function castSwishSound() {
  playFarmSample("swing", 1, 0.08);
}

export function floatPlopSound() {
  playFarmSample("place-water", 0.7, 0.25);
}

export function perfectCastSound() {
  playFarmSample("pick-note", 1, 0, comboRate(6));
}

let charge: FarmLoop | null = null;

/** The cast winding up: the reel ticking faster as the power builds. */
export function chargeStart() {
  charge?.stop();
  charge = startFarmLoop("reel-slow", 0.7, 1);
}

export function chargePower(power: number) {
  charge?.set(0.7, 1 + 1.5 * power);
}

export function chargeStop() {
  charge?.stop();
  charge = null;
}

type KitchenStation = ReturnType<typeof cookingStyle>;

export function kitchenPrepSound(baking: boolean, perfect: boolean) {
  playFarmSample(baking ? "pat" : "crop-chop");
  if (perfect) playFarmSample("pick-note", 0.8, 0, comboRate(6));
}

export function kitchenHeatSound(style: KitchenStation, level: number) {
  const gain = .22 + level * .45;
  if (style === "bowl") playFarmSample("rustle", gain);
  else if (style === "pot") playFarmSample("bubble", gain);
  else playFarmSample("sizzle", style === "oven" ? gain * .65 : gain);
}

export function kitchenTurnSound(style: KitchenStation, hit: boolean) {
  if (style === "oven") playFarmSample("door-open");
  if (style === "pot") playFarmSample("bubble");
  if (style === "bowl") playFarmSample("rustle", .8);
  if (style === "pan") playFarmSample("sizzle");
  if (style !== "oven") playFarmSample("swing", .5);
  if (hit) playFarmSample("pick-note", 0.8, 0, comboRate(6));
}

export function kitchenPlateSound(part: number, preview: boolean) {
  const gain = preview ? .42 : .85;
  if (part === 0) playFarmSample("place-stone", gain);
  if (part === 1) playFarmSample("pat", gain);
  if (part === 2) playFarmSample("sauce", gain);
  if (part === 3) playFarmSample("crop-chop", gain);
}

export { loadRifleSamples };
