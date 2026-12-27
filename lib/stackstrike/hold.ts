import { WEAPONS } from "./content";
import { reloadTimeline } from "./reload";

export interface HoldInput {
  weaponId: string;
  sinceShot: number;
  reloadLeft: number;
  reloadDuration: number;
  sinceSwap: number;
}

export interface HoldPose {
  back: number;
  drop: number;
  raise: number;
}

export const RECOIL: Record<string, { back: number; raise: number; decay: number }> = {
  pistol: { back: 5, raise: 0.16, decay: 0.09 },
  smg: { back: 3, raise: 0.07, decay: 0.06 },
  shotgun: { back: 9, raise: 0.34, decay: 0.2 },
};

export const RECOIL_ATTACK = 0.025;

export const PUMP = { from: 0.42, to: 0.8, travel: 5 };

export const SWAP_RAISE = 0.28;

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
    const kick = Math.min(1, input.sinceShot / RECOIL_ATTACK) * Math.exp(-Math.max(0, input.sinceShot - RECOIL_ATTACK) / recoil.decay);
    pose.back += recoil.back * kick;
    pose.raise += recoil.raise * kick;
  }

  if (input.weaponId === "shotgun" && input.sinceShot > PUMP.from && input.sinceShot < PUMP.to) {
    pose.back += Math.sin(((input.sinceShot - PUMP.from) / (PUMP.to - PUMP.from)) * Math.PI) * PUMP.travel;
  }

  if (input.reloadLeft > 0 && input.reloadDuration > 0) {
    const progress = 1 - input.reloadLeft / input.reloadDuration;
    const dip = smooth(progress / 0.15) * smooth((1 - progress) / 0.15);
    pose.raise -= dip * 0.75;
    pose.drop += dip * (5 + Math.sin(progress * Math.PI * 4) * 1.2);
    pose.back += dip * 4;

    // On the beats the reload sound has: magazine out, magazine in.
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
