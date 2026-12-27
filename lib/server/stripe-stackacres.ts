import "server-only";
import { verifiedStackAcresSession, isTestPurchaseAllowed, type StripeMode } from "./stripe";
import { fulfillStackAcresPurchase } from "./stripe-store";

/**
 * Turns access on when Stripe says the session is paid; the webhook and the return trip share it. Ignores test
 * sessions for profiles off the allowlist.
 */
export async function settleStackAcresSession(
  sessionId: string,
  mode: StripeMode,
  expectedProfileId?: string,
): Promise<boolean> {
  const { session, profileId, paymentIntentId } = await verifiedStackAcresSession(sessionId, expectedProfileId, mode);
  if (session.payment_status !== "paid") return false;
  if (mode === "test" && !isTestPurchaseAllowed(profileId)) return false;
  await fulfillStackAcresPurchase(session.id, profileId, paymentIntentId, mode === "live");
  return true;
}

/** "won" is a chargeback we won and "warning_closed" an inquiry that never became one: the money stayed. */
export function disputeCloseRestoresAccess(status: string): boolean {
  return status === "won" || status === "warning_closed";
}
