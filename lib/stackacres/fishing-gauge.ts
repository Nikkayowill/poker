/**
 * The fishing gauge: the skill half of a cast.
 *
 * Pure and renderer-free, the same split ./wildlife.ts and ./world.ts keep
 * against their Phaser managers -- every number a frame needs comes out of
 * this file, and components/arcade/stackacres/fishing-gauge-scene.ts owns
 * only textures and GameObjects.
 *
 * WHAT IT ADDS. ./fishing.ts decides WHICH fish a landed cast gives (the
 * server's roll, via `pickCaughtFish`); the world plays the cast itself and
 * says when a fish is on (lib/stackacres-td/fishing-cast.ts), and nothing in
 * either of those can be failed. This module is the part that can be missed:
 * once a fish is on the line, the player holds a capture bar over a fish that
 * darts up and down a track, and the overlap between the two is integrated
 * every frame into a progress value. Full progress lands the fish, empty
 * progress loses it.
 *
 * The species drives the difficulty, so the rare catch is the hard one, and
 * the way it moves: a flounder hugs the sand, a tuna makes long runs, a trout
 * bolts without much warning. Nothing here knows about pixels -- the track is a normalised
 * 0..1 axis with 0 at the bottom, and the scene scales it to whatever the
 * panel ended up being.
 *
 * Every function takes its RNG as a parameter (same reason `pickCaughtFish`
 * does): a test hands it a fixed sequence instead of patching Math.random.
 */

import { fishRarity, rarityStars, type FishSpecies } from "./fishing";
import type { FishingGear } from "./toolbelt";
import { fishingBarBonus } from "./skills";
import { clampFrameMs } from "./world";

/** Length of the fish marker as a fraction of the track. Shared by every
 *  species: the fish is what the eye tracks, so it keeps one size
 *  and the BAR changes instead. */
export const FISH_MARKER_SPAN = 0.12;

/** Off zero so a player who fumbles the first half second can still recover. */
export const START_PROGRESS = 0.34;

export const GRACE_MS = 450;

const NET_MIN_HOLD_MS = 120;
const BAR_MAX_SPEED = 1.15;
const BAR_LIFT = 4.6;
const BAR_GRAVITY = 2.1;

const BAR_SINK = 1;

/**
 * How a fish moves about the water.
 * - steady: anywhere, one spot after another.
 * - dart: short moves, broken up by bolts.
 * - sink: keeps to the bottom. float: keeps to the top.
 * - runner: from one end of the water to the other and back.
 */
export type FishStyle = "steady" | "dart" | "sink" | "float" | "runner";

export interface FishGaugeProfile {
  /** Capture bar length as a fraction of the track. */
  readonly barSpan: number;
  readonly fishSpeed: number;
  readonly restMinMs: number;
  readonly restMaxMs: number;
  readonly gainPerSec: number;
  readonly drainPerSec: number;
  readonly style: FishStyle;
  /** Chance that its next move is a bolt: `BOLT_TELL_MS` of shivering in place, then off at speed. */
  readonly boltChance: number;
}

/** The warning before a bolt. Long enough to see and get ready for, short enough to matter. */
export const BOLT_TELL_MS = 420;
/** How much faster than its usual swim a bolt is. */
const BOLT_SPEED = 1.55;
/** A fish gets up to speed, and stops, over about a seventh of a second. */
const FISH_ACCEL = 7;

const profile = (
  barSpan: number,
  fishSpeed: number,
  [restMinMs, restMaxMs]: readonly [number, number],
  gainPerSec: number,
  drainPerSec: number,
  style: FishStyle,
  boltChance: number,
): FishGaugeProfile => ({ barSpan, fishSpeed, restMinMs, restMaxMs, gainPerSec, drainPerSec, style, boltChance });

/**
 * Per-species difficulty: net, speed, rest, gain, drain, style, bolts. The rarer the fish
 * (./fishing.ts), the harder the fight, and the two legendary fish are also twice as long a
 * one: they gain slowly, and drain slowly to match. Tuned with a simulated player reacting
 * every 180ms (fishing-gauge.test.ts holds each rarity to its band).
 */
export const FISH_GAUGE_PROFILES: Readonly<Record<FishSpecies, FishGaugeProfile>> = {
  bluegill: profile(0.32, 0.3, [560, 1200], 0.24, 0.13, "steady", 0),
  perch: profile(0.31, 0.34, [460, 1000], 0.24, 0.13, "steady", 0),
  herring: profile(0.31, 0.36, [420, 900], 0.24, 0.13, "float", 0),
  mackerel: profile(0.31, 0.42, [380, 850], 0.23, 0.14, "dart", 0.15),
  trout: profile(0.265, 0.46, [330, 880], 0.29, 0.221, "dart", 0.35),
  bass: profile(0.265, 0.45, [360, 920], 0.275, 0.221, "dart", 0.4),
  carp: profile(0.26, 0.41, [440, 1000], 0.246, 0.195, "sink", 0.2),
  walleye: profile(0.265, 0.44, [340, 880], 0.275, 0.221, "steady", 0.25),
  flounder: profile(0.26, 0.45, [360, 900], 0.275, 0.221, "sink", 0.3),
  striped_bass: profile(0.265, 0.42, [380, 950], 0.261, 0.208, "runner", 0.25),
  pufferfish: profile(0.255, 0.42, [370, 880], 0.261, 0.208, "float", 0.25),
  squid: profile(0.26, 0.46, [290, 800], 0.275, 0.221, "dart", 0.45),
  catfish: profile(0.245, 0.44, [340, 850], 0.271, 0.225, "sink", 0.35),
  pike: profile(0.255, 0.47, [350, 900], 0.289, 0.24, "dart", 0.5),
  eel: profile(0.255, 0.46, [250, 680], 0.289, 0.232, "steady", 0.2),
  koi: profile(0.25, 0.45, [340, 820], 0.28, 0.225, "float", 0.35),
  snapper: profile(0.255, 0.45, [320, 820], 0.289, 0.232, "steady", 0.3),
  tuna: profile(0.262, 0.43, [360, 900], 0.271, 0.21, "runner", 0.35),
  sturgeon: profile(0.242, 0.455, [340, 850], 0.23, 0.201, "sink", 0.4),
  marlin: profile(0.262, 0.44, [340, 850], 0.23, 0.193, "runner", 0.45),
};

type FishingGaugePhase = "playing" | "landed" | "escaped";

interface NetFight {
  readonly needed: number;
  readonly pulls: number;
  readonly tries: number;
  readonly remainingMs: number;
  readonly heldMs: number;
  readonly resetMs: number;
  readonly lastMiss: "short" | "low" | "high" | null;
}

export interface FishingGaugeState {
  /** One signature run per tagged fish, even if progress dips below halfway again. */
  readonly signatureRun?: "waiting" | "spent";
  readonly net?: NetFight;
  readonly species: FishSpecies;
  readonly barSpan: number;
  readonly phase: FishingGaugePhase;
  readonly barPos: number;
  readonly barVel: number;
  readonly fishPos: number;
  /** Fish velocity in track fractions/second, up-positive. */
  readonly fishVel: number;
  /** Over 0 while it shivers before a bolt, counting down. */
  readonly tellMs: number;
  /** It is on a bolt: faster than its usual swim until it gets where it is going. */
  readonly bolting: boolean;
  /** Where the fish is currently headed, same units as `fishPos`. */
  readonly fishTarget: number;
  readonly restMs: number;
  readonly progress: number;
  readonly elapsedMs: number;
  readonly overlapMs: number;
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function maxPos(span: number): number {
  return Math.max(0, 1 - span);
}

function rollFishTarget(profile: FishGaugeProfile, random: () => number, from: number, bolt: boolean): number {
  const top = maxPos(FISH_MARKER_SPAN);
  const roll = random();
  const up = from < top / 2;
  // A bolt always crosses the middle, so the shiver says which way it is about to go.
  if (bolt || profile.style === "runner") return top * (up ? 0.68 + roll * 0.32 : roll * 0.32);
  if (profile.style === "sink") return top * roll ** 2;
  if (profile.style === "float") return top * (1 - roll ** 2);
  if (profile.style === "dart") return clamp(from + (roll - 0.5) * 0.7, 0, top);
  return top * roll;
}

function rollRestMs(profile: FishGaugeProfile, random: () => number): number {
  return profile.restMinMs + random() * (profile.restMaxMs - profile.restMinMs);
}

export function fishGaugeProfile(species: FishSpecies): FishGaugeProfile {
  return FISH_GAUGE_PROFILES[species];
}

export function createFishingGaugeState(
  species: FishSpecies,
  random: () => number = Math.random,
  fishingLevel = 0,
  gear: FishingGear = "rod",
  modifiers: { legend?: boolean; precision?: boolean; heirloom?: boolean } = {},
): FishingGaugeState {
  const profile = fishGaugeProfile(species);
  const barSpan = profile.barSpan + fishingBarBonus(fishingLevel)
    + (modifiers.precision ? 0.025 : 0) + (modifiers.heirloom && gear === "rod" ? 0.02 : 0);
  const fishPos = maxPos(FISH_MARKER_SPAN) / 2;
  const needed = 1 + rarityStars(fishRarity(species));
  const centred = fishPos + FISH_MARKER_SPAN / 2 - barSpan / 2;
  return {
    species,
    signatureRun: modifiers.legend ? "waiting" : undefined,
    barSpan,
    phase: "playing",
    net: gear === "net" ? { needed, pulls: 0, tries: 0, remainingMs: 6000 + needed * 900, heldMs: 0, resetMs: 0, lastMiss: null } : undefined,
    barPos: gear === "net" ? 0 : clamp(centred, 0, maxPos(barSpan)),
    barVel: 0,
    fishPos,
    fishVel: 0,
    tellMs: 0,
    bolting: false,
    fishTarget: rollFishTarget(profile, random, fishPos, false),
    restMs: rollRestMs(profile, random),
    progress: gear === "net" ? 0 : START_PROGRESS,
    elapsedMs: 0,
    overlapMs: 0,
  };
}

export function gaugeOverlap(state: FishingGaugeState): number {
  const barTop = state.barPos + state.barSpan;
  const fishTop = state.fishPos + FISH_MARKER_SPAN;
  const covered = Math.min(barTop, fishTop) - Math.max(state.barPos, state.fishPos);
  return clamp(covered / FISH_MARKER_SPAN, 0, 1);
}

/** Hold to lift. Releasing with the fish's centre inside the rim makes one pull.
 * The net has to reopen between pulls, so repeated taps cannot scoop a fish. */
export function netReady(state: FishingGaugeState): boolean {
  return !!state.net && state.phase === "playing" && state.net.heldMs >= NET_MIN_HOLD_MS && gaugeOverlap(state) >= 0.5;
}

export function pullNet(state: FishingGaugeState): FishingGaugeState {
  const { net } = state;
  if (!net || state.phase !== "playing" || !net.heldMs) return state;
  const hit = netReady(state);
  const lastMiss = hit ? null
    : net.heldMs < NET_MIN_HOLD_MS ? "short"
    : state.barPos > state.fishPos + FISH_MARKER_SPAN / 2 ? "high" : "low";
  const pulls = net.pulls + Number(hit);
  const landed = pulls === net.needed;
  const remainingMs = hit ? net.remainingMs : Math.max(0, net.remainingMs - 1000);
  return {
    ...state,
    net: { ...net, pulls, tries: net.tries + 1, remainingMs, lastMiss, resetMs: 380, heldMs: 0 },
    progress: pulls / net.needed,
    phase: landed ? "landed" : remainingMs ? "playing" : "escaped",
    barVel: landed ? 0 : -BAR_MAX_SPEED,
    // Send it into open water so the next lift has a different target.
    ...(hit && !landed ? { fishTarget: state.fishPos > 0.44 ? 0.14 : 0.74, restMs: 1050, tellMs: 0, bolting: true } : {}),
  };
}

export function stepFishingGauge(
  state: FishingGaugeState,
  dtMs: number,
  holding: boolean,
  random: () => number = Math.random,
): FishingGaugeState {
  if (state.phase !== "playing") return state;

  const frameMs = clampFrameMs(dtMs);
  const dt = frameMs / 1000;
  if (dt === 0) return state;

  const profile = fishGaugeProfile(state.species);

  const lifting = holding && !state.net?.resetMs;
  const accel = lifting ? BAR_LIFT - BAR_GRAVITY : -BAR_GRAVITY;
  let barVel = clamp(state.barVel + accel * dt, -BAR_MAX_SPEED, BAR_MAX_SPEED);
  const barLimit = maxPos(state.barSpan);
  const barFloor = state.net ? -state.barSpan * 0.45 : -state.barSpan * BAR_SINK;
  let barPos = state.barPos + barVel * dt;
  if (barPos <= barFloor) {
    barPos = barFloor;
    barVel = Math.max(0, barVel);
  } else if (barPos >= barLimit) {
    barPos = barLimit;
    barVel = Math.min(0, barVel);
  }

  // Fish: swim toward the target, then pick another once it arrives or its
  // rest timer runs out. All of it rolls from the same RNG, so a seeded
  // sequence replays a whole fight exactly.
  let { restMs, fishTarget, tellMs, bolting } = state;
  let signatureRun = state.signatureRun;
  if (signatureRun === "waiting" && state.progress >= 0.5) {
    signatureRun = "spent";
    fishTarget = state.species === "marlin" ? maxPos(FISH_MARKER_SPAN) : 0;
    tellMs = BOLT_TELL_MS * 1.5;
    bolting = false;
  }
  let want = 0;
  if (tellMs > 0) {
    tellMs -= frameMs;
    if (tellMs <= 0) {
      tellMs = 0;
      bolting = true;
    }
  } else {
    restMs -= frameMs;
    const speed = profile.fishSpeed * (bolting ? BOLT_SPEED : 1);
    const toTarget = fishTarget - state.fishPos;
    want = clamp(toTarget * 8, -speed, speed);
    const there = Math.abs(toTarget) < 0.02;
    if (there) bolting = false;
    if (there || (restMs <= 0 && !bolting)) {
      const bolt = random() < profile.boltChance;
      fishTarget = rollFishTarget(profile, random, state.fishPos, bolt);
      restMs = rollRestMs(profile, random);
      if (bolt) tellMs = BOLT_TELL_MS;
    }
  }
  const ramp = profile.fishSpeed * FISH_ACCEL * (bolting ? 1.6 : 1) * dt;
  let fishVel = state.fishVel + clamp(want - state.fishVel, -ramp, ramp);
  let fishPos = state.fishPos + fishVel * dt;
  if (fishPos < 0 || fishPos > maxPos(FISH_MARKER_SPAN)) {
    fishPos = clamp(fishPos, 0, maxPos(FISH_MARKER_SPAN));
    fishVel = 0;
  }

  const moved: FishingGaugeState = { ...state, barPos, barVel, fishPos, fishVel, fishTarget, restMs, tellMs, bolting, signatureRun };
  if (state.net) {
    const remainingMs = Math.max(0, state.net.remainingMs - frameMs);
    return {
      ...moved,
      elapsedMs: state.elapsedMs + frameMs,
      net: {
        ...state.net, remainingMs,
        heldMs: lifting ? state.net.heldMs + frameMs : 0,
        resetMs: Math.max(0, state.net.resetMs - frameMs),
      },
      phase: remainingMs ? "playing" : "escaped",
    };
  }
  const overlap = gaugeOverlap(moved);
  const graced = state.elapsedMs < GRACE_MS;
  const delta = overlap > 0 ? profile.gainPerSec * overlap * dt : graced ? 0 : -profile.drainPerSec * dt;
  const progress = clamp(moved.progress + delta, 0, 1);

  return {
    ...moved,
    progress,
    elapsedMs: state.elapsedMs + frameMs,
    overlapMs: state.overlapMs + (overlap > 0 ? frameMs : 0),
    phase: progress >= 1 ? "landed" : progress <= 0 ? "escaped" : "playing",
  };
}

export function gaugeTension(state: FishingGaugeState): number {
  if (state.net) return clamp(1 - state.net.remainingMs / 3000, 0, 1);
  return clamp(1 - state.progress / START_PROGRESS, 0, 1);
}

/** Successful releases for the net, time on target for the rod. */
export function gaugeAccuracy(state: FishingGaugeState): number {
  if (state.net) return state.net.pulls / Math.max(1, state.net.tries);
  return state.elapsedMs > 0 ? state.overlapMs / state.elapsedMs : 0;
}

export const PERFECT_FIGHT = 0.96;
