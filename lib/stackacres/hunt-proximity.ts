/**
 * The stalk: walking up to an animal on the open map without being noticed.
 *
 * The whole skill check is proximity plus patience. Get close enough while
 * `alertMeter` is still under `ALERT_MAX`, then tap the animal to open the
 * shot (./hunt-aim.ts). The ring is where the harvest is won or lost; the
 * stalk only decides whether the player gets to try.
 *
 * Which animal it is, and whether it is grown, is the server's roll
 * (`startStackAcresHunt`) and nothing here reads or writes that. The
 * idle/roam shape (walk to a spot, stand on it, pick another) is the same one
 * ./wildlife.ts's `stepPeacefulCreature` gives every other wandering animal.
 *
 * RED LIGHT, GREEN LIGHT. An animal only reads what is happening near it
 * while it is standing still and looking around (`quarryMode === "resting"`);
 * while it walks it is busy, and closing distance is free. Two speed-based
 * alternatives failed playtests and this pair of rules was kept.
 *
 * AWARENESS IS SHOWN. Stealth games fill a meter gradually and tell the
 * player where it stands. `awarenessState` turns the meter into three
 * readable states (calm, watching, alert) for the scene to draw. The meter
 * fills faster inside `CLOSE_ZONE`, and Hunting skill shrinks both the radius
 * an animal notices from and how fast the meter fills.
 *
 * Every function takes its RNG as a parameter, same reason ./hunting.ts's
 * `rollSighting` does: a test hands it a fixed sequence.
 */

import type { HuntingWeapon, QuarrySpecies } from "./hunting";
import { clampFrameMs, type WorldPoint } from "./world";

/**
 * Half-width of the square the quarry wanders inside, centred on where the
 * stalk started. Keeps a fled-from Deer from wandering the whole map before
 * the player ever finds it, and keeps every stalk playable on whatever patch
 * of ground the player walked up to.
 */
export const ROAM_HALF_EXTENT = 140;

/**
 * How fast the player has to be moving, in world units per second, before an
 * ALERT (resting) animal counts it as movement rather than standing still.
 * Below this a plant sway or a camera settle jitter would otherwise read as
 * a step.
 */
const PLAYER_STILL_SPEED = 6;

/**
 * How far a moving player is noticed by an alert animal, in world units --
 * deliberately wider than any `focusRadius`: what gives a stalker away is
 * closing in while it is watching, not already standing next to it.
 */
const NOTICE_RADIUS = 110;

/** Each Hunting level takes this share off the radius an animal notices from. */
export const NOTICE_SKILL_RELIEF = 0.04;

/** Each Hunting level takes this share off how fast the alert meter fills. */
export const WARINESS_SKILL_RELIEF = 0.03;

/** Inside this distance the alert meter fills faster: it is a close-up animal's own sense of you. */
export const CLOSE_ZONE = 45;
export const CLOSE_ZONE_WARINESS = 1.4;

/** Alert at which an animal is watching, and at which it is about to bolt. */
export const WATCHING_AT = 30;
export const ALERT_AT = 70;

function levelOf(level: number): number {
  return Math.max(0, Math.min(10, Number.isFinite(level) ? Math.trunc(level) : 0));
}

/** The radius a resting animal notices a moving farmer from, at a Hunting level. */
export function noticeRadius(level: number): number {
  return NOTICE_RADIUS * (1 - NOTICE_SKILL_RELIEF * levelOf(level));
}

/** How long a stalk may run before wariness alone ends it, in seconds, at a
 *  species' baseline. Not enforced as a timer -- it falls out of
 *  `warinessPerSec` filling `alertMeter` -- but it is the number that field
 *  is tuned against, and it keeps a stalk inside one held breath. */
export const STALK_PATIENCE_SEC = 18;

/** Alert runs 0..100 rather than 0..1: the number a floating gauge draws
 *  directly, with no scaling at the call site. */
export const ALERT_MAX = 100;

export interface HuntWeaponProfile {
  /** The focus range window: how close the player must be to the quarry's
   *  centre to take a shot, in world units. The Longbow
   *  reaches farther -- it is an earned reward, and one that only the bow's own
   *  arm's-length approach could use would not read as one (see
   *  ./hunting.ts's `LONGBOW_HUNTING_LEVEL`). */
  readonly focusRadius: number;
  /** 0..1, how much of a rushed final approach's alert cost the weapon
   *  forgives. The Longbow means a longer, steadier hold from farther back;
   *  the bow means getting properly close and staying careful the whole
   *  way in. */
  readonly approachDiscount: number;
}

/** Bow first, Longbow at Hunting level 4 (see ./hunting.ts's
 *  `LONGBOW_HUNTING_LEVEL`). The Longbow is better at both numbers,
 *  deliberately -- it is earned, and the audience should not have to work out
 *  a trade-off to know an upgrade happened. The stalk stays hard because the
 *  QUARRY scales, not because the tool fights the player. */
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
  /** World units/second the animal moves toward its next spot at. */
  readonly speed: number;
  /** How long it STANDS STILL on arrival before picking somewhere new, in
   *  ms -- the only window a catch can actually be forced without chasing,
   *  since a moving animal keeps outrunning `focusRadius`. */
  readonly restMinMs: number;
  readonly restMaxMs: number;
  /** Alert/second the animal accrues just by being stalked -- the clock on
   *  the whole encounter. */
  readonly warinessPerSec: number;
  /** How hard a close, moving approach lands on this animal's alert, as a
   *  multiplier. */
  readonly jumpiness: number;
}

/** Per-species difficulty, read against ./hunting.ts's own `QUARRY_WEIGHTS`:
 *  a Rabbit is 55% of stalks and the forgiving one, a Boar is 13% and the
 *  one worth the walk. At baseline a Rabbit gives roughly the full
 *  `STALK_PATIENCE_SEC` before wariness alone ends it, a Boar closer to
 *  half. */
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

/**
 * `stalking` -- tracking, out of the focus range window.
 * `inRange`  -- close enough that a tap on the animal opens the shot.
 * `aiming`   -- the ring is up (./hunt-aim.ts). The stalk is frozen: the
 *               animal stands still while the player breathes and aims.
 * `bagged`   -- a clean release. The one winning end.
 * `fled`     -- the animal was startled off, by wariness or by a release in
 *               the red. No harvest, no wound.
 */
export type HuntProximityPhase = "stalking" | "inRange" | "aiming" | "bagged" | "fled";

export interface HuntProximityState {
  readonly species: QuarrySpecies;
  readonly weapon: HuntingWeapon;
  readonly phase: HuntProximityPhase;
  readonly player: WorldPoint;
  readonly quarry: WorldPoint;
  readonly quarryTarget: WorldPoint;
  /** Whether it is walking to its spot or standing on it -- "alert" in the
   *  sense that only a resting animal is watching (see this file's header
   *  on the red-light-green-light rule). */
  readonly quarryMode: "moving" | "resting";
  /** While `resting`, how long it stays put. Counts down only then. */
  readonly restMs: number;
  /** 0..`ALERT_MAX`. Filling it ends the stalk in `fled`. */
  readonly alertMeter: number;
  readonly elapsedMs: number;
  /** Hunting level, 0 to 10: shrinks the notice radius and slows the alert meter. */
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

/**
 * A fresh stalk, centred on where the player is standing when it starts.
 * The quarry spawns already partway into a roam, so the first frame has
 * something to follow rather than a still picture.
 */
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

/** Distance from the player to the quarry's centre, in world units. */
export function markDistance(state: HuntProximityState): number {
  return distance(state.player, state.quarry);
}

/** Whether the player is close enough to attempt a catch right now. */
export function inFocusRange(state: HuntProximityState): boolean {
  return markDistance(state) <= huntWeaponProfile(state.weapon).focusRadius;
}

/**
 * Advance one frame.
 *
 * `player` is where the caller's own movement has put the farmer this frame,
 * in world units -- the same space the map already tracks him in. Player
 * speed is derived here rather than passed in, so a caller cannot
 * accidentally under-report closing in fast.
 *
 * Returns a new state; a finished stalk (`bagged`/`fled`) returns itself
 * untouched, so a caller that keeps stepping through its own exit animation
 * cannot flip a bagged animal back to fled.
 */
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

  // Quarry: walk to the spot it picked, stand on it for a while, then pick
  // another -- the same idle/roam shape ./wildlife.ts's own
  // `stepPeacefulCreature` gives every other wandering animal, kept
  // identical here other than the space it moves in.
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

  // Alert: the stalk's own clock, plus whatever a watching animal caught.
  // Only a RESTING animal is watching (red light, green light -- see this
  // file's header), and only within `noticeRadius`, so closing distance
  // while it walks is free and only a moving approach while it is standing
  // still and looking around costs anything.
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

/**
 * Opens the shot: the player's tap on the animal. Works only while `inRange`
 * and under `ALERT_MAX`. Pressed at any other moment it is a deliberate
 * no-op returning the same state, NOT a miss that costs the stalk, so a
 * young player tapping while still closing in cannot lose a stalk they had
 * not yet earned.
 */
export function beginAim(state: HuntProximityState): HuntProximityState {
  if (state.phase !== "inRange") return state;
  if (state.alertMeter >= ALERT_MAX) return state;
  return { ...state, phase: "aiming", quarryMode: "resting" };
}

/** The ring's outcome: a clean release bags it, anything else spooks it off. */
export function finishAim(state: HuntProximityState, clean: boolean): HuntProximityState {
  if (state.phase !== "aiming") return state;
  return clean ? { ...state, phase: "bagged" } : { ...state, phase: "fled", alertMeter: ALERT_MAX };
}

/**
 * Gives the stalk up as a loss. The caller reaches for this when the player
 * closes the encounter some other way (a back press, walking far enough
 * off, a route change) so a stalk always ends in `bagged` or `fled`, never
 * left running with nobody watching.
 */
export function abandonStalk(state: HuntProximityState): HuntProximityState {
  if (state.phase === "bagged" || state.phase === "fled") return state;
  return { ...state, phase: "fled", alertMeter: ALERT_MAX };
}

/** How close the animal is to being startled off, 0..1, for whatever the
 *  caller wants to redden or shake -- `alertMeter` itself, scaled down to a
 *  fraction. */
export function stalkAlarm(state: HuntProximityState): number {
  return state.alertMeter / ALERT_MAX;
}

export type AwarenessState = "calm" | "watching" | "alert";

/**
 * What the animal's awareness looks like to the player. Calm: it has not
 * noticed anything. Watching: it is standing still and looking around near
 * you, or the meter has started to fill. Alert: it is about to bolt.
 */
export function awarenessState(state: HuntProximityState): AwarenessState {
  if (state.alertMeter >= ALERT_AT) return "alert";
  const looking = state.quarryMode === "resting" && markDistance(state) <= noticeRadius(state.level);
  if (looking || state.alertMeter >= WATCHING_AT) return "watching";
  return "calm";
}
