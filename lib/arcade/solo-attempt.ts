import { stakePressure } from "./stake-pressure";

export type SoloAttemptStatus = "active" | "won" | "lost" | "timed-out";

/** The clock starts on the first move, not at the deal, so `startedAt` is null until then. */
interface ClockedRound {
  startedAt: string | null;
  endedAt: string | null;
}

/** `multiplier` and `timeLimitMs` are copied at open and never re-read, so retuning a tier can't move a live wager. */
export interface SoloAttempt {
  wager: number;
  multiplier: number;
  timeLimitMs: number;
  status: SoloAttemptStatus;
  startedAt: string;
}

type ClockedAttempt = Pick<SoloAttempt, "status" | "timeLimitMs">;

function deadlineOf(attempt: ClockedAttempt, round: ClockedRound): number | null {
  return round.startedAt ? Date.parse(round.startedAt) + attempt.timeLimitMs : null;
}

/** False once settled: re-expiring on every poll would bump the version and beat every move to it. */
export function isExpired(attempt: ClockedAttempt, round: ClockedRound, now: Date): boolean {
  const deadline = deadlineOf(attempt, round);
  return attempt.status === "active" && deadline !== null && now.getTime() >= deadline;
}

export function isPlayable(attempt: ClockedAttempt, round: ClockedRound, now: Date): boolean {
  return attempt.status === "active" && !isExpired(attempt, round, now);
}

export interface SoloClock {
  expiresAt: string | null;
  msRemaining: number | null;
  timeLimitMs: number;
  elapsedMs: number;
}

export function clockView(attempt: ClockedAttempt, round: ClockedRound, now: Date): SoloClock {
  const deadline = deadlineOf(attempt, round);
  const started = round.startedAt ? Date.parse(round.startedAt) : null;
  const end = round.endedAt ? Date.parse(round.endedAt) : now.getTime();
  return {
    expiresAt: deadline === null ? null : new Date(deadline).toISOString(),
    msRemaining: deadline === null ? null : attempt.status === "active" ? Math.max(0, deadline - now.getTime()) : 0,
    timeLimitMs: attempt.timeLimitMs,
    elapsedMs: started === null ? 0 : Math.max(0, end - started),
  };
}

export function multiplierPayout(attempt: { status: string; wager: number; multiplier: number }): number {
  return attempt.status === "won" ? Math.round(attempt.wager * attempt.multiplier) : 0;
}

export interface SoloSnapshot extends SoloClock {
  id: string;
  version: number;
  wager: number;
  multiplier: number;
  status: SoloAttemptStatus;
  payout: number;
}

/** The part of a snapshot every clocked board shares. */
export function soloSnapshot(
  attempt: SoloAttempt,
  round: ClockedRound,
  meta: { id: string; version: number },
  now: Date,
): SoloSnapshot {
  return {
    id: meta.id,
    version: meta.version,
    wager: attempt.wager,
    multiplier: attempt.multiplier,
    status: attempt.status,
    payout: multiplierPayout(attempt),
    ...clockView(attempt, round, now),
  };
}

export interface RankedTier {
  readonly timeLimitMs: number;
  /** The shorter clock once the stake reaches the first pressure band. */
  readonly rankedTimeLimitMs: number;
  readonly multiplier: number;
}

export function rankedTimeLimit(tier: RankedTier, wager: number): number {
  return stakePressure(wager) >= 1 ? tier.rankedTimeLimitMs : tier.timeLimitMs;
}
