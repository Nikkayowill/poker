import "server-only";
import type Stripe from "stripe";
import { adminClient } from "./supabase-admin";

export type StripePaymentKind = "rebuy_gold" | "gold_purchase" | "support_one_time";

/**
 * Applies a paid session once: the database's unique key makes webhook retries and browser checks safe. A support
 * payment has a null `goldAmount` and credits nothing.
 */
export async function fulfillStripePayment(
  stripeSessionId: string,
  profileId: string,
  goldAmount: number | null,
  options: { kind?: StripePaymentKind; tierKey?: string; livemode?: boolean } = {},
): Promise<boolean> {
  const supabase = adminClient();
  if (!supabase) throw new Error("Stripe purchases require Supabase persistence.");
  const { data, error } = await supabase.rpc("fulfill_stripe_payment", {
    p_stripe_session_id: stripeSessionId,
    p_profile_id: profileId,
    p_gold_amount: goldAmount,
    p_kind: options.kind ?? "rebuy_gold",
    p_tier_key: options.tierKey ?? null,
    p_livemode: options.livemode ?? true,
  });
  if (error) throw new Error(`Could not fulfill Stripe payment: ${error.message}`);
  return data === true;
}

export async function fulfillStackAcresPurchase(
  stripeSessionId: string,
  profileId: string,
  paymentIntentId: string,
  livemode: boolean,
): Promise<boolean> {
  const supabase = adminClient();
  if (!supabase) throw new Error("Stripe purchases require Supabase persistence.");
  const { data, error } = await supabase.rpc("fulfill_stackacres_purchase", {
    p_stripe_session_id: stripeSessionId,
    p_profile_id: profileId,
    p_payment_intent_id: paymentIntentId,
    p_livemode: livemode,
  });
  if (error) throw new Error(`Could not fulfill StackAcres purchase: ${error.message}`);
  return data === true;
}

/** Whether this profile has a StackAcres purchase that is paid and not refunded or disputed. */
export async function hasPaidStackAcresPurchase(profileId: string): Promise<boolean> {
  const supabase = adminClient();
  if (!supabase) return false;
  const { data, error } = await supabase
    .from("stackacres_purchases")
    .select("stripe_session_id")
    .eq("profile_id", profileId)
    .eq("livemode", true)
    .eq("status", "paid")
    .limit(1);
  if (error) throw new Error(`Could not read StackAcres purchases: ${error.message}`);
  return (data ?? []).length > 0;
}

/** Takes back the access a refunded or disputed payment gave. Returns the profile id, or null when there was nothing to revoke. */
export async function revokeStackAcresPurchase(
  paymentIntentId: string,
  status: "refunded" | "disputed",
): Promise<string | null> {
  const supabase = adminClient();
  if (!supabase) throw new Error("Stripe purchases require Supabase persistence.");
  const { data, error } = await supabase.rpc("revoke_stackacres_purchase", {
    p_payment_intent_id: paymentIntentId,
    p_status: status,
  });
  if (error) throw new Error(`Could not revoke StackAcres purchase: ${error.message}`);
  return typeof data === "string" ? data : null;
}

/** Puts back the access of a purchase whose dispute was won. Returns the profile id, or null when there was nothing to restore. */
export async function restoreStackAcresPurchase(paymentIntentId: string): Promise<string | null> {
  const supabase = adminClient();
  if (!supabase) throw new Error("Stripe purchases require Supabase persistence.");
  const { data, error } = await supabase.rpc("restore_stackacres_purchase", {
    p_payment_intent_id: paymentIntentId,
  });
  if (error) throw new Error(`Could not restore StackAcres purchase: ${error.message}`);
  return typeof data === "string" ? data : null;
}

/** Null when there was nothing to reverse. Never goes below zero: Gold already spent is the seller's loss. */
export async function reverseStripeGoldPayment(
  stripeSessionId: string,
  status: "refunded" | "disputed",
): Promise<number | null> {
  const supabase = adminClient();
  if (!supabase) throw new Error("Stripe purchases require Supabase persistence.");
  const { data, error } = await supabase.rpc("reverse_stripe_gold_payment", {
    p_stripe_session_id: stripeSessionId,
    p_status: status,
  });
  if (error) throw new Error(`Could not reverse Gold payment: ${error.message}`);
  return typeof data === "number" ? data : null;
}

/** Gives back the Gold a won dispute had taken. Returns the Gold restored, or null when there was nothing to restore. */
export async function restoreStripeGoldPayment(stripeSessionId: string): Promise<number | null> {
  const supabase = adminClient();
  if (!supabase) throw new Error("Stripe purchases require Supabase persistence.");
  const { data, error } = await supabase.rpc("restore_stripe_gold_payment", {
    p_stripe_session_id: stripeSessionId,
  });
  if (error) throw new Error(`Could not restore Gold payment: ${error.message}`);
  return typeof data === "number" ? data : null;
}

export type StripeSubscriptionStatus =
  | "active" | "trialing" | "past_due" | "canceled" | "unpaid"
  | "incomplete" | "incomplete_expired" | "paused";

export interface StoredStripeSubscription {
  stripeSubscriptionId: string;
  profileId: string;
  stripeCustomerId: string;
  tierKey: string;
  status: StripeSubscriptionStatus;
  currentPeriodStart: string | null;
  currentPeriodEnd: string | null;
  cancelAtPeriodEnd: boolean;
  canceledAt: string | null;
  livemode: boolean;
  updatedAt: string;
}

function fromSubscriptionRow(row: Record<string, unknown>): StoredStripeSubscription {
  return {
    stripeSubscriptionId: String(row.stripe_subscription_id),
    profileId: String(row.profile_id),
    stripeCustomerId: String(row.stripe_customer_id),
    tierKey: String(row.tier_key),
    status: row.status as StripeSubscriptionStatus,
    currentPeriodStart: (row.current_period_start as string | null) ?? null,
    currentPeriodEnd: (row.current_period_end as string | null) ?? null,
    cancelAtPeriodEnd: Boolean(row.cancel_at_period_end),
    canceledAt: (row.canceled_at as string | null) ?? null,
    livemode: Boolean(row.livemode),
    updatedAt: String(row.updated_at),
  };
}

/**
 * Re-fetches the subscription from Stripe instead of trusting the event. `eventCreatedAt` is Stripe's event time,
 * so a late redelivery cannot overwrite newer state. Never grants Gold.
 */
export async function syncSubscriptionState(
  stripe: Stripe,
  subscriptionId: string,
  livemode: boolean,
  eventCreatedAt: Date,
): Promise<StoredStripeSubscription | null> {
  const subscription = await stripe.subscriptions.retrieve(subscriptionId);
  const profileId = subscription.metadata.profile_id;
  const tierKey = subscription.metadata.tier_key;
  if (!profileId || !tierKey) return null;

  // In this API version the period dates are on the subscription item, not the Subscription.
  const item = subscription.items.data[0];
  const customerId = typeof subscription.customer === "string" ? subscription.customer : subscription.customer.id;

  const supabase = adminClient();
  if (!supabase) throw new Error("Subscriptions require Supabase persistence.");
  const { data, error } = await supabase.rpc("upsert_stripe_subscription", {
    p_stripe_subscription_id: subscription.id,
    p_profile_id: profileId,
    p_stripe_customer_id: customerId,
    p_tier_key: tierKey,
    p_status: subscription.status,
    p_current_period_start: item ? new Date(item.current_period_start * 1000).toISOString() : null,
    p_current_period_end: item ? new Date(item.current_period_end * 1000).toISOString() : null,
    p_cancel_at_period_end: subscription.cancel_at_period_end,
    p_canceled_at: subscription.canceled_at ? new Date(subscription.canceled_at * 1000).toISOString() : null,
    p_livemode: livemode,
    p_event_created_at: eventCreatedAt.toISOString(),
  });
  if (error) throw new Error(`Could not sync subscription: ${error.message}`);
  return data ? fromSubscriptionRow(data as Record<string, unknown>) : null;
}

/** This profile's most recent support subscription, live-mode only; for the "Manage membership" portal link and the panel's membership card. */
export async function latestStripeSubscription(profileId: string): Promise<StoredStripeSubscription | null> {
  const supabase = adminClient();
  if (!supabase) return null;
  const { data, error } = await supabase
    .from("stripe_subscriptions")
    .select("*")
    .eq("profile_id", profileId)
    .eq("livemode", true)
    .order("updated_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error || !data) return null;
  return fromSubscriptionRow(data as Record<string, unknown>);
}
