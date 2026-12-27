import { NextRequest, NextResponse } from "next/server";
import type Stripe from "stripe";
import {
  enforceGoldBillingRestriction,
  goldSessionIdForPaymentIntent,
  isTestPurchaseAllowed,
  stripeClient,
  stripeTestClient,
  stripeTestWebhookSecret,
  stripeWebhookSecret,
  verifiedGoldSession,
  verifiedSupportSession,
  type StripeMode,
} from "@/lib/server/stripe";
import {
  fulfillStripePayment,
  restoreStackAcresPurchase,
  restoreStripeGoldPayment,
  reverseStripeGoldPayment,
  revokeStackAcresPurchase,
  syncSubscriptionState,
} from "@/lib/server/stripe-store";
import { disputeCloseRestoresAccess, settleStackAcresSession } from "@/lib/server/stripe-stackacres";
import { enforceRateLimit } from "@/lib/server/rate-limit";

export const runtime = "nodejs";

/**
 * Takes back the Gold of a refunded or disputed live purchase. Does nothing for test payments, other purchases, or
 * one already reversed.
 */
async function takeBackGold(
  stripe: Stripe,
  mode: StripeMode,
  paymentIntentId: string,
  status: "refunded" | "disputed",
): Promise<void> {
  if (mode !== "live") return;
  const sessionId = await goldSessionIdForPaymentIntent(stripe, paymentIntentId);
  if (!sessionId) return;
  const taken = await reverseStripeGoldPayment(sessionId, status);
  if (taken !== null) console.info("stripe.gold_reversed", { sessionId, status, taken });
}

/** A dispute the seller won gives back the Gold the dispute took. */
async function giveBackGold(stripe: Stripe, mode: StripeMode, paymentIntentId: string): Promise<void> {
  if (mode !== "live") return;
  const sessionId = await goldSessionIdForPaymentIntent(stripe, paymentIntentId);
  if (!sessionId) return;
  const returned = await restoreStripeGoldPayment(sessionId);
  if (returned !== null) console.info("stripe.gold_restored", { sessionId, returned });
}

export async function POST(request: NextRequest) {
  // The signature check below is the real gate; this only caps the cost of a flood of junk.
  const limited = await enforceRateLimit(request, "stripe:webhook", 120, 60 * 1000);
  if (limited) return limited;

  const liveSecret = stripeWebhookSecret();
  const testSecret = stripeTestWebhookSecret();
  const signature = request.headers.get("stripe-signature");
  if ((!liveSecret && !testSecret) || !signature) {
    return NextResponse.json({ error: "Stripe webhook is not configured." }, { status: 503 });
  }

  const rawBody = await request.text();
  let event: Stripe.Event | null = null;
  let mode: StripeMode | null = null;

  const liveStripe = stripeClient();
  if (liveSecret && liveStripe) {
    try {
      event = liveStripe.webhooks.constructEvent(rawBody, signature, liveSecret);
      mode = "live";
    } catch {
    }
  }
  const testStripe = stripeTestClient();
  if (!event && testSecret && testStripe) {
    try {
      event = testStripe.webhooks.constructEvent(rawBody, signature, testSecret);
      mode = "test";
    } catch {
    }
  }
  if (!event || !mode) {
    return NextResponse.json({ error: "Invalid Stripe webhook signature." }, { status: 400 });
  }
  if (event.livemode !== (mode === "live")) {
    return NextResponse.json({ error: "Stripe event livemode did not match the verifying secret." }, { status: 400 });
  }

  const ack = () => NextResponse.json({ received: true });
  const stripe = mode === "live" ? liveStripe! : testStripe!;
  // Stripe's event time, not arrival time: redeliveries come out of order and syncSubscriptionState compares
  // against this.
  const eventCreatedAt = new Date(event.created * 1000);
  const eventType = event.type;

  try {
    switch (event.type) {
      case "checkout.session.completed":
      case "checkout.session.async_payment_succeeded": {
        const session = event.data.object as Stripe.Checkout.Session;
        if (session.mode === "subscription") {
          if (typeof session.subscription !== "string") return ack();
          await syncSubscriptionState(stripe, session.subscription, mode === "live", eventCreatedAt);
          return ack();
        }
        // mode === "payment": the only kinds left are gold_purchase and
        // support_one_time.
        if (session.payment_status !== "paid") return ack();

        if (session.metadata?.kind === "gold_purchase") {
          const { session: verified, tier, profileId } = await verifiedGoldSession(session.id, undefined, mode);
          if (verified.payment_status !== "paid") return ack();
          if (mode === "test" && !isTestPurchaseAllowed(profileId)) return ack();
          // Refunded instead of fulfilled when the billing address is in a restricted state; see
          // enforceGoldBillingRestriction.
          if (await enforceGoldBillingRestriction(verified, mode)) return ack();
          await fulfillStripePayment(verified.id, profileId, tier.goldAmount, {
            kind: "gold_purchase",
            tierKey: tier.key,
            livemode: mode === "live",
          });
          return ack();
        }

        if (session.metadata?.kind === "stackacres_purchase") {
          await settleStackAcresSession(session.id, mode);
          return ack();
        }

        if (session.metadata?.kind !== "support_one_time") return ack();
        const { session: verified, tier, profileId } = await verifiedSupportSession(session.id, undefined, mode);
        if (verified.payment_status !== "paid") return ack();
        // A test event for a profile off the allowlist is acknowledged, so Stripe stops retrying, but never
        // fulfilled.
        if (mode === "test" && !isTestPurchaseAllowed(profileId)) return ack();
        await fulfillStripePayment(verified.id, profileId, null, {
          kind: "support_one_time",
          tierKey: tier.key,
          livemode: mode === "live",
        });
        return ack();
      }
      case "customer.subscription.created":
      case "customer.subscription.updated":
      case "customer.subscription.deleted": {
        const subscription = event.data.object as Stripe.Subscription;
        await syncSubscriptionState(stripe, subscription.id, mode === "live", eventCreatedAt);
        return ack();
      }
      case "invoice.paid":
      case "invoice.payment_failed": {
        const invoice = event.data.object as Stripe.Invoice;
        const subscriptionId = invoice.parent?.subscription_details?.subscription;
        if (!subscriptionId || typeof subscriptionId !== "string") return ack();
        await syncSubscriptionState(stripe, subscriptionId, mode === "live", eventCreatedAt);
        return ack();
      }
      // Only a full refund removes StackAcres access. Other payments' charges also arrive here and match nothing.
      case "charge.refunded": {
        const charge = event.data.object as Stripe.Charge;
        if (charge.refunded && typeof charge.payment_intent === "string") {
          await revokeStackAcresPurchase(charge.payment_intent, "refunded");
          await takeBackGold(stripe, mode, charge.payment_intent, "refunded");
        }
        return ack();
      }
      case "charge.dispute.created": {
        const dispute = event.data.object as Stripe.Dispute;
        if (typeof dispute.payment_intent === "string") {
          await revokeStackAcresPurchase(dispute.payment_intent, "disputed");
          await takeBackGold(stripe, mode, dispute.payment_intent, "disputed");
        }
        return ack();
      }
      case "charge.dispute.closed": {
        const dispute = event.data.object as Stripe.Dispute;
        if (disputeCloseRestoresAccess(dispute.status) && typeof dispute.payment_intent === "string") {
          await restoreStackAcresPurchase(dispute.payment_intent);
          await giveBackGold(stripe, mode, dispute.payment_intent);
        }
        return ack();
      }
      default:
        return ack();
    }
  } catch (error) {
    // Stripe retries on any non-2xx. The real reason goes to the logs, not the response.
    console.error("stripe.webhook_failed", { type: eventType, error });
    return NextResponse.json({ error: "Could not process this Stripe event." }, { status: 400 });
  }
}
