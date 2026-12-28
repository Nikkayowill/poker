import { capLength, resolveCircleAgainstWalls } from "../geometry";
import { currentWeapon, isDown } from "../sim";
import type { PlayerState, Vec, Wall } from "../types";

/**
 * What a guest works out for itself instead of waiting a round trip for the host: where its own player is,
 * and that its gun just fired.
 */

/** The drawn position is eased back to the host's at this rate a second, and snapped when this far (pixels) apart. */
const PREDICTION_PULL = 3;
const PREDICTION_SNAP = 140;
/** A guessed shot the host never confirmed (a dry gun, a blocked trigger) is forgotten after this long. */
export const GUESS_LIFE_MS = 700;

/** Where to draw the guest's player this frame, from where it was drawn last and where the host says it is. */
export function predictPosition(last: Vec | null, said: Vec, move: Vec, speed: number, radius: number, walls: readonly Wall[], frame: number): Vec {
  // After a portal, a respawn or a long stall the host's word wins outright.
  const from = !last || Math.hypot(said.x - last.x, said.y - last.y) > PREDICTION_SNAP ? said : last;
  const { x, y } = capLength(move);
  const next = { x: from.x + x * speed * frame, y: from.y + y * speed * frame };
  resolveCircleAgainstWalls(next, radius, walls);
  const pull = Math.min(1, PREDICTION_PULL * frame);
  next.x += (said.x - next.x) * pull;
  next.y += (said.y - next.y) * pull;
  return next;
}

/** A guest shows its own shots at once, then skips the host's report of each one. */
export class ShotGuesser {
  /** When each unconfirmed shot was guessed (ms). */
  private guessed: number[] = [];
  private nextAt = 0;

  /** True if the gun fires now as far as the guest can tell, and the shot should be shown. */
  guess(player: PlayerState, firing: boolean, now: number): boolean {
    if (!firing || isDown(player) || player.reloadLeft > 0 || player.ammo[player.weaponIndex] <= 0 || now < this.nextAt) return false;
    this.nextAt = now + 1000 / currentWeapon(player).fireRate;
    this.guessed.push(now);
    return true;
  }

  /** True if the host is only confirming a shot already shown. */
  confirm(): boolean {
    return this.guessed.shift() !== undefined;
  }

  expire(now: number): void {
    this.guessed = this.guessed.filter((at) => now - at < GUESS_LIFE_MS);
  }
}
