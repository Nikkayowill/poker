import "server-only";
import { checkAchievements } from "./achievement-store";
import { afterResponse } from "./after-response";
import { checkAvatarUnlocks } from "./avatar-unlocks";
import { archiveCompletedHand } from "./hand-archive-store";
import { applyMissionEvent } from "./mission-store";
import { ensureProfile } from "./profile-store";
import { awardWager } from "./progression-store";
import { recordHandStats } from "./stats-store";
import type { GameState } from "@/lib/game/types";

/** Stats, history, achievements and missions for a finished hand. Copied first: dealing the next hand changes `state`. */
export function recordHandAfterResponse(state: GameState): void {
  const finished = structuredClone(state);
  afterResponse("hand_completed", () => onHandCompleted(finished));
}

export async function onHandCompleted(state: GameState): Promise<void> {
  const failures: unknown[] = [];

  // The archive does not depend on the stats write: either may fail without the other. Both are idempotent per
  // (game, hand).
  let touchedProfileIds: string[] = [];
  const [archiveResult, statsResult] = await Promise.allSettled([
    archiveCompletedHand(state),
    recordHandStats(state),
  ]);
  if (archiveResult.status === "rejected") failures.push(archiveResult.reason);
  if (statsResult.status === "rejected") failures.push(statsResult.reason);
  else touchedProfileIds = statsResult.value;

  if (touchedProfileIds.length > 0) {
    // Unlocks and achievements read the lifetime stats recordHandStats just wrote, so they run after it.
    const [unlocksResult, achievementsResult] = await Promise.allSettled([
      checkAvatarUnlocks(touchedProfileIds),
      checkAchievements(touchedProfileIds),
    ]);
    if (unlocksResult.status === "rejected") failures.push(unlocksResult.reason);
    if (achievementsResult.status === "rejected") failures.push(achievementsResult.reason);
  }

  try {
    const qualifyingSeats = state.seats.filter(
      (seat) => seat.isHuman && Boolean(seat.ownerToken) && seat.holeCards.length > 0 && seat.committed > 0,
    ).length;
    const multiplayer = qualifyingSeats >= 2;

    await Promise.all(state.seats.map(async (seat) => {
      // Same gate recordHandStats uses: real players only, and only seats
      // actually dealt into this hand.
      if (!seat.isHuman || !seat.ownerToken || seat.holeCards.length === 0) return;
      if (seat.committed <= 0) return;
      const profile = await ensureProfile(seat.ownerToken);
      await awardWager(profile.id, seat.committed);
      await applyMissionEvent(profile.id, { kind: "poker_hand_played", multiplayer });
    }));
  } catch (error) {
    failures.push(error);
  }

  if (failures.length === 1) throw failures[0];
  if (failures.length > 1) {
    throw new AggregateError(failures, "Could not complete hand bookkeeping");
  }
}
