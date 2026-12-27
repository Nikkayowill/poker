import "server-only";
import { ensureProfile } from "./profile-store";
import {
  advanceChronoDeloreanOffsetMs,
  readChronoDeloreanOffsetMs,
  writeChronoDeloreanOffsetMs,
} from "./chrono-delorean-store";
import type { ChronoDeloreanStatus } from "@/lib/dev/chrono-delorean-types";

/**
 * A dev harness that shifts the `now` passed to one player's own farm, so long clocks can be watched in minutes.
 * It needs both a non-production NODE_ENV and CHRONO_DELOREAN_MODE=1, so a deploy that forgets one cannot
 * time-travel a real farm. When off, `resolveChronoNow` returns before touching a store.
 */
export const CHRONO_DELOREAN_ENABLED =
  process.env.NODE_ENV !== "production" && process.env.CHRONO_DELOREAN_MODE === "1";

/** Matches the CHECK constraint on chrono_delorean_offsets.offset_ms. */
const CHRONO_DELOREAN_MAX_OFFSET_MS = 365 * 24 * 60 * 60 * 1000;

export class ChronoDeloreanDisabledError extends Error {
  constructor() {
    super("Chrono-DeLorean Mode is not enabled in this environment.");
    this.name = "ChronoDeloreanDisabledError";
  }
}

export class ChronoDeloreanRangeError extends Error {
  constructor() {
    super("A Chrono-DeLorean offset must be within +/-365 days.");
    this.name = "ChronoDeloreanRangeError";
  }
}

function assertEnabled(): void {
  if (!CHRONO_DELOREAN_ENABLED) throw new ChronoDeloreanDisabledError();
}

function assertInRange(ms: number): void {
  if (
    !Number.isSafeInteger(ms) ||
    ms < -CHRONO_DELOREAN_MAX_OFFSET_MS ||
    ms > CHRONO_DELOREAN_MAX_OFFSET_MS
  ) {
    throw new ChronoDeloreanRangeError();
  }
}

export async function resolveChronoNow(token: string): Promise<Date> {
  if (!CHRONO_DELOREAN_ENABLED) return new Date();
  const profile = await ensureProfile(token);
  const offsetMs = await readChronoDeloreanOffsetMs(profile.id);
  return offsetMs === 0 ? new Date() : new Date(Date.now() + offsetMs);
}

export type { ChronoDeloreanStatus };

export async function readChronoDeloreanStatus(token: string): Promise<ChronoDeloreanStatus> {
  const realNow = new Date();
  if (!CHRONO_DELOREAN_ENABLED) {
    const iso = realNow.toISOString();
    return { enabled: false, offsetMs: 0, realNowIso: iso, simulatedNowIso: iso };
  }
  const profile = await ensureProfile(token);
  const offsetMs = await readChronoDeloreanOffsetMs(profile.id);
  return {
    enabled: true,
    offsetMs,
    realNowIso: realNow.toISOString(),
    simulatedNowIso: new Date(realNow.getTime() + offsetMs).toISOString(),
  };
}

export async function setChronoDeloreanOffset(
  token: string,
  offsetMs: number,
): Promise<ChronoDeloreanStatus> {
  assertEnabled();
  assertInRange(offsetMs);
  const profile = await ensureProfile(token);
  await writeChronoDeloreanOffsetMs(profile.id, offsetMs);
  return readChronoDeloreanStatus(token);
}

export async function advanceChronoDeloreanOffset(
  token: string,
  deltaMs: number,
): Promise<ChronoDeloreanStatus> {
  assertEnabled();
  if (!Number.isSafeInteger(deltaMs) || deltaMs === 0) {
    throw new RangeError("A Chrono-DeLorean advance must be a non-zero integer of milliseconds.");
  }
  const profile = await ensureProfile(token);
  // Advisory, for a friendly error: the CHECK constraint is what holds under a race.
  const current = await readChronoDeloreanOffsetMs(profile.id);
  assertInRange(current + deltaMs);
  await advanceChronoDeloreanOffsetMs(profile.id, deltaMs);
  return readChronoDeloreanStatus(token);
}

export async function resetChronoDeloreanOffset(token: string): Promise<ChronoDeloreanStatus> {
  assertEnabled();
  const profile = await ensureProfile(token);
  await writeChronoDeloreanOffsetMs(profile.id, 0);
  return readChronoDeloreanStatus(token);
}
