import "server-only";
import type { GameState } from "@/lib/game/types";
import type { PlayerProfile } from "@/lib/profile/types";
import { settleHeadsUpIfFinished } from "./heads-up-service";
import { settleSitAndGoIfFinished } from "./sit-and-go-service";

/**
 * Asks the escrow table, not the loaded state: the timed advance inside loadGameWithTimeouts can itself name the
 * winner. Safe to call repeatedly.
 */
export async function settleTournamentIfDecided(
  state: GameState,
  requesterToken: string,
): Promise<PlayerProfile | null> {
  const winnerId = state.tournament?.winnerProfileId;
  if (!winnerId) return null;

  const settle = state.tournament?.format === "sit_and_go" ? settleSitAndGoIfFinished : settleHeadsUpIfFinished;
  const settledProfile = await settle(state).catch((error: unknown) => {
    console.error("tournament.settle_failed", { gameId: state.id, format: state.tournament?.format, error });
    return null;
  });

  const requesterProfileId = state.seats.find((seat) => seat.ownerToken === requesterToken)?.profileId;
  return settledProfile && requesterProfileId === winnerId ? settledProfile : null;
}
