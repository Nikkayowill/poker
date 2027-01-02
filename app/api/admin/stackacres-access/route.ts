import { NextResponse } from "next/server";
import { z } from "zod";
import { BETA_SPOTS } from "@/lib/stackacres/beta";
import { betaSpotsFilled, setStackAcresAccess } from "@/lib/server/profile-store";
import { adminPost } from "@/lib/server/admin-route";
import { recordAdminAction } from "@/lib/server/admin-audit";

export const runtime = "nodejs";

const bodySchema = z.object({
  profileId: z.string().uuid(),
  allowed: z.boolean(),
  expected: z.enum(["pending", "approved", "declined"]).optional(),
});

export const POST = adminPost({
  bucket: "admin:stackacres-access",
  access: "admin",
  perMinute: 20,
  schema: bodySchema,
  invalid: "Provide a valid profileId and allowed flag.",
  failure: "Could not update that profile's StackAcres access.",
}, async (body, request) => {
  if (!(await setStackAcresAccess(body.profileId, body.allowed, body.expected))) {
    if (body.allowed && await betaSpotsFilled() >= BETA_SPOTS) {
      return NextResponse.json({ error: "All beta spots are filled. Revoke access to free a spot." }, { status: 409 });
    }
    return NextResponse.json({ error: "Access changed or the account is unavailable. Refresh the list." }, { status: 409 });
  }
  await recordAdminAction(request, "stackacres.access", body.profileId, { allowed: body.allowed, previous: body.expected });
  return NextResponse.json({ ok: true });
});
