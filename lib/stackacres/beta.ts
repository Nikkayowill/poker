export const BETA_SPOTS = 15;

export type BetaDecision = "eligible" | "pending" | "approved" | "declined";
export type BetaAccess = { status: "signin" | "verify" | "blocked" } | { status: BetaDecision; playerId: string };
