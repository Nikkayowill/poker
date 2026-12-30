/** What the hunt says once a bullet has landed (./hunt-shot.ts). Kept apart so the page need not load the sprites. */

import type { Part } from "./hunt-anatomy";
import type { Sense } from "./hunt-band";
import { harvestYield, type QuarrySpecies } from "./hunting";
import { machineItemLabel, machineItemNoun } from "./machine-items";

export type Miss = "high" | "low" | "ahead" | "behind" | "late";

/** Why a hit was the wrong thing to have done. */
export type ShotFoul = "young" | "wounded";

export const MISS_WORDS: Readonly<Record<Miss, string>> = {
  late: "It moved off before your shot arrived.",
  high: "Over its back.",
  low: "Under it. Hold higher at range.",
  ahead: "In front of it.",
  behind: "Behind it. Aim further forward.",
};

export const PART_WORDS: Readonly<Record<Part, string>> = {
  heart: "Through the heart.",
  lungs: "Through the lungs.",
  spine: "Through the spine.",
  liver: "In the liver.",
  gut: "In the gut.",
  shoulder: "In the shoulder.",
  haunch: "In the haunch.",
  leg: "In the leg.",
  head: "In the head and neck.",
  tail: "Through the tail.",
};

/** Said as they run, so the next try goes better. */
export const FLED_WORDS: Readonly<Record<Sense, string>> = {
  sight: "They saw you. Stand still when a head comes up.",
  sound: "They heard you. Go slower when you're close.",
  scent: "They smelled you. Watch the leaves, and come in against the wind.",
};

export const FOUL_WORDS: Readonly<Record<ShotFoul, string>> = {
  young: "That was a young one.",
  wounded: "It ran off hurt.",
};

/** How a trail ended without a shot. The short wait is said here and not found out later. */
export const LOST_WORDS = {
  gone: "They got away. Nothing was hurt. The woods will settle shortly.",
  charged: "It ran you off! Give it more room. The woods will settle shortly.",
  left: "You let them be. The woods will settle shortly.",
  nowhere: "No fresh tracks here. Try another part of the woods.",
} as const;

export function woodsAreStill(waitMs: number): string {
  const seconds = Math.max(5, Math.ceil(waitMs / 5_000) * 5);
  const minutes = Math.ceil(waitMs / 60_000);
  return `The woods are still. Fresh tracks in about ${seconds < 60 ? `${seconds} seconds` : minutes === 1 ? "a minute" : `${minutes} minutes`}.`;
}

/** The hunt's one number: the approach and the shot, the shot counting for more. */
export function huntScore(stalk: number, shot: number): number {
  const held = (v: number) => Math.max(0, Math.min(100, v));
  return Math.round(held(stalk) * 0.4 + held(shot) * 0.6);
}

/** What an animal is worth stalking for. */
export function quarryGives(species: QuarrySpecies, easyAim = false): string {
  const { item, quantity, pelts } = harvestYield(species, "clean");
  const goods = [quantity > 0 && machineItemLabel(item, quantity), pelts > 0 && machineItemLabel("pelt", pelts)].filter(Boolean);
  const best = harvestYield(species, "prime").item;
  return `Gives ${goods.join(" and ")}.${best !== item ? ` A heart shot makes the meat ${machineItemNoun(best, 1)}${easyAim ? ", but not with Easy aim on" : ""}.` : ""}`;
}

/** Said of a heart shot that brought home plain meat, since Easy aim gives up the best cut. Null otherwise. */
export function lostPrimeCut(species: QuarrySpecies, part: Part | null, easyAim: boolean): string | null {
  const best = harvestYield(species, "prime").item;
  if (!easyAim || part !== "heart" || best === harvestYield(species, "clean").item) return null;
  return `With Easy aim off, that shot brings ${machineItemNoun(best, 1)}.`;
}
