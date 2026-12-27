/** The stalk: walking up to an animal on the open map without being noticed. */

import type { HuntingWeapon, QuarrySpecies } from "./hunting";
import { clampFrameMs, type WorldPoint } from "./world";

export const ROAM_HALF_EXTENT = 140;

const PLAYER_STILL_SPEED = 6;

const NOTICE_RADIUS = 110;

export const NOTICE_SKILL_RELIEF = 0.04;

export const WARINESS_SKILL_RELIEF = 0.03;

export const CLOSE_ZONE = 45;
export const CLOSE_ZONE_WARINESS = 1.4;

export const WATCHING_AT = 30;
export const ALERT_AT = 70;

function levelOf(level: number): number {
  return Math.max(0, Math.min(10, Number.isFinite(level) ? Math.trunc(level) : 0));
}

export function noticeRadius(level: number): number {
  return NOTICE_RADIUS * (1 - NOTICE_SKILL_RELIEF * levelOf(level));
}

export const STALK_PATIENCE_SEC = 18;

export const ALERT_MAX = 100;

export interface HuntWeaponProfile {
  readonly focusRadius: number;
  readonly approachDiscount: number;
}

export const HUNT_WEAPON_PROFILES: Readonly<Record<HuntingWeapon, HuntWeaponProfile>> = {
  bow: {
    focusRadius: 26,
    approachDiscount: 0,
  },
  longbow: {
    focusRadius: 46,
    approachDiscount: 0.35,
  },
};

export interface QuarryProfile {
  readonly speed: number;
  readonly restMinMs: number;
  readonly restMaxMs: number;
  readonly warinessPerSec: number;
  readonly jumpiness: number;
}

export const QUARRY_PROFILES: Readonly<Record<QuarrySpecies, QuarryProfile>> = {
  rabbit: {
    speed: 34,
    restMinMs: 900,
    restMaxMs: 1600,
    warinessPerSec: 1 / STALK_PATIENCE_SEC,
    jumpiness: 0.8,
  },
  deer: {
    speed: 48,
    restMinMs: 650,
    restMaxMs: 1150,
    warinessPerSec: 1.45 / STALK_PATIENCE_SEC,
    jumpiness: 1.15,
  },
  boar: {
    speed: 64,
    restMinMs: 420,
    restMaxMs: 820,
    warinessPerSec: 1.8 / STALK_PATIENCE_SEC,
    jumpiness: 1.5,
  },
};

export type HuntProximityPhase = "stalking" | "inRange" | "aiming" | "bagged" | "fled";

export interface HuntProximityState {
  readonly species: QuarrySpecies;
  readonly weapon: HuntingWeapon;
  readonly phase: HuntProximityPhase;
  readonly player: WorldPoint;
  readonly quarry: WorldPoint;
  readonly quarryTarget: WorldPoint;
  readonly quarryMode: "moving" | "resting";
  readonly restMs: number;
  readonly alertMeter: number;
  readonly elapsedMs: number;
  readonly level: number;
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function distance(a: WorldPoint, b: WorldPoint): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function rollWithin(origin: WorldPoint, halfExtent: number, random: () => number): WorldPoint {
  return {
    x: origin.x + (random() * 2 - 1) * halfExtent,
    y: origin.y + (random() * 2 - 1) * halfExtent,
  };
}

function rollRestMs(profile: QuarryProfile, random: () => number): number {
  return profile.restMinMs + random() * (profile.restMaxMs - profile.restMinMs);
}

export function huntWeaponProfile(weapon: HuntingWeapon): HuntWeaponProfile {
  return HUNT_WEAPON_PROFILES[weapon];
}

export function quarryProfile(species: QuarrySpecies): QuarryProfile {
  return QUARRY_PROFILES[species];
}

export function createHuntProximityState(
  species: QuarrySpecies,
  weapon: HuntingWeapon,
  player: WorldPoint,
  random: () => number = Math.random,
  level = 0,
  walk?: QuarryWalk,
): HuntProximityState {
  const quarry = walk?.(player, random, player) ?? rollWithin(player, ROAM_HALF_EXTENT, random);
  return {
    level: levelOf(level),
    species,
    weapon,
    phase: "stalking",
    player,
    quarry,
    quarryTarget: walk?.(quarry, random, player) ?? rollWithin(player, ROAM_HALF_EXTENT, random),
    quarryMode: "moving",
    restMs: 0,
    alertMeter: 0,
    elapsedMs: 0,
  };
}

export type QuarryWalk = (from: WorldPoint, random: () => number, player: WorldPoint) => WorldPoint;

export function markDistance(state: HuntProximityState): number {
  return distance(state.player, state.quarry);
}

export function inFocusRange(state: HuntProximityState): boolean {
  return markDistance(state) <= huntWeaponProfile(state.weapon).focusRadius;
}

export function stepHuntProximity(
  state: HuntProximityState,
  dtMs: number,
  player: WorldPoint,
  random: () => number = Math.random,
  walk?: QuarryWalk,
): HuntProximityState {
  if (state.phase === "bagged" || state.phase === "fled" || state.phase === "aiming") return state;

  const frameMs = clampFrameMs(dtMs);
  const dt = frameMs / 1000;
  if (dt === 0) return state;

  const weapon = huntWeaponProfile(state.weapon);
  const profile = quarryProfile(state.species);

  const playerSpeed = distance(player, state.player) / dt;

  let restMs = state.restMs;
  let quarryTarget = state.quarryTarget;
  let quarry = state.quarry;
  let quarryMode = state.quarryMode;

  if (quarryMode === "resting") {
    restMs -= frameMs;
    if (restMs <= 0) {
      quarryTarget = walk?.(quarry, random, player) ?? rollWithin(player, ROAM_HALF_EXTENT, random);
      quarryMode = "moving";
    }
  } else {
    const step = profile.speed * dt;
    const dx = quarryTarget.x - quarry.x;
    const dy = quarryTarget.y - quarry.y;
    const toTarget = Math.hypot(dx, dy);
    if (toTarget <= step || toTarget < 1e-6) {
      quarry = quarryTarget;
      quarryMode = "resting";
      restMs = rollRestMs(profile, random);
    } else {
      quarry = { x: quarry.x + (dx / toTarget) * step, y: quarry.y + (dy / toTarget) * step };
    }
  }

  const moved: HuntProximityState = {
    ...state,
    player,
    quarry,
    quarryTarget,
    quarryMode,
    restMs,
  };

  const gap = distance(player, quarry);
  const closeScale = gap <= CLOSE_ZONE ? CLOSE_ZONE_WARINESS : 1;
  let alertDelta =
    profile.warinessPerSec * (1 - WARINESS_SKILL_RELIEF * state.level) * closeScale * ALERT_MAX * dt;
  const watching = quarryMode === "resting";
  const near = gap <= noticeRadius(state.level);
  if (watching && near && playerSpeed > PLAYER_STILL_SPEED) {
    const closing = (playerSpeed - PLAYER_STILL_SPEED) * (1 - weapon.approachDiscount) * profile.jumpiness;
    alertDelta += closing * dt * 0.15;
  }
  const alertMeter = clamp(moved.alertMeter + alertDelta, 0, ALERT_MAX);

  const phase: HuntProximityPhase =
    alertMeter >= ALERT_MAX ? "fled" : inFocusRange(moved) ? "inRange" : "stalking";

  return {
    ...moved,
    alertMeter,
    phase,
    elapsedMs: state.elapsedMs + frameMs,
  };
}

/** Pressed at any other moment it is a no-op, not a miss, so tapping while closing in cannot lose the stalk. */
export function beginAim(state: HuntProximityState): HuntProximityState {
  if (state.phase !== "inRange") return state;
  if (state.alertMeter >= ALERT_MAX) return state;
  return { ...state, phase: "aiming", quarryMode: "resting" };
}

export function finishAim(state: HuntProximityState, clean: boolean): HuntProximityState {
  if (state.phase !== "aiming") return state;
  return clean ? { ...state, phase: "bagged" } : { ...state, phase: "fled", alertMeter: ALERT_MAX };
}

export function abandonStalk(state: HuntProximityState): HuntProximityState {
  if (state.phase === "bagged" || state.phase === "fled") return state;
  return { ...state, phase: "fled", alertMeter: ALERT_MAX };
}

export function stalkAlarm(state: HuntProximityState): number {
  return state.alertMeter / ALERT_MAX;
}

export type AwarenessState = "calm" | "watching" | "alert";

export function awarenessState(state: HuntProximityState): AwarenessState {
  if (state.alertMeter >= ALERT_AT) return "alert";
  const looking = state.quarryMode === "resting" && markDistance(state) <= noticeRadius(state.level);
  if (looking || state.alertMeter >= WATCHING_AT) return "watching";
  return "calm";
}
