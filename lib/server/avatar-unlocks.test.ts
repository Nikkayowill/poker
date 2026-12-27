import { randomUUID } from "crypto";
import { describe, expect, it } from "vitest";
import { createGame } from "@/lib/game/engine";
import { checkAvatarUnlocks } from "./avatar-unlocks";
import { listOwnedCosmetics } from "./cosmetics-store";
import { ensureProfile } from "./profile-store";
import { recordHandStats } from "./stats-store";

function wonHand(token: string, amountWon: number) {
  const state = createGame(token);
  const seat = state.seats[0];
  seat.holeCards = [{ rank: "A", suit: "spades" }, { rank: "K", suit: "spades" }];
  seat.committed = 500;
  seat.vpip = true;
  state.winners = [{ seatId: seat.id, name: seat.name, amount: amountWon, hand: "Flush", bestFive: null }];
  return state;
}

describe("checkAvatarUnlocks", () => {
  it("awards the first earned character on its lifetime-hands-won bar (character1, 250)", async () => {
    const token = randomUUID();
    const profile = await ensureProfile(token);
    const gameId = randomUUID();

    for (let handNumber = 1; handNumber <= 249; handNumber++) {
      const state = wonHand(token, 1000);
      state.id = gameId;
      state.handNumber = handNumber;
      await checkAvatarUnlocks(await recordHandStats(state));
    }
    expect(await listOwnedCosmetics(profile.id)).not.toContain("character1");

    const twoFiftieth = wonHand(token, 1000);
    twoFiftieth.id = gameId;
    twoFiftieth.handNumber = 250;
    await checkAvatarUnlocks(await recordHandStats(twoFiftieth));

    const owned = await listOwnedCosmetics(profile.id);
    expect(owned).toContain("character1");
    expect(owned).not.toContain("character2");
    expect(owned).not.toContain("character5");
  }, 20_000);
});
