import "server-only";
import { advanceAnteUpAttempt, type StoredAnteUpAttempt } from "./ante-up-store";
import { recordSoloResult } from "./solo-earnings-store";

/**
 * advanceAnteUpAttempt returns null on a lost race, so only the caller that wrote the settled state records the
 * result, wins and losses alike.
 */
export function soloAdvance<TState extends { status: string; wager: number }>(payoutOf: (state: TState) => number) {
  return async function advance(
    current: StoredAnteUpAttempt<TState>,
    next: TState,
  ): Promise<StoredAnteUpAttempt<TState> | null> {
    const stored = await advanceAnteUpAttempt(current, next);
    if (stored && next.status !== "active" && next.wager > 0) {
      await recordSoloResult(current.profileId, null, {
        game: current.game,
        correlationId: `solo:${current.id}`,
        wager: next.wager,
        payout: payoutOf(next),
      });
    }
    return stored;
  };
}
