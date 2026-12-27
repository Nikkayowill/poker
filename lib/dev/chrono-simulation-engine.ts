/** Dev-only: speeds up or loops Phaser's update systems. Never touches Date or a stored timestamp. */

export interface ChronoSimulatableClock {
  timeScale: number;
}

export interface ChronoSimulatableScene {
  time: ChronoSimulatableClock;
  tweens: ChronoSimulatableClock;
}

export interface ChronoSimulatableGame {
  loop: ChronoSimulatableClock;
  scene: { scenes: readonly ChronoSimulatableScene[] };
}

export const CHRONO_MIN_TIME_SCALE = 0.1;
export const CHRONO_MAX_TIME_SCALE = 200;

export function clampChronoTimeScale(scale: number): number {
  if (!Number.isFinite(scale)) return 1;
  return Math.min(CHRONO_MAX_TIME_SCALE, Math.max(CHRONO_MIN_TIME_SCALE, scale));
}

export function setChronoTimeScale(game: ChronoSimulatableGame, scale: number): number {
  const applied = clampChronoTimeScale(scale);
  game.loop.timeScale = applied;
  for (const scene of game.scene.scenes) {
    scene.time.timeScale = applied;
    scene.tweens.timeScale = applied;
  }
  return applied;
}

export function resetChronoTimeScale(game: ChronoSimulatableGame): void {
  setChronoTimeScale(game, 1);
}

function isChronoSimulatableClock(value: unknown): value is ChronoSimulatableClock {
  return (
    typeof value === "object" &&
    value !== null &&
    typeof (value as { timeScale?: unknown }).timeScale === "number"
  );
}

function isChronoSimulatableScene(value: unknown): value is ChronoSimulatableScene {
  if (typeof value !== "object" || value === null) return false;
  const candidate = value as { time?: unknown; tweens?: unknown };
  return isChronoSimulatableClock(candidate.time) && isChronoSimulatableClock(candidate.tweens);
}

export function isChronoSimulatableGame(value: unknown): value is ChronoSimulatableGame {
  if (typeof value !== "object" || value === null) return false;
  const candidate = value as { loop?: unknown; scene?: unknown };
  if (!isChronoSimulatableClock(candidate.loop)) return false;
  const sceneHolder = candidate.scene as { scenes?: unknown } | undefined;
  if (typeof sceneHolder !== "object" || sceneHolder === null || !Array.isArray(sceneHolder.scenes)) {
    return false;
  }
  return sceneHolder.scenes.every(isChronoSimulatableScene);
}

export function getChronoSimulatableGame(): ChronoSimulatableGame | null {
  if (typeof window === "undefined") return null;
  const handle = (window as unknown as { __stackacres?: { game?: unknown } }).__stackacres;
  if (!handle || !isChronoSimulatableGame(handle.game)) return null;
  return handle.game;
}
