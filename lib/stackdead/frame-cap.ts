/**
 * Phaser's `fps.limit` throws away the time left over after each frame, so a limit of 60 draws 48 on a 144 Hz
 * screen and can drop a 60 Hz one to 30. The limit is set halfway between two refreshes instead, so the game
 * draws on every nth refresh and jitter cannot tip it either way.
 */

const LEAVE_ALONE_HZ = 75;

const MAX_SKIP = 6;

/** 0 for no limit. */
export function frameLimitFor(intervalMs: number): number {
  if (!Number.isFinite(intervalMs) || intervalMs <= 0) return 0;
  const hz = 1000 / intervalMs;
  if (hz <= LEAVE_ALONE_HZ) return 0;
  // Rounds up from 0.65 of the way, so 90 Hz keeps all its frames rather than falling to 45.
  const skip = Math.min(MAX_SKIP, Math.max(1, Math.floor(hz / 60 + 0.35)));
  if (skip === 1) return 0;
  return 1000 / ((skip - 0.5) * intervalMs);
}

export function medianGap(stamps: readonly number[]): number | null {
  if (stamps.length < 3) return null;
  const gaps: number[] = [];
  for (let i = 1; i < stamps.length; i += 1) gaps.push(stamps[i] - stamps[i - 1]);
  gaps.sort((a, b) => a - b);
  return gaps[Math.floor(gaps.length / 2)];
}

/** Null when it could not be told: a hidden tab draws no frames. */
export function measureRefreshInterval(timeoutMs = 700): Promise<number | null> {
  return new Promise((resolve) => {
    const stamps: number[] = [];
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      resolve(medianGap(stamps));
    };
    const timer = window.setTimeout(finish, timeoutMs);
    const tick = (now: number) => {
      if (done) return;
      stamps.push(now);
      if (stamps.length >= 14) {
        window.clearTimeout(timer);
        finish();
        return;
      }
      window.requestAnimationFrame(tick);
    };
    window.requestAnimationFrame(tick);
  });
}
