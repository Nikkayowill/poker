import { NextResponse } from "next/server";
import { z } from "zod";
import { setUnlimitedGold } from "@/lib/server/profile-store";
import { adminPost } from "@/lib/server/admin-route";
import { recordAdminAction } from "@/lib/server/admin-audit";

export const runtime = "nodejs";

const bodySchema = z.object({
  profileId: z.string().uuid(),
  unlimited: z.boolean(),
});

export const POST = adminPost({
  bucket: "admin:gold:unlimited",
  confirm: true,
  perMinute: 20,
  schema: bodySchema,
  invalid: "Provide a valid profileId and unlimited flag.",
  failure: "Could not update that profile's Gold flag.",
}, async (body, request) => {
  await setUnlimitedGold(body.profileId, body.unlimited);
  await recordAdminAction(request, "gold.unlimited", body.profileId, { unlimited: body.unlimited });
  return NextResponse.json({ ok: true });
});
