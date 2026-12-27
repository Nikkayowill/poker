/** The fishing gauge: the skill half of a cast. */

import { pickCaughtFish, type CastTier, type FishSpecies } from "./fishing";
import { fishingBarBonus } from "./skills";
import { clampFrameMs } from "./world";

export const FISH_MARKER_SPAN = 0.12;

/** Off zero so a player who fumbles the first half second can still recover. */
export const START_PROGRESS = 0.34;

export const GRACE_MS = 450;

const BAR_MAX_SPEED = 1.15;
const BAR_LIFT = 4.6;
const BAR_GRAVITY = 2.1;

const BAR_SINK = 1;

export interface FishGaugeProfile {
  readonly barSpan: number;
  readonly fishSpeed: number;
  readonly restMinMs: number;
  readonly restMaxMs: number;
  readonly gainPerSec: number;
  readonly drainPerSec: number;
}

export const FISH_GAUGE_PROFILES: Readonly<Record<FishSpecies, FishGaugeProfile>> = {
  bluegill: {
    barSpan: 0.34,
    fishSpeed: 0.28,
    restMinMs: 520,
    restMaxMs: 1200,
    gainPerSec: 0.62,
    drainPerSec: 0.22,
  },
  trout: {
    barSpan: 0.26,
    fishSpeed: 0.46,
    restMinMs: 320,
    restMaxMs: 900,
    gainPerSec: 0.55,
    drainPerSec: 0.3,
  },
  catfish: {
    barSpan: 0.24,
    fishSpeed: 0.5,
    restMinMs: 260,
    restMaxMs: 720,
    gainPerSec: 0.58,
    drainPerSec: 0.32,
  },
};

export type FishingGaugePhase = "playing" | "landed" | "escaped";

export interface FishingGaugeState {
  readonly species: FishSpecies;
  readonly barSpan: number;
  readonly phase: FishingGaugePhase;
  readonly barPos: number;
  readonly barVel: number;
  readonly fishPos: number;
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

function rollFishTarget(random: () => number): number {
  return random() * maxPos(FISH_MARKER_SPAN);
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
    fishTarget: rollFishTarget(random),
    restMs: rollRestMs(profile, random),
    progress: START_PROGRESS,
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

  let restMs = state.restMs - frameMs;
  let fishTarget = state.fishTarget;
  let fishPos = state.fishPos;
  const step = profile.fishSpeed * dt;
  const toTarget = fishTarget - fishPos;
  if (Math.abs(toTarget) <= step) {
    fishPos = fishTarget;
    restMs = Math.min(restMs, 0);
  } else {
    fishPos += Math.sign(toTarget) * step;
  }
  if (restMs <= 0) {
    fishTarget = rollFishTarget(random);
    restMs = rollRestMs(profile, random);
  }
  fishPos = clamp(fishPos, 0, maxPos(FISH_MARKER_SPAN));

  const moved: FishingGaugeState = { ...state, barPos, barVel, fishPos, fishTarget, restMs };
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
  return clamp(1 - state.progress / START_PROGRESS, 0, 1);
}

/**
 * This roll only sets the fight's difficulty; the server rolls which fish is landed, so the gauge must not name a
 * species.
 */
export function rollGaugeDifficulty(cast: CastTier, random: () => number = Math.random): FishSpecies {
  return pickCaughtFish(random, false, cast);
}
