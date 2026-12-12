import { NextRequest, NextResponse } from "next/server";
import { ensureProfile, setStackAcresAccess } from "@/lib/server/profile-store";
import { pendingAcceptances } from "@/lib/server/legal-store";
import { enforceRateLimit } from "@/lib/server/rate-limit";
import { readSessionToken } from "@/lib/server/session";
import { checkoutReturnOrigin } from "@/lib/server/site-origin";
import { publicErrorMessage } from "@/lib/server/public-error";
import { tokenHasStackAcresAccess } from "@/lib/server/stackacres-access";
import { buildCheckoutSession, resolveStackAcresPrice, stripeClient } from "@/lib/server/stripe";
import { hasPaidStackAcresPurchase } from "@/lib/server/stripe-store";

export const runtime = "nodejs";

/**
 * Starts the one-time StackAcres purchase. Deliberately outside the access
 * gate the rest of /api/stackacres sits behind: the people who need it are
 * the people who do not have access yet.
 *
 * Nothing here grants anything. Access is turned on by the webhook (or the
 * return-trip verify) after Stripe says the session is paid.
 */
export async function POST(request: NextRequest) {
  const limited = await enforceRateLimit(request, "stripe:stackacres", 5, 60 * 1000);
  if (limited) return limited;

  try {
    const token = readSessionToken(request);
    if (!token) return NextResponse.json({ error: "Your table session expired." }, { status: 401 });

    const stripe = stripeClient();
    if (!stripe) return NextResponse.json({ error: "Payments are not configured yet." }, { status: 503 });

    const profile = await ensureProfile(token);
    // A paid purchase is tied to an account, so a cleared cookie cannot lose it
    // and a refund or dispute always maps to one person.
    if (!profile.isRegistered) {
      return NextResponse.json({ error: "Save your progress with an account before buying.", needsAccount: true }, { status: 403 });
    }
    if (await tokenHasStackAcresAccess(token)) {
      return NextResponse.json({ error: "You already have StackAcres.", owned: true }, { status: 409 });
    }
    // Paid before but the access never landed (a lost return trip, or an admin
    // switch-off): open the farm again rather than take a second payment.
    if (await hasPaidStackAcresPurchase(profile.id)) {
      await setStackAcresAccess(profile.id, true);
      return NextResponse.json({ error: "You already bought StackAcres. Your farm is open again.", owned: true }, { status: 409 });
    }

    const pending = await pendingAcceptances(profile.id);
    if (pending.length > 0) {
      return NextResponse.json(
        { error: "Please accept the Terms of Service and disclosures first.", pendingAcceptances: pending },
        { status: 412 },
      );
    }

    const price = await resolveStackAcresPrice("live");
    const origin = checkoutReturnOrigin(request);
    const session = await buildCheckoutSession(stripe, {
      mode: "payment",
      priceId: price.priceId,
      profileId: profile.id,
      successUrl: `${origin}/games/stackacres?payment=success&session_id={CHECKOUT_SESSION_ID}`,
      cancelUrl: `${origin}/games/stackacres?payment=cancelled`,
      metadata: {
        kind: "stackacres_purchase",
        profile_id: profile.id,
      },
    });
    return NextResponse.json({ url: session.url });
  } catch (error) {
    return NextResponse.json({ error: publicErrorMessage(error, "Could not start the purchase.") }, { status: 400 });
  }
}
