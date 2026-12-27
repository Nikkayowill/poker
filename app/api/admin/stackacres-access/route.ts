import { NextResponse } from "next/server";
import { z } from "zod";
import { setStackAcresAccess } from "@/lib/server/profile-store";
import { adminPost } from "@/lib/server/admin-route";
import { recordAdminAction } from "@/lib/server/admin-audit";

export const runtime = "nodejs";

const bodySchema = z.object({
  profileId: z.string().uuid(),
  allowed: z.boolean(),
});

export const POST = adminPost({
  bucket: "admin:stackacres-access",
  perMinute: 20,
  schema: bodySchema,
  invalid: "Provide a valid profileId and allowed flag.",
  failure: "Could not update that profile's StackAcres access.",
}, async (body, request) => {
  await setStackAcresAccess(body.profileId, body.allowed);
  await recordAdminAction(request, "stackacres.access", body.profileId, { allowed: body.allowed });
  return NextResponse.json({ ok: true });
});
