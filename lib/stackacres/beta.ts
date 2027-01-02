export type BetaDecision = "eligible" | "pending" | "approved" | "declined";
export type BetaAccess = { status: "signin" | "verify" | "blocked" } | { status: BetaDecision; playerId: string };
