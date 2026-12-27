import { NextResponse } from "next/server";
import { z } from "zod";
import { adminPost } from "@/lib/server/admin-route";
import { recordAdminAction } from "@/lib/server/admin-audit";
import { buildCheckoutSession, isTestPurchaseAllowed, stripeTestClient, supportTierByKey } from "@/lib/server/stripe";

export const runtime = "nodejs";

const bodySchema = z.object({
  profileId: z.string().uuid(),
  tierKey: z.string().min(1),
  billing: z.enum(["one_time", "monthly"]),
});

/**
 * The only way a test-mode Checkout Session is created: admin-gated and allowlisted. The public checkout route
 * never takes a mode from the browser.
 */
export const POST = adminPost({
  bucket: "admin:stripe:test-checkout",
  perMinute: 10,
  schema: bodySchema,
  invalid: "Provide a valid profileId, tierKey, and billing.",
  failure: "Could not start a test checkout.",
}, async (body, request) => {
  const { profileId, tierKey, billing } = body;
  if (!isTestPurchaseAllowed(profileId)) {
    return NextResponse.json({ error: "That profile is not on the test-purchase allowlist." }, { status: 403 });
  }
  const def = supportTierByKey(tierKey);
  if (!def) return NextResponse.json({ error: "That support tier does not exist." }, { status: 400 });

  const stripe = stripeTestClient();
  if (!stripe) return NextResponse.json({ error: "Stripe test mode is not configured." }, { status: 503 });

  const origin = request.nextUrl.origin;
  if (billing === "one_time") {
    const priceId = process.env[def.oneTimeTestEnvVar]?.trim();
    if (!priceId) return NextResponse.json({ error: "That test-mode price is not configured." }, { status: 503 });
    const session = await buildCheckoutSession(stripe, {
      mode: "payment",
      priceId,
      profileId,
      successUrl: `${origin}/?payment=success&session_id={CHECKOUT_SESSION_ID}`,
      cancelUrl: `${origin}/?payment=cancelled`,
      metadata: { kind: "support_one_time", tier_key: def.key, profile_id: profileId, billing: "one_time" },
    });
    await recordAdminAction(request, "stripe.test-checkout", profileId, { tierKey, billing });
    return NextResponse.json({ url: session.url, sessionId: session.id });
  }

  const priceId = process.env[def.monthlyTestEnvVar]?.trim();
  if (!priceId) return NextResponse.json({ error: "That test-mode price is not configured." }, { status: 503 });
  const session = await buildCheckoutSession(stripe, {
    mode: "subscription",
    priceId,
    profileId,
    successUrl: `${origin}/?payment=success&session_id={CHECKOUT_SESSION_ID}`,
    cancelUrl: `${origin}/?payment=cancelled`,
    subscriptionMetadata: { profile_id: profileId, tier_key: def.key },
    metadata: { kind: "support_subscription", tier_key: def.key, profile_id: profileId },
  });
  await recordAdminAction(request, "stripe.test-checkout", profileId, { tierKey, billing });
  return NextResponse.json({ url: session.url, sessionId: session.id });
});
