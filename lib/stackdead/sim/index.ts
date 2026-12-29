import type { PlayerInput, SimState } from "../types";
import { STEP_SECONDS } from "./core";
import { updateEnemies } from "./enemies";
import { updateStatuses, updatePuddles, updateSpits, updatePickups } from "./hazards";
import { type Work, updateBox } from "./interact";
import { updateDowned, updatePlayer } from "./players";
import { updateLockdown } from "./quest";
import { updateWaves } from "./rounds";
import { playerSolids } from "./solids";
import { updateProjectiles, updateGrenades } from "./weapons-fire";

/**
 * The whole fight, with no Phaser in it. `step` mutates the state it is given and has to stay deterministic
 * for a seed: do not reorder its rolls, or the order it calls things in.
 *
 * Callers import from "lib/stackdead/sim"; the files beside this one are how the rules are divided up.
 */

export { activeBarricades, boardsAt, currentWeapon, enemyDef, fuseGuarded, heldWeapon, isDormant, isDown, isSleepingGuardian, livePlayers, MAX_PLAYERS, nearestPlayer, rectCentre, roomOpen, STEP_SECONDS, wallsWithDoors } from "./core";
export { createState } from "./create";
export { gunSlots } from "./guns";
export { ENEMY_HURT_FLASH } from "./damage";
export { collectedLogs } from "./quest";
export { type Interaction, interactionFor } from "./interact";
export { biteWindup } from "./enemies";

export const NO_INPUT: PlayerInput = {
  move: { x: 0, y: 0 },
  aim: 0,
  fire: false,
  reload: false,
  interact: false,
  selectWeapon: null,
  melee: false,
};

/** `inputs[i]` is what player `i` is doing; one with no entry (a dropped connection) stands still. */
export function step(state: SimState, inputs: readonly PlayerInput[], dt: number = STEP_SECONDS): void {
  state.events.length = 0;
  if (state.status !== "playing") return;
  state.time += dt;
  state.instaLeft = Math.max(0, state.instaLeft - dt);
  state.doubleLeft = Math.max(0, state.doubleLeft - dt);

  const solids = playerSolids(state);
  const work: Work = { repairing: new Set(), reviving: new Set() };
  for (const player of state.players) updatePlayer(state, player, inputs[player.id] ?? NO_INPUT, dt, solids, work);
  for (const barricade of state.barricades) if (!work.repairing.has(barricade.id)) barricade.fix = 0;
  updateDowned(state, work, dt);
  if (state.secret) {
    // The world outside holds still while the player is in the secret room.
    updateBox(state, dt);
    updateProjectiles(state, dt);
    updateGrenades(state, dt);
    return;
  }
  updateWaves(state, dt);
  updateStatuses(state, dt);
  updateEnemies(state, dt);
  updateProjectiles(state, dt);
  updateGrenades(state, dt);
  updateSpits(state, dt);
  updatePuddles(state, dt);
  updatePickups(state, dt);
  updateLockdown(state, dt);
}

export function accuracy(state: SimState): number {
  return state.shotsFired === 0 ? 0 : state.shotsHit / state.shotsFired;
}
