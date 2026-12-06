/**
 * How the gun moves in the survivor's hands: it kicks back when it fires, the shotgun is pumped, it dips toward
 * the belt while reloading and comes up from the belt after a swap. Pure, so the timings can be tested; the scene
 * only applies the pose to the gun and the hands on it.
 */

import { WEAPONS } from "./content";
import { reloadTimeline } from "./reload";

export interface HoldInput {
  weaponId: string;
  /** Seconds since the last shot. */
  sinceShot: number;
  /** Seconds of reload left, 0 when not reloading. */
  reloadLeft: number;
  reloadDuration: number;
  /** Seconds since the player switched guns. */
  sinceSwap: number;
}

export interface HoldPose {
  /** World units the gun is pulled back along the aim. */
  back: number;
  /** World units the gun is lowered on screen. */
  drop: number;
  /** Radians the muzzle is lifted (negative is lowered). */
  raise: number;
}

/** How hard each gun kicks and how fast it settles. */
export const RECOIL: Record<string, { back: number; raise: number; decay: number }> = {
  pistol: { back: 5, raise: 0.16, decay: 0.09 },
  smg: { back: 3, raise: 0.07, decay: 0.06 },
  shotgun: { back: 9, raise: 0.34, decay: 0.2 },
};

/** Seconds from the shot to the top of the kick. */
export const RECOIL_ATTACK = 0.025;

/** The shotgun is pumped between these two moments after a shot, and the pump moves the gun this far. */
export const PUMP = { from: 0.42, to: 0.8, travel: 5 };

/** Seconds the gun takes to come up after a swap. */
export const SWAP_RAISE = 0.28;

/** A bump that rises and falls once, over `width` seconds from `start`. */
const pulse = (now: number, start: number, width: number) => {
  const along = (now - start) / width;
  return along >= 0 && along < 1 ? Math.sin(along * Math.PI) : 0;
};

const smooth = (x: number) => {
  const t = Math.min(1, Math.max(0, x));
  return t * t * (3 - 2 * t);
};

export function holdPose(input: HoldInput): HoldPose {
  const pose: HoldPose = { back: 0, drop: 0, raise: 0 };

  const recoil = RECOIL[input.weaponId] ?? RECOIL.pistol;
  if (input.sinceShot < RECOIL_ATTACK + recoil.decay * 6) {
    // The bullet leaves from the gun where it is held, then the gun kicks: it takes a moment to get to the top of the kick.
    const kick = Math.min(1, input.sinceShot / RECOIL_ATTACK) * Math.exp(-Math.max(0, input.sinceShot - RECOIL_ATTACK) / recoil.decay);
    pose.back += recoil.back * kick;
    pose.raise += recoil.raise * kick;
  }

  if (input.weaponId === "shotgun" && input.sinceShot > PUMP.from && input.sinceShot < PUMP.to) {
    pose.back += Math.sin(((input.sinceShot - PUMP.from) / (PUMP.to - PUMP.from)) * Math.PI) * PUMP.travel;
  }

  if (input.reloadLeft > 0 && input.reloadDuration > 0) {
    const progress = 1 - input.reloadLeft / input.reloadDuration;
    // Down fast, held while the magazine changes, back up at the end.
    const dip = smooth(progress / 0.15) * smooth((1 - progress) / 0.15);
    pose.raise -= dip * 0.75;
    pose.drop += dip * (5 + Math.sin(progress * Math.PI * 4) * 1.2);
    pose.back += dip * 4;

    // Two knocks inside the dip, on the beats the sound has: the magazine drops out, then the new one is slapped in.
    // A gun that cools down has no magazine to knock out and slap in.
    if (!WEAPONS[input.weaponId]?.trait?.cooldown) {
      const line = reloadTimeline(input.weaponId, input.reloadDuration);
      const elapsed = input.reloadDuration - input.reloadLeft;
      const jerk = pulse(elapsed, line.out - 0.02, 0.12);
      const slap = pulse(elapsed, line.seat - 0.03, 0.12);
      pose.drop += jerk * 2.2 - slap * 2.6;
      pose.back += slap * 2;
    }
  }

  if (input.sinceSwap < SWAP_RAISE) {
    const lowered = 1 - smooth(input.sinceSwap / SWAP_RAISE);
    pose.raise -= lowered * 0.9;
    pose.drop += lowered * 6;
  }

  return pose;
}
