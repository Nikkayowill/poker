import "server-only";
import { payOwedGold } from "./gold-moves";

const DAILY_BONUS_BASE = 300;

/** `result` names the one finished board this is for. */
export async function creditDailyBonus(profileId: string, result: string, multiplier: number): Promise<void> {
  await payOwedGold(profileId, Math.round(DAILY_BONUS_BASE * multiplier), `${result}:bonus`, "daily_puzzle_bonus");
}
