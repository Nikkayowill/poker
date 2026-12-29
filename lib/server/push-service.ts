import "server-only";
import webpush from "web-push";
import { isAllowedPushEndpoint } from "@/lib/push/endpoint";
import {
  pushSubscriptionsForProfile,
  removePushSubscription,
  type StoredPushSubscription,
} from "./push-subscription-store";

/** Web Push. Silently off when the VAPID keys are unset. */

interface PushPayload {
  title: string;
  body: string;
  url: string;
}

/** Callers wait for the send, so a stalled push service must not hold up a friend request. */
const SEND_TIMEOUT_MS = 5_000;

let configured: boolean | undefined;

function ensureConfigured(): boolean {
  if (configured !== undefined) return configured;
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  const subject = process.env.VAPID_SUBJECT;
  if (!publicKey || !privateKey || !subject) {
    configured = false;
    return configured;
  }
  webpush.setVapidDetails(subject, publicKey, privateKey);
  configured = true;
  return configured;
}

type PushSendResult = "sent" | "not-configured" | "blocked-endpoint" | "gone" | "failed";

async function sendToSubscription(subscription: StoredPushSubscription, payload: PushPayload): Promise<PushSendResult> {
  if (!isAllowedPushEndpoint(subscription.endpoint)) return "blocked-endpoint";
  try {
    await webpush.sendNotification(
      {
        endpoint: subscription.endpoint,
        keys: { p256dh: subscription.p256dh, auth: subscription.auth },
      },
      JSON.stringify(payload),
      { timeout: SEND_TIMEOUT_MS },
    );
    return "sent";
  } catch (error) {
    const statusCode = (error as { statusCode?: number } | null)?.statusCode;
    if (statusCode === 404 || statusCode === 410) {
      await removePushSubscription(subscription.endpoint).catch(() => {});
      return "gone";
    }
    console.error("push send failed", { subscriptionId: subscription.id, statusCode });
    return "failed";
  }
}

/** Fans one payload out to every device a profile is subscribed on. Never throws -- a notification is best-effort, not a game action. */
export async function sendPushToProfile(profileId: string, payload: PushPayload): Promise<void> {
  if (!ensureConfigured()) return;
  const subscriptions = await pushSubscriptionsForProfile(profileId).catch(() => []);
  await Promise.all(subscriptions.map((subscription) => sendToSubscription(subscription, payload)));
}

export async function sendPushToSubscription(subscription: StoredPushSubscription, payload: PushPayload): Promise<PushSendResult> {
  if (!ensureConfigured()) return "not-configured";
  return sendToSubscription(subscription, payload);
}

/** Test seam only: forces the configured check to re-read env vars. */
export function __resetPushConfigForTest(): void {
  configured = undefined;
}
