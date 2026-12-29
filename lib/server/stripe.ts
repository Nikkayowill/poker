import "server-only";
import Stripe from "stripe";

/**
 * Live and test mode share one webhook. The mode comes from which secret verified the signature, never from the
 * browser.
 */
export type StripeMode = "live" | "test";

let liveClient: Stripe | null | undefined;
let testClient: Stripe | null | undefined;

function clientFor(mode: StripeMode): Stripe | null {
  if (mode === "live") {
    if (liveClient !== undefined) return liveClient;
    const secret = process.env.STRIPE_SECRET_KEY?.trim();
    liveClient = secret ? new Stripe(secret) : null;
    return liveClient;
  }
  if (testClient !== undefined) return testClient;
  const secret = process.env.STRIPE_TEST_SECRET_KEY?.trim();
  testClient = secret ? new Stripe(secret) : null;
  return testClient;
}

export function stripeClient(): Stripe | null {
  return clientFor("live");
}

export function stripeTestClient(): Stripe | null {
  return clientFor("test");
}

interface CheckoutSessionRequest {
  mode: "payment" | "subscription";
  priceId: string;
  profileId: string;
  successUrl: string;
  cancelUrl: string;
  metadata: Record<string, string>;
  /** An existing Stripe Customer to attach, so a repeat supporter doesn't accumulate duplicates. */
  customerId?: string;
  billingAddressCollection?: "required";
  customText?: Stripe.Checkout.SessionCreateParams.CustomText;
  /** Copied onto the created Subscription itself, not just the Session -- only meaningful when mode is "subscription". */
  subscriptionMetadata?: Record<string, string>;
}

export async function buildCheckoutSession(stripe: Stripe, request: CheckoutSessionRequest): Promise<Stripe.Checkout.Session> {
  const session = await stripe.checkout.sessions.create({
    mode: request.mode,
    payment_method_types: ["card"],
    line_items: [{ price: request.priceId, quantity: 1 }],
    success_url: request.successUrl,
    cancel_url: request.cancelUrl,
    client_reference_id: request.profileId,
    metadata: request.metadata,
    ...(request.customerId ? { customer: request.customerId } : {}),
    ...(request.billingAddressCollection ? { billing_address_collection: request.billingAddressCollection } : {}),
    ...(request.customText ? { custom_text: request.customText } : {}),
    ...(request.subscriptionMetadata ? { subscription_data: { metadata: request.subscriptionMetadata } } : {}),
  });
  if (!session.url) throw new Error("Stripe did not return a checkout URL.");
  return session;
}

/** A refund names the payment but Gold is recorded per session; this links the two. */
export async function goldSessionIdForPaymentIntent(stripe: Stripe, paymentIntentId: string): Promise<string | null> {
  const sessions = await stripe.checkout.sessions.list({ payment_intent: paymentIntentId, limit: 1 });
  const session = sessions.data[0];
  return session?.metadata?.kind === "gold_purchase" ? session.id : null;
}

export function stripeWebhookSecret(): string | null {
  return process.env.STRIPE_WEBHOOK_SECRET?.trim() || null;
}

export function stripeTestWebhookSecret(): string | null {
  return process.env.STRIPE_TEST_WEBHOOK_SECRET?.trim() || null;
}

/** Server-only allowlist for test-mode purchases. Never derived from the request. */
export function isTestPurchaseAllowed(profileId: string): boolean {
  const allowed = process.env.STRIPE_TEST_ALLOWED_PROFILE_IDS ?? "";
  return allowed
    .split(",")
    .map((id) => id.trim())
    .filter(Boolean)
    .includes(profileId);
}

// See lib/legal/documents.ts's gold_disclosure before changing what is sold here. Prices are read live from
// Stripe.

interface GoldTierDef {
  key: string;
  label: string;
  description: string;
  goldAmount: number;
  /** Which env var holds this tier's live Stripe Price id. */
  envVar: string;
  testEnvVar: string;
}

/** A tier whose env var is unset is skipped. */
const GOLD_TIERS: GoldTierDef[] = [
  {
    key: "starter",
    label: "Starter Pack",
    description: "A solid stack to sit down with.",
    goldAmount: 20000,
    envVar: "STRIPE_REBUY_PRICE_ID",
    testEnvVar: "STRIPE_TEST_PRICE_STARTER",
  },
  {
    key: "value_pack",
    label: "Value Pack",
    description: "A bigger stack for the table.",
    goldAmount: 100000,
    envVar: "STRIPE_PRICE_VALUE_PACK",
    testEnvVar: "STRIPE_TEST_PRICE_VALUE_PACK",
  },
  {
    key: "high_roller",
    label: "High Roller",
    description: "Five Value Packs worth, all at once.",
    goldAmount: 500000,
    envVar: "STRIPE_PRICE_VALUE",
    testEnvVar: "STRIPE_TEST_PRICE_VALUE",
  },
];

function goldTierByKey(key: string): GoldTierDef | null {
  return GOLD_TIERS.find((tier) => tier.key === key) ?? null;
}

interface ResolvedGoldTier {
  key: string;
  label: string;
  description: string;
  goldAmount: number;
  priceId: string;
  unitAmount: number;
  currency: string;
}

const resolvedGoldTierCache = new Map<string, Promise<ResolvedGoldTier>>();

/** Read live: a price from the wrong mode, or a deleted or archived product, is refused. */
async function fetchVerifiedPrice(
  stripe: Stripe,
  priceId: string,
  mode: StripeMode,
  label: string,
  validateShape: (price: Stripe.Price) => void,
): Promise<Stripe.Price> {
  const price = await stripe.prices.retrieve(priceId);
  if (price.livemode !== (mode === "live")) {
    throw new Error(`The ${label} Price and secret key are from different modes.`);
  }
  validateShape(price);

  const productId = typeof price.product === "string" ? price.product : price.product.id;
  const product = await stripe.products.retrieve(productId);
  if ("deleted" in product && product.deleted) throw new Error(`The ${label} Product has been deleted.`);
  if (!("active" in product) || !product.active) throw new Error(`The ${label} Product is not active.`);

  return price;
}

export function resolveGoldTier(key: string, mode: StripeMode = "live"): Promise<ResolvedGoldTier> {
  const cacheKey = `${mode}:${key}`;
  const cached = resolvedGoldTierCache.get(cacheKey);
  if (cached) return cached;

  const work = (async () => {
    const def = goldTierByKey(key);
    if (!def) throw new Error("That Gold pack does not exist.");
    const stripe = clientFor(mode);
    const priceId = process.env[mode === "live" ? def.envVar : def.testEnvVar]?.trim();
    if (!stripe || !priceId) throw new Error("That Gold pack is not configured yet.");

    const price = await fetchVerifiedPrice(stripe, priceId, mode, key, (price) => {
      if (!price.active || price.type !== "one_time" || price.unit_amount === null) {
        throw new Error(`The ${key} Price must be an active, fixed one-time Price.`);
      }
    });

    return {
      key: def.key,
      label: def.label,
      description: def.description,
      goldAmount: def.goldAmount,
      priceId,
      unitAmount: price.unit_amount!,
      currency: price.currency,
    };
  })();

  resolvedGoldTierCache.set(cacheKey, work);
  work.catch(() => resolvedGoldTierCache.delete(cacheKey));
  return work;
}

export async function listGoldTiers(): Promise<ResolvedGoldTier[]> {
  const settled = await Promise.allSettled(GOLD_TIERS.map((tier) => resolveGoldTier(tier.key)));
  return settled.flatMap((result) => (result.status === "fulfilled" ? [result.value] : []));
}

/**
 * Checks Stripe's own record of the session (mode, amount, Price, quantity, kind, profile), never what the client
 * claims it paid.
 */
function isValidPurchaseSession(
  session: Stripe.Checkout.Session,
  mode: StripeMode,
  metadataKind: string,
  price: { priceId: string; unitAmount: number; currency: string },
  expectedProfileId: string | undefined,
  extraMetadataCheck: (metadata: NonNullable<Stripe.Checkout.Session["metadata"]>) => boolean = () => true,
  amountField: "amount_total" | "amount_subtotal" = "amount_total",
): boolean {
  const metadata = session.metadata ?? {};
  const lineItems = session.line_items?.data ?? [];
  const item = lineItems[0];
  const itemPriceId = typeof item?.price === "string" ? item.price : item?.price?.id;
  return (
    session.mode === "payment"
    && session.livemode === (mode === "live")
    && session.currency === price.currency
    && session[amountField] === price.unitAmount
    && lineItems.length === 1
    && item?.quantity === 1
    && itemPriceId === price.priceId
    && metadata.kind === metadataKind
    && extraMetadataCheck(metadata)
    && Boolean(metadata.profile_id)
    && session.client_reference_id === metadata.profile_id
    && (!expectedProfileId || metadata.profile_id === expectedProfileId)
  );
}

export async function verifiedGoldSession(sessionId: string, expectedProfileId?: string, mode: StripeMode = "live") {
  const stripe = clientFor(mode);
  if (!stripe) throw new Error("Stripe payments are not configured yet.");
  const session = await stripe.checkout.sessions.retrieve(sessionId, {
    expand: ["line_items.data.price"],
  });
  const metadata = session.metadata ?? {};
  const tierKey = metadata.tier_key;
  if (!tierKey) throw new Error("Stripe session has no StackChips Gold tier metadata.");
  const tier = await resolveGoldTier(tierKey, mode);

  const valid = isValidPurchaseSession(
    session,
    mode,
    "gold_purchase",
    tier,
    expectedProfileId,
    (meta) => meta.gold_amount === String(tier.goldAmount),
  );
  if (!valid) throw new Error("Stripe payment details did not match the requested Gold pack.");
  return { session, tier, profileId: metadata.profile_id! };
}

// Validated on amount_subtotal, not amount_total, so turning on Stripe Tax cannot make a paid session fail.

interface ResolvedStackAcresPrice {
  priceId: string;
  unitAmount: number;
  currency: string;
}

function stackAcresPriceEnvVar(mode: StripeMode): string {
  return mode === "live" ? "STACKACRES_PRICE_ID" : "STACKACRES_TEST_PRICE_ID";
}

const resolvedStackAcresPriceCache = new Map<string, Promise<ResolvedStackAcresPrice>>();

export function resolveStackAcresPrice(mode: StripeMode = "live"): Promise<ResolvedStackAcresPrice> {
  const cached = resolvedStackAcresPriceCache.get(mode);
  if (cached) return cached;

  const work = (async () => {
    const stripe = clientFor(mode);
    const priceId = process.env[stackAcresPriceEnvVar(mode)]?.trim();
    if (!stripe || !priceId) throw new Error("StackAcres is not for sale yet.");
    const price = await fetchVerifiedPrice(stripe, priceId, mode, "StackAcres", (price) => {
      if (!price.active || price.type !== "one_time" || price.unit_amount === null) {
        throw new Error("The StackAcres Price must be an active, fixed one-time Price.");
      }
    });
    return { priceId, unitAmount: price.unit_amount!, currency: price.currency };
  })();

  resolvedStackAcresPriceCache.set(mode, work);
  work.catch(() => resolvedStackAcresPriceCache.delete(mode));
  return work;
}

export async function verifiedStackAcresSession(
  sessionId: string,
  expectedProfileId: string | undefined,
  mode: StripeMode = "live",
): Promise<{ session: Stripe.Checkout.Session; profileId: string; paymentIntentId: string }> {
  const stripe = clientFor(mode);
  if (!stripe) throw new Error("Stripe payments are not configured yet.");
  const session = await stripe.checkout.sessions.retrieve(sessionId, {
    expand: ["line_items.data.price"],
  });
  const price = await resolveStackAcresPrice(mode);
  const valid = isValidPurchaseSession(
    session, mode, "stackacres_purchase", price, expectedProfileId, () => true, "amount_subtotal",
  );
  const paymentIntentId = typeof session.payment_intent === "string" ? session.payment_intent : session.payment_intent?.id;
  if (!valid || !paymentIntentId) throw new Error("Stripe payment details did not match the StackAcres purchase.");
  return { session, profileId: session.metadata!.profile_id!, paymentIntentId };
}

/**
 * US states where selling a virtual currency usable in chance games is a live litigation risk (Kater v. Churchill
 * Downs).
 */
const RESTRICTED_GOLD_BILLING_STATES: Record<string, ReadonlySet<string>> = {
  US: new Set(["WA"]),
};

function isRestrictedGoldBillingAddress(address: Stripe.Address | null | undefined): boolean {
  if (!address?.country) return false;
  const blocked = RESTRICTED_GOLD_BILLING_STATES[address.country];
  if (!blocked || !address.state) return false;
  return blocked.has(address.state.toUpperCase());
}

/** Checkout collects the address with the payment, so this runs after the charge and before any Gold is credited. */
export async function enforceGoldBillingRestriction(session: Stripe.Checkout.Session, mode: StripeMode): Promise<boolean> {
  if (!isRestrictedGoldBillingAddress(session.customer_details?.address)) return false;
  const stripe = clientFor(mode);
  const paymentIntentId = typeof session.payment_intent === "string" ? session.payment_intent : session.payment_intent?.id;
  if (stripe && paymentIntentId) {
    // The webhook and the return page both reach this, and Stripe redelivers. Same key, same refund.
    await stripe.refunds.create(
      { payment_intent: paymentIntentId, reason: "requested_by_customer" },
      { idempotencyKey: `restricted-gold-refund:${session.id}` },
    );
  }
  return true;
}

// Voluntary support. No tier grants Gold or any in-game effect; keep in step with lib/legal/documents.ts's
// support_disclosure.

type SupportBilling = "one_time" | "monthly";

interface SupportTierDef {
  /** Stable once shipped: becomes a DB check-constraint value and Stripe subscription metadata. */
  key: string;
  label: string;
  description: string;
  oneTimeEnvVar: string;
  oneTimeTestEnvVar: string;
  monthlyEnvVar: string;
  monthlyTestEnvVar: string;
}

const SUPPORT_TIERS: SupportTierDef[] = [
  {
    key: "supporter",
    label: "Supporter",
    description: "A small thank-you toward hosting.",
    oneTimeEnvVar: "STRIPE_PRICE_SUPPORT_SUPPORTER_ONCE",
    oneTimeTestEnvVar: "STRIPE_TEST_PRICE_SUPPORT_SUPPORTER_ONCE",
    monthlyEnvVar: "STRIPE_PRICE_SUPPORT_SUPPORTER_MONTHLY",
    monthlyTestEnvVar: "STRIPE_TEST_PRICE_SUPPORT_SUPPORTER_MONTHLY",
  },
  {
    key: "backer",
    label: "Backer",
    description: "Keeps the servers (and the dogs) fed.",
    oneTimeEnvVar: "STRIPE_PRICE_SUPPORT_BACKER_ONCE",
    oneTimeTestEnvVar: "STRIPE_TEST_PRICE_SUPPORT_BACKER_ONCE",
    monthlyEnvVar: "STRIPE_PRICE_SUPPORT_BACKER_MONTHLY",
    monthlyTestEnvVar: "STRIPE_TEST_PRICE_SUPPORT_BACKER_MONTHLY",
  },
  {
    key: "patron",
    label: "Patron",
    description: "The most generous way to say thanks.",
    oneTimeEnvVar: "STRIPE_PRICE_SUPPORT_PATRON_ONCE",
    oneTimeTestEnvVar: "STRIPE_TEST_PRICE_SUPPORT_PATRON_ONCE",
    monthlyEnvVar: "STRIPE_PRICE_SUPPORT_PATRON_MONTHLY",
    monthlyTestEnvVar: "STRIPE_TEST_PRICE_SUPPORT_PATRON_MONTHLY",
  },
];

export function supportTierByKey(key: string): SupportTierDef | null {
  return SUPPORT_TIERS.find((tier) => tier.key === key) ?? null;
}

interface ResolvedSupportPrice {
  priceId: string;
  unitAmount: number;
  currency: string;
}

export interface ResolvedSupportTier {
  key: string;
  label: string;
  description: string;
  /** Null when that billing option's env var is unset or its Price failed validation, so the button for it just doesn't render. */
  oneTime: ResolvedSupportPrice | null;
  monthly: ResolvedSupportPrice | null;
}

const resolvedPriceCache = new Map<string, Promise<ResolvedSupportPrice>>();

function resolveSupportPrice(envVar: string, billing: SupportBilling, tierKey: string, mode: StripeMode): Promise<ResolvedSupportPrice> {
  const cacheKey = `${mode}:${billing}:${tierKey}`;
  const cached = resolvedPriceCache.get(cacheKey);
  if (cached) return cached;

  const work = (async () => {
    const stripe = clientFor(mode);
    const priceId = process.env[envVar]?.trim();
    if (!stripe || !priceId) throw new Error(`The ${tierKey} ${billing} price is not configured yet.`);

    const price = await fetchVerifiedPrice(stripe, priceId, mode, `${tierKey} ${billing}`, (price) => {
      if (!price.active || price.unit_amount === null) {
        throw new Error(`The ${tierKey} ${billing} Price must be an active, fixed Price.`);
      }
      if (billing === "one_time" && price.type !== "one_time") {
        throw new Error(`The ${tierKey} one-time Price must be a one_time Price.`);
      }
      if (billing === "monthly" && (price.type !== "recurring" || price.recurring?.interval !== "month")) {
        throw new Error(`The ${tierKey} monthly Price must be a monthly recurring Price.`);
      }
    });

    return { priceId, unitAmount: price.unit_amount!, currency: price.currency };
  })();

  resolvedPriceCache.set(cacheKey, work);
  work.catch(() => resolvedPriceCache.delete(cacheKey));
  return work;
}

export async function listSupportTiers(mode: StripeMode = "live"): Promise<ResolvedSupportTier[]> {
  const settled = await Promise.all(
    SUPPORT_TIERS.map(async (def) => {
      const [oneTime, monthly] = await Promise.allSettled([
        resolveSupportPrice(mode === "live" ? def.oneTimeEnvVar : def.oneTimeTestEnvVar, "one_time", def.key, mode),
        resolveSupportPrice(mode === "live" ? def.monthlyEnvVar : def.monthlyTestEnvVar, "monthly", def.key, mode),
      ]);
      return {
        key: def.key,
        label: def.label,
        description: def.description,
        oneTime: oneTime.status === "fulfilled" ? oneTime.value : null,
        monthly: monthly.status === "fulfilled" ? monthly.value : null,
      };
    }),
  );
  return settled.filter((tier) => tier.oneTime !== null || tier.monthly !== null);
}

export async function verifiedSupportSession(
  sessionId: string,
  expectedProfileId: string | undefined,
  mode: StripeMode = "live",
): Promise<{ session: Stripe.Checkout.Session; tier: ResolvedSupportTier; profileId: string }> {
  const stripe = clientFor(mode);
  if (!stripe) throw new Error("Stripe payments are not configured yet.");
  const session = await stripe.checkout.sessions.retrieve(sessionId, {
    expand: ["line_items.data.price"],
  });
  const metadata = session.metadata ?? {};
  const tierKey = metadata.tier_key;
  const def = tierKey ? supportTierByKey(tierKey) : null;
  if (!def) throw new Error("Stripe session has no StackChips support tier metadata.");

  const oneTime = await resolveSupportPrice(mode === "live" ? def.oneTimeEnvVar : def.oneTimeTestEnvVar, "one_time", def.key, mode);
  const tier: ResolvedSupportTier = { key: def.key, label: def.label, description: def.description, oneTime, monthly: null };

  const valid = isValidPurchaseSession(session, mode, "support_one_time", oneTime, expectedProfileId);
  if (!valid) throw new Error("Stripe payment details did not match the requested support tier.");
  return { session, tier, profileId: metadata.profile_id! };
}

export async function createPortalSession(customerId: string, returnUrl: string): Promise<string> {
  const stripe = clientFor("live");
  if (!stripe) throw new Error("Stripe payments are not configured yet.");
  const portalSession = await stripe.billingPortal.sessions.create({
    customer: customerId,
    return_url: returnUrl,
  });
  return portalSession.url;
}
