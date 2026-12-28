import "server-only";
import { creditGoldByProfileLedgered } from "./profile-store";

const DAILY_BONUS_BASE = 300;

/** Paid once per player, game and day: the ledger ignores a second credit under the same key. */
export async function creditDailyBonus(
  profileId: string,
  game: string,
  day: string,
  multiplier: number,
): Promise<void> {
  const payout = Math.round(DAILY_BONUS_BASE * multiplier);
  if (payout <= 0) return;
  try {
    await creditGoldByProfileLedgered(profileId, payout, `daily_bonus:${game}:${profileId}:${day}`, "daily_bonus");
  } catch (error) {
    console.error("daily-puzzle-bonus.credit_failed", { profileId, payout, error });
  }
}
