import "server-only";
import { NextRequest, NextResponse } from "next/server";
import { clampBuyIn, TIER_CONFIG, type StakesTier, type TierConfig } from "@/lib/game/tiers";
import { withRequestSessionCookie } from "./session";
import type { PlayerProfile } from "@/lib/profile/types";

export function resolveTierEntry(
  request: NextRequest,
  token: string,
  tier: StakesTier,
  profile: PlayerProfile,
  requestedBuyIn: number | undefined,
  eligibilityMessage: (config: TierConfig) => string,
  skipEligibilityCheck = false,
): { config: TierConfig; buyIn: number } | NextResponse {
  const config = TIER_CONFIG[tier];
  if (!skipEligibilityCheck && !profile.unlimitedGold && profile.goldBalance < config.minBuyIn) {
    return withRequestSessionCookie(request,
      NextResponse.json({ error: eligibilityMessage(config) }, { status: 400 }),
      token,
    );
  }
  const buyIn = clampBuyIn(tier, requestedBuyIn ?? 1000);
  return { config, buyIn };
}
