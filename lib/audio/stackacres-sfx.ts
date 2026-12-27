/**
 * The farm's action sounds, named by what happened rather than by what they
 * are made of.
 *
 * Same split, and the same reasoning, as ./ui-sounds.ts against
 * ./sound-effects.ts: `sowSound()` at a call site says why the farm made a
 * noise, where `playFarmVoice("sow-seed")` only says which recipe ran. The
 * mapping from one to the other is a judgement about the gesture, and it
 * belongs in one file rather than spread across every button.
 *
 * WHY THESE ARE NOT `tapSound()`. Every action on this map used to make the
 * app's single generic chrome click -- collecting eggs, paying to expand a
 * pen, and closing a panel were all one sound. That is fine on a settings
 * screen and wrong here: this is the one surface in StackChips where the
 * press IS the game, and a farm where sowing and harvesting are audibly the
 * same event does not feel like a place, it feels like a form. The chrome
 * cues are still correct for chrome (opening the store sheet, closing the
 * drawer) and are deliberately still used there.
 *
 * Nothing here sounds until `startAmbience()` has run, which happens at the
 * tap-to-play splash: these share its AudioContext, and a context built
 * before a gesture is a suspended one.
 */

import type { cookingStyle } from "@/lib/stackacres/restaurant-cooking";
import type { StepSurface } from "@/lib/stackacres-td/step-surface";
import { playFarmAnimal, playFarmSample, playFarmVoice, startFarmLoop, startFarmTone, type FarmLoop, type FarmTone } from "./stackacres-ambience";
import type { StackAcresStock } from "@/lib/stackacres/catalogue";
import { comboHz } from "@/lib/stackacres/combo";

/**
 * Seed going into the ground: `stock`, the Bushels path onto a fresh unit.
 *
 * Two beats, the same shape `collectSound` answers a crop harvest with: the
 * scatter first, then a soft pat as it's pressed into the bed -- a seed that
 * only ever scattered and never landed was the gap here.
 */
export function sowSound() {
  playFarmVoice("sow-seed", 0.9);
  window.setTimeout(() => playFarmSample("seed-pat", 0.6), 160);
}

/**
 * A collection landing. The animal answers first and the produce follows --
 * a hen that clucks as the eggs go in the basket is the whole reason to have
 * bothered generating animal recordings, and it is the moment the farm most
 * needs to feel alive.
 *
 * A crop gets the same two-beat shape with no animal to lead it: the CUT
 * (`leaf-snip`) first, then the produce landing (`harvest-pour`) a beat
 * after, rather than the pour alone answering both the stroke and the
 * result.
 */
export function collectSound(stock: StackAcresStock) {
  if (stock === "hen" || stock === "pig" || stock === "cattle") {
    playFarmAnimal(stock, 0.55);
    window.setTimeout(() => playFarmVoice("harvest-pour", 0.85), 220);
    return;
  }
  playFarmVoice("leaf-snip", 0.85);
  window.setTimeout(() => playFarmVoice("harvest-pour", 0.8), 90);
}

/** A short rising blip for the Nth quick pick in a row. */
export function comboSound(count: number) {
  const tone = startFarmTone(0.05, comboHz(count));
  if (tone) window.setTimeout(() => tone.stop(), 90);
}

/** Feeding an animal: grain thrown, and the animal noticing. */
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

/** Clearing a mucked unit: the one genuinely laborious thing on the farm. */
export function muckSound() {
  playFarmVoice("muck-clear", 1);
}

/** The hoe blade biting into the soil, on the swing's strike. */
export function hoeSound() {
  playFarmSample("hoe-crunch", 1);
}

/** The axe biting into a tree or scrub, on the swing's strike. */
export function axeSound() {
  playFarmSample("axe-chop", 1);
}

/** The pick cracking rock, on the swing's strike. */
export function pickSound() {
  playFarmSample("pick-crack", 1);
}

/** The pieces of something he broke arriving in his hands. */
export function piecesSound() {
  playFarmSample("pieces-gather", 0.8, 0);
}

/** A felled tree hitting the ground: the trunk's thump and the leaves. */
export function treeFallSound() {
  playFarmSample("crate-drop", 1);
  playFarmSample("leaf-rustle", 0.7);
}

/** Buying stock outright, or anything else that closes a purchase. */
export function buySound() {
  playFarmVoice("buy-latch", 1);
}

/** Gold arriving from the exchange window. The only place coins are heard. */
export function goldSound() {
  playFarmVoice("coins-pour", 0.9);
}

/** Selling produce at the store: a crate going down on the counter. */
export function sellSound() {
  playFarmSample("crate-drop", 0.8);
  window.setTimeout(() => playFarmSample("coins-small", 0.6, 0), 220);
}

/** Paying Gold to raise a capacity ceiling: a new fence post going in. */
export function expandSound() {
  playFarmVoice("post-hammer", 0.9);
  window.setTimeout(() => playFarmVoice("post-hammer", 0.6), 260);
}

/**
 * A refused action, usually "you cannot afford that yet". A short soft blip
 * rather than a buzzer: it is frequent and ordinary, and a harsh error tone
 * would train a player to dread their own farm.
 */
export function refusedSound() {
  playFarmSample("refuse-blip", 1, 0);
}

/** The district drawer or the store sheet moving. */
export function panelSound() {
  playFarmSample("whoosh", 0.45);
}

/** Picking up a tool from the dock. */
export function toolSound() {
  playFarmVoice("tool-tap", 0.8);
}

/** A Town Favor rung reached: a glass ping struck twice. */
export function townFavorSound() {
  playFarmSample("glass-ping", 0.6, 0);
  window.setTimeout(() => playFarmSample("glass-ping", 0.45, 0), 300);
}

/** How loud a step is on each surface. The recordings are all one loudness; hard floors carry, so they sit lower. */
const STEP_LEVEL: Readonly<Record<StepSurface, number>> = { grass: 0.26, dirt: 0.26, stone: 0.2, wood: 0.22 };

/**
 * One footstep. `step` counts up as someone walks, so left and right feet
 * alternate; which of a foot's three takes plays is picked at random, never
 * the one it played last. `loudness` is 1 for the farmer's own feet and less
 * for someone else's.
 */
export function footstepSound(surface: StepSurface, step: number, loudness = 1) {
  const foot = step % 2;
  const take = (lastTake[foot] + 1 + Math.floor(Math.random() * 2)) % 3;
  lastTake[foot] = take;
  const name = `step-${surface}-${(take * 2 + foot + 1) as 1 | 2 | 3 | 4 | 5 | 6}` as const;
  playFarmSample(name, STEP_LEVEL[surface] * loudness * (0.85 + Math.random() * 0.25), 0.1);
}

/** The take each foot played last. */
const lastTake = [0, 0];

/** A till scanner reading a code, as a shopper's basket is rung up in the grocery. */
export function scannerBeepSound() {
  playFarmVoice("scanner-beep", 1);
}

/** The shop's speaker, before an announcement. */
export function storeChimeSound() {
  playFarmVoice("store-chime", 1);
}

/** The bow coming back. */
export function bowDrawSound() {
  playFarmVoice("bow-draw", 0.8);
}

/** An arrow let go. */
export function bowLooseSound() {
  playFarmVoice("bow-loose", 1);
}

/** The hand bell that calls the herd in. */
export function herdBellSound() {
  playFarmVoice("farm-bell", 1.3);
}

/** Walking into or out of a building. */
export function doorSound() {
  playFarmSample("door-open", 0.6);
}

/** Opening the Journal. */
export function journalSound() {
  playFarmSample("page-turn", 0.7);
}

/** The area map opening or closing. */
export function mapSound() {
  playFarmSample("map-rustle", 0.7);
}

/** Picking a forage bush: the leaves, then the berries coming away. */
export function forageSound() {
  playFarmSample("leaf-rustle", 0.6);
  window.setTimeout(() => playFarmSample("berry-pop", 0.5), 220);
}

/** A traveler's quest moving on a step. */
export function questStepSound() {
  playFarmSample("quest-chime", 0.7, 0);
}

/**
 * The reel, for as long as the line is coming in or being fought over. Two
 * recordings of the same old reel, cranked slowly and cranked hard, crossfaded
 * by `reelSpeed`: Stardew's slowReel and fastReel, played the way its fishing
 * bar plays them (fast while you are reeling the fish in, slow while you are
 * not).
 */
let reel: { slow: FarmLoop | null; fast: FarmLoop | null } | null = null;

export function reelStart(speed: number) {
  reelStop();
  reel = { slow: startFarmLoop("reel-slow", 0, 1), fast: startFarmLoop("reel-fast", 0, 1) };
  reelSpeed(speed);
}

/** 0 is the line going slack, 1 is winding in as hard as he can. */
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

/** Line whizzing off the reel while a cast is in the air. */
let lineOut: FarmLoop | null = null;

export function lineOutStart() {
  lineOut?.stop();
  lineOut = startFarmLoop("line-out", 0.55, 1);
}

export function lineOutStop() {
  lineOut?.stop(0.08);
  lineOut = null;
}

/** The rod coming over as the cast is let go. */
export function castSwishSound() {
  playFarmSample("rod-swish", 0.9, 0.08);
}

/** The float landing on the water. */
export function floatPlopSound() {
  playFarmSample("water-splash", 0.3, 0.25);
}

/** A cast let go at the very top of the bar. */
export function perfectCastSound() {
  playFarmSample("glass-ping", 0.7, 0);
}

/** A soft rising note while the cast's power bar fills, as Stardew's does. */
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
  // Match the memory cue on replay, independent of whether the player got it right.
  const gain = preview ? .42 : .85;
  if (part === 0) playFarmVoice("kitchen-clink", gain);
  if (part === 1) playFarmVoice("kitchen-fold", gain);
  if (part === 2) playFarmVoice("kitchen-bubble", gain);
  if (part === 3) playFarmVoice("leaf-snip", gain);
}
