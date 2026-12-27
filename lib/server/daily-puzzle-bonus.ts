import "server-only";
import { creditGoldByProfile } from "./profile-store";

export const DAILY_BONUS_BASE = 300;

export async function creditDailyBonus(profileId: string, multiplier: number): Promise<void> {
  const payout = Math.round(DAILY_BONUS_BASE * multiplier);
  if (payout <= 0) return;
  try {
    await creditGoldByProfile(profileId, payout);
  } catch (error) {
    console.error("daily-puzzle-bonus.credit_failed", { profileId, payout, error });
  }
}
