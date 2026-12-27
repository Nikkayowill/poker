import { NextRequest, NextResponse } from "next/server";
import { publicErrorMessage } from "@/lib/server/public-error";
import { isCronAuthorized } from "@/lib/server/admin-auth";
import { isSameUtcDay } from "@/lib/profile/daily-gold";
import { pickComeBackPushCopy } from "@/lib/push/copy";
import { enforceRateLimit } from "@/lib/server/rate-limit";
import { sendPushToSubscription } from "@/lib/server/push-service";
import {
  markPushSubscriptionNotified,
  pushSubscriptionsForInactivePlayers,
} from "@/lib/server/push-subscription-store";

export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  const limited = await enforceRateLimit(request, "cron:notify-inactive-players", 10, 60 * 1000);
  if (limited) return limited;

  if (!isCronAuthorized(request)) {
    return NextResponse.json({ error: "Not authorized." }, { status: 401 });
  }
  try {
    const now = new Date();
    const utcDayStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
    const candidates = await pushSubscriptionsForInactivePlayers(utcDayStart);

    let sent = 0;
    let failed = 0;
    let notConfigured = false;
    await Promise.all(candidates.map(async (subscription) => {
      if (subscription.lastNotifiedAt && isSameUtcDay(new Date(subscription.lastNotifiedAt), now)) return;

      const seed = [...subscription.profileId].reduce((sum, char) => sum + char.charCodeAt(0), 0) + now.getUTCDate();
      const result = await sendPushToSubscription(subscription, {
        title: "StackChips",
        body: pickComeBackPushCopy(seed),
        url: "/",
      });
      if (result === "not-configured") {
        notConfigured = true;
        return;
      }
      // Only a delivered push counts as notified; a failed one stays eligible for the next run.
      if (result !== "sent") {
        failed += 1;
        return;
      }
      await markPushSubscriptionNotified(subscription.id, now);
      sent += 1;
    }));

    if (notConfigured) {
      console.error("notify-inactive-players: VAPID keys are not set, nothing was sent", { candidates: candidates.length });
      return NextResponse.json({ error: "Push is not configured.", sent: 0, candidates: candidates.length }, { status: 503 });
    }
    return NextResponse.json({ sent, failed, candidates: candidates.length });
  } catch (error) {
    const message = publicErrorMessage(error, "Could not run the notification sweep.");
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
