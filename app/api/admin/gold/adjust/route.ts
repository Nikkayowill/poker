import { NextResponse } from "next/server";
import { z } from "zod";
import { adjustGold } from "@/lib/server/profile-store";
import { adminPost } from "@/lib/server/admin-route";
import { recordAdminAction } from "@/lib/server/admin-audit";

export const runtime = "nodejs";

const bodySchema = z.object({
  profileId: z.string().uuid(),
  delta: z.number().int().refine((value) => value !== 0, "delta must not be zero"),
});

export const POST = adminPost({
  bucket: "admin:gold:adjust",
  confirm: true,
  perMinute: 30,
  schema: bodySchema,
  invalid: "Provide a valid profileId and non-zero delta.",
  failure: "Could not adjust that profile's Gold.",
}, async (body, request) => {
  const profile = await adjustGold(body.profileId, body.delta);
  await recordAdminAction(request, "gold.adjust", body.profileId, { delta: body.delta });
  return NextResponse.json({ profile });
});
