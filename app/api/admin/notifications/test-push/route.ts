import { NextResponse } from "next/server";
import { z } from "zod";
import { adminPost } from "@/lib/server/admin-route";
import { recordAdminAction } from "@/lib/server/admin-audit";
import { pushSubscriptionsForProfile } from "@/lib/server/push-subscription-store";
import { sendPushToProfile } from "@/lib/server/push-service";

export const runtime = "nodejs";

const bodySchema = z.object({ profileId: z.string().uuid() });

export const POST = adminPost({
  bucket: "admin:notifications:test-push",
  access: "admin",
  perMinute: 20,
  schema: bodySchema,
  invalid: "Provide a valid profileId.",
  failure: "Could not send that test push.",
}, async (body, request) => {
  const subscriptions = await pushSubscriptionsForProfile(body.profileId);
  await sendPushToProfile(body.profileId, {
    title: "StackChips",
    body: "Test notification -- if you can see this, push is working.",
    url: "/",
  });

  await recordAdminAction(request, "push.test", body.profileId, { sentTo: subscriptions.length });
  return NextResponse.json({ sentTo: subscriptions.length });
});
