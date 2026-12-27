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

import type { FishSpecies } from "./fishing";
import { fishingBarBonus } from "./skills";
import { clampFrameMs } from "./world";

/** Length of the fish marker as a fraction of the track. Shared by every
 *  species: the fish is what the eye tracks, so it keeps one size
 *  and the BAR changes instead. */
export const FISH_MARKER_SPAN = 0.12;

/** Progress a fresh hook starts at. Off zero on purpose -- a player who
 *  fumbles the first half second still has a moment to recover, which is
 *  the difference between a mini-game and a coin flip for the young end
 *  of this audience. */
export const START_PROGRESS = 0.34;

/**
 * How long a fresh hook refuses to drain.
 *
 * The opening used to teach the wrong lesson. The bar was parked at the
 * bottom of the well and the fish started mid-track, so the first thing that
 * happened after the bite was the meter falling -- before the player had
 * pressed anything, and while the bar was still climbing out of the floor.
 * You were punished for the half second it took to read the screen, which is
 * exactly the half second this audience needs.
 *
 * Two fixes, and this is the second. The bar now starts UNDER THE FISH (see
 * `createFishingGaugeState`), so the opening frame is already the winning
 * shape and the rule reads off the picture. This grace covers the rest: for
 * its duration a miss costs nothing, so letting go to look is free. Gaining
 * is not graced -- holding correctly pays from frame one.
 */
export const GRACE_MS = 450;

/** Track fractions/second the capture bar may travel at, in either
 *  direction. Without a cap a long fall lands with an unrecoverable
 *  bounce. */
const BAR_MAX_SPEED = 1.15;
/** Upward acceleration while the player holds, and the downward pull when
 *  they let go, both in track fractions/second². Lift beats gravity by
 *  enough that a steady hold climbs, so "press to go up" reads correctly
 *  on the first try. */
const BAR_LIFT = 4.6;
const BAR_GRAVITY = 2.1;

/**
 * How far below the well a released net sinks, as a share of its own length.
 *
 * It used to stop dead at the bottom of the track, which left it parked
 * across the lowest third of the water covering anything that swam past. A
 * player who never touched the screen landed 40% of bluegill that way -- the
 * most common fish in the pond, caught by doing nothing, which is the worst
 * thing a skill gate can do. Sinking the net clear of the water instead means
 * a hand off the screen earns exactly nothing, and the only way up is to hold.
 */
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
  /** Track fractions/second the fish swims toward its next spot at. */
  readonly fishSpeed: number;
  /** How long the fish sits on a spot before picking another, in ms. */
  readonly restMinMs: number;
  readonly restMaxMs: number;
  /** Progress/second gained at full overlap, and lost with none. */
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

export type FishingGaugePhase = "playing" | "landed" | "escaped";

export interface FishingGaugeState {
  readonly species: FishSpecies;
  /** Length of the capture bar as a fraction of the track: the species' own
   *  span plus what Fishing adds. */
  readonly barSpan: number;
  readonly phase: FishingGaugePhase;
  /** Bottom edge of the capture bar, 0..1 - barSpan. */
  readonly barPos: number;
  /** Bar velocity in track fractions/second, signed up-positive. */
  readonly barVel: number;
  /** Bottom edge of the fish marker, 0..1 - FISH_MARKER_SPAN. */
  readonly fishPos: number;
  /** Fish velocity in track fractions/second, up-positive. */
  readonly fishVel: number;
  /** Over 0 while it shivers before a bolt, counting down. */
  readonly tellMs: number;
  /** It is on a bolt: faster than its usual swim until it gets where it is going. */
  readonly bolting: boolean;
  /** Where the fish is currently headed, same units as `fishPos`. */
  readonly fishTarget: number;
  /** Time left before the fish picks a new target regardless of whether it
   *  reached this one. */
  readonly restMs: number;
  /** 0..1. Full lands the fish, empty loses it. */
  readonly progress: number;
  /** Wall-clock the hook has been live, and how much of it was spent with
   *  the bar touching the fish. The scene shows the second as a streak, and
   *  both are worth having when this loop gets tuned again. */
  readonly elapsedMs: number;
  readonly overlapMs: number;
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

/** Highest bottom-edge position a span of this length can sit at. */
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

/** The profile a species plays at. */
export function fishGaugeProfile(species: FishSpecies): FishGaugeProfile {
  return FISH_GAUGE_PROFILES[species];
}

/**
 * A fresh hook. The fish starts mid-track already heading somewhere else, so
 * the first frame has motion in it -- and the bar starts CENTRED ON THE FISH
 * rather than parked at the bottom of the well.
 *
 * That centring is the whole opening. A player who has never seen this
 * screen gets one frame that already shows the answer: the fish sitting
 * inside the net, the meter climbing. Then the fish moves and the net falls,
 * and keeping the two together is obviously the job. Starting them apart
 * taught the opposite -- the meter fell first and the connection between the
 * press and the fill never landed. See `GRACE_MS` for the other half.
 */
export function createFishingGaugeState(
  species: FishSpecies,
  random: () => number = Math.random,
  fishingLevel = 0,
): FishingGaugeState {
  const profile = fishGaugeProfile(species);
  const barSpan = profile.barSpan + fishingBarBonus(fishingLevel);
  const fishPos = maxPos(FISH_MARKER_SPAN) / 2;
  const centred = fishPos + FISH_MARKER_SPAN / 2 - barSpan / 2;
  return {
    species,
    barSpan,
    phase: "playing",
    barPos: clamp(centred, 0, maxPos(barSpan)),
    barVel: 0,
    fishPos,
    fishVel: 0,
    tellMs: 0,
    bolting: false,
    fishTarget: rollFishTarget(profile, random, fishPos, false),
    restMs: rollRestMs(profile, random),
    progress: START_PROGRESS,
    elapsedMs: 0,
    overlapMs: 0,
  };
}

/**
 * How much of the fish marker the capture bar currently covers, 0..1. This
 * is the whole scoring rule: partial cover earns partial progress, and
 * only a complete miss drains.
 */
export function gaugeOverlap(state: FishingGaugeState): number {
  const barTop = state.barPos + state.barSpan;
  const fishTop = state.fishPos + FISH_MARKER_SPAN;
  const covered = Math.min(barTop, fishTop) - Math.max(state.barPos, state.fishPos);
  return clamp(covered / FISH_MARKER_SPAN, 0, 1);
}

/**
 * Advance one frame. `holding` is whether the player has the press down
 * this frame; the caller reads that off a pointer or a key and this module
 * stays out of input entirely.
 *
 * Returns a new state; a finished gauge returns itself untouched, so a
 * scene that keeps calling update through its own exit tween cannot flip a
 * landed fish back to escaped.
 */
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

  // Bar: accelerate, cap, integrate, and kill the velocity at either stop
  // so a bar held against the top does not bank momentum for the release.
  const accel = holding ? BAR_LIFT - BAR_GRAVITY : -BAR_GRAVITY;
  let barVel = clamp(state.barVel + accel * dt, -BAR_MAX_SPEED, BAR_MAX_SPEED);
  const barLimit = maxPos(state.barSpan);
  const barFloor = -state.barSpan * BAR_SINK;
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

  const moved: FishingGaugeState = { ...state, barPos, barVel, fishPos, fishVel, fishTarget, restMs, tellMs, bolting };
  const overlap = gaugeOverlap(moved);
  // Graced: a miss inside the opening window costs nothing, so the first read
  // of the screen is free. A hit still pays, so holding correctly is never
  // worth less than waiting.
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

/**
 * How close the line is to snapping, 0..1, for whatever the scene wants to
 * redden or shake. Mirrors `progress` rather than adding a second tracked
 * value: one number decides the fight, so one number drives the tell.
 */
export function gaugeTension(state: FishingGaugeState): number {
  return clamp(1 - state.progress / START_PROGRESS, 0, 1);
}

/** Share of the fight the net spent on the fish, 0..1. From `PERFECT_FIGHT` up the scene calls it a perfect catch. */
export function gaugeAccuracy(state: FishingGaugeState): number {
  return state.elapsedMs > 0 ? state.overlapMs / state.elapsedMs : 0;
}

export const PERFECT_FIGHT = 0.96;
