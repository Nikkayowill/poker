import { NextResponse } from "next/server";
import { z } from "zod";
import { setAdminBadge } from "@/lib/server/profile-store";
import { adminPost } from "@/lib/server/admin-route";
import { recordAdminAction } from "@/lib/server/admin-audit";

export const runtime = "nodejs";

const bodySchema = z.object({
  profileId: z.string().uuid(),
  shown: z.boolean(),
});

export const POST = adminPost({
  bucket: "admin:admin-badge",
  perMinute: 20,
  schema: bodySchema,
  invalid: "Provide a valid profileId and shown flag.",
  failure: "Could not update that profile's admin tag.",
}, async (body, request) => {
  await setAdminBadge(body.profileId, body.shown);
  await recordAdminAction(request, "profile.admin-badge", body.profileId, { shown: body.shown });
  return NextResponse.json({ ok: true });
});
