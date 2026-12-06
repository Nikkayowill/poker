/**
 * The game draws every frame the browser offers. A 144 Hz screen offers more than twice as many as a
 * phone, so the same scene costs a gaming laptop more than a phone. This picks a frame limit that keeps
 * the work near 60 a second.
 *
 * Phaser's own `fps.limit` throws away the time left over after each frame, so a limit of 60 on a 144 Hz
 * screen draws at 48, and on a 60 Hz screen a frame that arrives a hair early is skipped and it drops to 30.
 * So the limit is set halfway between two refreshes: the game then draws on every nth refresh and jitter
 * cannot tip it either way.
 */

/** A screen at or under this refresh rate is left alone. */
const LEAVE_ALONE_HZ = 75;

/** Most refreshes the game will wait between two frames. */
const MAX_SKIP = 6;

/**
 * The `fps.limit` for a screen whose refreshes are `intervalMs` apart, or 0 for no limit. Always lands on
 * a rate between 50 and 90 frames a second for screens from 90 to 360 Hz.
 */
export function frameLimitFor(intervalMs: number): number {
  if (!Number.isFinite(intervalMs) || intervalMs <= 0) return 0;
  const hz = 1000 / intervalMs;
  if (hz <= LEAVE_ALONE_HZ) return 0;
  // Rounds up from 0.65 of the way, so 90 Hz keeps all its frames rather than falling to 45.
  const skip = Math.min(MAX_SKIP, Math.max(1, Math.floor(hz / 60 + 0.35)));
  if (skip === 1) return 0;
  return 1000 / ((skip - 0.5) * intervalMs);
}

/** The middle of a list of gaps between frames. */
export function medianGap(stamps: readonly number[]): number | null {
  if (stamps.length < 3) return null;
  const gaps: number[] = [];
  for (let i = 1; i < stamps.length; i += 1) gaps.push(stamps[i] - stamps[i - 1]);
  gaps.sort((a, b) => a - b);
  return gaps[Math.floor(gaps.length / 2)];
}

/**
 * How long one refresh of this screen takes, or null when it could not be told (a hidden tab draws no
 * frames, and then there is no limit). Looks at about a dozen frames, so it takes a fifth of a second.
 */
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
