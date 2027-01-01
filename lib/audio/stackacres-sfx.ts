import type { cookingStyle } from "@/lib/stackacres/restaurant-cooking";
import type { StepSurface } from "@/lib/stackacres-td/step-surface";
import { loadRifleSamples, playFarmAnimal, playFarmSample, playFarmVoice, startFarmLoop, startFarmTone, type FarmLoop, type FarmTone } from "./stackacres-ambience";
import type { StackAcresStock } from "@/lib/stackacres/catalogue";
import { comboRate } from "@/lib/stackacres/combo";
import { PULL_CATCH_MS, PULL_POP_MS } from "@/lib/stackacres-td/pull";

export function sowSound() {
  playFarmVoice("sow-seed", 0.9);
  window.setTimeout(() => playFarmSample("seed-pat", 0.6), 160);
}

let harvests = 0;

/** A crop comes up in three parts, each on its moment of the pull. The pop climbs as one pick follows another. */
export function collectSound(stock: StackAcresStock, combo = 1) {
  const take = ((harvests++ % 3) + 1) as 1 | 2 | 3;
  if (stock === "hen" || stock === "pig" || stock === "cattle") {
    playFarmAnimal(stock, 0.55);
    window.setTimeout(() => playFarmSample(`harvest-catch-${take}`), 220);
    return;
  }
  playFarmSample(`harvest-tug-${take}`);
  window.setTimeout(() => playFarmSample("harvest-pop", 1, 0.01, comboRate(combo)), PULL_POP_MS);
  window.setTimeout(() => playFarmSample(`harvest-catch-${take}`), PULL_CATCH_MS);
}

export function feedSound(stock: StackAcresStock) {
  playFarmVoice("feed-scatter", 0.9);
  if (stock === "hen" || stock === "pig" || stock === "cattle") {
    window.setTimeout(() => playFarmAnimal(stock, 0.45), 340);
  }
}

/** Looking in on an animal: straw underfoot, and it answers. */
export function tendSound(stock: StackAcresStock) {
  playFarmVoice("straw-rustle", 0.7);
  if (stock === "hen" || stock === "pig" || stock === "cattle") {
    window.setTimeout(() => playFarmAnimal(stock, 0.4), 160);
  }
}

/** Watering a dry field: a splash over the row. */
export function waterSound() {
  playFarmSample("water-splash", 0.9);
}

export function muckSound() {
  playFarmVoice("muck-clear", 1);
}

export function hoeSound() {
  playFarmSample("hoe-crunch", 1);
}

export function axeSound() {
  playFarmSample("axe-chop", 1);
}

export function pickSound() {
  playFarmSample("pick-crack", 1);
}

export function piecesSound() {
  playFarmSample("pieces-gather", 0.8, 0);
}

export function treeFallSound() {
  playFarmSample("crate-drop", 1);
  playFarmSample("leaf-rustle", 0.7);
}

export function buySound() {
  playFarmVoice("buy-latch", 1);
}

/** Gold arriving from the exchange window. The only place coins are heard. */
export function goldSound() {
  playFarmVoice("coins-pour", 0.9);
}

export function sellSound() {
  playFarmSample("crate-drop", 0.8);
  window.setTimeout(() => playFarmSample("coins-small", 0.6, 0), 220);
}

/** Paying Gold to raise a capacity ceiling: a new fence post going in. */
export function expandSound() {
  playFarmVoice("post-hammer", 0.9);
  window.setTimeout(() => playFarmVoice("post-hammer", 0.6), 260);
}

export function refusedSound() {
  playFarmSample("refuse-blip", 1, 0);
}

export function panelSound() {
  playFarmSample("whoosh", 0.45);
}

export function toolSound() {
  playFarmVoice("tool-tap", 0.8);
}

/** A Town Favor rung reached: a glass ping struck twice. */
export function townFavorSound() {
  playFarmSample("glass-ping", 0.6, 0);
  window.setTimeout(() => playFarmSample("glass-ping", 0.45, 0), 300);
}

const STEP_LEVEL: Readonly<Record<StepSurface, number>> = { grass: 0.26, dirt: 0.26, stone: 0.2, wood: 0.22 };

export function footstepSound(surface: StepSurface, step: number, loudness = 1) {
  const foot = step % 2;
  const take = (lastTake[foot] + 1 + Math.floor(Math.random() * 2)) % 3;
  lastTake[foot] = take;
  const name = `step-${surface}-${(take * 2 + foot + 1) as 1 | 2 | 3 | 4 | 5 | 6}` as const;
  playFarmSample(name, STEP_LEVEL[surface] * loudness * (0.85 + Math.random() * 0.25), 0.1);
}

const lastTake = [0, 0];

/** A boot in a puddle, over the step itself and quieter than it. Set by reading the levels round it, not by ear. */
export function puddleStepSound() {
  playFarmSample("water-splash", 0.12, 0.3);
}

export function scannerBeepSound() {
  playFarmVoice("scanner-beep", 1);
}

export function storeChimeSound() {
  playFarmVoice("store-chime", 1);
}

/** A breath drawn in and held, behind the scope. */
export function breathSound() {
  playFarmVoice("breath-in", 0.8);
}

/** The rifle, its echo off the trees, and the bolt being worked. */
export function rifleShotSound() {
  playFarmSample("rifle-shot", 1, 0.04);
  window.setTimeout(() => playFarmSample("rifle-echo", 0.6, 0.04), 160);
  window.setTimeout(() => playFarmSample("rifle-bolt", 0.55), 520);
}

/** The string let go: a short rush of air. */
export function bowShotSound() {
  playFarmSample("whoosh", 0.9, 0.04);
}

export function whistleSound() {
  const whistle = startFarmTone(0.042, 1_150);
  if (!whistle) return;
  window.setTimeout(() => whistle.pitch(1_650), 55);
  window.setTimeout(() => whistle.pitch(1_480), 155);
  window.setTimeout(() => whistle.stop(), 215);
}

/** What he hears on the stalk: one blowing as its head comes up, the brush as they run. */
export function stalkSound(sound: "looked" | "fled" | "charge") {
  if (sound === "fled") playFarmSample("leaf-rustle", 1);
  else playFarmVoice("snort", sound === "charge" ? 1.4 : 0.8);
}

/** Where the bullet ends up: a dull thud, or brush thrashing as it bolts. */
export function bulletSound(hit: boolean) {
  if (hit) playFarmSample("crate-drop", 0.45);
  else playFarmSample("leaf-rustle", 0.9);
}

/** The hand bell that calls the herd in. */
export function herdBellSound() {
  playFarmVoice("farm-bell", 1.3);
}

/** Walking into or out of a building. */
export function doorSound() {
  playFarmSample("door-open", 0.6);
}

export function journalSound() {
  playFarmSample("page-turn", 0.7);
}

export function mapSound() {
  playFarmSample("map-rustle", 0.7);
}

export function forageSound() {
  playFarmSample("leaf-rustle", 0.6);
  window.setTimeout(() => playFarmSample("berry-pop", 0.5), 220);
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
  playFarmSample("rod-swish", 0.9, 0.08);
}

export function floatPlopSound() {
  playFarmSample("water-splash", 0.3, 0.25);
}

export function perfectCastSound() {
  playFarmSample("glass-ping", 0.7, 0);
}

let charge: FarmTone | null = null;

export function chargeStart() {
  charge?.stop();
  charge = startFarmTone(0.03, 220);
}

export function chargePower(power: number) {
  charge?.pitch(220 + 660 * power);
}

export function chargeStop() {
  charge?.stop();
  charge = null;
}

type KitchenStation = ReturnType<typeof cookingStyle>;

export function kitchenPrepSound(baking: boolean, perfect: boolean) {
  playFarmVoice(baking ? "kitchen-fold" : "kitchen-chop");
  if (perfect) playFarmVoice("kitchen-spark", .8);
}

export function kitchenHeatSound(style: KitchenStation, level: number) {
  const gain = .22 + level * .45;
  if (style === "bowl") playFarmVoice("straw-rustle", gain);
  else if (style === "pot") playFarmVoice("kitchen-bubble", gain);
  else playFarmVoice("kitchen-sizzle", style === "oven" ? gain * .65 : gain);
}

export function kitchenTurnSound(style: KitchenStation, hit: boolean) {
  if (style === "oven") playFarmVoice("kitchen-tray");
  if (style === "pot") playFarmVoice("kitchen-bubble");
  if (style === "bowl") playFarmSample("leaf-rustle", .8);
  if (style === "pan") playFarmVoice("kitchen-sizzle");
  if (style !== "oven") playFarmSample("whoosh", .32);
  if (hit) playFarmVoice("kitchen-spark");
}

export function kitchenPlateSound(part: number, preview: boolean) {
  const gain = preview ? .42 : .85;
  if (part === 0) playFarmVoice("kitchen-clink", gain);
  if (part === 1) playFarmVoice("kitchen-fold", gain);
  if (part === 2) playFarmVoice("kitchen-bubble", gain);
  if (part === 3) playFarmVoice("leaf-snip", gain);
}

export { loadRifleSamples };
