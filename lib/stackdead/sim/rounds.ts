import { FINALE, HORDE, POINTS } from "../content";
import type { SimState } from "../types";
import { crowdLimit, spawnInterval, waveQueue } from "../waves";
import { random, awardTeam, crowdSize, isDormant, isFinale } from "./core";
import { restockBarrels } from "./hazards";
import { respawnPlayer } from "./players";
import { spawnZombie } from "./spawn";

/** Rounds: when the next one starts and what it sends. */

function guardianAwake(state: SimState): boolean {
  return state.enemies.some((enemy) => enemy.guard !== undefined && enemy.health > 0 && enemy.act !== undefined && enemy.act.mode !== "dormant");
}

function bossAwake(state: SimState): boolean {
  return state.egg.stage === "boss" && state.enemies.some((enemy) => enemy.guard === undefined && enemy.act !== undefined && enemy.act.mode !== "dormant");
}

export function updateWaves(state: SimState, dt: number): void {
  // A waking boss holds the rounds. While the Foreman sleeps in his yard they go on.
  if (guardianAwake(state) || (state.egg.stage === "boss" && (!state.egg.bossRisen || bossAwake(state)))) return;
  const wave = state.wave;
  if (wave.breakLeft > 0) {
    wave.breakLeft -= dt;
    if (wave.breakLeft <= 0) startWave(state);
    return;
  }
  if (wave.queue.length > 0) {
    wave.spawnIn -= dt;
    if (wave.spawnIn <= 0 && crowdSize(state) < crowdLimit(state.players.length)) {
      spawnZombie(state, wave.queue.shift());
      wave.spawnIn = spawnInterval(wave.number, state.players.length);
    }
    return;
  }
  if (state.enemies.every(isDormant)) {
    const stats = state.stats;
    let flawless: number | undefined;
    if (state.damageTaken === stats.damageAtRoundStart) {
      stats.flawlessStreak += 1;
      stats.bestFlawless = Math.max(stats.bestFlawless, stats.flawlessStreak);
      flawless = awardTeam(state, POINTS.flawless + POINTS.flawlessStep * Math.min(POINTS.flawlessCap, stats.flawlessStreak - 1));
    } else {
      stats.flawlessStreak = 0;
    }
    state.events.push({ type: "waveclear", number: wave.number, flawless });
    wave.breakLeft = HORDE.breakSeconds;
  }
}

function startWave(state: SimState): void {
  const wave = state.wave;
  wave.number += 1;
  for (const player of state.players) if (player.out) respawnPlayer(state, player);
  wave.queue = isFinale(state) ? [FINALE.boss] : waveQueue(wave.number, () => random(state), state.players.length);
  wave.spawnIn = 0.4;
  state.dropsThisWave = 0;
  state.stats.damageAtRoundStart = state.damageTaken;
  restockBarrels(state);
  state.events.push({ type: "wave", number: wave.number, finale: isFinale(state) || undefined });
}
