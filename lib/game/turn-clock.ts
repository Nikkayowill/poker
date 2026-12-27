/**
 * When this browser should ask the server to advance the table. Too eager is constant traffic from every seated
 * tab; too lazy and the table hangs.
 */

export const BACKUP_STAGGER_MS = 900;

export const DEADLINE_GRACE_MS = 200;

export const ADVANCE_RETRY_BASE_MS = 500;
export const ADVANCE_RETRY_MAX_MS = 8_000;

export interface TurnClockInput {
  isSeated: boolean;
  turnDeadlineAt: string | null;
  nextHandAt: string | null;
  currentIsHuman: boolean;
  currentIsMine: boolean;
  myHumanRank: number;
}

export type TurnClockPlan =
  | { kind: "idle"; reason: string }
  | { kind: "advance-at"; delayMs: number; rank: number };

export function advanceRank(input: TurnClockInput): number {
  if (!input.isSeated || input.myHumanRank < 0) return -1;
  if (input.currentIsHuman) return input.currentIsMine ? 0 : input.myHumanRank + 1;
  return input.myHumanRank;
}

export function planTurnClock(input: TurnClockInput, now: number): TurnClockPlan {
  if (!input.isSeated) return { kind: "idle", reason: "not seated" };

  const rank = advanceRank(input);
  if (rank < 0) return { kind: "idle", reason: "not a seated human" };

  const turn = Date.parse(input.turnDeadlineAt ?? "");
  const nextHand = Date.parse(input.nextHandAt ?? "");
  const deadline = Number.isFinite(turn) ? turn : nextHand;
  if (!Number.isFinite(deadline)) return { kind: "idle", reason: "no deadline" };

  const delayMs = Math.max(0, deadline + DEADLINE_GRACE_MS - now) + rank * BACKUP_STAGGER_MS;
  return { kind: "advance-at", delayMs, rank };
}

export interface ClockDeadlines {
  turnDeadlineAt: string | null;
  nextHandAt: string | null;
}

export type AdvanceOutcome =
  | { kind: "moved" }
  | { kind: "not-due"; retryAfterMs: number | null }
  /** No answer, or an error status. `status` is null for a network failure. */
  | { kind: "failed"; status: number | null };

export function classifyAdvance(
  planned: ClockDeadlines,
  returned: ClockDeadlines,
  retryAfterMs: number | null,
): AdvanceOutcome {
  const unchanged = planned.turnDeadlineAt === returned.turnDeadlineAt
    && planned.nextHandAt === returned.nextHandAt;
  return unchanged ? { kind: "not-due", retryAfterMs } : { kind: "moved" };
}

export type AdvanceRetryPlan =
  | { kind: "stop" }
  | { kind: "retry"; delayMs: number };

export function planAdvanceRetry(outcome: AdvanceOutcome, attempt: number): AdvanceRetryPlan {
  if (outcome.kind === "moved") return { kind: "stop" };
  if (outcome.kind === "failed" && (outcome.status === 401 || outcome.status === 403 || outcome.status === 404)) {
    return { kind: "stop" };
  }
  if (outcome.kind === "not-due" && outcome.retryAfterMs !== null && outcome.retryAfterMs > 0) {
    return { kind: "retry", delayMs: outcome.retryAfterMs + DEADLINE_GRACE_MS };
  }
  const delayMs = Math.min(ADVANCE_RETRY_BASE_MS * 2 ** Math.max(0, attempt), ADVANCE_RETRY_MAX_MS);
  return { kind: "retry", delayMs };
}
